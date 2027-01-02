// Positive attribution, not an edge:// URL-prefix exception. The context still
// sees every page/worker/redirect. Unknown ownership cannot certify browser UI.
'use strict';
const {assets,staticGet}=require('./static-traffic.cjs');
const files=assets();
const internalHosts=new Set(['downloads-hub','resources','fileicon']);
function host(url){
 try{const u=new URL(url);return u.protocol==='edge:'&&!u.username&&!u.password&&!u.port&&internalHosts.has(u.host)?u.host:null}
 catch{return null}
}
// Capture source frames at request start. Do not reclassify an existing site
// frame by a later navigation. A newly created main-frame navigation can arrive
// before the Frame is available: only bind that specific request on completion.
function observe(r,site,owned){
 let f;try{f=r.frame()}catch{}
 const chain=[];for(let at=f;at;at=at.parentFrame())chain.push(at.url());
 const page=f?.page();
 return {r,site,page,chain,owned};
}
async function kind({r,site,page,chain,owned},origin){
 if(staticGet(r,origin,files)&&files.get(new URL(r.url()).pathname)===r.resourceType())return 'site-static';
 if(!host(r.url())||r.serviceWorker()||r.redirectedFrom()||r.method()!=='GET'||r.postDataBuffer()!==null||page===site||owned?.has(page))return 'unexpected';
 // Normal subresources must have an entirely internal ancestor chain ending at
 // the separate downloads hub. Frames of the site and site-opened popups fail.
 if(chain.length && chain.every(host) && host(chain.at(-1))==='downloads-hub'){
  if(page && !await page.opener())return 'browser-ui';
 }
 // Initial hub document only: never guess the initiator of an unattributed
 // subresource. Resolve this Request's own main frame (not some lookalike tab).
 if(host(r.url())==='downloads-hub' && r.isNavigationRequest() && r.resourceType()==='document' &&
    (!chain.length || chain.length===1&&['','about:blank'].includes(chain[0]))){
  let f;try{f=r.frame()}catch{}
  if(f && !f.parentFrame() && f.page()!==site && !owned?.has(f.page()) && !await f.page().opener() && host(f.url())==='downloads-hub')return 'browser-ui';
 }
 return 'unexpected';
}
// Do not print query strings, file paths, note IDs, bodies or frame URLs on
// Windows. The reason and ownership category suffice for the next native run.
function diagnostic({r,site,page,chain,owned}){
 const u=new URL(r.url());
 return {scheme:u.protocol,internalHost:host(r.url()),method:r.method(),resource:r.resourceType(),
  query:r.url().includes('?'),body:r.postDataBuffer()!==null,redirect:!!r.redirectedFrom(),
  source:r.serviceWorker()?'service worker':page===site?'site page':owned?.has(page)?'site-related page':!page?'no frame available':
   chain.every(host)&&host(chain.at(-1))==='downloads-hub'?'internal ancestor chain (check opener)':'other or unverified frame'};
}
async function monitor(context,site){
 const requests=[],sockets={routed:0,observed:0},owned=new WeakSet(),origin=new URL(site.url()).origin;
 function mark(page){if(!owned.has(page)){owned.add(page);page.on('popup',mark)}}
 mark(site);
 const watch=p=>{
  // A socket from a document that predates route installation, if any, is
  // still a failure; never infer no traffic just because no route fired.
  p.on('websocket',()=>{sockets.observed++});
  const navigated=f=>{if(f.url().startsWith(origin+'/'))mark(p)};
  for(const f of p.frames())navigated(f);
  p.on('framenavigated',navigated);
 };
 context.pages().forEach(watch);context.on('page',watch);
 context.on('request',r=>requests.push(observe(r,site,owned)));
 await context.route(/^https?:\/\//,route=>{
  const r=route.request(),path=new URL(r.url()).pathname;
  return staticGet(r,origin,files)&&files.get(path)===r.resourceType()?route.continue():route.abort();
 });
 // WebSockets are not Playwright HTTP request events. Never connect a probe
 // to a server: even a same-origin connection is outside this static action.
 await context.routeWebSocket(/.*/,ws=>{sockets.routed++;ws.close()});
 async function check(){
  const unexpected=[],browserUI=[];
  for(const entry of requests){
   const scope=await kind(entry,origin);
   if(scope==='unexpected')unexpected.push(diagnostic(entry));
   if(scope==='browser-ui')browserUI.push(host(entry.r.url()));
  }
  if(sockets.routed||sockets.observed)unexpected.push('unexpected WebSocket');
  return {unexpected,browserUI,sockets:{...sockets}};
 }
 return {check};
}
module.exports={observe,kind,monitor};
