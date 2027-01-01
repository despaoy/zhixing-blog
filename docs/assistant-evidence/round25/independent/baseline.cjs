"use strict";
const {launch,headRx,fixtureID,stable,readTitle,assert,records}=require("./harness.cjs");
(async()=>{
const h=await launch(process.argv[2],{fixture:true});try{
const c=await h.context(),p=await c.newPage(),base={};await p.goto(h.url+"#articles");
for(const id of ["anime-sample","life-sample","point-dg","rwkv-key","lora","reading"]){
 await p.goto(h.url+"#post/"+id);await readTitle(p);
 base[id]=await p.locator("#articleBody").locator(headRx).count();
}
await p.goto(h.url+"#post/"+fixtureID);await readTitle(p);
const before=await p.evaluate(()=>({hash:location.hash,history:history.length}));
await p.locator(".chapter-nav summary").press("Enter");
const btn=p.locator(".chapter-nav li button").nth(3);await btn.press("Enter");await stable(p);
const after=await p.evaluate(()=>({hash:location.hash,history:history.length,focused:document.activeElement.textContent,marker:document.activeElement.nextElementSibling.textContent,copyUI:[...document.querySelectorAll("button,a")].filter(b=>/复制.*(节|链)|(节|链).*复制/.test(b.textContent)).length,writeCount:review.writes.length}));
assert.equal(after.hash,before.hash);assert.equal(after.history,before.history);assert.match(after.marker,/duplicate second/);assert.equal(after.copyUI,0);
await p.goto(h.url+"#post/"+fixtureID+"/section/example");await p.locator("#posts").waitFor();
const placeholder=await p.evaluate(()=>({hash:location.hash,article:!!document.querySelector("#articleBody"),crumb:document.querySelector("#crumb").textContent}));
assert.equal(placeholder.article,false);
await records({baseline:"fbb30f8787db6e384fc3ddba333e2efcb9a20c54",browser:h.browser.version(),realHeadings:base,fixtureBefore:before,fixtureAfter:after,unsupportedExtraPath:placeholder,errors:h.errors,externalRequests:h.requests});
}finally{await h.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
