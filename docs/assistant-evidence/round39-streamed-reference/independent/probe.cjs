'use strict';
// Audit the actual public-synthetic browser suite without modifying its files.
// NODE_OPTIONS=--require=.../probe.cjs REVIEW_MODE=trace|css-wrong|two-points
// Positive proof uses the original independent known-image oracle and untouched
// comparator. Mutations act on the reader only; they must make the test FAIL.
const path=require('node:path'),fs=require('node:fs'),Module=require('node:module'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const {PNG}=require('playwright-core/lib/utilsBundle'),mode=process.env.REVIEW_MODE;
const sha=b=>createHash('sha256').update(b).digest('hex');
const log=(k,v)=>console.log('REVIEW '+JSON.stringify({event:k,...v}));
const imgPath=/^\/wallpapers\/(night|sakura)\.webp$/,roles=new WeakMap();
const requests=new WeakMap();
function wrapCtx(ctx,role){
 if(roles.has(ctx))return ctx;roles.set(ctx,role);const rs=[];requests.set(ctx,rs);
 ctx.on('request',r=>{const pathname=new URL(r.url()).pathname;if(imgPath.test(pathname))rs.push(r)});
 const create=ctx.newPage;ctx.newPage=async function(...args){
  const p=await create.apply(this,args);const c=await ctx.newCDPSession(p);const found=new Map();
  if(mode==='trace'){
   p.on('console',msg=>{if(msg.type()==='debug'&&msg.text().startsWith('Fixture history '))log('fixture-history',{role,...JSON.parse(msg.text().slice(16))})});
   await p.addInitScript(()=>{
    let last=null;const collect=()=>{
     const elm=document.documentElement,css=elm?.style.getPropertyValue('--wall')||'';
     const route=location.hash.startsWith('#post/')?'post':location.hash==='#articles'?'articles':'other';
     const selected=css.includes('night.webp')?'night':css.includes('sakura.webp')?'sakura':css==='none'?'none':'default';
     const h=[!!document.querySelector('.hero'),!!document.querySelector('.print-window'),document.querySelectorAll('#wallDialog img').length];
     const state=JSON.stringify({route,selected,hero:h[0],print:h[1],dialogImages:h[2]});
     if(state!==last){console.debug('Fixture history '+state);last=state}
    };
    new MutationObserver(collect).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['style']});
    addEventListener('hashchange',collect);
   });
  }
  c.on('Network.responseReceived',ev=>{
   const {response:r}=ev,pn=new URL(r.url).pathname;if(!imgPath.test(pn))return;
   found.set(ev.requestId,{role,pn,type:ev.type,protocol:r.protocol||'CDP/unspecified',status:r.status,diskCache:r.fromDiskCache||false,
     headers:Object.fromEntries(Object.entries(r.headers).filter(([k])=>['content-length','content-type','transfer-encoding','connection'].includes(k.toLowerCase())).map(([k,v])=>[k.toLowerCase(),v]))});
  });
  c.on('Network.loadingFinished',ev=>{const q=found.get(ev.requestId);if(q)log('response-finished',{...q,encodedWireBytes:ev.encodedDataLength})});
  await c.send('Network.enable');return p;
 };
 return ctx;
}
globalThis.__reviewCtx=ctx=>wrapCtx(ctx,'reader');
globalThis.__reviewWrong=async (route,origin)=>{
 const r=route.request(),u=new URL(r.url());
 if(mode!=='css-wrong'||u.pathname!=='/wallpapers/night.webp'||await r.headerValue('referer')!==origin+'/manga.css')return false;
 const bytes=fs.readFileSync(path.join(process.cwd(),'dist/wallpapers/sakura.webp'));
 await route.fulfill({status:200,body:bytes,contentType:'image/webp'});log('wrong-css-response',{url:u.pathname,bodySource:'sakura',sha256:sha(bytes)});return true;
};
const origLoader=Module._extensions['.cjs']||Module._extensions['.js'];
Module._extensions['.cjs']=function(mod,file){
 if(file.endsWith('/tests/reading-appearance.browser-cases.cjs')){
  let src=fs.readFileSync(file,'utf8');
  const marks=[["const journal=[],unexpected=[]", "globalThis.__reviewCtx(ctx);const journal=[],unexpected=[]"],
   ["if(u.pathname!=='/app.js')return r.continue();", "if(await globalThis.__reviewWrong(r,origin))return; if(u.pathname!=='/app.js')return r.continue();"]];
  for(const [a,b] of marks){assert.equal(src.split(a).length,2,'audit hook must bind specifically to reader, not reference: '+a);src=src.replace(a,b)}
  return mod._compile(src,file);
 }
 origLoader(mod,file);
 if(!file.endsWith('/tests/painted-wall.cjs'))return;
 const {makeReference,paintedWall}=mod.exports,used=new WeakSet(),{differenceStats,wallPixels}=require(path.join(path.dirname(file),'wall-pixels.cjs'));
 mod.exports.makeReference=async function(opt,...rest){
  const browser=Object.create(opt.browser);
  browser.newContext=async (...args)=>wrapCtx(await opt.browser.newContext(...args),'reference');
  const x=await makeReference.call(this,{...opt,browser},...rest);
  log('fixed-reference',{wall:opt.wall,bytes:rest[0],protocol:x.protocol,sha256:sha(x.png.data),geometry:x.layout.viewport});
  return x;
 };
 mod.exports.paintedWall=async function(page,origin,wall,ref,...rest){
  if(mode==='two-points'&&!used.has(page)){
   used.add(page);
   // Choose two separate fixed source pixels from the independent reference,
   // then move just their red channels by one in the READER. A fully wrong
   // CSS response cannot be hidden by two tiny overlays on a 512-pixel gutter.
   const pts=[{x:1,y:32,i:0},{x:2,y:32,i:4}].map(q=>({...q,rgb:[0,1,2].map(c=>ref.png.data[q.i+c]+(!c?(ref.png.data[q.i]===255?-1:1):0))}));
   await page.evaluate(pts=>{for(const q of pts){const i=document.createElement('i');i.style.cssText='all:initial!important;position:fixed!important;display:block!important;z-index:2147483647!important;top:'+q.y+'px!important;left:'+q.x+'px!important;width:1px!important;height:1px!important;pointer-events:none!important;background-color:rgb('+q.rgb.join(',')+')!important;';document.body.appendChild(i)}},pts);
   log('injected-two-actual-pixels',{wall,pts});
  }
  if(typeof rest[0]==='function'){
   const cb=rest[0];let seen=false;
   rest[0]=sample=>{if(!seen){seen=true;log('first-withheld-actual-rejected',{wall,ok:sample.ok,reason:sample.reason})}return cb(sample)};
  }
  try{
   const result=await paintedWall.call(this,page,origin,wall,ref,...rest);
   const actual=PNG.sync.read(await page.screenshot({clip:{x:1,y:32,width:4,height:128},scale:'css'}));
   log('accepted-first-unmodified-proof',{wall,primary:result?.match,resample:differenceStats(ref.png,actual),expected:sha(ref.png.data),resampledActual:sha(actual.data)});
   return result;
  }catch(e){
   if(e.message.startsWith('saved wallpaper was not painted')){
    const actual=PNG.sync.read(await page.screenshot({clip:{x:1,y:32,width:4,height:128},scale:'css'}));
    const rs=requests.get(page.context())||[],seen=[];
    for(const r of rs){const res=await r.response();if(res&&await res.finished()===null){const referer=await r.headerValue('referer');seen.push({initiator:referer===origin+'/manga.css'?'css':referer===origin+'/'?'document':'other',status:res.status(),bodySHA256:sha(await res.body())})}}
    log('real-failure',{wall,mode,primary:wallPixels(ref.png,actual),stats:differenceStats(ref.png,actual),completed:seen});
   }throw e;
  }
 };
};
