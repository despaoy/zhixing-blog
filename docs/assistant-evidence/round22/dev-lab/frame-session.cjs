'use strict';
const {setTimeout:delay}=require('node:timers/promises');
module.exports=async function(ctx,mode){
 const pgs=[],sessions=[],pumps=[];let running=true,inflight=null,gated=false,timer=null,step='boot', lastError;
 const real=ctx.newPage.bind(ctx),cdp=await ctx.browser().newBrowserCDPSession();
 // An otherwise unused about:blank identifies this fresh context. No
 // application load or HTTP request. Created before the request journal.
 const tmp=await real(),sess=await ctx.newCDPSession(tmp),ctxId=(await sess.send('Target.getTargetInfo')).targetInfo.browserContextId;
 await tmp.close();
 await ctx.addInitScript(({mode})=>{
  if(location.protocol!=='http:')return;
  const key='zx-read-later-v1';window.trace22=[];
  const root=()=>[...document.querySelectorAll('[data-later^="z21-"]')].map(n=>[n.dataset.later,n.getAttribute('aria-pressed')]);
  function record(type,data={}){trace22.push({ms:Math.round(performance.now()),type,vis:document.visibilityState,focus:document.hasFocus(),...data})}
  window.snapshot22=()=>({vis:document.visibilityState,focus:document.hasFocus(),raw:localStorage.getItem(key),buttons:root(),trace:trace22});
  let nr=0;
  const orig=LockManager.prototype.request,query=LockManager.prototype.query;
  LockManager.prototype.query=async function(...args){const s=await query.apply(this,args);
   record('actual-query',{held:s.held.filter(l=>l.name===key),pending:s.pending.filter(l=>l.name===key)});return s};
  LockManager.prototype.request=function(name,...args){
   if(name!==key)return orig.call(this,name,...args);
   const n=++nr,callback=args.pop();record('request',{n});
   const run=()=>orig.call(this,name,...args,async lock=>{record('grant',{n,mode:lock.mode,read:localStorage.getItem(key)});
    if(mode==='frames'&&window.isDev22Q&&n===1){await new Promise(r=>window.releaseDev22=r);record('release-test-gate',{n})}
    const result=await callback(lock);record('callback-end',{n,raw:localStorage.getItem(key),buttons:root()});return result;
   });
   if(mode==='queue'&&window.isDev22Q&&n===1){
    record('defer-q-request');return new Promise((resolve,reject)=>setTimeout(()=>run().then(resolve,reject),900));
   }
   return run();
  };
  for(const m of ['setItem','removeItem']){const orig=Storage.prototype[m];Storage.prototype[m]=function(...a){
   if(a[0]!==key)return orig.apply(this,a);
   const old=this.getItem(key),r=orig.apply(this,a);record('write',{old,value:this.getItem(key)});return r
  }}
  addEventListener('storage',e=>{if(e.key===key){record('native-storage',{trusted:e.isTrusted,local:e.storageArea===localStorage,old:e.oldValue,value:e.newValue});
   // The application listener runs in the same dispatch; the next task
   // captures rendered attributes without requiring a compositor frame.
   setTimeout(()=>record('after-event-task',{raw:localStorage.getItem(key),buttons:root()}),0)}});
  new MutationObserver(entries=>{if(entries.some(e=>e.target.dataset?.later?.startsWith('z21-')))
   record('render',{buttons:root(),raw:localStorage.getItem(key)})}).observe(document,{subtree:true,attributes:true,attributeFilter:['aria-pressed']});
 },{mode});
 ctx.newPage=async()=>{
  const i=pgs.length;
  let p;if(mode==='frames'&&i===0){
   [p]=await Promise.all([ctx.waitForEvent('page'),cdp.send('Target.createTarget',{url:'about:blank',enableBeginFrameControl:true,background:true,browserContextId:ctxId})]);
   const s=await ctx.newCDPSession(p);sessions.push(s);
   pumps.push(setInterval(()=>{if(running&&!inflight)inflight=s.send('HeadlessExperimental.beginFrame',{}).catch(e=>{if(!p.isClosed()&&e.message!==lastError)console.log('ZX22_FRAME_ERROR',lastError=e.message)}).finally(()=>{inflight=null})},16));
  }else p=await real();
  if(i===1&&mode!=='natural')await p.addInitScript(()=>window.isDev22Q=true);
  pgs.push(p);return p;
 };
 const snap=async()=>Promise.all(pgs.map(p=>p.evaluate(()=>snapshot22())));
 const locks=()=>pgs[0].evaluate(async()=>{const s=await navigator.locks.query();return Object.fromEntries(['held','pending'].map(k=>[k,s[k].filter(l=>l.name==='zx-read-later-v1')]))});
 async function beforeWait(){
  if(mode==='frames'){
   step='wait';running=false;if(inflight)await inflight;
   await pgs[0].evaluate(()=>{window.extraFrames22=0;requestAnimationFrame(()=>{extraFrames22++})});
   const start=await snap();
   console.log('ZX22_PAUSE',JSON.stringify({locks:await locks(),buttons:start.map(s=>s.buttons),vis:start.map(s=>s.vis)}));
   // Wait for the genuine writer to acquire the browser lock if it is still
   // pending; then let the original test start its own wait against false.
   const q=pgs[1];await q.waitForFunction(()=>typeof releaseDev22==='function',null,{polling:30,timeout:8000});
   timer=setTimeout(async()=>{try{await q.evaluate(()=>releaseDev22());await delay(200);
    if(step!=='wait')return;const s=await snap();console.log('ZX22_NO_FRAME',JSON.stringify({step,vis:s.map(v=>v.vis),bytes:s.map(v=>v.raw),buttons:s.map(v=>v.buttons),locks:await locks()}))}
    catch(e){console.log('ZX22_SNAPSHOT_ERROR',e.message)}},250);
  }
 }
 async function resume(){
  const s=await snap(),extraFrames=mode==='frames'?await pgs[0].evaluate(()=>extraFrames22):undefined;
  console.log('ZX22_FINAL',JSON.stringify({mode,step,pages:s,extraFrames,locks:await locks()}));
  if(mode==='frames'&&extraFrames!==0)throw Error('control not applied: page received a compositor frame');
  step='resume';running=true;
 }
 async function stop(){if(gated)return;gated=true;running=false;for(const id of pumps)clearInterval(id);if(timer)clearTimeout(timer);await cdp.detach().catch(()=>{})}
 ctx.once('close',()=>{stop().catch(()=>{})});return {beforeWait,resume,stop};
}
