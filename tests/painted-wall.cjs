// Only for this harness's public synthetic reader. Never use a captured page
// as its own reference. Both screenshots use the original, fixed 512 pixels.
'use strict';
const {isDeepStrictEqual}=require('node:util');
const {createHash}=require('node:crypto');
const {staticServer}=require('./reader-http.cjs');
const {installSplit,sampling,verifyController,verifyImage,verifySplitBytes,splitDelivered}=require('./reader-split.cjs');
const {readerTrace}=require('./reader-request-trace.cjs');
const path=require('node:path'),assert=require('node:assert/strict');
const {PNG}=require('playwright-core/lib/utilsBundle');
const {width,height,wallPixels,differenceStats}=require('./wall-pixels.cjs');
const {assets,staticGet}=require('./static-traffic.cjs');
const root=path.join(__dirname,'../dist'),clip={x:1,y:32,width,height};
const frame=async p=>PNG.sync.read(await p.screenshot({clip,scale:'css'}));
// Independent capture path, for diagnostics only: capture the default viewport
// without a clip, then copy the same fixed 512 CSS pixels at native CSS scale.
// It is never an alternative match and never changes a pass/fail decision.
async function viewportGutter(p){
 const shot=PNG.sync.read(await p.screenshot({scale:'css'})),out=new PNG({width,height});
 assert.ok(shot.width>=clip.x+width&&shot.height>=clip.y+height);
 PNG.bitblt(shot,out,clip.x,clip.y,width,height,0,0);return out;
}
// Optional, *post-freeze* diagnostic only. Never collapse, remove or replace
// the photo URL as a component probe. A zero-sized photo followed by cover
// can make restoring the probe itself demand the image again. For tintOnly
// keep the original photo at cover and lighten it onto opaque white (every
// RGB result under the normally blended gradient is therefore white).
// This normalized tint sample is not the actual composite or an oracle.
async function componentFrames(p,mark=()=>{}){
 const props=['background-size','background-color','background-blend-mode'];
 const prior=await p.evaluate(props=>{
  const s=document.body.style,c=getComputedStyle(document.body);
  if(!/^cover(?:, cover)?$/.test(c.backgroundSize)||!/^normal(?:, normal)?$/.test(c.backgroundBlendMode))throw Error('unsupported public fixture layers');
  return props.map(k=>[k,s.getPropertyValue(k),s.getPropertyPriority(k)]);
 },props);
 const restore=()=>p.evaluate(prior=>{
  const s=document.body.style;for(const [k,v,priority] of prior){if(v)s.setProperty(k,v,priority);else s.removeProperty(k)}
 },prior);
 const pairs={};
 try{
  mark('component: hide gradient only; photo stays cover');
  await p.evaluate(()=>document.body.style.setProperty('background-size','0px 0px, cover','important'));
  pairs.wallOnly=await frame(p);
  mark('component: tint on neutral white; photo stays cover');
  await restore();await p.evaluate(()=>{
   const s=document.body.style;s.setProperty('background-color','white','important');
   s.setProperty('background-blend-mode','normal, lighten','important');
  });
  pairs.tintOnly=await frame(p);
 }finally{mark('component: restore original style');await restore()}
 pairs.recomposed=await frame(p);return pairs;
}
async function bounded(promise,ms,message){
 let timer;try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(message)),ms)})])}
 finally{clearTimeout(timer)}
}
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
async function surface(p){return p.evaluate(()=>{
 const html=document.documentElement,b=document.body,v=visualViewport,css=getComputedStyle(b);
 const box=e=>{const {x,y,width,height}=e.getBoundingClientRect();return [x,y,width,height]};
 return {viewport:[innerWidth,innerHeight,html.clientWidth,html.clientHeight,v.width,v.height,v.scale,devicePixelRatio,v.offsetLeft,v.offsetTop,v.pageLeft,v.pageTop],
  scroll:[scrollX,scrollY,html.scrollWidth,html.scrollHeight],boxes:[b,document.querySelector('.shell'),document.querySelector('.reading-sheet')].map(box),
  theme:html.dataset.theme,motion:matchMedia('(prefers-reduced-motion:reduce)').matches,
  rootScheme:getComputedStyle(html).colorScheme,
  rasterStyle:[html,b].map(e=>{const s=getComputedStyle(e);return [s.imageRendering,s.transform,s.zoom,s.filter,s.opacity,s.willChange]}),
  layers:['backgroundImage','backgroundSize','backgroundAttachment','backgroundPosition','backgroundRepeat','backgroundColor',
   'backgroundOrigin','backgroundClip','backgroundBlendMode'].map(k=>css[k])};
})}
// This is only a *stronger* requirement when calibrating the independent split
// fixture. A pair of +/-1 quantization differences cannot prove a transition
// to a different shipped image. Fail closed if these fixed fixtures stop being
// visibly different; never use this rule to accept a site screenshot.
function visiblyDifferent(a,b){
 let n=0;
 for(let i=0;i<width*height*4;i+=4){
  if(a.data[i+3]!==255||b.data[i+3]!==255)return false;
  if([0,1,2].some(c=>Math.abs(a.data[i+c]-b.data[i+c])>1))n++;
 }
 return n>width*height/2;
}
async function distinct(page,controls,message='reference must visibly change from the original, empty and withheld CSS backgrounds',different=(a,b)=>!wallPixels(a,b).ok){
 const until=Date.now()+5000;
 do{const png=await frame(page);if(controls.every(other=>different(other,png)))return png}while(Date.now()<until);
 assert.fail(message);
}
// Recreate the real synthetic article layout in another browser context, from
// disk only. In particular, do NOT serialize & reparse computed color-mix(),
// substitute a data URL, or approximate an overflowing document with 200vh.
// The verifier owns the expected bytes and the transition; a broken site
// response, cache or restore algorithm cannot supply the expected bitmap.
async function makeReference(opts,bytes){
 const build=(label,components)=>buildReference({...opts,label,components},bytes);
 const first=await build('primary reference',false);
 if(process.env.READING_WALL_LAYERS!=='1')return first;
 // A separate context, independent image delivery and journal. Freeze both
 // originals before changing diagnostic CSS. Never select B even if closer.
 // Let the real reader finish even if B fails; the test reports a separate
 // failing diagnostic at teardown, not a successful fallback measurement.
 try{
  const second=await build('diagnostic reference',true);
  first.repeat={match:wallPixels(first.png,second.png),difference:differenceStats(first.png,second.png),trace:second.trace};
  first.components=second.components;
 }catch(e){first.repeat={error:e.message}}
 return first;
}
async function buildReference(opts,bytes){
 const {browser,origin,viewport,deviceScaleFactor,scheme,motion,openReader,articleScript,wall,splitPhase}=opts;
 if(splitPhase)return makeSplitReference(opts,bytes);
 const ctx=await browser.newContext({viewport,deviceScaleFactor,reducedMotion:motion,serviceWorkers:'block',storageState:{cookies:[],origins:[{origin,localStorage:[{name:'zx-theme',value:scheme},{name:'zx-article-drafts-v1',value:'[]'}]}]}});
 const gate=Promise.withResolvers(),allowed=assets(wall),violations=[];
 const target='/wallpapers/'+wall+'.webp',wallURL=origin+target;
 let ref;
 try{
  await ctx.route('**/*',async route=>{
   const r=route.request(),pathname=new URL(r.url()).pathname;
   if(!staticGet(r,origin,allowed)||r.resourceType()!==allowed.get(pathname)){violations.push('unrecognized reference request');return route.abort()}
   // Disable only the reference's restore controller. The real CSS, html,
   // article renderer, scrollbars and reading layers stay intact.
   if(pathname==='/wall.js')return route.fulfill({contentType:'application/javascript',body:''});
   if(pathname==='/app.js')return route.fulfill({contentType:'application/javascript',body:articleScript});
   if(pathname===target){
    await gate.promise;
    return route.fulfill({contentType:'image/webp',path:path.join(root,'wallpapers',bytes+'.webp')});
   }
   return route.fulfill({path:path.join(root,pathname==='/'?'index.html':pathname.slice(1))});
  });
  ref=await ctx.newPage();await openReader(ref);
  const timing=url=>performance.getEntriesByName(url,'resource').some(e=>e.initiatorType==='css'&&e.responseEnd>0&&e.decodedBodySize>0);
  await ref.waitForLoadState('load');
  await ref.waitForFunction(timing,origin+'/wallpapers/manga.webp');
  await ref.evaluate(()=>document.documentElement.style.setProperty('--wall','none'));
  const empty=await frame(ref);
  // Capture the empty control first, then re-establish a visibly painted
  // default. The transition under test is manga -> saved, not none -> saved.
  await ref.evaluate(()=>document.documentElement.style.removeProperty('--wall'));
  const original=await distinct(ref,[empty],'reference must repaint the default wallpaper before the delayed restore');
  await Promise.all([ref.waitForRequest(wallURL),ref.evaluate(target=>document.documentElement.style.setProperty('--wall','url("'+target.slice(1)+'")'),target)]);
  const withheld=await frame(ref);gate.resolve();
  await ref.waitForFunction(timing,wallURL);
  const png=await distinct(ref,[original,empty,withheld]),layout=await surface(ref);
  const viewport=await viewportGutter(ref).catch(()=>null),components=opts.components?await componentFrames(ref):null;
  assert.deepEqual(violations,[]);return {png,layout,viewport,components,protocol:'css-only'};
 }finally{gate.resolve();await ctx.close()}
}
// Only the explicit split-consumer controls take this path. No screenshot,
// image or response from the observed context can supply the reference.
// Hashes name the public shipped assets, not a browser-specific raster.
// Both contexts route (which disables the HTTP cache). Crucially, the split
// reference now *continues* image GETs into a real streaming HTTP server just
// like the reader, instead of fulfilling with one synthetic response. The
// real controller, script release point and decode mode are also matched.
async function makeSplitReference({browser,origin:measured,viewport,deviceScaleFactor,scheme,motion,openReader,articleScript,wall,splitPhase,label,components:probe,readerStorage},bytes){
 assert.equal(bytes,wall);assert.ok(['css-held','script-held'].includes(splitPhase));
 const server=staticServer(root),release=Promise.withResolvers(),seen=Promise.withResolvers();
 const journal=[],violations=[],allowed=assets(wall);
 let ctx,trace,finishedPair=null,cursor=null,phase='opening isolated reference';
 try{
  await new Promise((ok,bad)=>{server.once('error',bad);server.listen(0,'127.0.0.1',ok)});
  const origin='http://127.0.0.1:'+server.address().port,target='/wallpapers/'+wall+'.webp';
  assert.notEqual(origin,measured);
  ctx=await browser.newContext({viewport,deviceScaleFactor,reducedMotion:motion,storageState:readerStorage(origin)});
  ctx.on('request',r=>journal.push(r));
  await installSplit(ctx,wall);
  await ctx.route('**/*',async route=>{
   const r=route.request(),pathname=new URL(r.url()).pathname;
   if(!staticGet(r,origin,allowed)||r.resourceType()!==allowed.get(pathname)){
    violations.push('unexpected reference request');return route.abort();
   }
   if(pathname==='/app.js'){
    const response=await route.fetch();return route.fulfill({response,body:articleScript});
   }
   if((splitPhase==='script-held'&&pathname==='/wall.js')||
    (splitPhase==='css-held'&&pathname===target&&await r.headerValue('referer')===origin+'/manga.css')){
    seen.resolve(r);await release.promise;
   }
   await route.continue();
  });
  const p=await ctx.newPage();trace=await readerTrace(ctx,p,origin,allowed,journal,label);
  const mark=stage=>{phase=stage;trace.mark(stage)};mark('open isolated article');await openReader(p,origin);
  mark('confirm hold before saving reference pixels');
  let withheld;
  if(splitPhase==='script-held'){
   const held=await bounded(seen.promise,10000,'missing held reference controller');
   assert.equal(held.url(),origin+'/wall.js');
   assert.ok(!journal.some(r=>r.url()===origin+target),'no saved image before releasing controller');
   // Like the observed typography control, do not force a default repaint
   // here. Empty/default controls are measured after the target is frozen.
  }else{
   await p.waitForFunction(src=>document.documentElement.style.getPropertyValue('--wall')==='url("'+src+'")',target.slice(1));
   const held=await bounded(seen.promise,10000,'missing reference stylesheet fetch after detached decode');
   const img=journal.find(r=>r.url()===origin+target);
   assert.notEqual(img,held);await bounded(verifyImage(img,wall),30000,'reference detached response did not finish');
   withheld=await frame(p);
  }
  mark('release stream; wait for both image responses to finish');release.resolve();
  await p.waitForLoadState('load');
  await p.waitForFunction(({url,src})=>document.documentElement.style.getPropertyValue('--wall')==='url("'+src+'")'&&
   getComputedStyle(document.body).backgroundImage.includes('url("'+url+'")'),{url:origin+target,src:target.slice(1)});
  await splitDelivered(p,journal,origin,wall);
  mark('first positive reference capture');
  // Freeze the oracle only if the independently served controller itself is the
  // known implementation. A changed restore algorithm must not silently teach
  // the reference (and the reader) the same wrong image position or filter.
  const png=withheld?await distinct(p,[withheld],'releasing held CSS must visibly change its wallpaper',visiblyDifferent):await frame(p);
  const controller=await journal.find(r=>r.url()===origin+'/wall.js').response();
  assert.ok(controller?.status()===200);assert.equal(await controller.finished(),null);
  verifyController(await controller.body());
  const layout=await surface(p),full=await viewportGutter(p),raster=await sampling(p);
  // Do not let a changed shared stylesheet silently teach both pages a
  // different geometry for the same bytes. Require the shipped CSS recipe,
  // without feeding computed colors or ratios back into the renderer.
  const targetURL='url("'+origin+target+'")',layers=layout.layers;
  assert.ok(layers[0].startsWith('linear-gradient(')&&layers[0].endsWith(', '+targetURL),'reference needs gradient over the saved photo');
  for(const [index,value] of [[1,'cover'],[2,'fixed'],[3,'50% 50%'],[8,'normal']])
   assert.ok(layers[index].split(', ').every(v=>v===value),'reference wallpaper property '+index+' must be '+value);
  assert.ok(layout.rasterStyle.every(([rendering,transform])=>rendering==='auto'&&transform==='none'),'reference raster recipe changed');
  await verifySplitBytes(journal,origin,wall);cursor=journal.length;
  const components=probe?await componentFrames(p,mark):null;
  // Only the independent listener's exact, known asset URL is translated
  // into the measured origin for the original strict surface comparison.
  layout.layers[0]=layout.layers[0].replace('url("'+origin+target+'")','url("'+measured+target+'")');
  mark('empty control after frozen reference');
  await p.evaluate(()=>document.documentElement.style.setProperty('--wall','none'));
  const empty=await distinct(p,[png],'removing the known image must change the reference',visiblyDifferent);
  mark('default control after frozen reference');
  await p.evaluate(()=>document.documentElement.style.removeProperty('--wall'));
  const fallback=origin+'/wallpapers/manga.webp';
  await p.waitForFunction(url=>getComputedStyle(document.body).backgroundImage.includes('url("'+url+'")'),fallback);
  const defaults=journal.filter(r=>r.url()===fallback);assert.ok(defaults.length);
  await bounded(Promise.all(defaults.map(r=>verifyImage(r,'manga'))),30000,'default image did not finish');
  await distinct(p,[png,empty],'default wallpaper must be visibly distinct from both controls',visiblyDifferent);
  await verifySplitBytes(journal,origin,wall);assert.deepEqual(violations,[]);
  const report=await trace.report(cursor);
  await verifySplitBytes(journal,origin,wall);
  finishedPair=journal.filter(r=>r.url()===origin+target);
  return {png,layout,viewport:full,components,raster,trace:report,protocol:'streamed-split-'+splitPhase};
 }catch(e){throw Error(label+': '+phase+': '+e.message+' '+JSON.stringify(await trace?.report(cursor)),{cause:e})}
 finally{
  release.resolve();await ctx?.close();if(server.listening)await new Promise(resolve=>server.close(resolve));
  if(finishedPair){
   const late=journal.filter(r=>r.url()===finishedPair[0].url()&&!finishedPair.includes(r));
   assert.ok(!late.length,label+': extra saved-image start during reference teardown; count='+late.length);
  }
 }
}
async function paintedWall(page,origin,wall,reference,onMismatch,mark){
 const wallURL=origin+'/wallpapers/'+wall+'.webp',wallPath='wallpapers/'+wall+'.webp';
 await page.waitForFunction(({wall,wallPath,wallURL})=>
  document.querySelector('#wallStatus')?.textContent==='当前壁纸：'+({night:'深夜小屋',sakura:'樱花物语'}[wall]) &&
  document.documentElement.style.getPropertyValue('--wall')==='url("'+wallPath+'")' &&
  getComputedStyle(document.body).backgroundImage.includes('url("'+wallURL+'")') &&
  performance.getEntriesByName(wallURL,'resource').some(e=>e.responseEnd>0 && e.decodedBodySize>0),
  {wall,wallPath,wallURL});
 return paintedBytes(page,reference,onMismatch,mark);
}
async function paintedBytes(page,reference,onMismatch,mark){
 const actual=await surface(page),different=Object.keys(actual).filter(k=>!isDeepStrictEqual(actual[k],reference.layout[k]));
 assert.deepEqual(different,[],'reader and independent CSS reference must match these surface properties');
 const until=Date.now()+5000;
 let sample,gutter;do{
  gutter=await frame(page);sample=wallPixels(reference.png,gutter);
  if(sample.ok)return reference.viewport?{
   protocol:reference.protocol,referenceClip:sha(reference.png.data),readerClip:sha(gutter.data),
   match:sample,referenceCapturePaths:wallPixels(reference.png,reference.viewport)
  }:undefined;
  onMismatch?.(sample);
 }while(Date.now()<until);
 let details=null;
 if(reference.viewport)try{
  const viewport=await viewportGutter(page);
  details={protocol:reference.protocol,referenceClip:sha(reference.png.data),readerClip:sha(gutter.data),
   referenceViewport:sha(reference.viewport.data),readerViewport:sha(viewport.data),
   referenceCapturePaths:wallPixels(reference.png,reference.viewport),readerCapturePaths:wallPixels(gutter,viewport),
   viewportComparison:wallPixels(reference.viewport,viewport),geometry:{viewport:actual.viewport,scroll:actual.scroll,boxes:actual.boxes}};
 }catch{details={diagnostic:'viewport crop unavailable'}}
 if(details&&reference.raster)details.sampling={reference:reference.raster,reader:await sampling(page).catch(()=>null)};
 const fullDifference=differenceStats(reference.png,gutter);
 let components=null;
 if(reference.components)try{
  const actualParts=await componentFrames(page,mark);
  components={};
  for(const name of ['wallOnly','tintOnly','recomposed'])components[name]=differenceStats(reference.components[name],actualParts[name]);
  components.restoreDrift={reference:differenceStats(reference.png,reference.components.recomposed),reader:differenceStats(gutter,actualParts.recomposed)};
 }catch{components={diagnostic:'component captures unavailable'}}
 assert.fail('saved wallpaper was not painted in the empty reader gutter: '+JSON.stringify({sample,fullDifference,details,components}));
}
module.exports={makeReference,paintedWall,paintedBytes};
