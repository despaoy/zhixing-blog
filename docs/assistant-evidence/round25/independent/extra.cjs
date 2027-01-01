"use strict";
const fs=require("node:fs"),path=require("node:path"),{pathToFileURL}=require("node:url"),{launch,fixtureID,readTitle,assert,stable,records}=require("./harness.cjs"),A=require("./ui.cjs");
(async()=>{
 const dist=process.argv[2],h=await launch(dist,{fixture:true}),out={};
 try{
  const c=await h.context(320,"reject");
  await c.unroute("**/*");await c.route("**/*",r=>r.request().url().startsWith("file:")?r.continue():r.abort());
  const p=await c.newPage();p.setDefaultTimeout(3000);
  await p.goto(pathToFileURL(path.resolve(dist,"index.html")).href+"?s=private-needle#post/point-dg");
  await readTitle(p);const btn=await A.button(p,1);await btn.press("Enter");
  const f=await A.manual(p);const v=await f.inputValue();assert.match(v,/^#post\/point-dg\/s1-/);assert(!/file:|index\.html|private-needle|\\/.test(v));assert(!await A.success(p));
  assert.match(await p.locator(".chapter-share").innerText(),/公开站点地址/);out.file={fragment:v,withoutPathOrSearch:true,explicitPublicBaseHint:true};
  await c.close();
  const d=await h.context(320,"pending");const r=await d.newPage();await r.goto(h.url+"#post/"+fixtureID);await readTitle(r);
  // Do not substitute a storage backend or the user action. Count attempted writes
  // inside this fresh profile after initial hydration settles, then use actual buttons.
  await r.waitForFunction(()=>!document.querySelector("[data-later]")?.disabled);await r.evaluate(()=>{
   const calls=review.persistence=[];for(const [proto,names] of [[Storage.prototype,["setItem","removeItem","clear"]],[IDBObjectStore.prototype,["put","add","delete","clear"]]]){
    for(const name of names){const original=proto[name];proto[name]=function(...args){calls.push(name);return original.apply(this,args);};}
   }
   scrollTo(0,2280);
  });await stable(r);
  const state=()=>r.evaluate(()=>({y:Math.round(scrollY),history:history.length,hash:location.hash}));
  const before=await state();const b=await A.button(r,2);await b.press("Enter");await r.waitForFunction(()=>review.writes.length===1);const afterFirst=await state();
  await r.evaluate(()=>{review.resolveA=review.resolve;review.rejectA=review.reject;});
  const b2=await A.button(r,3);await b2.press("Enter");
  const field=await A.manual(r);const wanted=await field.inputValue();const writes=await r.evaluate(()=>review.writes.slice());
  assert.notEqual(wanted,writes[0]);assert.equal(writes.length,1,"new automatic write started while old request pending");assert.match(await r.locator(".chapter-share").innerText(),/尚未完成/);
  await r.evaluate(()=>review.resolveA());await stable(r);
  assert.equal(await field.inputValue(),wanted);assert(!await A.success(r),"old success overwrote newer manual URL");
  assert.deepEqual(await r.evaluate(()=>review.persistence),[]);assert.deepEqual(await state(),before);
  out.race={oldSuccessAfterNewRequest:"second selectable URL remains; old automatic write is serialized, no second success",writesToBrowserStores:0,scrollBefore:before.y,scrollAfter:afterFirst.y,historyEntriesBefore:before.history,historyEntriesAfter:afterFirst.history};
  await d.close();await records(out);
 }finally{await h.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
