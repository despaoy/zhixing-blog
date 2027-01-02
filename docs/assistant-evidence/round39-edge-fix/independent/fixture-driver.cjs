'use strict';
// Re-run the shipped selected tests via their normal real page journeys.
// Mutations live only in fresh isolated synthetic browser contexts.
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const [rootArg,...cases]=process.argv.slice(2),root=path.resolve(rootArg),tests=path.join(root,'tests'),dist=path.join(root,'dist');
const readRaw=require(path.join(tests,'draft-idb-probe.cjs')).readRaw;
const note=(id,title=id)=>({id,title,body:'正文',category:'生活日常',summary:'摘要',tags:['生活'],date:'2026-12-18',local:true});
(async()=>{
 let wrongBytes=false;const upgrades=[];
 const server=http.createServer((q,s)=>{
  const reqPath=new URL(q.url,'http://localhost').pathname.replace(/^\/$/,'index.html');
  const file=path.join(dist, wrongBytes&&reqPath==='/wallpapers/night.webp'?'/wallpapers/manga.webp':reqPath);if(!file.startsWith(dist+'/')||!fs.existsSync(file)||fs.statSync(file).isDirectory())return s.writeHead(404).end();
  s.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.webp':'image/webp'})[path.extname(file)]||'application/octet-stream');
  if(q.headers['sec-fetch-mode']==='cors'&&q.headers['sec-fetch-dest']==='image'&&q.url==='/wallpapers/night.webp'){
   // Only this known auxiliary request is held at the local response, leaving
   // all real production fetches and data intact. The hold is a test fault.
   setTimeout(()=>fs.createReadStream(file).pipe(s),360);
  } else fs.createReadStream(file).pipe(s);
 });server.on('upgrade',(req,socket)=>{upgrades.push(req.url);socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')});await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--disable-background-networking']});const out={version:browser.version(),results:[]};
 for(const key of cases){
 const startUpgrade=upgrades.length;const [kind,variant]=key.split(':');wrongBytes=kind==='reading'&&variant==='wrong-bytes';const callbacks=[],end=[],notes=[],events=[],signals=[];let page;
 const register=(name,fn)=>{if(kind==='note'?name.startsWith('note links: public'):name.includes('same visible paragraph')&&name.includes((variant.startsWith('light')?'light':'dark'))&&name.includes(variant.endsWith('320')?'320':'1280'))callbacks.push([name,fn])};
 const getBrowser=()=>({newPage:options=>browser.newPage(options),newContext:async options=>{
  const ctx=await browser.newContext(options);
  await ctx.exposeBinding('reviewSignal',(_source,msg)=>signals.push(msg));
  await ctx.addInitScript(({kind,variant})=>{
   let fired=false;
   const time=()=>Math.round(performance.now());
   if(kind==='reading'&&variant==='startup-pending'){
    const wallReady=new MutationObserver(()=>{
     if(!document.documentElement?.style.getPropertyValue('--wall').includes('night.webp'))return;
     wallReady.disconnect();const t=time();requestAnimationFrame(()=>{
      window.reviewSignal({kind:'auxiliary-startup',t});const a=new Image();a.crossOrigin='anonymous';a.onload=()=>window.reviewSignal({kind:'auxiliary-complete',t:time()});a.src='/wallpapers/night.webp';
     });
    });wallReady.observe(document,{subtree:true,attributes:true,attributeFilter:['style']});
   }
   // A deliberate same-path GET caused by opening chapters is not startup.
   if(kind==='reading'&&variant==='chapter')document.addEventListener('click',e=>{
    if(!fired&&e.target.closest('.chapter-nav summary')){fired=true;fetch('/wallpapers/night.webp',{cache:'no-store'}).catch(()=>{})}
   },true);
   const getWall=()=>performance.getEntriesByType('resource').filter(e=>e.name.includes('/wallpapers/')).map(e=>[e.name.split('/').pop(),e.initiatorType,+e.startTime.toFixed(1),+e.responseEnd.toFixed(1)]);
   if(kind==='reading'){
    document.addEventListener('zx-reader-appearance',()=>{
     window.reviewSignal({kind:'toggle',time:time(),quiet:document.documentElement.hasAttribute('data-quiet-reader'),wall:getWall()});
     if(fired)return;
     if(variant==='same-image'){fired=true;const a=new Image();a.crossOrigin='anonymous';a.src='/wallpapers/night.webp';}
     if(variant==='samepath'||variant==='restore'){if(variant==='restore'&&document.documentElement.hasAttribute('data-quiet-reader'))return;fired=true;fetch('/wallpapers/night.webp',{cache:'no-store'}).catch(()=>{})}
    });
   }
   if(kind==='note')document.addEventListener('beforeprint',fire,true);
   if(kind==='note')window.addEventListener('beforeprint',fire,true);
   function fire(){
    if(fired)return;fired=true;
    if(variant==='socket')new WebSocket(location.origin.replace('http:','ws:')+'/review-marker');
    else if(variant==='edge-all')for(const h of ['edge://downloads-hub','edge://resources','edge://fileicon','review-check://unknown'])new Image().src=h+'/review-marker';
    else if(variant==='edge-img')new Image().src='edge://fileicon/reviewer-test';
    else if(variant==='local-query')fetch('/wallpapers/night.webp?review-marker').catch(()=>{});
    else if(variant==='post')fetch('/wallpapers/night.webp',{method:'POST',body:'review-fixture'}).catch(()=>{});
    else if(variant==='external')fetch('https://review.invalid/fault-marker').catch(()=>{});
    else if(variant==='other-port')fetch('http://127.0.0.1:54321/fault-marker').catch(()=>{});
    else if(variant==='other-sitepath')fetch('/review-marker').catch(()=>{});
   }
  },{kind,variant});
  ctx.on('page',p=>{page=p;p.on('websocket',w=>signals.push({kind:'websocket',url:w.url().replace(origin.replace('http:','ws:'),'$WS_SITE')}))});ctx.on('request',r=>{const u=r.url().replace(origin,'$SITE');
   if(kind==='reading'?!u.includes('wallpapers/'):!u.includes('marker')&&!u.startsWith('edge:')&&r.method()==='GET')return;
   let source;try{source=r.frame().url().replace(origin,'$SITE').split('#')[0]}catch{source='unattributed'}events.push([r.method(),u,r.resourceType(),source])});
  return ctx;
 }});
 const isolated=async t=>{const context=await getBrowser().newContext();t.after(()=>context.close());await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());const p=await context.newPage();await p.goto(origin);return {context,page:p}};
 const t={diagnostic:x=>notes.push(x),after:f=>end.push(f)};
 if(kind==='note')require(path.join(tests,'note-links.browser-cases.cjs'))({test:register,assert,isolated,getBrowser,getOrigin:()=>origin,go:(p,h)=>p.goto(origin+'/'+h),note,read:p=>readRaw(p,'zx-drafts')});
 else require(path.join(tests,'reading-appearance.browser-cases.cjs'))({test:register,assert,getBrowser,getOrigin:()=>origin,note});
 assert.equal(callbacks.length,1);let err=null;
 try{await callbacks[0][1](t)}catch(e){err={type:e.name,msg:e.message,where:e.stack?.split('\n').find(s=>s.includes('browser-cases.cjs:'))?.trim().replace(root,'$ROOT')}}
 // For diagnostic only, not used as an acceptance signal.
 for(const f of end.reverse()){try{await f()}catch(e){if(!err)err={type:e.name,msg:e.message}}}
 out.results.push({key,passed:!err,err,events,signals,notes,localSocketUpgrades:upgrades.slice(startUpgrade)});console.error(key,err?'failed':'passed',err?.msg?.slice(0,140)||'');
 }
 await browser.close();await new Promise(r=>server.close(r));console.log(JSON.stringify(out,null,2));
})().catch(e=>{console.error(e);process.exitCode=1});
