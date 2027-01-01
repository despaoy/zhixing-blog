"use strict";
// Run from the checked-out evidence folder. Pass that checkout's dist, or another numbered archive.
const {launch,headRx,fixtureID,stable,readTitle,metrics,assert,records,only}=require("./harness.cjs");
const A=require("./ui.cjs");
const {createHash}=require("node:crypto"),fs=require("node:fs"),path=require("node:path");
const dist=process.argv[2];if(!dist)throw Error("Pass a dist directory");
const checks=[],problems=[],detail={};let ctx;
const hs=p=>p.locator("#articleBody").locator(headRx);
const y=p=>p.evaluate(()=>Math.round(scrollY));
const expLabel="隔离科研文章";
const stock="point-dg";
let h;
async function check(name,fn){
 if(only&&!name.includes(only))return;
 try{await fn();checks.push(name);process.stderr.write(".");}catch(e){problems.push({name,message:String(e.message).split("\n").slice(0,4).join(" ")});process.stderr.write("X");}
 finally {await ctx?.close();ctx=null;}
}
async function context(width=1200,mode="ok"){ctx=await h.context(width,mode);const p=await ctx.newPage();p.setDefaultTimeout(12000);p.setDefaultNavigationTimeout(45000);return p;}
async function stockOpen(p){
 await p.goto(h.url+"#articles");const a=p.locator('#posts a[href="#post/'+stock+'"]');await a.click();await readTitle(p);
}
async function load(p,hash,query=""){await p.goto(h.url+query+hash);await readTitle(p);}
function canonical(url,cleanID=fixtureID){
 const u=new URL(url);
 assert.equal(u.origin,new URL(h.url).origin);assert.equal(u.pathname,new URL(h.url).pathname);
 assert.equal(u.username+u.password+u.search,"");assert(u.hash.includes(cleanID));
 assert(!/private-needle|unique-secret|hidden-state|private-key|::|:~:text/iu.test(decodeURIComponent(u.hash)));
 return u.hash;
}
async function copy(p,index){
 const prev=await p.evaluate(()=>review.writes.length);
 const currentURL=p.url(),entries=await p.evaluate(()=>history.length);
 const button=await A.button(p,index);await button.focus();await button.press("Enter");
 await p.waitForFunction(n=>review.writes.length>n,prev,{timeout:10000});
 const url=await p.evaluate(()=>review.writes.at(-1));assert.equal(p.url(),currentURL);assert.equal(await p.evaluate(()=>history.length),entries);
 return url;
}
async function landing(p,hash,marker){
 await load(p,hash);await stable(p);
 const current=await A.selected(p);
 assert.equal(await current.nextElement(),marker+"。");
 const hit=await metrics(p,current.sel);assert(hit.hit&&!hit.wide&&hit.top>=hit.bar-1&&hit.bottom<=hit.viewport+1,JSON.stringify(hit));return hit;
}
async function privacy(h){
 const shape=await h.evaluate(()=>({hash:location.hash,state:history.state,review:review.writes,selection:document.getSelection().toString()}));return JSON.stringify(shape);
}
(async()=>{
 const inputFiles=["app.js","reading-chapters.js","note-render.css","note-render.js"];detail.productSha256=Object.fromEntries(inputFiles.map(s=>[s,createHash("sha256").update(fs.readFileSync(path.join(dist,s))).digest("hex")]));
 h=await launch(dist,{fixture:true});try{
 detail.chromium=h.browser.version();
 for(const width of [1280,320]){
 await check("stock: public catalogue to real article to fresh link at "+width,async()=>{
  const p=await context(width);await stockOpen(p);
  const n=await hs(p).count();assert(n>=1);const idx=Math.min(n-1,1);
  const raw=await copy(p,idx),hash=canonical(raw,stock);const r=await ctx.newPage();
  await r.goto(raw);await readTitle(r);
  const actual=await A.selected(r),want=await hs(p).nth(idx).evaluate(e=>e.textContent);
  assert.equal(await actual.text(),want);
  const hit=await metrics(r,actual.sel);assert(hit.hit&&hit.top>=hit.bar-1&&hit.bottom<=hit.viewport+1&&!hit.wide,JSON.stringify(hit));
  detail["stock"+width]={heads:n,hash,hit};
 });
 await check("same-name Chinese and TeX: separate public links, target visible and keyboard reading at "+width,async()=>{
  const p=await context(width);await load(p,"#post/"+fixtureID,"?search=private-needle");
  const links=[];for(const i of [1,2,3,4]) links.push(canonical(await copy(p,i)));
  assert.equal(new Set(links).size,4);const r=await ctx.newPage(),hits=[];
  let i=0;for(const label of ["formula first","duplicate first","duplicate second","formula second"])hits.push(await landing(r,links[i++],label));
  // PageDown should advance the visual position after focusing the section.
  const y0=await y(r);await r.keyboard.press("PageDown");await r.waitForFunction(old=>scrollY>old+80,y0);
  detail["duplicates"+width]={links,hits};
 });
 await check("history: distinct visits, progress and cold reload at "+width,async()=>{
  const p=await context(width);await load(p,"#post/"+fixtureID);
  const hash=canonical(await copy(p,3));await p.evaluate(()=>scrollTo(0,460));await stable(p);const old=await y(p);
  await landing(p,hash,"duplicate second");const at=await y(p);
  await p.evaluate(()=>scrollBy(0,395));await stable(p);const progressed=await y(p);assert(progressed>at+350);
  await p.evaluate(()=>location.hash="about");await p.getByRole("heading",{name:"关于知行札记",exact:true}).waitFor();
  await p.goBack();await readTitle(p);const back=await y(p);assert(Math.abs(back-progressed)<=2,JSON.stringify({back,progressed,at}));
  await p.goBack();await readTitle(p);const prior=await y(p);assert(Math.abs(prior-old)<=2,JSON.stringify({prior,old}));
  await p.goForward();await readTitle(p);assert(Math.abs(await y(p)-progressed)<=2);
  await p.reload();await readTitle(p);const hit=await A.selected(p);assert.equal(await hit.nextElement(),"duplicate second。");const reload=await y(p);
  detail["history"+width]={normalVisit:old,anchorAt:at,anchorProgress:progressed,back,prior,reload};
 });
 }
 await check("copy receipt: success after fulfillment only; no navigation",async()=>{
  const p=await context(320,"pending");await load(p,"#post/"+fixtureID);
  const url=await copy(p,2);assert(!await A.success(p),"premature success");
  await p.evaluate(()=>review.resolve());await A.waitSuccess(p);assert(await A.success(p));
  assert.deepEqual(await p.evaluate(()=>review.legacy),[]);detail.fulfilled={success:true,clean:!!canonical(url)};
 });
 for(const mode of ["reject","throw","missing"]){
 await check("manual fallback via keyboard: "+mode,async()=>{
  const p=await context(320,mode);await load(p,"#post/"+fixtureID,"?q=private-needle");
  const b=await A.button(p,4);await b.focus();await b.press("Enter");
  const field=await A.manual(p);const txt=await field.inputValue();const hash=canonical(txt);
  assert(await field.evaluate(e=>!e.disabled&&e.readOnly&&e===document.activeElement&&e.selectionStart===0&&e.selectionEnd===e.value.length),"manual URL not focusable/selected");
  assert(!await A.success(p),"failure relabeled as copied");assert.equal(await p.evaluate(()=>review.writes.length),mode==="missing"?0:1);
  const r=await ctx.newPage();await landing(r,hash,"formula second");
  detail["manual"+mode]={selectable:true,success:false,systemClipboard:false};
 });}
 await check("delayed denial after navigation never exposes private or stale controls",async()=>{
  const p=await context(320,"pending");await load(p,"#post/"+fixtureID);
  await copy(p,2);await p.evaluate(()=>location.hash="write");await p.locator("#body").waitFor();await p.locator("#body").fill("unique-secret");
  await p.evaluate(()=>review.reject(new Error("late denial")));await stable(p);
  assert.equal(await p.locator("#body").inputValue(),"unique-secret");assert.equal(await A.countCopy(p),0);
  assert.equal(await A.visibleManualCount(p),0);assert(!await A.success(p));
 });
 await check("actual local saved note and unsaved article draft have no share actions",async()=>{
  const p=await context();await p.goto(h.url+"#write");
  const body="## hidden-state\n\n"+"非公开测试。".repeat(90)+"\n\n## private-key";
  await p.locator("#title").fill("private-needle");await p.locator("#body").fill(body);await p.locator("#editor button[type=submit]").click();
  await p.waitForURL(/#post\//);await readTitle(p);assert.equal(await A.countCopy(p),0);
  const privateID=new URL(p.url()).hash.slice(6);
  const sections=await hs(p).count();assert.equal(sections,2);
  await p.goto(h.url+"#compose");await p.locator("#articleTitle").fill("private-needle");
  await p.locator("#articleSource").fill(body);await p.locator("#articlePreview").click();
  await p.locator("#articleProof[open]").waitFor();assert.equal(await A.countCopy(p),0);assert.equal(await p.evaluate(()=>review.writes.length),0);
  await p.locator("#returnToDraft").click();assert.equal(await p.locator("#articleSource").inputValue(),body);
  await load(p,"#post/"+fixtureID);const hash=canonical(await copy(p,2));
  await p.goto(h.url+hash.replace(fixtureID,privateID));await stable(p);
  assert(!await p.getByText(/private-needle|hidden-state|private-key/).count(),"forged chapter route shows a private record");
  assert.equal(await A.countCopy(p),0);detail.private={notesChapters:sections,linkControls:0,forgedPublicRouteRejected:true};
 });
 await check("scope: private filters and unrelated URL query excluded from public share",async()=>{
  const p=await context();await p.goto(h.url+"?s=private-needle#notebook");await p.locator("#search").fill("hidden-state");
  await p.locator('a[data-nav="articles"]').click();await p.locator("#search").fill("隔离科研");
  await p.locator('#posts a[href="#post/'+fixtureID+'"]').click();await readTitle(p);
  const hash=canonical(await copy(p,2));assert(!decodeURIComponent(hash).includes("隔离科研"));
  assert(!JSON.stringify(await p.evaluate(()=>history.state)).includes("hidden-state"));
 });
 await check("route parsing: malformed public selector returns same public post; unfamiliar IDs stay public-only",async()=>{
  const p=await context();await load(p,"#post/"+fixtureID);const hash=canonical(await copy(p,2));const prefix=hash.slice(0,hash.lastIndexOf("/")+1);
  const cases=[];for(const suffix of ["not-a-section","%E0%A4%A","__proto__","constructor","x/not-valid",""]){
   await p.goto(h.url+prefix+suffix);const title=await readTitle(p);assert.equal(title,expLabel,suffix);assert.equal(await A.stale(p),true,"no notice: "+suffix);cases.push(suffix);
  }
  detail.malformed=cases;
 });
 await check("obsolete citations: duplicate insertion, reorder, delete or rename never selects wrong section",async()=>{
  const p=await context(320);h.variant.name="normal";await load(p,"#post/"+fixtureID);
  const old=canonical(await copy(p,3));const results={};
  try{
   for(const name of ["insert","reorder","sameInsert","deleted","renamed"]){
    h.variant.name=name;const r=await ctx.newPage();await r.goto(h.url+old);assert.equal(await readTitle(r),expLabel);
    const target=await A.selectedOptional(r);
    if(target){
     assert.equal(await target.nextElement(),"duplicate second。","WRONG SECTION on "+name);
     assert.notEqual(name,"deleted");assert.notEqual(name,"renamed");results[name]="still correct";
    } else {assert(await A.stale(r),"no same-article recovery on "+name);results[name]="same-article fallback";}
    await r.close();
   }
  }finally{h.variant.name="normal";}
  detail.obsolete=results;
 });
 await check("no heading or source-only: stale citation remains in correct article",async()=>{
  const p=await context();await load(p,"#post/"+fixtureID);const hash=canonical(await copy(p,3));
  const results={};
  try{
   for(const name of ["none","source","single"]){
    h.variant.name=name;const r=await ctx.newPage();await r.goto(h.url+hash);assert.equal(await readTitle(r),expLabel);
    assert(await A.stale(r));assert.equal(await A.selectedOptional(r),null);
    results[name]={headings:await hs(r).count(),shareControls:await A.countCopy(r)};await r.close();
   }
  }finally{h.variant.name="normal";}
  detail.boundaries=results;
 });
 assert.deepEqual(h.errors,[]);assert.deepEqual(h.requests,[]);detail.externalRequests=h.requests;detail.pageErrors=h.errors;
 }finally{await h.close();}
 await records({checks,problems,detail});if(problems.length)process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1;});
