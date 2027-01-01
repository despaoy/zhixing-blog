"use strict";
const {launch,fixtureID,readTitle,assert,records}=require("./harness.cjs"),A=require("./ui.cjs");
(async()=>{
 const h=await launch(process.argv[2],{fixture:true});
 try{const log={};
 for(const math of [true,false]){
  const c=await h.context(320);if(!math)await c.addInitScript(()=>{const original=CSS.supports.bind(CSS);CSS.supports=(...a)=>a[0]==="math-style"?false:original(...a);});
  const p=await c.newPage();p.setDefaultTimeout(2500);
  await p.goto(h.url+"#post/"+fixtureID);await readTitle(p);
  const b=await A.button(p,4);await b.press("Enter");
  const href=await p.evaluate(()=>review.writes.at(-1)); const hash=new URL(href).hash;
  log[math?"math":"source"]={hash,display:await p.locator("#articleBody p .math-inline").last().evaluate(e=>e.className),text:await p.locator("#articleBody p .math-inline").last().textContent()};
  if(!math){
   await p.goto(h.url+log.math.hash);await readTitle(p);
   log.cross={stale:await A.stale(p),landed:!!await A.selectedOptional(p)};
  }
  await c.close();
 }
 await records(log);assert.equal(log.math.hash,log.source.hash,"same source must not depend on browser's math support");assert.deepEqual(log.cross,{stale:false,landed:true});
 }finally{await h.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
