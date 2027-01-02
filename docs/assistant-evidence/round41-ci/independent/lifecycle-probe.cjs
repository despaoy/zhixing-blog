// Synthetic-only regression oracle. Run against an unaltered checkout or a candidate:
// NODE_PATH=<PW>/node_modules CHROMIUM_PATH=<headless> node lifecycle-probe.cjs /absolute/checkout baseline|candidate
'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{chromium}=require('playwright');
const root=path.resolve(process.argv[2]),base=process.argv[3]==='baseline';
const {staticServer}=require(path.join(root,'tests/reader-http.cjs'));
const {readRaw,writeRaw,waitQueue}=require(path.join(root,'tests/draft-idb-probe.cjs'));
const server=staticServer(path.join(root,'dist')), K='zx-drafts';
const key=i=>i.toString(16).padStart(32,'0'), edge=(id,i,blocked)=>({id,key:key(i),...(blocked?{blocked:true}:{})});
const note=(id,i,to=[])=>({id:'review41-'+id,title:'合成审查41-'+id,body:'SYNTHETIC_PRIVATE_BODY_41_'+id,summary:'合成摘要',category:'生活日常',tags:[],date:'2026-12-01',local:true,noteLinks:{v:1,key:key(i),to}});
const rows=[note('src',1,[edge('review41-missing',2),edge('review41-alias',3),edge('review41-blocked',4,true),edge('review41-othermissing',5),edge('review41-live',6)]),note('alias',30),note('blocked',4),note('live',6)];
const raw=JSON.stringify(rows),m='#noteLinkReview',s=m+' summary',list='#repairRows li', nb='我的私人笔记';
let browser,url,pass=0,fail=0;
const shot=p=>p.locator(m).evaluate(b=>({open:b.open,rows:b.querySelectorAll('#repairRows li').length,oldReady:!!b.querySelector('p, #repairRows'),status:!!b.querySelector('#repairStatus'),work:!!b.querySelector('#repairQuery')}));
async function surface(p,hash,heading){assert.equal(new URL(p.url()).hash,hash);await p.locator('#content').getByRole('heading',{name:heading,exact:true}).first().waitFor()}
const to=(p,h)=>p.evaluate(hash=>location.hash=hash,h);
async function openPanel(p){await p.locator(s).click();await p.locator(list).first().waitFor();assert.equal(await p.locator(list).count(),4)}
async function preview(p){await p.locator(list).first().getByRole('button',{name:'处理这条关联'}).click();await p.getByRole('button',{name:'预览解除关联',exact:true}).click();await p.getByRole('button',{name:'确认解除关联',exact:true}).waitFor()}
async function test(name,fn){
 const context=await browser.newContext(),p=await context.newPage(),errors=[];
 context.setDefaultTimeout(4500);p.on('pageerror',e=>errors.push(e.message));
 try{
  await p.goto(url);await p.locator('.hero-link').waitFor();await writeRaw(p,K,raw);await to(p,'#notebook');await surface(p,'#notebook',nb);
  const out=await fn(p,context);assert.deepEqual(errors,[]);console.log(JSON.stringify({name,pass:true,...out}));pass++;
 }catch(e){console.log(JSON.stringify({name,pass:false,error:String(e?.stack||e).split('\n').slice(0,8)}));fail++}
 finally{await context.close()}
}
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));url='http://127.0.0.1:'+server.address().port+'/';
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
 console.log(JSON.stringify({type:'environment',version:browser.version(),node:process.version,playwright:require('playwright/package.json').version,mode:base?'baseline':'candidate'}));
 await test('deferred-native-toggle separates permanent paragraph from populated report',async p=>{
  await p.evaluate(()=>{
   const b=document.getElementById('noteLinkReview'),f=b.ontoggle;
   if(typeof f!=='function')throw Error('update the hold instrumentation for this implementation');
   b.ontoggle=function(e){window.reviewCaptured={event:e,fn:f,box:this}};
  });
  await p.locator(s).click();await p.waitForFunction(()=>!!window.reviewCaptured);
  const held=await shot(p);assert.equal(held.open,true);assert.equal(held.oldReady,true);
  if(base)assert.equal(held.rows,0);
  const real=await p.evaluate(()=>{
   const {box,fn,event}=window.reviewCaptured;box.ontoggle=fn;fn.call(box,event);
   return {trusted:event.isTrusted,type:event.type};
  });assert.deepEqual(real,{trusted:true,type:'toggle'});
  const ready=await shot(p);assert.equal(ready.rows,4);
  await p.locator(list).last().evaluate(e=>e.remove());const under=await shot(p);
  assert.equal(under.rows,3);assert.throws(()=>assert.equal(under.rows,4),{name:'AssertionError'});
  assert.equal(await readRaw(p,K),raw);return {held,ready,real,missingOneDetectedWithFirstRowStillPresent:true};
 });
 for(const initiallyOpen of [false,true])await test('native summary '+(initiallyOpen?'close':'open')+' and departure in one task; real Back preserves what user chose',async p=>{
  if(initiallyOpen){await openPanel(p);await preview(p)}
  const changed=await p.evaluate(()=>{
   const b=document.getElementById('noteLinkReview');window.toggleLog=[];
   b.addEventListener('toggle',e=>toggleLog.push(e.type));
   const before=b.open;b.querySelector('summary').click();const after=b.open;
   location.hash='#write/review41-src';return {before,after,sameTaskToggleEvents:toggleLog.length};
  });
  assert.deepEqual(changed,{before:initiallyOpen,after:!initiallyOpen,sameTaskToggleEvents:0});
  await p.locator('#body').fill('UNSAVED_REVIEW_FIXTURE');await p.goBack();await surface(p,'#notebook',nb);await p.locator(s).waitFor();
  const back=await shot(p);assert.equal(back.open,base?initiallyOpen:!initiallyOpen);assert.equal(back.work,false);
  assert.equal(await p.getByRole('button',{name:'确认解除关联',exact:true}).count(),0);
  if(back.open){await p.locator(list).first().waitFor();assert.equal(await p.locator(list).count(),4)}
  else assert.equal(back.rows,0);
  await p.goForward();await p.locator('#body').waitFor();assert.equal(await p.locator('#body').inputValue(),'UNSAVED_REVIEW_FIXTURE');
  assert.equal(await readRaw(p,K),raw);return {changed,back,parkedInputExact:true,privateBytesExact:true};
 });
 await test('two actual public and private search inputs share an ID, results must follow mounted public scope',async p=>{
  await openPanel(p);
  const during=await p.evaluate(title=>{
   document.querySelector('[data-nav="articles"]').click();
   const search=document.querySelector('#search');search.value=title;search.dispatchEvent(new Event('input',{bubbles:true}));
   return {hash:location.hash,scope:search.getAttribute('aria-label'),oldNegative:!document.querySelector('#content').textContent.includes('正在打开'),rows:document.querySelectorAll('#posts .post').length,hasPrivate:!!document.querySelector('#noteLinkReview')};
  },rows[0].title);
  // JS observation in the navigating task, NOT a claim of a rendered private frame on a public surface.
  assert.deepEqual(during,{hash:'#articles',scope:'搜索私人笔记',oldNegative:true,rows:1,hasPrivate:true});
  await surface(p,'#articles','全部文章');const pub=p.getByRole('searchbox',{name:'搜索文章',exact:true});
  assert.ok(await p.locator('#posts .public-post').count()>0);await pub.fill(rows[0].title);
  assert.equal(await p.locator('#count').textContent(),'0 篇文章');assert.equal(await p.locator('#posts .post').count(),0);
  const checked=[];for(const [h,hd] of [['#home','最近文章'],['#archive','文章归档'],['#about','关于知行札记'],['#post/point-dg','三维点云域泛化：从问题出发']]){
   await to(p,h);await surface(p,h,hd);assert.equal(await p.locator(m).count(),0);
   const text=await p.locator('#content').innerText();for(const mark of [rows[0].id,rows[0].body,rows[0].title])assert.equal(text.includes(mark),false);
   checked.push(h);
  }
  // Sensitivity control: readiness remains true when a synthetic private panel is appended
  // to a fully mounted public surface. The independent forbidden-widget check must still fail.
  await p.evaluate(()=>{let d=document.createElement('details');d.id='noteLinkReview';document.querySelector('#content').append(d)});
  await surface(p,'#post/point-dg','三维点云域泛化：从问题出发');const n=await p.locator(m).count();assert.equal(n,1);
  assert.throws(()=>assert.equal(n,0),{name:'AssertionError'});return {during,mountedPublicSearchHits:0,checked,syntheticPanelDetected:true};
 });
 await test('empty list is not loader, permanent status, or unreadable storage',async p=>{
  await to(p,'#articles');await surface(p,'#articles','全部文章');await writeRaw(p,K,'[]');
  await p.evaluate(()=>{
   const orig=window.readDrafts;if(typeof orig!=='function')throw Error('expected classic script read boundary');
   window.readDrafts=async function(inspect){
    const result=await orig(inspect);if(inspect){window.readDrafts=orig;await new Promise(r=>window.releaseResult41=r)}return result;
   };location.hash='#notebook';
  });
  await p.waitForFunction(()=>typeof window.releaseResult41==='function');const loading=await p.evaluate(()=>({text:document.querySelector('#content').textContent,rows:document.querySelectorAll('#repairRows li').length,boxes:document.querySelectorAll('#noteLinkReview').length}));
  assert.deepEqual(loading,{text:'正在打开…',rows:0,boxes:0});await p.evaluate(()=>releaseResult41());await surface(p,'#notebook',nb);
  await p.locator(s).click();await p.locator(m).getByText('没有发现失效的关联。',{exact:true}).waitFor();assert.equal(await p.locator(list).count(),0);
  await writeRaw(p,K,'{INVALID_SYNTHETIC');await p.locator(m).getByText('暂时无法读取笔记，不能核对关联。',{exact:true}).waitFor();assert.equal(await p.locator(list).count(),0);assert.equal(await readRaw(p,K),'{INVALID_SYNTHETIC');
  return {loading,explicitEmpty:true,explicitReadError:true};
 });
 await test('real pending article editor transaction: outgoing private text and stale confirm gone before destination is ready',async(p,c)=>{
  const q=await c.newPage();await q.goto(url);const a='zx-article-drafts-v1',articleRaw=JSON.stringify({version:1,articles:[]});
  await writeRaw(q,a,articleRaw);await openPanel(p);await preview(p);const stale=await p.getByRole('button',{name:'确认解除关联',exact:true}).elementHandle();
  await q.evaluate(k=>new Promise((resolve,reject)=>{
   const req=indexedDB.open(k+'-tx-v1');req.onerror=()=>reject(req.error);
   req.onsuccess=()=>{const db=req.result,tx=db.transaction('data','readwrite'),os=tx.objectStore('data');
    window.h41={held:true,turns:0,ended:false};tx.oncomplete=()=>{h41.ended=true;db.close()};
    function tick(){const get=os.get('raw');get.onsuccess=()=>{h41.turns++;resolve();if(h41.held)tick()}}tick();
   };
  }),a);
  try{
   await p.evaluate(k=>{window.a41={issued:0,done:0};const original=IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction=function(...args){const tx=original.apply(this,args);if(this.name===k+'-tx-v1'&&tx.mode==='readonly'&&location.hash==='#compose'){a41.issued++;tx.addEventListener('complete',()=>a41.done++)}return tx};location.hash='#compose';
   },a);
   await p.waitForFunction(()=>a41.issued>0);const at=await p.evaluate(()=>({issued:a41.issued,done:a41.done,content:document.getElementById('content').textContent,privateControls:document.querySelectorAll('#noteLinkReview,#repairStatus,#repairRows,#repairQuery,#repairTarget').length}));
   assert.ok(at.issued>0);assert.equal(at.done,0);assert.equal(at.content,'正在打开…');assert.equal(at.privateControls,0);
   assert.equal(await stale.evaluate(e=>{e.click();return e.isConnected}),false);assert.equal(await readRaw(q,K),raw);
   const held=await q.evaluate(()=>h41.held&&!h41.ended&&h41.turns>0);assert.equal(held,true);
  }finally{await q.evaluate(()=>h41.held=false);await q.waitForFunction(()=>h41.ended)}
  await p.locator('#articleTitle').waitFor();assert.equal(await p.locator(m).count(),0);assert.equal(await readRaw(p,K),raw);
  return {readerIssuedBeforeRelease:true,readerSettledBeforeRelease:false,privateControlsPending:0,staleClickUnchanged:true,actualEditorMounted:true};
 });
 await test('stale detached confirm cannot act after same visit is remounted',async p=>{
  await openPanel(p);await preview(p);const old=await p.getByRole('button',{name:'确认解除关联',exact:true}).elementHandle();
  await to(p,'#articles');await surface(p,'#articles','全部文章');await p.goBack();await surface(p,'#notebook',nb);await p.locator(list).first().waitFor();
  assert.equal(await old.evaluate(el=>{el.click();return el.isConnected}),false);assert.equal(await p.locator(list).count(),4);assert.equal(await readRaw(p,K),raw);
  await preview(p);await p.getByRole('button',{name:'确认解除关联',exact:true}).click();await p.locator('#repairStatus').filter({hasText:'已解除这一条'}).waitFor();
  const expected=structuredClone(rows);expected[0].noteLinks.to.shift();assert.deepEqual(JSON.parse(await readRaw(p,K)),expected);return {staleUnchanged:true,explicitFreshRemovedExactlyOne:true};
 });
 await test('real queued write cancelled on public departure, no resurrected confirm',async(p,c)=>{
  const q=await c.newPage();await q.goto(url);await openPanel(p);await preview(p);
  await q.evaluate(k=>new Promise(ok=>navigator.locks.request(k,()=>new Promise(r=>{window.releaseLock41=r;ok()}))),K);
  try{await p.getByRole('button',{name:'确认解除关联',exact:true}).click();await waitQueue(p,K,1);
   await to(p,'#about');await surface(p,'#about','关于知行札记');await waitQueue(p,K,0)}
  finally{await q.evaluate(()=>releaseLock41())}
  assert.equal(await readRaw(q,K),raw);await p.goBack();await surface(p,'#notebook',nb);await p.locator(list).first().waitFor();
  assert.equal(await p.locator(list).count(),4);assert.equal(await p.getByRole('button',{name:'确认解除关联',exact:true}).count(),0);
  return {pendingBefore:1,pendingAfter:0,privateBytesExact:true};
 });
 console.log(JSON.stringify({pass,fail}));if(fail)process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();server.close()});
