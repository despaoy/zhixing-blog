// Only used by the two credential-split public reader controls and their
// independent reference. No probe image, new GET, layout read or extra
// await in the controller's actual native decoder chain.
'use strict';
const {createHash}=require('node:crypto'),assert=require('node:assert/strict');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const expectedDigests={
 manga:'500d03a8f8afa10eef877dc348a4f13c452f8f92bf9fabcabe4597b70cce573c',
 night:'fc2fceea8f3783e012e1ce2c971787111cb20b948ee1af07e22a2b5eda91c9f0',
 sakura:'2e45c4472677a1a58c4a5949f927452e12209c5ffc2d9d8e9f0a7ddd40aa0d16',
};
// Git for Windows may materialize the unmodified text file as CRLF. Pin
// the two exact complete byte strings, never normalize images or parse JS.
function verifyController(bytes){
 const allowed=['3e186917fc44ad64ddaaa16a22b37e47dab71ddc7b43d7955921bbf904fbed08',
  '7990590ebbae9d29671a72eb36a4481a41f4a4b26185943a39ec86ff3e21f08f'];
 assert.ok(allowed.includes(sha(bytes)),'review the reference controller before accepting a new paint sequence');
}
async function verifyImage(r,wall){
 const res=await r.response();
 assert.ok(res&&res.request()===r&&res.status()===200,'expected the selected request\'s own 200');
 assert.equal(await res.finished(),null,'selected image must finish');
 assert.equal(sha(await res.body()),expectedDigests[wall],'response differs from pinned shipped '+wall+' bytes');
}
async function verifySplitBytes(journal,origin,wall){
 const requests=journal.filter(r=>r.url()===origin+'/wallpapers/'+wall+'.webp');
 assert.deepEqual(requests.map(r=>r.headers().referer),[origin+'/',origin+'/manga.css'],
  'expected the detached image, then its distinct real stylesheet request');
 await Promise.all(requests.map(r=>verifyImage(r,wall)));
}
// A finished detached decode is sufficient for a *withheld* negative sample,
// not for a positive sample of a streaming CSS image. Both contexts wait
// for the actual CSS Request, the end of its response and its pinned body.
// Resource Timing can omit an entry; it is not the request ledger. This is
// a delivery boundary, NOT a paint oracle: a strict screenshot is still due.
async function splitDelivered(page,journal,origin,wall){
 const url=origin+'/wallpapers/'+wall+'.webp';
 const css=r=>r.url()===url&&r.resourceType()==='image'&&r.headers().referer===origin+'/manga.css';
 let timer;
 try{await Promise.race([(async()=>{
  if(!journal.some(css))await page.waitForRequest(css,{timeout:30000});
  await verifySplitBytes(journal,origin,wall);
 })(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('split image responses did not both finish within 30s')),30000)})])}
 finally{clearTimeout(timer)}
}
// Only report already-finished requests, never issue a diagnostic GET or
// let a pending/optional source replace the paint or request-start oracle.
async function completedEvidence(finished,origin,wall){
 return {shipped:expectedDigests[wall],completed:await Promise.all(finished.map(async r=>{
  const ref=r.headers().referer,source=ref===origin+'/'?'document':ref===origin+'/manga.css'?'css':'unknown';
  try{const res=await r.response();return {source,status:res.status(),sha256:sha(await res.body())}}
  catch{return {source,body:'unavailable'}}
 }))};
}
async function installSplit(ctx,wall){
 await ctx.addInitScript(wall=>{
  const NativeImage=Image,target=location.origin+'/wallpapers/'+wall+'.webp';
  const route=()=>document.querySelector('.reading-sheet')?'reader':document.querySelector('.hero')?'cover':'other';
  const log=[];window.readerSplitDecodes=log;
  window.Image=class extends NativeImage{
   constructor(...args){super(...args);this.crossOrigin='anonymous'}
   decode(){
    const pending=super.decode();
    if(this.src===target){
     const record={start:route(),end:'pending'};log.push(record);
     pending.then(()=>{Object.assign(record,{end:route(),intrinsic:[this.naturalWidth,this.naturalHeight]})},
      ()=>{record.end='rejected'});
    }
    return pending;
   }
  };
 },wall);
}
async function sampling(p){
 return p.evaluate(()=>{
  const decodes=window.readerSplitDecodes||[],v=[document.documentElement.clientWidth,document.documentElement.clientHeight];
  const intrinsic=decodes.find(d=>d.intrinsic)?.intrinsic;
  const scale=intrinsic&&Math.max(v[0]/intrinsic[0],v[1]/intrinsic[1]);
  // Geometrical target of CSS fixed/center/cover, not a claim about an
  // internal Skia decode size, color conversion, GPU or filtering algorithm.
  const css=getComputedStyle(document.body);
  return {decodes,viewport:v,cover:scale?intrinsic.map(n=>n*scale):null,
   body:[css.imageRendering,css.backgroundSize,css.backgroundAttachment,css.backgroundPosition]};
 });
}
module.exports={installSplit,sampling,verifyController,verifyImage,verifySplitBytes,splitDelivered,completedEvidence};
