'use strict';
const assert=require('node:assert/strict');
module.exports=async function install(ctx,origin){
 await ctx.exposeBinding('review19Original',async({page},event)=>{
  await page.locator('#search').waitFor();
  const inputs=await page.evaluate(()=>window.rrInputs);assert.equal(inputs,0);
  const wall=origin+'/wallpapers/manga.webp',waiting=page.waitForRequest(wall);
  await page.evaluate(()=>window.rrRelease());
  const r=await waiting,response=await r.response();assert.equal(response.status(),200);await response.finished();
  const before=await page.evaluate(()=>window.rrInputs);assert.equal(before,0);
  console.log('controlled startup: '+JSON.stringify({width:page.viewportSize().width,srcStack:event.stack,atAssignment:event.inputs,beforeRelease:inputs,afterDownload:before,url:r.url(),method:r.method(),body:r.postData()}));
  await page.evaluate(()=>{document.adoptedStyleSheets=[]});
 });
 await ctx.addInitScript(require('./hold-original.cjs'));
};
