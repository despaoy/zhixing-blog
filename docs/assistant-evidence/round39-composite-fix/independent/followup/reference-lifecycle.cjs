// Focused supplemental probe for reference-only lifecycle; no observed page.
'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict'),http=require('node:http');
const {chromium}=require('playwright');
const repo=path.resolve(process.argv[2]),mode=process.argv[3]||'normal';
const {makeReference}=require(path.join(repo,'tests/painted-wall.cjs'));
const start=Date.now(),at=()=>Date.now()-start,log=(type,x={})=>console.log(JSON.stringify({ms:at(),type,...x})),
 wall='/wallpapers/night.webp',original='/wallpapers/manga.webp';
const id='ref-only',title='测试：参考页合成文章',source='## 合成正文\n\n'+('本文仅是浏览器测试。\n\n'.repeat(60));
const pub={id,title,body:source,category:'生活日常',summary:'摘要',tags:['生活'],date:'2026-12-18'};
const articleScript=fs.readFileSync(path.join(repo,'dist/app.js'),'utf8').replace('const categories=',()=>'initial.unshift('+JSON.stringify(pub)+');\nconst categories=');
async function main(){
 let serverHits=0;const server=http.createServer((req,res)=>{serverHits++;log('unexpected outside reference route',{path:new URL(req.url,'http://localhost').pathname});res.writeHead(503).end()});
 await new Promise(done=>server.listen(0,'127.0.0.1',done));const origin='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
 const wallOnly=r=>[wall,original].includes(new URL(r.url()).pathname);
 let gate=Promise.withResolvers(),ctx,page,manga=0,css=0;
 const wrapper={newContext:async opts=>{
  ctx=await browser.newContext(opts);
  if(['missingTiming','missingBoth','missingDefaultTiming','missingAll'].includes(mode))await ctx.addInitScript(({mode,wall,original})=>{
   // Synthetic timing-observation failure on the *reference only*. Browser
   // network, decode, CSS and screenshots are untouched.
   const getter=Performance.prototype.getEntriesByName;
   Performance.prototype.getEntriesByName=function(...args){
    return getter.apply(this,args).map(e=>{
     const path=new URL(e.name,location.href).pathname,target=mode==='missingDefaultTiming'?original:wall;
     if((path===target&&(e.initiatorType==='css'||mode==='missingBoth'))||(mode==='missingAll'&&[wall,original].includes(path)))return new Proxy(e,{get:(t,k)=>k==='decodedBodySize'?0:Reflect.get(t,k,t)});
     return e;
    });
   };
  },{mode,wall,original});
  const routing=ctx.route.bind(ctx);ctx.route=(pattern,handler)=>routing(pattern,async route=>{
   const r=route.request(),url=new URL(r.url()).pathname,ref=new URL(r.headers().referer||origin).pathname;
   if(wallOnly(r))log('ref-route',{asset:url,source:ref});
   if(url===original&&mode==='wrongDefault'){
    const fulfill=route.fulfill.bind(route);route.fulfill=async()=>{log('inject wrong bytes in reference default');return fulfill({path:path.join(repo,'dist/wallpapers/sakura.webp'),contentType:'image/webp'})};
   }
   if(url===original&&++manga===1&&mode==='holdDefault'){log('independent hold first default response');await gate.promise;log('independent release first default response')}
   if(url===wall&&ref==='/manga.css'){
    css++;gate.resolve();const fulfill=route.fulfill.bind(route);
    if(mode==='abortCSS')route.fulfill=async()=>{log('inject abort of actual held reference CSS');return route.abort('failed')};
    if(mode==='response503')route.fulfill=async()=>{log('inject 503 of actual held reference CSS');return fulfill({status:503,contentType:'text/plain',body:'synthetic failure'})};
    if(mode==='wrongCSS')route.fulfill=async()=>{log('inject wrong image in actual held reference CSS');return fulfill({path:path.join(repo,'dist/wallpapers/sakura.webp'),contentType:'image/webp'})};
   }
   if(url===wall&&ref==='/'){
    const fulfill=route.fulfill.bind(route);
    if(mode==='abortImg')route.fulfill=async()=>{log('inject abort of actual detached reference img');return route.abort('failed')};
    if(mode==='wrongImg')route.fulfill=async()=>{log('inject wrong bytes in actual detached reference img');return fulfill({path:path.join(repo,'dist/wallpapers/sakura.webp'),contentType:'image/webp'})};
   }
   if(url==='/manga.css'&&mode==='absentCSS'){
    const fulfill=route.fulfill.bind(route);route.fulfill=async()=>fulfill({contentType:'text/css',body:fs.readFileSync(path.join(repo,'dist/manga.css'),'utf8')+'\nbody{background-image:none!important}'});
   }
   return handler(route);
  });
  ctx.on('response',res=>{if(wallOnly(res.request()))log('response',{asset:new URL(res.url()).pathname,source:new URL(res.request().headers().referer||origin).pathname,status:res.status()})});
  ctx.on('requestfailed',r=>{if(wallOnly(r))log('failed',{asset:new URL(r.url()).pathname,source:new URL(r.headers().referer||origin).pathname,reason:r.failure()})});
  ctx.on('requestfinished',r=>{if(wallOnly(r))log('finished',{asset:new URL(r.url()).pathname,source:new URL(r.headers().referer||origin).pathname})});
  ctx.on('page',p=>{
   page=p;const evalTiming=async()=>p.evaluate(()=>({selected:document.documentElement.style.getPropertyValue('--wall').includes('night.webp')?'night':document.documentElement.style.getPropertyValue('--wall')==='none'?'none':'default',ready:document.readyState,masked:['night','manga'].flatMap(w=>performance.getEntriesByName(location.origin+'/wallpapers/'+w+'.webp','resource').map(e=>[w,e.initiatorType,e.decodedBodySize])),resources:performance.getEntriesByType('resource').filter(e=>e.name.includes('/wallpapers/')).map(e=>[new URL(e.name).pathname,e.initiatorType,e.responseEnd,e.decodedBodySize])})).catch(e=>({renderer:e.name}));
   p.on('pageerror',e=>log('pageerror',{reason:e.message}));
   const fn=p.waitForFunction.bind(p);p.waitForFunction=async(f,v,o)=>{if(['missingTiming','missingDefaultTiming'].includes(mode)&&typeof v==='string'&&v.endsWith(mode==='missingTiming'?wall:original))o={...o,timeout:3000};if(['absentCSS','abortImg'].includes(mode)&&typeof v==='string'&&v==='wallpapers/night.webp')o={...o,timeout:3000};log('waitForFunction-enter',{value:typeof v==='string'&&v.startsWith(origin)?new URL(v).pathname:typeof v,timing:await evalTiming()});try{const x=await fn(f,v,o);log('waitForFunction-exit',{timing:await evalTiming()});return x}catch(e){log('waitForFunction-failed',{timing:await evalTiming(),error:e.name});throw e}};
   const load=p.waitForLoadState.bind(p);p.waitForLoadState=async(...a)=>{log('waitForLoadState-enter',{timing:await evalTiming()});try{const x=await load(...a);log('waitForLoadState-exit',{timing:await evalTiming()});return x}catch(e){log('waitForLoadState-failed',{timing:await evalTiming(),error:e.name});throw e}};
  });
  return ctx;
 }};
 const openReader=async p=>{await p.goto(origin+'/#articles',{waitUntil:'commit'});await p.locator('#search').fill(title);await p.locator('#posts .post').click();await p.locator('.reader-toggle').waitFor();log('reader-open')};
 try{log('probe',{mode});const ref=await makeReference({browser:wrapper,origin,viewport:{width:320,height:760},deviceScaleFactor:1,scheme:'dark',motion:'reduce',articleScript,wall:'night',splitDecode:true,openReader},'night');log('PASS',{manga,css,serverHits,layout:ref.layout.viewport});assert.ok(ref.png);assert.equal(serverHits,0)}
 catch(e){log('FAIL',{manga,css,serverHits,error:e.message.replaceAll(origin,'<origin>'),cause:e.cause?.message,stack:e.stack.split('\n').filter(s=>s.includes('painted-wall.cjs')).map(s=>s.replaceAll(repo,'<checkout>'))});process.exitCode=1}
 finally{gate.resolve();await browser.close();await new Promise(done=>server.close(done))}
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
