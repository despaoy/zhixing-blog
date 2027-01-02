'use strict';
// Development-only: Playwright 1.62.1; run against an unmodified copy of dist + tests.
// Independent PNG decoder/encoder is Playwright's already-installed dev dependency.
const fs=require('node:fs'), http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const {PNG}=require(path.join(path.dirname(require.resolve('playwright-core/package.json')),'lib/utilsBundle.js'));
const [arg,mode,count='1']=process.argv.slice(2),root=path.resolve(arg),tests=path.join(root,'tests'),dist=path.join(root,'dist');
const note=(id,title=id)=>({id,title,body:'资料',date:'2026-12-18',category:'生活日常',summary:'合成记录',tags:['生活'],local:true});
const html={'html':'text/html; charset=utf-8','js':'text/javascript','css':'text/css','webp':'image/webp'};
const safe=s=>s.replace(/http:\/\/127\.0\.0\.1:\d+/g,'$SITE').replaceAll(root,'$ROOT');
(async()=>{
 let swap=false,run,browser;
 const server=http.createServer((q,s)=>{let u=new URL(q.url,'http://localhost').pathname;
  if(swap&&u==='/wallpapers/night.webp')u='/wallpapers/manga.webp';
  const file=path.resolve(dist,'.'+(u==='/'?'/index.html':u));
  if(!file.startsWith(dist+path.sep)||!fs.statSync(file,{throwIfNoEntry:false})?.isFile())return s.writeHead(404).end();
  s.setHeader('Content-Type',html[path.extname(file).slice(1)]||'application/octet-stream');fs.createReadStream(file).pipe(s);
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const kept=[],started=performance.now();
 try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--disable-background-networking']});
 function start(){return Math.round(performance.now()-started)}
 function cmp(a,b){
  const o={changedPixels:0,channelUnits:0,maxChannelDelta:0,alphaChanged:0},coords=[];
  assert.equal(a.width,b.width);assert.equal(a.height,b.height);
  for(let k=0;k<a.data.length;k+=4){let hit=false;for(let c=0;c<4;c++){
   const d=Math.abs(a.data[k+c]-b.data[k+c]);if(d)hit=true;o.channelUnits+=d;o.maxChannelDelta=Math.max(o.maxChannelDelta,d);if(c===3&&d)o.alphaChanged++;}
   if(hit){o.changedPixels++;if(coords.length<2)coords.push([k/4%a.width,Math.floor(k/4/a.width)]);}
  }
  return {...o,firstDifferences:coords};
 }
 function instrumentScreenshot(page,which){
  const real=page.screenshot.bind(page);
  page.screenshot=async opts=>{const bytes=await real(opts);if(!['paint','overlay'].includes(mode)||opts?.clip?.width!==4||opts.clip.height!==128)return bytes;
   const raw=PNG.sync.read(bytes),w=raw.width,at=4*(79*w+3),a=raw.data;
   if(which==='reference'){run.realRef=raw;run.rgbReference=Array.from(a.subarray(at,at+4));}
   else if(!run.realSite){run.realSite=raw;run.rgbActual=Array.from(a.subarray(at,at+4));if(run.realRef)run.realDiff=cmp(run.realRef,raw);}
   if(mode==='overlay'){
    if(which==='reference')return bytes;
    if(!run.N){const coords=run.caseName==='overlay-one'?[[3,79]]:[[3,79],[2,78]];
     const modifications=coords.map(([x,y])=>{const k=4*(y*w+x);return {x:x+opts.clip.x,y:y+opts.clip.y,r:a[k]<255?a[k]+1:a[k]-1,g:a[k+1],b:a[k+2]};});
     await page.evaluate(rows=>{for(const {x,y,r,g,b} of rows){const marker=document.createElement('i');marker.style.cssText='all:initial;position:absolute!important;z-index:2147483647!important;pointer-events:none;width:1px!important;height:1px!important;display:block!important;left:'+x+'px!important;top:'+y+'px!important;background:rgb('+r+','+g+','+b+')!important';document.documentElement.append(marker);}},modifications);
    }
    run.N++;const after=await real(opts),rendered=PNG.sync.read(after);if(!run.modelDiff)run.modelDiff=cmp(run.realRef,rendered);return after;
   }
   if(run.caseName==='unchanged'||run.caseName==='wrong-bytes'){if(which==='site')run.N++;return bytes;}
   const copy=PNG.sync.read(bytes),rgba=copy.data;
   // The owner supplied exactly these native pixel values at narrow width. This is a
   // declared perturbation of captured Linux bytes, not a claimed native screenshot.
   if(run.caseName!=='encoding')rgba.set([32,34,63,255],at);
   if(which==='site'){
    if(run.caseName==='one')rgba[at]++;
    if(run.caseName==='many')for(let i=0;i<32;i++)rgba[i*4]=rgba[i*4]<255?rgba[i*4]+1:rgba[i*4]-1;
    if(run.caseName==='two'){rgba[at]++;rgba[0]=rgba[0]<255?rgba[0]+1:rgba[0]-1;}
    if(run.caseName==='large')rgba[at]+=3;
    if(run.caseName==='alpha')rgba[at+3]--;
    run.N++;if(run.modelRef&&!run.modelDiff)run.modelDiff=cmp(run.modelRef,copy);
   }else{run.modelRef=copy;}
   return PNG.sync.write(copy,{filterType:which==='site'?0:4,deflateLevel:which==='site'?1:9});
  };
  return page;
 }
 function setup(out){
  for(const n of ['reading-type.browser-cases.cjs','reading-appearance.browser-cases.cjs','painted-wall.cjs'])delete require.cache[path.join(tests,n)];
  const probe=path.join(tests,'draft-idb-probe.cjs');delete require.cache[probe];const originalProbe=require(probe);
  if(out.caseName==='after-ready-before-controls'){
   const saved=originalProbe.readRaw;let once=false;
   originalProbe.readRaw=async(p,...a)=>{if(!once){once=true;await p.evaluate(async()=>{await (await fetch('/wallpapers/sakura.webp',{cache:'no-store'})).arrayBuffer();});}return saved(p,...a);};
  }
  const method=path.join(tests,'reading-type.browser-cases.cjs'),type=require(method);let api;
  require.cache[method].exports=args=>{api=args;return type(args)};
  const names=new Map();
  const getBrowser=()=>({
   newPage:async opts=>instrumentScreenshot(await browser.newPage(opts),'reference'),
   newContext:async opts=>{
    const ctx=await browser.newContext(opts);await ctx.exposeBinding('reviewInput',(_,payload)=>run.events.push({ms:start(),...payload}));
    const newPage=ctx.newPage.bind(ctx);ctx.newPage=async()=>{const p=instrumentScreenshot(await newPage(),'site');run.page=p;
      const cdp=await ctx.newCDPSession(p);await cdp.send('Network.enable');cdp.on('Network.requestWillBeSent',e=>{
       const u=new URL(e.request.url);if(u.origin!==origin||!u.pathname.startsWith('/wallpapers/'))return;
       const f=e.initiator?.stack?.callFrames?.[0];run.cdp.push({ms:start(),path:u.pathname,type:e.type,initiator:e.initiator.type,
        top:f?path.basename(new URL(f.url||origin).pathname):null,line:f?f.lineNumber+1:null});
      });return p;};
    ctx.on('request',r=>{
     const u=new URL(r.url());if(u.origin!==origin)return;
     run.requests.push({ms:start(),method:r.method(),resource:r.resourceType(),path:u.pathname,fromSite:r.frame()?.url().startsWith(origin)||false});
    });
    await ctx.addInitScript(key=>{
     let done=false;const emit=(action,el)=>window.reviewInput({action,control:el?.tagName||null});
     if(key.startsWith('night-image-'))document.addEventListener('zx-reader-appearance',()=>{
      if(done||key==='night-image-restore'&&document.documentElement.hasAttribute('data-quiet-reader'))return;
      done=true;emit('fault-image-on-appearance',document.documentElement);const img=new Image();img.crossOrigin='anonymous';window.reviewImg=img;img.src='/wallpapers/night.webp';
     });
     for(const n of ['click','change','keydown'])document.addEventListener(n,e=>{
      if(!e.target.closest?.('.chapter-nav,.reader-appearance,.code-copy,.reader-toggle,.chapter-share'))return;
      emit(n,e.target);
      const typeControl=e.target.closest('.reader-type-toggle,button[aria-controls="readerTypePanel"]');
      if(!done&&typeControl&&n==='click'&&['action-fetch','action-image'].includes(key)){
       done=true;const url='/wallpapers/sakura.webp';
       if(key==='action-image'){const img=new Image;img.crossOrigin='anonymous';window.reviewImg=img;img.src=url;}
       else void fetch(url,{cache:'no-store'});
      }
     },true);
    },out.caseName);return ctx;
   },
  });
  require(path.join(tests,'reading-appearance.browser-cases.cjs'))({getBrowser,getOrigin:()=>origin,note,test:(name,fn)=>names.set(name,fn),assert});
  return {api,names,getBrowser};
 }
 const pixelKeys=['unchanged','encoding','one','two','many','large','alpha','wrong-bytes'];
 const cases=mode==='overlay'?([320,1280].flatMap(w=>['overlay-one','overlay-two'].map(k=>[w,k]))):mode==='paint'?([320,1280].flatMap(w=>pixelKeys.map(k=>[w,k]))):
   mode==='type'?([...Array(+count)].map(()=>[320,'clean']).concat([[320,'action-image'],[320,'action-fetch']])):
   mode==='snapshot'?[[320,'after-ready-before-controls']]:mode==='image-controls'?[[1280,'night-image-pending'],[1280,'night-image-settled'],[1280,'night-image-restore']]:
   [[320,'late saved night'],[320,'decoded image is not'],[1280,'GET with restore pending'],[1280,'GET with restore settled']];
 for(const [width,caseName] of cases){
  run={width,caseName,N:0,events:[],requests:[],cdp:[]};swap=caseName==='wrong-bytes';
  const {api,names,getBrowser}=setup(run),cleanup=[],diagnostics=[],t={after(fn){cleanup.push(fn)},diagnostic(s){diagnostics.push(safe(s))}};
  let result,err;
  try{
   if(mode==='paint'||mode==='overlay'){
    const sess=await api.session(t,width,true,undefined,{deferReady:true});
    let mismatch=0;try{
     await require(path.join(tests,'painted-wall.cjs')).paintedWall(sess.p,getBrowser(),origin,'night',()=>{mismatch++;
      // On deterministic fixed faults, stop after an independently observed real mismatching frame.
      // Keep the complete bounded check for wrong bytes, and a fresh real screenshot per try.
      if(caseName!=='wrong-bytes'&&mismatch===2)throw Error('two independently sampled comparison failures');});
     result='accepted';
    }catch(e){result='rejected';err=safe(e.message)}
    run.mismatch=mismatch;
   }else{
    const which=(mode==='type'||mode==='snapshot')?'reading type: character, TOC return, overflow and controls at 320 light':mode==='image-controls'?(caseName==='night-image-pending'?'GET with restore pending':'reading appearance: same visible paragraph, clipboard, keyboard and list at 1280 dark'):caseName;
    const hits=[...names].filter(([key])=>key.includes(which));assert.equal(hits.length,1,which);await hits[0][1](t);result='pass';
   }
  }catch(e){err=safe(e.message);result='fail';}
  for(const f of cleanup.reverse()){try{await f()}catch(e){result='cleanup-fail';err=safe(e.message)}}
  const first=run.events[0]?.ms;
  const row={width,caseName,result,err,...(['paint','overlay'].includes(mode)?{samples:run.N,mismatches:run.mismatch,realRef:run.rgbReference,realSite:run.rgbActual,realDiff:run.realDiff,modelDiff:run.modelDiff}:{
   httpStarts:run.requests.length,firstReaderInputMs:first,wallRequests:run.requests.filter(r=>r.path.startsWith('/wallpapers/')),startsAtOrAfterReaderInput:run.requests.filter(r=>first!=null&&r.ms>=first),
   cdp:run.cdp,diagnostics
  })};
  kept.push(row);console.error(width,caseName,result,err?.split('\n')[0]||'');
 }
 console.log(JSON.stringify({browser:browser.version(),platform:process.platform,node:process.version,mode,results:kept},null,2));
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1});
