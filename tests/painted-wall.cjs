// Positive consumer-side ready signal: the gallery's detached Image.decode()
// can complete before the body has ever painted its saved wallpaper. Compare an
// unobstructed viewport gutter, not any private article pixels. A separate blank
// reference page paints the shipped bytes using the site's computed CSS. It
// never loads the site, touches its cache or issues an HTTP request.
'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const {PNG}=require('playwright-core/lib/utilsBundle'); // bundled by the pinned browser test dependency
const {width,height,wallPixels}=require('./wall-pixels.cjs');
const refs=new Map();
async function paintedWall(page,browser,origin,wall,onMismatch){
 const wallURL=origin+'/wallpapers/'+wall+'.webp',wallPath='wallpapers/'+wall+'.webp';
 await page.waitForFunction(({wall,wallPath,wallURL})=>
  document.querySelector('#wallStatus')?.textContent==='当前壁纸：'+({night:'深夜小屋',sakura:'樱花物语'}[wall]) &&
  document.documentElement.style.getPropertyValue('--wall')==='url("'+wallPath+'")' &&
  getComputedStyle(document.body).backgroundImage.includes('url("'+wallURL+'")') &&
  performance.getEntriesByName(wallURL,'resource').some(e=>e.responseEnd>0 && e.decodedBodySize>0),
  {wall,wallPath,wallURL});
 return paintedBytes(page,browser,wallURL,wall,onMismatch);
}
async function paintedBytes(page,browser,wallURL,wall,onMismatch){
 const wallPath='wallpapers/'+wall+'.webp';
 const css=await page.evaluate(()=>{const s=getComputedStyle(document.body);return Object.fromEntries(
  ['backgroundImage','backgroundSize','backgroundAttachment','backgroundPosition','backgroundRepeat','backgroundColor'].map(k=>[k,s[k]]))});
 // Non-overlay native scrollbars can change the CSS viewport width. Match
 // whether the real document overflows instead of assuming headless defaults.
 const geometry=await page.evaluate(()=>[document.documentElement.clientWidth,document.documentElement.clientHeight,document.documentElement.scrollHeight>innerHeight]);
 const viewport=page.viewportSize(),clip={x:1,y:32,width,height},options={clip,scale:'css'},key=JSON.stringify([viewport,css,wall,geometry]);
 if(!refs.has(key)){
  const ref=await browser.newPage({viewport});
  try{
   await ref.setContent('<!doctype html><html><body></body></html>');
   const data='data:image/webp;base64,'+(await fs.readFile(path.join(__dirname,'../dist',wallPath))).toString('base64');
   const refSize=await ref.evaluate(async({css,wallURL,data,overflows})=>{
    const image=new Image();image.src=data;await image.decode();
    Object.assign(document.body.style,css,{margin:'0',minHeight:overflows?'200vh':'100vh',backgroundImage:css.backgroundImage.replace(wallURL,data)});
    return [document.documentElement.clientWidth,document.documentElement.clientHeight];
   },{css,wallURL,data,overflows:geometry[2]});
   assert.deepEqual(refSize,geometry.slice(0,2),'reference and site must use the same CSS viewport');
   refs.set(key,PNG.sync.read(await ref.screenshot(options)));
  }finally{await ref.close()}
 }
 const expected=refs.get(key);
 // Each sample forces a real compositor frame. The timeout bounds a broken
 // fixture; no duration or idle window can make a nonmatching sample pass.
 const until=Date.now()+5000;
 let sample;
 do{
  sample=wallPixels(expected,PNG.sync.read(await page.screenshot(options)));
  if(sample.ok)return;onMismatch?.(sample);
 }while(Date.now()<until);
 assert.fail('saved '+wall+' wallpaper was not painted in the empty reader gutter: '+JSON.stringify(sample));
}
module.exports={paintedWall,paintedBytes};
