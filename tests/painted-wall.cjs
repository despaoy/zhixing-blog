// Only for this harness's public synthetic reader. Never use a captured page
// as its own reference. Both screenshots use the original, fixed 512 pixels.
'use strict';
const {isDeepStrictEqual}=require('node:util');
const {createHash}=require('node:crypto');
const {readFile}=require('node:fs/promises');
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
// Optional fault localization on the *public synthetic fixture only*. Both
// components stay declared in their original stylesheet; a zero-sized layer
// is not painted. The first paired frames are frozen BEFORE these probes.
// No result of these destructive diagnostics can certify a restore.
async function componentFrames(p){
 const prior=await p.evaluate(()=>{
  const s=document.body.style;
  if(!/^cover(?:, cover)?$/.test(getComputedStyle(document.body).backgroundSize))throw Error('unsupported fixture layer size');
  return [s.getPropertyValue('background-size'),s.getPropertyPriority('background-size')];
 });
 const pairs={};
 try{
  for(const [name,sizes] of [['wallOnly','0px 0px, cover'],['tintOnly','cover, 0px 0px']]){
   await p.evaluate(s=>document.body.style.setProperty('background-size',s,'important'),sizes);
   pairs[name]=await frame(p);
  }
 }finally{
  await p.evaluate(([v,priority])=>{const s=document.body.style;
   if(v)s.setProperty('background-size',v,priority);else s.removeProperty('background-size');
  },prior);
 }
 pairs.recomposed=await frame(p);return pairs;
}
const optionalComponents=p=>process.env.READING_WALL_LAYERS==='1'?componentFrames(p).catch(()=>null):null;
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
async function makeReference({browser,origin,viewport,deviceScaleFactor,scheme,motion,openReader,articleScript,wall,splitDecode=false},bytes){
 const ctx=await browser.newContext({viewport,deviceScaleFactor,reducedMotion:motion,serviceWorkers:'block',storageState:{cookies:[],origins:[{origin,localStorage:[{name:'zx-theme',value:scheme},{name:'zx-article-drafts-v1',value:'[]'}]}]}});
 const gate=Promise.withResolvers(),cssSeen=Promise.withResolvers(),allowed=assets(wall),violations=[],consumers=[];
 const target='/wallpapers/'+wall+'.webp',wallURL=origin+target,records=new Map();
 const defaultFinished=Promise.withResolvers();
 let ref,phase='navigation';
 const timings=()=>ref.evaluate(url=>performance.getEntriesByName(url,'resource').map(e=>({
  initiator:e.initiatorType,status:e.responseStatus,bytes:e.decodedBodySize,end:e.responseEnd>0})),wallURL);
 if(splitDecode){
  ctx.on('requestfinished',r=>{if(r.url()===origin+'/wallpapers/manga.webp')defaultFinished.resolve(r)});
  ctx.on('request',r=>{if(r.url()===wallURL)records.set(r,{source:'unknown',status:null,end:null})});
  ctx.on('response',res=>{const q=records.get(res.request());if(q)q.status=res.status()});
  for(const event of ['requestfinished','requestfailed'])ctx.on(event,r=>{const q=records.get(r);if(q)q.end=event});
 }
 try{
  await ctx.route('**/*',async route=>{
   const r=route.request(),pathname=new URL(r.url()).pathname;
   if(!staticGet(r,origin,allowed)||r.resourceType()!==allowed.get(pathname)){violations.push('unrecognized reference request');return route.abort()}
   // Disable only the reference's restore controller. The real CSS, html,
   // article renderer, scrollbars and reading layers stay intact.
   if(pathname==='/wall.js'){
    // Start at the same parser script as the site, *during navigation*. Known
    // local bytes only; neither the product controller nor its status decides
    // what to paint. Ordinary CSS-only references retain their original path.
    const body=splitDecode?`(async()=>{const src=${JSON.stringify(target.slice(1))},img=new Image();
     img.crossOrigin='anonymous';img.src=src;await img.decode();
     document.documentElement.style.setProperty('--wall','url("'+src+'")');})()`:'';
    return route.fulfill({contentType:'application/javascript',body});
   }
   if(pathname==='/app.js')return route.fulfill({contentType:'application/javascript',body:articleScript});
   if(pathname===target){
    const from=await r.headerValue('referer');
    const consumer=from===origin+'/manga.css'?'css':from===origin+'/'?'document':'unknown';
    consumers.push(consumer);
    if(splitDecode){
     const q=records.get(r);if(q)q.source=consumer;
     if(consumer==='css')cssSeen.resolve(r);
    }
    if(!splitDecode||consumer==='css')await gate.promise;
    return route.fulfill({contentType:'image/webp',path:path.join(root,'wallpapers',bytes+'.webp')});
   }
   return route.fulfill({path:path.join(root,pathname==='/'?'index.html':pathname.slice(1))});
  });
  ref=await ctx.newPage();await openReader(ref);
  const timing=url=>performance.getEntriesByName(url,'resource').some(e=>e.initiatorType==='css'&&e.responseEnd>0&&e.decodedBodySize>0);
  if(splitDecode){
   phase='detached decode';
   // Only the independent parser-time script sets this property, and only
   // AFTER awaiting the native decoder. Confirm the actual detached response
   // while the unrelated CSS response is still held; RT is diagnostic only.
   await ref.waitForFunction(src=>document.documentElement.style.getPropertyValue('--wall')==='url("'+src+'")',target.slice(1));
   const shipped=await readFile(path.join(root,'wallpapers',bytes+'.webp'));
   async function verifyResponse(r,known=shipped){
    const response=await r.response();
    assert.ok(response&&response.request()===r&&response.status()===200,'reference image must return its own 200');
    assert.equal(await response.finished(),null,'reference image response must finish');
    assert.ok((await response.body()).equals(known),'reference response bytes differ from known wallpaper');
   }
   const img=[...records.keys()][0];assert.equal(records.get(img)?.source,'document','expected independent detached image');
   await bounded(verifyResponse(img),30000,'independent detached response did not finish');
   phase='await real stylesheet request with response held';
   const css=await bounded(cssSeen.promise,10000,'missing independent stylesheet request after detached decode');
   assert.equal(records.get(css)?.status,null,'the independent CSS response is still withheld');
   const withheld=await frame(ref);
   phase='release stylesheet and verify both real responses';gate.resolve();
   assert.deepEqual(consumers,['document','css'],'expected two distinct independent target image requests');
   assert.equal(records.size,2);assert.equal([...records.keys()][1],css);
   // Join the exact gated Request, not an optional observation of it in a
   // renderer timeline. Neither a 200 alone nor a detached matching response
   // can substitute for a finished stylesheet response containing known bytes.
   assert.notEqual(img,css);await bounded(verifyResponse(css),30000,'independent stylesheet response did not finish after CSS release');
   await ref.waitForLoadState('load');
   phase='verify visible saved reference';
   const png=await distinct(ref,[withheld],'releasing stylesheet pixels must visibly change the reference',visiblyDifferent);
   const layout=await surface(ref),viewport=await viewportGutter(ref).catch(()=>null),components=await optionalComponents(ref);
   phase='reject empty and default reference controls';
   // Take destructive controls AFTER the target: unlike the CSS-only staging
   // sequence, the target frame above has no artificial empty/default repaint.
   await ref.evaluate(()=>document.documentElement.style.setProperty('--wall','none'));
   const empty=await distinct(ref,[png],'removing the wallpaper must change the known image',visiblyDifferent);
   await ref.evaluate(()=>document.documentElement.style.removeProperty('--wall'));
   const defaultRequest=await bounded(defaultFinished.promise,30000,'independent default wallpaper did not finish');
   await verifyResponse(defaultRequest,await readFile(path.join(root,'wallpapers/manga.webp')));
   await distinct(ref,[empty,png],'default wallpaper must differ from both empty and saved frames',visiblyDifferent);
   assert.deepEqual(consumers,['document','css'],'no further target request while painting or checking controls');
   assert.equal(records.size,2);assert.deepEqual(violations,[]);return {png,layout,viewport,components,protocol:'detached-anonymous-then-css'};
  }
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
  const viewport=await viewportGutter(ref).catch(()=>null),components=await optionalComponents(ref);
  assert.deepEqual(violations,[]);return {png,layout,viewport,components,protocol:'css-only'};
 }catch(e){
  if(!splitDecode)throw e;
  const timing=ref?await timings().catch(()=>null):null;
  throw Error('independent split reference: '+JSON.stringify({phase,requests:[...records.values()],timing}),{cause:e});
 }finally{gate.resolve();await ctx.close()}
}
async function paintedWall(page,origin,wall,reference,onMismatch){
 const wallURL=origin+'/wallpapers/'+wall+'.webp',wallPath='wallpapers/'+wall+'.webp';
 await page.waitForFunction(({wall,wallPath,wallURL})=>
  document.querySelector('#wallStatus')?.textContent==='当前壁纸：'+({night:'深夜小屋',sakura:'樱花物语'}[wall]) &&
  document.documentElement.style.getPropertyValue('--wall')==='url("'+wallPath+'")' &&
  getComputedStyle(document.body).backgroundImage.includes('url("'+wallURL+'")') &&
  performance.getEntriesByName(wallURL,'resource').some(e=>e.responseEnd>0 && e.decodedBodySize>0),
  {wall,wallPath,wallURL});
 return paintedBytes(page,reference,onMismatch);
}
async function paintedBytes(page,reference,onMismatch){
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
 const fullDifference=differenceStats(reference.png,gutter);
 let components=null;
 if(reference.components)try{
  const actualParts=await componentFrames(page);
  components={};
  for(const name of ['wallOnly','tintOnly','recomposed'])components[name]=differenceStats(reference.components[name],actualParts[name]);
  components.restoreDrift={reference:differenceStats(reference.png,reference.components.recomposed),reader:differenceStats(gutter,actualParts.recomposed)};
 }catch{components={diagnostic:'component captures unavailable'}}
 assert.fail('saved wallpaper was not painted in the empty reader gutter: '+JSON.stringify({sample,fullDifference,details,components}));
}
module.exports={makeReference,paintedWall,paintedBytes};
