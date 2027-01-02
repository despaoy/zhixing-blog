'use strict';
// All notes and wallpaper choices are synthetic in a fresh profile. The shipped
// router, renderer, shelf, wallpaper manager, fonts and assets are not mocked.
const fs=require('node:fs/promises'),path=require('node:path');
const {PNG}=require('playwright-core/lib/utilsBundle');
const {assets,staticGet,join,fixturePath,quiet:assertQuiet}=require('./static-traffic.cjs');
const {installSplit,verifySplitBytes,splitDelivered,completedEvidence}=require('./reader-split.cjs');
const {readerTrace}=require('./reader-request-trace.cjs');
const {makeReference,paintedWall,paintedBytes}=require('./painted-wall.cjs');
const {readRaw}=require('./draft-idb-probe.cjs');
module.exports=({test,assert,getBrowser,getOrigin,note})=>{
 const id='paper-demo',title='采样笔记：用一段曲线核对读数',anchor='逐点比较前，先对齐采样时刻。观察同一条曲线，可以把采样误差和读数变化区分开来。';
 const prose='记录每个采样时刻和相邻的读数，再对照原始曲线，而不是只保留最后一个均值。';
 const code='samples = [2, 4, 6, 8]\nmean = sum(samples) / len(samples)\nprint(mean)  # 5.0\n';
 const make=(name,n)=>'## '+name+'\n\n'+Array.from({length:n},(_,i)=>'观察 '+(i+1)+'：'+prose).join('\n\n');
 const text=[make('记录与假设',10),make('先固定采样条件',10),'## 对照同一组读数\n\n'+anchor+'\n\n$$\n\\bar{x} = \\frac{1}{n}\\sum_{i=1}^{n} x_i\n$$\n\n~~~python\n'+code+'~~~\n\n核对均值后，再返回单个观测值，备注偏差从哪一次测量开始。',make('重复测量',10),make('复核记录',8)].join('\n\n');
 const paint=p=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
 const references=new Map();
 async function session(t,width,dark=false,source=text,{beforeNavigation,deferReady=false,traceRequests=false,finalQuiet=false,onTrace,site=getOrigin(),deviceScaleFactor=1,splitPhase=null}={}){
  const origin=site,wall=dark?'night':'sakura',priv=JSON.stringify([note('not-public','合成的未公开样本')]);
  const viewport={width,height:760},motion=dark?'reduce':'no-preference';
  const pub={...note(id,title),body:source};delete pub.local;
  const insert=js=>js.replace('const categories=',()=>'initial.unshift('+JSON.stringify(pub)+');\nconst categories=');
  const openReader=async (p,at=origin)=>{
   await p.goto(at+'/#articles',{waitUntil:'commit'});await p.locator('#search').fill(title);
   await p.locator('#posts .post').click();await p.locator('.reader-toggle').waitFor();
  };
  const readerStorage=at=>({cookies:[],origins:[{origin:at,localStorage:[
   {name:'zx-theme',value:dark?'dark':'light'},{name:'zx-wall-state',value:JSON.stringify({id:wall,auto:false,interval:10,excluded:['summer']})},
   {name:'zx-drafts',value:priv},{name:'zx-article-drafts-v1',value:'[]'}
  ]}]});
  const expected=async bytes=>{
   const key=JSON.stringify([origin,width,dark,source,bytes,deviceScaleFactor,splitPhase]);
   if(!references.has(key)){
    const build=makeReference({browser:getBrowser(),origin,viewport,deviceScaleFactor,motion,scheme:dark?'dark':'light',
     openReader,wall,splitPhase,readerStorage,articleScript:insert(await fs.readFile(path.join(__dirname,'../dist/app.js'),'utf8'))},bytes);
    references.set(key,build);
    // Surface this failure to its caller; a different test must build its own
    // new reference rather than inheriting a stale, already-rejected promise.
    build.catch(()=>{if(references.get(key)===build)references.delete(key)});
   }
   return references.get(key);
  };
  // Prepare reference before starting the observed context, not as an extra
  // settling delay after the site's paint or between ready and first control.
  const reference=await expected(wall);
  const ctx=await getBrowser().newContext({viewport,deviceScaleFactor,reducedMotion:motion,storageState:readerStorage(origin)});
  const journal=[],unexpected=[],errors=[],allowed=assets(wall);
  let trace=null,cursor=null,paintEvidence,finalFrom=null,expectedInjection=null;
  const guardThroughClose=from=>{assert.equal(finalFrom,null);assert.ok(Number.isInteger(from)&&from>=0);finalFrom=from};
  const acceptInjectedControl=r=>{assert.ok(finalFrom!==null&&!expectedInjection);expectedInjection=r};
  const endOK=()=>finalFrom===null||(expectedInjection?
   journal.length===finalFrom+1&&journal[finalFrom]===expectedInjection:journal.length===finalFrom);
  const checkEnd=()=>assert.ok(endOK(),'unplanned request after original cursor: '+JSON.stringify(finalFrom===null?[]:
   journal.slice(finalFrom).map(r=>[r.method(),r.resourceType(),pathOnly(r.url()),r===expectedInjection?'injected':'unplanned'])));
  t.after(async()=>{try{
   if(reference.repeat&&splitPhase)t.diagnostic('independent reference repeat (diagnostic only) '+JSON.stringify({primary:reference.trace,repeat:reference.repeat}));
   if((unexpected.length||errors.length||!endOK())&&trace)t.diagnostic('reader teardown request trace '+JSON.stringify(await trace.report(finalFrom??cursor)));
   assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);assert.ok(!reference.repeat?.error,reference.repeat?.error);
   if(reference.repeat)assert.ok(reference.repeat.match.ok,'independent reference was not repeatable: '+JSON.stringify(reference.repeat.match));
  }finally{await ctx.close();checkEnd()}});
  const pathOnly=url=>fixturePath(url,origin,allowed);
  ctx.on('request',r=>journal.push(r));
  await ctx.route('**/*',async r=>{
   const u=new URL(r.request().url());
   if(!staticGet(r.request(),origin,allowed)){unexpected.push(r.request().method()+' '+pathOnly(r.request().url()));return r.abort()}
   if(u.pathname!=='/app.js')return r.continue();
   const response=await r.fetch();await r.fulfill({response,body:insert(await response.text())});
  });
  await ctx.addInitScript(()=>{
   window.appearWrites=[];window.clipWrites=[];
   for(const [obj,method,record] of [[Storage.prototype,'setItem',()=>true],[Storage.prototype,'removeItem',()=>true],[Storage.prototype,'clear',()=>true],[IDBDatabase.prototype,'transaction',args=>['readwrite','versionchange'].includes(args[1])]]){
    const orig=obj[method];obj[method]=function(...args){if(record(args))appearWrites.push(method);return orig.apply(this,args)};
   }
   Object.defineProperty(navigator,'clipboard',{value:{writeText:s=>{clipWrites.push(s);return Promise.resolve()}}});
  });
  const p=await ctx.newPage();p.on('pageerror',()=>errors.push('reader page error'));
  trace=traceRequests?await readerTrace(ctx,p,origin,allowed,journal):null;
  if(trace&&splitPhase){
   const finished=[];
   ctx.on('requestfinished',r=>{if(r.url()===origin+'/wallpapers/'+wall+'.webp')finished.push(r)});
   trace.splitImages=()=>completedEvidence(finished,origin,wall);
  }
  onTrace?.(trace);trace?.mark('fixture setup and navigation');
  await beforeNavigation?.(ctx,origin);
  // The article is usable while wall.js or the actual restore is pending.
  await openReader(p);
  const wallURL=origin+'/wallpapers/'+wall+'.webp';
  const verifyPaint=onMismatch=>paintedWall(p,origin,wall,reference,onMismatch,trace?.mark);
  const verifyBytes=async bytes=>paintedBytes(p,await expected(bytes));
  const ready=async()=>{
   assert.equal(cursor,null,'startup cursor may be established only once');
   await p.waitForLoadState('load');
   if(splitPhase)await splitDelivered(p,journal,origin,wall);
   paintEvidence=await verifyPaint();
   await join(journal,pathOnly);
   for(const r of journal){
    assert.ok(staticGet(r,origin,allowed),'unexpected startup request: '+pathOnly(r.url()));
    assert.equal(r.resourceType(),allowed.get(new URL(r.url()).pathname),'unexpected startup request type');
   }
   cursor=journal.length;if(finalQuiet)guardThroughClose(cursor);
   if(splitPhase){
    // Freeze the original quiet cursor BEFORE the stronger byte check. A late
    // request during the check is still a violation, never startup traffic.
    await verifySplitBytes(journal.slice(0,cursor),origin,wall);
    assertQuiet(journal,cursor,pathOnly);
   }
   return cursor;
  };
  const start=deferReady?null:await ready();
  return {p,ctx,origin,journal,wallURL,ready,start,trace,verifyPaint,verifyBytes,guardThroughClose,acceptInjectedControl,paintEvidence:()=>paintEvidence};
 }
 const state=p=>p.evaluate(()=>[location.href,history.length,history.state,JSON.stringify({...localStorage}),document.documentElement.style.getPropertyValue('--wall'),appearWrites.length]);
 async function stores(p){return Promise.all(['zx-drafts','zx-article-drafts-v1'].map(k=>readRaw(p,k)))}
 const screenshotDir=process.env.READING_APPEARANCE_SCREENSHOTS;
 async function shot(p,name){if(screenshotDir){await fs.mkdir(screenshotDir,{recursive:true});await p.screenshot({path:path.join(screenshotDir,name+'.png')})}}
 for(const width of [320,1280])for(const dark of [false,true])test('reading appearance: same visible paragraph, clipboard, keyboard and list at '+width+' '+(dark?'dark':'light'),async t=>{
  const {p,origin,journal,start,trace}=await session(t,width,dark,text,{traceRequests:true,finalQuiet:true}),theme=dark?'dark':'light',bar=p.locator('.chapter-nav'),toggle=p.locator('.reader-toggle'),summary=bar.locator('summary'),para=p.getByText(anchor,{exact:true});
  trace.mark('before chapter jump');const records=await stores(p),snapshot=await state(p);
  await summary.focus();await p.keyboard.press('Tab');assert.equal(await toggle.evaluate(e=>e===document.activeElement),true);
  await summary.press('Enter');await bar.getByRole('button',{name:/^第 3 节/}).press('Enter');
  const xy=()=>para.evaluate(e=>{
   const r=e.getBoundingClientRect(),b=document.querySelector('.reader-toggle').getBoundingClientRect(),bar=document.querySelector('.chapter-nav').getBoundingClientRect(),h=document.elementFromPoint(r.x+r.width/2,r.y+Math.min(12,r.height/2));
   return {y:scrollY,x:r.x,top:r.top,width:r.width,height:r.height,bar:bar.bottom,present:e===h||e.contains(h),fits:r.top>=bar.bottom&&r.bottom<innerHeight&&b.top>=0&&b.right<=innerWidth&&document.documentElement.scrollWidth===innerWidth};
  });
  await toggle.focus();await paint(p);const before=await xy();assert.ok(before.present&&before.fits,JSON.stringify(before));
  const base=await p.locator('body').evaluate(e=>getComputedStyle(e).backgroundImage);
  const canvasPalette=()=>p.evaluate(()=>[document.documentElement,document.body].map(e=>{
   const s=getComputedStyle(e);return ['--quiet-desk','--quiet-page','--quiet-ink','--quiet-line'].map(k=>s.getPropertyValue(k));
  }));
  const beforePalette=await canvasPalette();
  await shot(p,theme+'-'+width+'-standard');trace.mark('enter quiet appearance');await p.keyboard.press('Enter');await paint(p);
  assertQuiet(journal,start);assert.deepEqual(await canvasPalette(),beforePalette,'entering quiet must not change inherited custom properties on the wallpaper owner');assert.equal(await toggle.innerText(),'恢复外观');assert.ok(await toggle.evaluate(e=>e===document.activeElement));
  const quiet=await xy();assert.deepEqual(quiet,before);await shot(p,theme+'-'+width+'-quiet');
  const styles=await p.evaluate(()=>[getComputedStyle(document.body).backgroundImage,getComputedStyle(document.querySelector('.reading-head')).animationName,getComputedStyle(document.querySelector('.reading-sheet')).backgroundImage]);
  assert.equal(styles[0],base,'quiet mode must not replace the wallpaper image');assert.equal(styles[1],'none');assert.equal(styles[2],'none');
  // At the actual scrolled chapter, verify the opaque desk at all four
  // viewport corners, not just a computed pseudo-element color. Stay inside
  // clientWidth in case a system scrollbar reserves space on the right.
  const cw=await p.evaluate(()=>document.documentElement.clientWidth),desk=dark?[25,27,30,255]:[233,231,225,255];
  const deskPixels=async()=>{
   const png=PNG.sync.read(await p.screenshot({scale:'css'}));let matches=0,total=0;
   for(const x0 of [1,cw-5])for(const y0 of [8,png.height-136]){
    for(let y=y0;y<y0+128;y++)for(let x=x0;x<x0+4;x++){
     const at=(y*png.width+x)*4;++total;if(desk.every((v,i)=>png.data[at+i]===v))matches++;
    }
   }return {matches,total};
  };
  assert.deepEqual(await deskPixels(),{matches:2048,total:2048});
  trace.mark('restore appearance');await p.keyboard.press('Space');await paint(p);const restored=await xy();assert.deepEqual(restored,before);
  assert.equal(await toggle.innerText(),'专注阅读');assert.equal(await p.locator('body').evaluate(e=>getComputedStyle(e).backgroundImage),base);
  assert.ok((await deskPixels()).matches<1024,'restoring appearance must visibly uncover the wallpaper again');
  if(dark)assert.equal(await p.locator('.reading-head').evaluate(e=>getComputedStyle(e).animationName),'none');
  assert.deepEqual(await state(p),snapshot);assert.deepEqual(await stores(p),records);assertQuiet(journal,start);
  await p.keyboard.press('Enter');await p.locator('.code-copy').press('Space');await p.getByRole('status').filter({hasText:'已复制代码'}).waitFor();
  await summary.press('Enter');await bar.locator('.chapter-copy').nth(2).press('Enter');
  const url=await bar.locator('.chapter-share input').inputValue();assert.ok(url.startsWith(origin+'/#post/'+id+'/s1-'));
  assert.deepEqual(await p.evaluate(()=>clipWrites),[code,url]);
  await p.keyboard.press('Escape');await summary.press('Enter');await bar.getByRole('button',{name:/^第 4 节/}).press('Enter');
  assert.equal(await p.evaluate(()=>document.activeElement.textContent),'重复测量');
  await bar.locator('.chapter-back').press('Enter');assert.ok(await p.locator('html[data-quiet-reader]').count());
  await p.locator('.reading-end a.back').press('Enter');await p.locator('#search').waitFor();assert.equal(await p.locator('html[data-quiet-reader],.reader-toggle').count(),0);
  assert.equal(await p.locator('#search').inputValue(),title);assert.deepEqual(await stores(p),records);assertQuiet(journal,start);
  t.diagnostic(JSON.stringify({width,theme,before,quiet,restored,newRequests:0,storageWrites:0}));
 });
 // Hold the actual saved-wall restore until the user could already operate the
 // reader. No control was activated when the real GET finally STARTS.
 test('reading appearance traffic: late saved night restore starts after the visible reader, before either toggle',async t=>{
  const gate=Promise.withResolvers();
  try{
   const {p,journal,ready,wallURL}=await session(t,320,true,text,{deferReady:true,beforeNavigation:(ctx,origin)=>
    ctx.route(origin+'/wall.js',async route=>{await gate.promise;await route.fallback()})});
   const n=journal.length;
   assert.ok(!journal.some(r=>r.url()===wallURL));assert.equal(await p.locator('.reader-toggle').innerText(),'专注阅读');
   const started=p.waitForRequest(wallURL);gate.resolve();const restore=await started;
   assert.equal(restore.method(),'GET');assert.equal(restore.resourceType(),'image');assert.equal(restore.postDataBuffer(),null);
   const stable=await ready();assert.ok(journal.slice(n,stable).includes(restore));
   await p.locator('.reader-toggle').press('Enter');await paint(p);assertQuiet(journal,stable);
   await p.keyboard.press('Space');await paint(p);assertQuiet(journal,stable);
  }finally{gate.resolve()}
 });
 // This control deliberately makes the detached verifier use CORS, while
 // leaving the body's real no-CORS CSS fetch and both original image bytes
 // intact. Browsers may share one fetch in the normal configuration instead.
 for(const inject of [false,true])test('reading appearance traffic: decoded image '+(inject?
  'reports and rejects an independent late same-path image returning 503':'is not a painted CSS background'),async t=>{
  const gate=Promise.withResolvers(),cssSeen=Promise.withResolvers();let trace,from=null;
  try{
   const {p,ctx,ready,journal,wallURL,verifyPaint,paintEvidence,acceptInjectedControl}=await session(t,320,true,text,{deferReady:true,traceRequests:true,finalQuiet:true,splitPhase:'css-held',onTrace:x=>{trace=x},beforeNavigation:async(ctx,origin)=>{
    await installSplit(ctx,'night');
    await ctx.route(origin+'/wallpapers/night.webp',async route=>{
     if(await route.request().headerValue('referer')===origin+'/manga.css'){cssSeen.resolve(route.request());await gate.promise}
     await route.fallback();
    });
   }});
   trace.mark('await detached decode with CSS held');
   await p.waitForFunction(url=>document.documentElement.style.getPropertyValue('--wall').includes('night.webp') &&
    performance.getEntriesByName(url).some(e=>e.initiatorType==='img'&&e.decodedBodySize>0),wallURL);
   // The existing gate retains the exact request, even when it arrived
   // before detached decode was observed. Do not spend the CSS-specific
   // 10s budget on unrelated navigation/decoder work (bounded separately).
   trace.mark('await actual stylesheet image request after detached decode');
   let timer;
   const cssRequest=await Promise.race([cssSeen.promise,new Promise((_,reject)=>{
    timer=setTimeout(()=>reject(Error('missing stylesheet image request 10s after detached decode')),10000);
   })]).finally(()=>clearTimeout(timer));
   assert.equal(cssRequest.resourceType(),'image');assert.ok(journal.includes(cssRequest));
   trace.mark('withheld CSS: reject unpainted image');
   await paint(p);
   // Finish this negative capture with CSS still held. An outstanding loop of
   // screenshots used to continue across release, sampling a partial stream
   // while the independent reference did not capture until delivery ended.
   const withheld=Error('withheld CSS did not paint the expected image');
   await assert.rejects(verifyPaint(result=>{assert.equal(result.ok,false);throw withheld}),e=>e===withheld);
   trace.mark('release CSS and verify painted ready');gate.resolve();from=await ready();
   trace.mark('verified ready, before first toggle');
   if(inject){
    // New image in a distinct credentials mode, no cache-buster or new URL.
    // Deliberately unrelated to either control. A failing response is still
    // one context request start; it cannot be reclassified as restore work.
    await ctx.route(wallURL,route=>route.fulfill({status:503,contentType:'text/plain',body:'synthetic response'}));
    const [res,event]=await Promise.all([p.waitForResponse(r=>r.url()===wallURL&&r.status()===503),p.evaluate(url=>new Promise(done=>{
     const img=document.createElement('img');img.crossOrigin='use-credentials';
     img.onload=()=>done('load');img.onerror=()=>done('error');img.src=url;
    }),wallURL)]);
    acceptInjectedControl(res.request());assert.equal(event,'error');assert.equal(res.request().resourceType(),'image');
    await p.waitForFunction(url=>performance.getEntriesByName(url,'resource').some(e=>e.responseStatus===503),wallURL);
    const result=await trace.report(from),path='/wallpapers/night.webp';
    assert.deepEqual(result.extra,[{method:'GET',type:'image',path,observed:'verified ready, before first toggle',owner:'reader page'}]);
    assert.ok(result.requests.some(r=>r.path===path&&r.type==='image'&&r.status===503));
    assert.ok(result.resources.some(r=>r.url===path&&r.initiatorType==='img'&&r.phase===result.phase));
    assert.ok(result.starts.some(r=>r.url===path&&r.phase===result.phase));
    assert.throws(()=>assertQuiet(journal,from,trace.pathOnly),e=>{assert.deepEqual(e.actual,[['GET','image',path]]);return true});
    t.diagnostic('control request trace '+JSON.stringify(result));return;
   }
   assertQuiet(journal,from,trace.pathOnly);
   trace.mark('enter quiet appearance');
   await p.locator('.reader-toggle').press('Enter');await paint(p);assertQuiet(journal,from,trace.pathOnly);
   trace.mark('restore appearance');
   await p.keyboard.press('Space');await paint(p);assertQuiet(journal,from,trace.pathOnly);
   if(process.env.READING_TYPE_TRACE){
    t.diagnostic('decoded image request trace '+JSON.stringify(await trace.report(from)));
    t.diagnostic('decoded image paint evidence '+JSON.stringify({paint:paintEvidence(),images:await trace.splitImages()}));
   }
  }catch(e){
   if(trace){
    t.diagnostic('decoded image failure request trace '+JSON.stringify(await trace.report(from)));
    try{t.diagnostic('decoded image completed source evidence '+JSON.stringify(await trace.splitImages()))}catch{}
   }
   throw e;
  }finally{gate.resolve()}
 });
 // A real 200 with the correct Content-Length and WebP header is NOT a
 // completed CSS delivery. Keep the original stream open in a private
 // loopback fixture; the document-initiated image gets all of its bytes.
 test('reading appearance traffic: split 200 header and detached bytes cannot start positive CSS sampling',async t=>{
  const root=path.join(__dirname,'../dist'),target='/wallpapers/night.webp',bytes=await fs.readFile(path.join(root,target));
  const fallback=require('./reader-http.cjs').staticServer(root),gate=Promise.withResolvers(),seen=Promise.withResolvers();
  const server=require('node:http').createServer((req,res)=>{
   if(req.url!==target||req.headers.referer!==site+'/manga.css')return fallback.emit('request',req,res);
   res.writeHead(200,{'Content-Type':'image/webp','Content-Length':bytes.length});
   res.write(bytes.subarray(0,32));seen.resolve();gate.promise.then(()=>res.end(bytes.subarray(32)));
  });
  await new Promise((ok,bad)=>{server.once('error',bad);server.listen(0,'127.0.0.1',ok)});
  const site='http://127.0.0.1:'+server.address().port;
  try{
   const {p,journal,wallURL,ready,paintEvidence}=await session(t,320,true,text,{site,splitPhase:'css-held',deferReady:true,
    traceRequests:true,finalQuiet:true,beforeNavigation:ctx=>installSplit(ctx,'night')});
   let timer;await Promise.race([seen.promise,new Promise((_,bad)=>{
    timer=setTimeout(()=>bad(Error('missing real CSS GET at the partial-response server')),10000);
   })]).finally(()=>clearTimeout(timer));
   const css=journal.find(r=>r.url()===wallURL&&r.headers().referer===site+'/manga.css');
   assert.equal((await css.response()).status(),200);
   await p.waitForFunction(url=>performance.getEntriesByName(url,'resource').some(e=>e.initiatorType==='img'&&e.decodedBodySize>0),wallURL);
   let delivered=false;const wait=splitDelivered(p,journal,site,'night').then(()=>{delivered=true});
   // Force actual renderer frames with a partial CSS response outstanding.
   // A test that merely inspects response headers or detached Resource Timing
   // returns here before the remaining bytes have even been written.
   await paint(p);await paint(p);
   assert.equal(await p.evaluate(url=>performance.getEntriesByName(url,'resource').some(e=>e.initiatorType==='css'&&e.decodedBodySize>0),wallURL),false);
   assert.equal(delivered,false);
   gate.resolve();await wait;const cursor=await ready();
   assert.deepEqual(paintEvidence().match.ok,true);assertQuiet(journal,cursor);
   t.diagnostic('CSS bytes before release=32/'+bytes.length+'; detached completed; delivered=false; final strict paint passed');
  }finally{gate.resolve();await new Promise(ok=>{server.close(ok);server.closeAllConnections()})}
 });
 // Real wrong wallpaper, correctly decoded and painted by both consumers.
 // DOM, resource timing, and the restore status all name night; no timeout
 // or unpainted state is needed to reject the first actual gutter sample.
 test('reading appearance traffic: a painted but wrong shipped wallpaper cannot satisfy night',async t=>{
  const {p,verifyPaint,verifyBytes}=await session(t,1280,true,text,{deferReady:true,beforeNavigation:(ctx,origin)=>
   ctx.route(origin+'/wallpapers/night.webp',route=>route.fulfill({path:path.join(__dirname,'../dist/wallpapers/sakura.webp'),contentType:'image/webp'}))});
  await p.waitForFunction(()=>document.querySelector('#wallStatus')?.textContent==='当前壁纸：深夜小屋');
  await verifyBytes('sakura');
  const wrong=Error('observed nonmatching gutter');
  await assert.rejects(verifyPaint(sample=>{
   assert.equal(sample.ok,false);throw wrong;
  }),e=>e===wrong);
  // In the optional diagnosis run, drive the same known-wrong restore all
  // the way to its normal terminal failure. Inspect the diagnostic only
  // AFTER that failure; a matching tint or recomposition never passes it.
  if(process.env.READING_WALL_LAYERS==='1'){
   await assert.rejects(verifyPaint(),e=>{
    const prefix='saved wallpaper was not painted in the empty reader gutter: ';
    if(!e.message.startsWith(prefix))return false;
    const report=JSON.parse(e.message.slice(prefix.length));
    t.diagnostic('wrong-wallpaper layer control '+JSON.stringify(report));
    assert.equal(report.sample.ok,false);assert.ok(report.fullDifference.pixels>256);
    assert.ok(report.components?.wallOnly.pixels>256,'wrong shipped photo must differ without its tint');
    assert.equal(report.components.tintOnly.pixels,0,'normal gradient on opaque white cannot depend on the wrong photo');
    assert.equal(report.components.restoreDrift.reader.pixels,0);
    assert.equal(report.components.restoreDrift.reference.pixels,0);
    return true;
   });
  }
 });
 // Pending and settled: same path, same method and no payload. A new request
 // caused by the real control must fail, even when an earlier restore matches.
 for(const pending of [true,false])test('reading appearance traffic: reject toggle-triggered same-path GET with restore '+(pending?'pending':'settled'),async t=>{
  const gate=Promise.withResolvers(),seen=Promise.withResolvers();let first;
  try{
   const {p,journal,wallURL,start,trace,guardThroughClose,acceptInjectedControl}=await session(t,1280,true,text,{deferReady:pending,traceRequests:true,beforeNavigation:pending?(ctx,origin)=>
    ctx.route(origin+'/wallpapers/night.webp',async route=>{
     if(!first){first=route.request();seen.resolve();await gate.promise}await route.fallback();
    }):undefined});
   if(pending)await seen.promise;
   const toggle=p.locator('.reader-toggle'),from=pending?journal.length:start;
   guardThroughClose(from);
   // First operate the unmodified button. Never reset this cursor: all these
   // authentic actions were quiet even when the native decode remained held.
   trace.mark('original toggle before injection');await toggle.press('Enter');await paint(p);assertQuiet(journal,from,trace.pathOnly);
   if(pending){trace.mark('original restore before injection');await toggle.press('Space');await paint(p);assertQuiet(journal,from,trace.pathOnly)}
   // Inject on entry while pending and on restore when settled.
   trace.mark('inject same-path fetch on toggle');await toggle.evaluate((el,url)=>el.addEventListener('click',()=>void fetch(url,{cache:'no-store'}),{once:true}),wallURL);
   const [extra]=await Promise.all([p.waitForRequest(r=>r.url()===wallURL&&r.resourceType()==='fetch'),toggle.press('Space')]);
   acceptInjectedControl(extra);assert.equal(extra.method(),'GET');assert.equal(extra.postDataBuffer(),null);
   assert.throws(()=>assertQuiet(journal,from),e=>{assert.deepEqual(e.actual,[['GET','fetch',wallURL]]);return true});
   if(pending){assert.notEqual(extra,first);assert.equal(await p.locator('#wallStatus').textContent(),'')}
   const res=await extra.response();assert.ok(res.ok());assert.equal(await res.finished(),null);
  }finally{gate.resolve()}
 });
 for(const [kind,source] of [['headingless','第一段\n\n第二段'],['source fallback','测'.repeat(131073)]])test('reading appearance: '+kind+' and route teardown',async t=>{
  const {p,origin}=await session(t,320,false,source);
  assert.equal(await p.locator('.chapter-nav').count(),0);assert.equal(await p.locator('#articleBody').innerText(),source);
  await p.locator('.reader-toggle').press('Enter');assert.equal(await p.locator('#articleBody').innerText(),source);
  await p.goto(origin+'/#post/missing');await p.getByRole('heading',{name:'文章不存在'}).waitFor();
  assert.equal(await p.locator('html[data-quiet-reader],.reader-toggle').count(),0);
 });
 require('./reading-type.browser-cases.cjs')({test,assert,session,stores,state,paint,shot});
 require('./reading-excerpts.browser-cases.cjs')({test,assert,session,stores,paint});
};
