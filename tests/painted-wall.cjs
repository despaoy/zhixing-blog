// Only for this harness's public synthetic reader. Never use a captured page
// as its own reference. Both screenshots use the original, fixed 512 pixels.
'use strict';
const {isDeepStrictEqual}=require('node:util');
const path=require('node:path'),assert=require('node:assert/strict');
const {PNG}=require('playwright-core/lib/utilsBundle');
const {width,height,wallPixels}=require('./wall-pixels.cjs');
const {assets,staticGet}=require('./static-traffic.cjs');
const root=path.join(__dirname,'../dist'),clip={x:1,y:32,width,height};
const frame=async p=>PNG.sync.read(await p.screenshot({clip,scale:'css'}));
async function surface(p){return p.evaluate(()=>{
 const html=document.documentElement,b=document.body,v=visualViewport,css=getComputedStyle(b);
 const box=e=>{const {x,y,width,height}=e.getBoundingClientRect();return [x,y,width,height]};
 return {viewport:[innerWidth,innerHeight,html.clientWidth,html.clientHeight,v.width,v.height,v.scale,devicePixelRatio],
  scroll:[scrollX,scrollY,html.scrollWidth,html.scrollHeight],boxes:[b,document.querySelector('.shell'),document.querySelector('.reading-sheet')].map(box),
  theme:html.dataset.theme,motion:matchMedia('(prefers-reduced-motion:reduce)').matches,
  rootScheme:getComputedStyle(html).colorScheme,
  layers:['backgroundImage','backgroundSize','backgroundAttachment','backgroundPosition','backgroundRepeat','backgroundColor',
   'backgroundOrigin','backgroundClip','backgroundBlendMode'].map(k=>css[k])};
})}
async function distinct(page,controls,message='reference must visibly change from the original, empty and withheld CSS backgrounds'){
 const until=Date.now()+5000;
 do{const png=await frame(page);if(controls.every(other=>!wallPixels(other,png).ok))return png}while(Date.now()<until);
 assert.fail(message);
}
// Recreate the real synthetic article layout in another browser context, from
// disk only. In particular, do NOT serialize & reparse computed color-mix(),
// substitute a data URL, or approximate an overflowing document with 200vh.
// The verifier owns the expected bytes and the transition; a broken site
// response, cache or restore algorithm cannot supply the expected bitmap.
async function makeReference({browser,origin,viewport,deviceScaleFactor,scheme,motion,openReader,articleScript,wall},bytes){
 const ctx=await browser.newContext({viewport,deviceScaleFactor,reducedMotion:motion,serviceWorkers:'block',storageState:{cookies:[],origins:[{origin,localStorage:[{name:'zx-theme',value:scheme},{name:'zx-article-drafts-v1',value:'[]'}]}]}});
 const gate=Promise.withResolvers(),allowed=assets(wall),violations=[];
 const target='/wallpapers/'+wall+'.webp',wallURL=origin+target;
 try{
  await ctx.route('**/*',async route=>{
   const r=route.request(),pathname=new URL(r.url()).pathname;
   if(!staticGet(r,origin,allowed)||r.resourceType()!==allowed.get(pathname)){violations.push('unrecognized reference request');return route.abort()}
   // Disable only the reference's restore controller. The real CSS, html,
   // article renderer, scrollbars and reading layers stay intact.
   if(pathname==='/wall.js')return route.fulfill({contentType:'application/javascript',body:''});
   if(pathname==='/app.js')return route.fulfill({contentType:'application/javascript',body:articleScript});
   if(pathname===target){await gate.promise;return route.fulfill({path:path.join(root,'wallpapers',bytes+'.webp')})}
   return route.fulfill({path:path.join(root,pathname==='/'?'index.html':pathname.slice(1))});
  });
  const ref=await ctx.newPage();
  await openReader(ref);await ref.waitForLoadState('load');
  const timing=url=>performance.getEntriesByName(url,'resource').some(e=>e.initiatorType==='css'&&e.responseEnd>0&&e.decodedBodySize>0);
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
  assert.deepEqual(violations,[]);return {png,layout};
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
 let sample;do{
  sample=wallPixels(reference.png,await frame(page));
  if(sample.ok)return;onMismatch?.(sample);
 }while(Date.now()<until);
 assert.fail('saved wallpaper was not painted in the empty reader gutter: '+JSON.stringify(sample));
}
module.exports={makeReference,paintedWall,paintedBytes};
