// Synthetic attribution boundaries, not an emulation or a run of Edge.
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {observe,kind}=require('./note-link-traffic.cjs');
const origin='http://127.0.0.1:42001',hub='edge://downloads-hub/',resource='edge://resources/a.svg',icon='edge://fileicon/sample';
const page=(opener=null)=>({opener:async()=>opener}),site=page(),ui=page();
const frame=(url,p=ui,parent=null)=>({url:()=>url,page:()=>p,parentFrame:()=>parent});
const internal=frame(hub),local=frame(origin,site);
function request(url,f=internal,{method='GET',data=null,type='image',isNav=false,worker=false,redirect=false}={}){
 return {url:()=>url,method:()=>method,postDataBuffer:()=>data,resourceType:()=>type,frame:()=>{if(!f)throw Error('no frame');return f},
  isNavigationRequest:()=>isNav,serviceWorker:()=>worker,redirectedFrom:()=>redirect};
}
test('note link scope: only positively attributed downloads UI GETs are separated from site traffic',async()=>{
 for(const url of [hub,resource,icon])assert.equal(await kind(observe(request(url),site),origin),'browser-ui');
 assert.equal(await kind(observe(request(resource,frame(resource,ui,internal)),site),origin),'browser-ui');
 const nav=request(hub,null,{type:'document',isNav:true}),early=observe(nav,site);nav.frame=()=>internal;
 assert.equal(await kind(early,origin),'browser-ui'); // same Request now binds to its independent hub
 assert.equal(await kind(observe(request(origin+'/app.js',local,{type:'script'}),site),origin),'site-static');
});
test('note link scope: site, unverified, wrong scheme/host/port, query, redirect, worker and body fail closed',async()=>{
 for(const url of [hub,resource,icon]){
  for(const f of [local,null,frame(hub,site),frame(resource,ui,local),frame(hub,page(site)),frame('about:blank')]){
   assert.equal(await kind(observe(request(url,f),site),origin),'unexpected');
  }
 }
 const knownPopup=page(),owned=new WeakSet([knownPopup]);
 assert.equal(await kind(observe(request(resource,frame(hub,knownPopup)),site,owned),origin),'unexpected');
 for(const r of [
  request(hub,null,{type:'document',isNav:true}),request(resource,internal,{worker:true}),
  request(resource,internal,{redirect:true}),request(resource,internal,{data:Buffer.alloc(0)}),request(icon,internal,{method:'POST'}),
  ...['edge://settings/','edge://resources.fake/x','edge://resources:80/x','edge://name@resources/x','https://resources/x','chrome://resources/x',
   'https://example.invalid/app.js','http://127.0.0.1:42002/app.js',origin+'/unknown',origin+'/app.js?x',origin+'/app.js?'].map(url=>request(url,local,{type:'script'})),
  request(origin+'/app.js',local,{type:'script',data:Buffer.alloc(0)}),request(origin+'/app.js',local,{type:'script',method:'POST'})
 ])assert.equal(await kind(observe(r,site),origin),'unexpected');
});
