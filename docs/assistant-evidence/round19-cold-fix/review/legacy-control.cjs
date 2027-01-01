'use strict';
// Run only in an archived, disposable copy; no distribution or search test is rewritten.
const assert=require('node:assert/strict');
const fs=require('node:fs');
module.exports=async function instrument(page,origin){
 let seq=0;const events=[];const log=(kind,data={})=>events.push({seq:++seq,kind,...data});
 const record=r=>({url:r.url(),method:r.method(),body:r.postData(),resource:r.resourceType()});
 await page.exposeFunction('review19Original',obj=>log('startup-src-assignment',obj));
 await page.addInitScript(require('./hold-original.cjs'));
 const rawOn=page.on.bind(page),rawEval=page.evaluate.bind(page);let installed=false;
 rawOn('request',r=>{if(installed)log('request',record(r))});
 page.on=(what,fn)=>{const result=rawOn(what,fn);if(what==='request'&&!installed){installed=true;log('legacy listener installed')}return result};
 let released=false;
 page.evaluate=async function(...args){if(installed&&!released){
  released=true;const result=await rawEval(()=>({visible:!!document.querySelector('#search')?.getClientRects().length,inputs:window.rrInputs,started:window.__rrStarted}));log('at old boundary',result);
  assert.deepEqual(result,{visible:true,inputs:0,started:true});const request=page.waitForRequest(r=>new URL(r.url()).pathname==='/wallpapers/manga.webp');
  await rawEval(()=>window.rrRelease());const req=await request;const response=await req.response();await response.finished();assert.equal(response.status(),200);
  const after=await rawEval(()=>({inputs:window.rrInputs,active:document.documentElement.style.getPropertyValue('--wall')}));log('wall completed without interaction',after);assert.equal(after.inputs,0);
  // Release the presentation-side gate only after the genuine original restore.
  await rawEval(()=>{document.adoptedStyleSheets=[]});
  const w=page.viewportSize().width;fs.writeFileSync(process.env.REVIEW_OUT+'/old-'+w+'.json',JSON.stringify(events,null,2)+'\n');
 }return rawEval(...args)};
};
