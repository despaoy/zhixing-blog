"use strict";
const {launch,fixtures,fixtureID,assert,readTitle,records}=require("./harness.cjs"),A=require("./ui.cjs");
(async()=>{const s=fixtures.normal[3],lines=fixtures.normal;fixtures.peers=[lines[0],s,s,lines[5]];fixtures.peersMoved=[lines[0],lines[1],s,s,lines[5]];fixtures.peerGone=[lines[0],s,lines[5]];
 const h=await launch(process.argv[2],{fixture:true,variant:"peers"});
 try{const c=await h.context(320),p=await c.newPage();p.setDefaultTimeout(2500);
 await p.goto(h.url+"#post/"+fixtureID);await readTitle(p);const links=[];
 for(const i of [1,2]){await(await A.button(p,i)).press("Enter");await p.waitForFunction(n=>review.writes.length===n,links.length+1);links.push(new URL(await p.evaluate(()=>review.writes.at(-1))).hash);}
 assert.notEqual(...links);
 const lands=[];for(const [off,link] of links.entries()){const r=await c.newPage();await r.goto(h.url+link);await readTitle(r);
  const index=await r.evaluate(()=>[...document.querySelectorAll("#articleBody h2")].indexOf(document.activeElement));assert.equal(index,off+1);lands.push(index+1);await r.close();}
 const fallback=[];for(const revised of ["peersMoved","peerGone"]){h.variant.name=revised;for(const hash of links){const r=await c.newPage();await r.goto(h.url+hash);assert.equal(await readTitle(r),"隔离科研文章");assert(await A.stale(r));assert.equal(await A.selectedOptional(r),null);await r.close();}fallback.push(revised);}
 h.variant.name="single";const short=await c.newPage();await short.goto(h.url+"#post/"+fixtureID);await readTitle(short);
 await(await A.button(short,0)).press("Enter");await short.waitForFunction(()=>review.writes.length===1);
 const address=await short.evaluate(()=>review.writes[0]),reader=await c.newPage();await reader.goto(address);await readTitle(reader);
 const selected=await A.selected(reader);assert.equal(await selected.text(),"单页短注");assert.equal(await selected.nextElement(),"只含一句。");
 await records({freshLinks:links,physicalSections:lands,oldLinksRejectedFor:fallback,opensCorrectArticle:true,shortPublicSection:{title:await selected.text(),readable:true}});
 }finally{await h.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
