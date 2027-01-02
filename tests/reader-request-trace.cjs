// Diagnostics only. Context request-start events remain the authority. Do not
// match away a late same-path request using a resource-timing or CDP record.
'use strict';
const {fixturePath}=require('./static-traffic.cjs');
async function readerTrace(ctx,page,origin,allowed,journal,actor='reader page'){
 const cdp=await ctx.newCDPSession(page),starts=[],observed=new WeakMap(),stages=[];
 let phase='startup';
 const pathOnly=url=>fixturePath(url,origin,allowed);
 function record(r){
  let owner='unattributed';
  if(r.serviceWorker())owner='service worker';
  else try{owner=r.frame().page()===page?actor:'other context page'}catch{}
  const ref=r.headers().referer;
  observed.set(r,{phase,owner,source:ref?pathOnly(ref):null,status:null});
 }
 ctx.on('request',record);
 ctx.on('response',res=>{const entry=observed.get(res.request());if(entry)entry.status=res.status()});
 cdp.on('Network.requestWillBeSent',e=>{
  const initiator=e.initiator,frame=initiator.stack?.callFrames.find(f=>f.url);
  starts.push({url:pathOnly(e.request.url),at:e.wallTime*1000,cdpInitiator:initiator.type,
   source:initiator.url?pathOnly(initiator.url):frame?pathOnly(frame.url):null,
   line:initiator.lineNumber!=null?initiator.lineNumber+1:frame?frame.lineNumber+1:null});
 });
 await cdp.send('Network.enable');
 function mark(name){
  // All processes are on the same host. Align epoch milliseconds with CDP
  // wallTime and Resource Timing; the independent event-delivery label is
  // retained as well. No renderer RPC, sleep, idle heuristic or settling wait.
  phase=name;stages.push({name,at:performance.timeOrigin+performance.now()});
 }
 async function report(from){
  // If a navigation/renderer failed, the context and CDP journals are still
  // useful. Incomplete/in-flight Resource Timing is not proof of no request.
  let entries=[],resourceTiming='available';
  try{entries=await page.evaluate(()=>performance.getEntriesByType('resource').map(e=>({
   url:e.name,initiatorType:e.initiatorType,at:performance.timeOrigin+e.startTime})))}
  catch{resourceTiming='unavailable'}
  const clock=stages[0]?.at??0;
  const stamp=e=>({ms:Number((e.at-clock).toFixed(2)),phase:stages.findLast(s=>s.at<=e.at)?.name??'startup'});
  const shape=r=>({method:r.method(),type:r.resourceType(),path:pathOnly(r.url()),observed:observed.get(r)?.phase,owner:observed.get(r)?.owner});
  const extra=from===null?[]:journal.slice(from).map(shape);
  const relevant=url=>from===null||extra.some(x=>x.path===url)||url.startsWith('/wallpapers/');
  return {actor,phase,from,total:journal.length,extra,resourceTiming,
   // Log fixture paths only; never an arbitrary URL, query, referer, body or DOM.
   requests:journal.map(r=>({...shape(r),source:observed.get(r)?.source,status:observed.get(r)?.status})).filter(r=>relevant(r.path)),
   starts:starts.filter(e=>relevant(e.url)).map(({url,cdpInitiator,source,line,at})=>({url,cdpInitiator,source,line,...stamp({at})})),
   resources:entries.map(e=>({...e,url:pathOnly(e.url)})).filter(e=>relevant(e.url)).map(e=>({url:e.url,initiatorType:e.initiatorType,...stamp(e)}))};
 }
 return {mark,report,pathOnly};
}
module.exports={readerTrace};
