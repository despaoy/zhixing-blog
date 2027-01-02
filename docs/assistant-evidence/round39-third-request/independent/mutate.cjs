// Independent controls. Load before the *existing node:test browser entry point*.
// Mutations enter only the synthetic profile; do not use this preload for acceptance.
'use strict';
const path=require('node:path'), assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const {PNG}=require('playwright-core/lib/utilsBundle');
const dir=path.join(process.cwd(),'tests'),pw=require(path.join(dir,'painted-wall.cjs'));
const {wallPixels,differenceStats}=require(path.join(dir,'wall-pixels.cjs'));
const mode=process.env.REVIEW_CONTROL,clip={x:1,y:32,width:4,height:128};
const say=x=>console.log('INDEPENDENT_CONTROL '+JSON.stringify({mode,...x}));
const capture=async p=>PNG.sync.read(await p.screenshot({clip,scale:'css'}));
const original=pw.paintedWall;
if(mode==='two-real-pixels'||mode==='wrong-css'){
 pw.paintedWall=async function(p,origin,wall,ref,...rest){
  // Confirm RIGHT shipped pixels with the untouched oracle first. Mutation
  // strength is measured only against same-page before/after; it is NEVER
  // supplied as a reference for the actual comparison below.
  await original(p,origin,wall,ref,...rest);
  const before=await capture(p);
  if(mode==='wrong-css'){
   await p.evaluate(()=>document.body.style.setProperty('background-position','left top','important'));
   const after=await capture(p);const difference=differenceStats(before,after);
   assert.ok(difference.pixels>256);say({difference,position:'left top'});
  }else{
   const colors=[...Array(2)].map((_,i)=>{const v=[...before.data.slice(i*4,i*4+3)];assert.ok(v[0]<255);v[0]++;return v});
   await p.evaluate(colors=>{
    colors.forEach((rgb,i)=>{
     const e=document.createElement('i');e.style.cssText=`position:fixed!important;left:${1+i}px!important;top:32px!important;width:1px!important;height:1px!important;z-index:2147483647!important;display:block!important;background:rgb(${rgb})!important;pointer-events:none!important;`;
     document.documentElement.append(e);
    });
   },colors);
   const after=await capture(p),difference=differenceStats(before,after);
   assert.deepEqual(difference,{pixels:2,channels:[2,0,0,0],max:1,bounds:[0,0,1,0]});
   // Make sure the control truly exceeds the frozen oracle, not e.g. a single
   // difference canceling with one previously accepted platform deviation.
   assert.equal(wallPixels(ref.png,after).ok,false);say({difference,source:'real painted DOM dots',frozenVsBefore:wallPixels(ref.png,before)});
  }
  return original(p,origin,wall,ref,...rest);
 };
}
if(mode==='unmodified-toggle-extra'){
 const {chromium}=require('playwright'),launch=chromium.launch.bind(chromium);
 chromium.launch=async(...args)=>{
  const b=await launch(...args),newCtx=b.newContext.bind(b);
  b.newContext=async(opts)=>{
   const c=await newCtx(opts);
   await c.addInitScript(()=>{
    document.addEventListener('click',e=>{
     if(!e.target.closest('.reader-toggle')||globalThis.reviewOnce)return;
     globalThis.reviewOnce=true;
     const img=document.createElement('img');img.crossOrigin='use-credentials';
     img.onload=img.onerror=()=>{globalThis.reviewFinished=true};globalThis.reviewImage=img;img.src='/wallpapers/night.webp';
    },true);
   });
   c.on('request',r=>{if(r.url().endsWith('/wallpapers/night.webp'))say({event:'request',source:r.headers().referer?.replace(/^http:\/\/127\.0\.0\.1:\d+/,''),credentialsProbe:'once on first authentic button click',type:r.resourceType(),method:r.method()})});
   return c;
  };return b;
 };
}
if(['reference-early-extra','reference-component-extra','reference-css-consumer','reference-first-only','reference-repeat-only'].includes(mode)){
 const make=pw.makeReference;
 pw.makeReference=function(opts,...rest){
  let contexts=0;
  return make({...opts,openReader:async(p,...a)=>{
   const thisContext=++contexts,shot=p.screenshot.bind(p);let injected=false;
   p.screenshot=async(...s)=>{
    if(injected||!s[0]?.clip||!opts.splitPhase)return shot(...s);
    if(mode==='reference-component-extra'||mode==='reference-css-consumer'){
     if(thisContext!==2||!(await p.evaluate(()=>document.body.style.getPropertyValue('background-blend-mode').includes('lighten'))))return shot(...s);
    }else if(thisContext!==(mode==='reference-repeat-only'?2:1))return shot(...s);
    injected=true;const url=new URL('/wallpapers/'+opts.wall+'.webp',p.url()).href;
    if(mode==='reference-first-only'||mode==='reference-repeat-only'){
     // Mutate THIS reference, never the reader. Alternate reference left
     // alone; original may not fall back even if alternate happens to match.
     const png=PNG.sync.read(await shot(...s));
     const changed=[...(png.data.subarray(0,3))];changed[0]+=changed[0]>230?-15:15;
     await p.evaluate(rgb=>{
      const e=document.createElement('i');e.id='independent-mark';
      e.style.cssText=`position:fixed;left:1px;top:32px;width:1px;height:1px;z-index:2147483647;display:block;background:rgb(${rgb})!important`;
      document.documentElement.append(e);
     },changed);
     const altered=await shot(...s);
     await p.evaluate(()=>document.querySelector('#independent-mark').remove());
     const difference=differenceStats(png,PNG.sync.read(altered));assert.deepEqual(difference,{pixels:1,channels:[1,0,0,0],max:15,bounds:[0,0,0,0]});
     say({reference:thisContext,difference});return altered;
    }
    let response;
    if(mode==='reference-css-consumer'){
     // Distinct, sandboxed synthetic document to prevent renderer resource sharing.
     // Product page has no frame. This forces a known stylesheet consumer for
     // trace validation; it does NOT reproduce the owner's unknown native trigger.
     [response]=await Promise.all([p.waitForResponse(r=>r.url()===url&&r.request().frame()!==p.mainFrame(),{timeout:7500}),p.evaluate(url=>{
      const frame=document.createElement('iframe');frame.sandbox='';
      const sheet=new URL('/manga.css',url).href;
      frame.style.cssText='position:fixed;right:4px;bottom:4px;width:8px;height:8px';
      frame.srcdoc='<link rel="stylesheet" href="'+sheet+'"><style>:root{--wall:url("'+url+'")}</style><body>synthetic</body>';
      document.body.append(frame);
     },url)]);
     assert.equal(new URL(response.request().headers().referer).pathname,'/manga.css');
    }else [response]=await Promise.all([p.waitForResponse(r=>r.url()===url,{timeout:6000}),p.evaluate(url=>new Promise((done,bad)=>{
     const img=document.createElement('img');img.crossOrigin='use-credentials';img.onload=done;img.onerror=()=>bad(Error('independent injection failed'));img.src=url;
    }),url)]);
    const r=response.request();assert.equal(r.resourceType(),'image');assert.equal(response.status(),200);
    say({reference:thisContext,phase:mode==='reference-early-extra'?'before first positive frame capture':'separate diagnostic tint sample',referer:r.headers().referer?new URL(r.headers().referer).pathname:null,type:r.resourceType(),status:response.status(),method:r.method(),bytes:await response.body().then(b=>createHash('sha256').update(b).digest('hex'))});
    return shot(...s);
   };
   return opts.openReader(p,...a);
  }},...rest);
 };
}
if(mode==='last-close-extra'){
 const {chromium}=require('playwright'),launch=chromium.launch.bind(chromium);
 chromium.launch=async(...args)=>{
  const b=await launch(...args),newCtx=b.newContext.bind(b);
  b.newContext=async(opts)=>{
   const c=await newCtx(opts),close=c.close.bind(c);
   const measured=opts?.storageState?.origins?.some(o=>o.localStorage.some(v=>v.name==='zx-drafts'));
   let anyExplicitFetch=false;
   c.on('request',r=>{if(r.resourceType()==='fetch'&&r.url().endsWith('/wallpapers/night.webp'))anyExplicitFetch=true});
   c.close=async(...a)=>{
    if(measured&&anyExplicitFetch){
     const p=c.pages()[0],u=new URL('/wallpapers/night.webp',p.url()).href;
     const [r]=await Promise.all([p.waitForResponse(r=>r.url()===u),p.evaluate(u=>new Promise((ok,no)=>{
      const img=document.createElement('img');img.crossOrigin='use-credentials';img.onload=ok;img.onerror=()=>no(Error('missing controlled extra'));img.src=u;
     }),u)]);
     assert.equal(r.status(),200);say({phase:'inside context.close after last explicit quiet guard',separateFromInjectedFetch:true,type:r.request().resourceType(),status:r.status()});
    } return close(...a);
   };return c;
  };return b;
 };
}
