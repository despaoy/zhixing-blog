'use strict';
// Independent native-loopback synthetic fixture, no external assets/actual user input.
// node interaction.cjs <source-checkout> <baseline|candidate> ordinary|pending|upload ...
// CHROMIUM_PATH selects the browser. Chrome for Testing exercised on Linux.
const {chromium}=require('playwright'),{PNG}=require('playwright-core/lib/utilsBundle');
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http'),{createHash}=require('node:crypto');
const root=path.resolve(process.argv[2]),mode=process.argv[3],cases=process.argv.slice(4);
const {quiet,join}=require(path.join(root,'tests/static-traffic.cjs')), {wallPixels}=require(path.join(root,'tests/wall-pixels.cjs'));
const digest=b=>createHash('sha256').update(b).digest('hex');
const clip={x:1,y:32,width:4,height:128};
const frame=async p=>PNG.sync.read(await p.screenshot({clip,scale:'css'}));
const paint=async p=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
function solid(png,hex) {const rgba=Buffer.from(hex+'ff','hex');for(let i=0;i<png.data.length;i+=4)assert.ok(png.data.subarray(i,i+4).equals(rgba),'not opaque quiet desk at '+i/4+' actual='+png.data.subarray(i,i+4).toString('hex')+' expected='+rgba.toString('hex'));}
async function checkRun(browser,kind,width,dark,pressure=false){
 let phase='initial',events=[],requests=[],disk=[],origin,gate=Promise.withResolvers(),targetSeen=Promise.withResolvers();
 const w=dark?'night':'sakura',wall='/wallpapers/'+w+'.webp';
 const server=http.createServer(async(req,res)=>{
  let u;try{u=new URL(req.url,'http://localhost').pathname;assert.ok(/^\/[\w./-]*$/.test(u));const f=path.join(root,'dist',u==='/'?'index.html':u);assert.ok(f.startsWith(path.join(root,'dist')+path.sep));
   const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.webp':'image/webp'}[path.extname(f)]||'application/octet-stream';
   const ref=req.headers.referer?new URL(req.headers.referer).pathname:null;
   if(u.endsWith('.webp'))disk.push({phase,url:u,ref,mode:req.headers['sec-fetch-mode']});
   if(kind==='pending'&&u===wall&&ref==='/'){targetSeen.resolve();await gate.promise;}
   const bytes=await fs.readFile(f);res.writeHead(200,{'Content-Type':mime,'Cache-Control':'no-store'}).end(bytes);
  }catch{res.writeHead(404).end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
 const prefs=JSON.stringify({id:w,auto:false,interval:30,excluded:[]});
 const ctx=await browser.newContext({viewport:{width,height:760},deviceScaleFactor:1,serviceWorkers:'block',reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin,localStorage:[{name:'zx-theme',value:dark?'dark':'light'},{name:'zx-wall-state',value:prefs}]}]}});
 try{
  await ctx.addInitScript(()=>{const I=Image;window.Image=class extends I{constructor(...a){super(...a);this.crossOrigin='anonymous'}}});
  const p=await ctx.newPage();p.setDefaultTimeout(30000);const cdp=await ctx.newCDPSession(p);
  await cdp.send('Network.enable');await cdp.send('Network.setCacheDisabled',{cacheDisabled:true});
  ctx.on('request',r=>requests.push(r));
  cdp.on('Network.requestWillBeSent',e=>{const u=e.request.url;if(u.startsWith(origin+'/wallpapers/'))events.push({phase,url:new URL(u).pathname,type:e.type,initiator:e.initiator.type,source:e.initiator.url?new URL(e.initiator.url).pathname:null})});
  await p.goto(origin+'/#post/lora',{waitUntil:'commit'});const b=p.locator('.reader-toggle');await b.waitFor();await p.evaluate(()=>scrollTo(0,0));
  if(kind==='pending'){
   await targetSeen.promise;phase='quiet before saved response';const before=prefkey=>p.evaluate(k=>localStorage.getItem(k),prefkey);await b.press('Enter');assert.equal(await before('zx-wall-state'),prefs);
   solid(await frame(p),dark?'191b1e':'e9e7e1');phase='release detached target';gate.resolve();await p.waitForFunction(w=>getComputedStyle(document.body).backgroundImage.includes(w+'.webp'),w);
   await join(requests);solid(await frame(p),dark?'191b1e':'e9e7e1');phase='restore from pending';const nc=requests.length;
   await b.press('Space');await paint(p);const after=await frame(p);if(mode==='candidate')quiet(requests,nc);
   assert.ok(new Set(Array.from({length:512},(_,k)=>after.data.subarray(k*4,k*4+3).toString('hex'))).size>1);
   return {kind,width,dark,requestsOnRestore:requests.length-nc,events,disk};
  }
  await p.waitForLoadState('load');await p.waitForFunction(w=>getComputedStyle(document.body).backgroundImage.includes(w+'.webp'),w);
  if(kind==='upload'){
   await p.locator('#wallSettings').press('Enter');await p.locator('#wallDialog[open]').waitFor();
   const orig=new PNG({width:12,height:16});for(let i=0;i<orig.data.length;i+=4){orig.data.set([233,16,96,255],i)}
   await p.locator('#wallUpload').setInputFiles({name:'synthetic-solid.png',mimeType:'image/png',buffer:PNG.sync.write(orig)});
   await p.waitForFunction(()=>getComputedStyle(document.body).backgroundImage.includes('blob:')&&document.querySelector('#wallStatus').textContent.includes('已保存 1 张图片')&&document.querySelector('.wall-option[aria-pressed=true]')?.textContent.includes('synthetic-solid'));await p.locator('#wallClose').press('Enter');await paint(p);
  }
  await join(requests);await p.evaluate(()=>scrollTo(0,0));await paint(p);const standard=await frame(p),snapshot=await p.evaluate(()=>({wall:getComputedStyle(document.documentElement).getPropertyValue('--wall'),prefs:localStorage.getItem('zx-wall-state'),hash:location.hash}));
  const beforeBackground=await p.locator('body').evaluate(e=>getComputedStyle(e).backgroundImage);
  if(pressure)await cdp.send('Memory.simulatePressureNotification',{level:'critical'});const start=requests.length;
  phase='enter quiet';await b.press('Enter');await paint(p);assert.ok(await b.evaluate(e=>e===document.activeElement));
  await p.evaluate(()=>scrollTo(0,0));solid(await frame(p),dark?'191b1e':'e9e7e1');
  const afterBackground=await p.locator('body').evaluate(e=>getComputedStyle(e).backgroundImage);
  if(mode==='candidate')assert.equal(afterBackground,beforeBackground,'original CSS background layers must survive quiet');
  await b.scrollIntoViewIfNeeded();
  const hit=await b.evaluate(e=>{const r=e.getBoundingClientRect();const x=r.x+r.width/2,y=r.y+r.height/2;return e===document.elementFromPoint(x,y)});
  assert.ok(hit,'quiet control can be hit');assert.deepEqual(await p.evaluate(()=>({wall:getComputedStyle(document.documentElement).getPropertyValue('--wall'),prefs:localStorage.getItem('zx-wall-state'),hash:location.hash})),snapshot);
  phase='restore';await b.press('Space');await p.evaluate(()=>scrollTo(0,0));await paint(p);
  const restored=await frame(p),back=wallPixels(standard,restored);assert.ok(back.ok,JSON.stringify(back));
  const toggleEnds=requests.length;if(mode==='candidate')quiet(requests,start);
  phase='quiet theme flip';await b.press('Enter');await p.locator('#theme').press('Space');await paint(p);await p.evaluate(()=>scrollTo(0,0));solid(await frame(p),dark?'e9e7e1':'191b1e');
  const afterTheme=requests.length;if(mode==='candidate')quiet(requests,start);
  phase='leave reader';await p.locator('a[data-nav=articles]').press('Enter');await p.locator('#posts').waitFor();await paint(p);assert.equal(await p.locator('[data-quiet-reader],.reader-toggle').count(),0);
  assert.equal(await p.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--wall')),snapshot.wall);assert.equal(await p.evaluate(()=>localStorage.getItem('zx-wall-state')),snapshot.prefs);
  const routeEnds=requests.length;
  // Exact original path GET cannot be silently omitted. Blob scenario uses same originally saved wall path; never read a user URL.
  const injStart=requests.length;phase='explicit same-path control';await p.evaluate(async u=>{const res=await fetch(u,{cache:'no-store'});if(res.status!==200)throw Error('expected genuine 200');await res.arrayBuffer()},wall);
  const inj=requests.slice(injStart).map(r=>[r.method(),r.resourceType(),new URL(r.url()).pathname]);assert.deepEqual(inj,[['GET','fetch',wall]]);assert.throws(()=>quiet(requests,injStart));
  return {kind,width,dark,pressure,bodyCSSIdentical:afterBackground===beforeBackground,quietActual512:true,keyboardHit:hit,restore512:back,gutter:digest(standard.data),newRequests:{toggle:toggleEnds-start,theme:afterTheme-toggleEnds,route:routeEnds-afterTheme},samePathRejected:inj,events,disk};
 }finally{gate.resolve();await ctx.close();await new Promise(r=>server.close(r))}
}
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true});try{
 console.log(JSON.stringify({browser:browser.version(),mode,noStore:true,cdpCacheDisabled:true,splitCors:true}));let failed=0;
 for(const x of cases){const [kind,sz,scheme,pressure]=x.split(':');try{console.log(JSON.stringify(await checkRun(browser,kind,Number(sz),scheme==='dark',pressure==='pressure')))}catch(e){failed++;console.error(JSON.stringify({case:x,error:e.message.replace(/http:\/\/127\.0\.0\.1:\d+/g,"<loopback>")}))}}
 if(failed)process.exitCode=1;
 }finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
