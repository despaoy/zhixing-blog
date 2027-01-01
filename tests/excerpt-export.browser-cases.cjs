'use strict';
const fs=require('node:fs/promises'),crypto=require('node:crypto'),md=require('../dist/vendor/markdown-it.min.js')({html:true,linkify:true});
const {readRaw,writeRaw}=require('./draft-idb-probe.cjs');
module.exports=({test,assert,getBrowser,getOrigin,note})=>{
 const key='zx-drafts',a='source-private-a',b='source-private-b',title='同名论文',captured='摘录时的篇名',wall='zx-wall-state';
 const q=(i,source=a)=>({...note('local-private-'+i,'笔记标题非出处-PRIVATE'),summary:'摘要-PRIVATE',date:'日期-PRIVATE',body:'PRIVATE-THOUGHT-'+i,excerpt:{v:1,title:i===0?captured:title,articleId:source,text:'原文'+i+'🪴'}});
 const long='\r\n  '+ '`'.repeat(12)+'\r\n  '+'~'.repeat(17)+'\r<!-- comment -->\n'+
  '![示例](https://do-not-fetch.invalid/figure) <img src=https://do-not-fetch.invalid/photo>\r\n'+'文😀'.repeat(15000)+'\t全文末尾\r\n';
 const rows=Array.from({length:15},(_,i)=>q(i));
 rows[14].excerpt.text=long;rows[14].body="`".repeat(35)+'\r\n'+long+'PRIVATE-THOUGHT-14';
 rows.splice(5,0,q('namesake',b),{...note('local-ordinary','普通笔记-PRIVATE'),body:'ORDINARY-SECRET'});
 const sourceRows=r=>r.filter(n=>n.excerpt?.articleId===a);
 const sources=[a,b].map(id=>({...note(id,title),local:false}));
 const ctl=(p,name='')=>p.locator('#excerptExport'+name);
 const status=p=>ctl(p,'Status');
 async function open(p){
  await ctl(p).focus();await ctl(p).press('Enter');
  await p.waitForFunction(()=>document.querySelector('#excerptExportThoughts')===document.activeElement);
  assert.ok(!await ctl(p,'Thoughts').isChecked());
 }
 async function choose(p,index=0){
  await p.locator('#excerptReview > summary').waitFor();
  if(!await p.locator('#excerptReview').evaluate(e=>e.open))await p.locator('#excerptReview > summary').press('Enter');
  await p.locator('#excerptSource').selectOption(String(index));
  await ctl(p).waitFor();
 }
 async function download(p){
  const ready=p.waitForEvent('download');await ctl(p,'Confirm').press('Enter');const dl=await ready;assert.equal(await dl.failure(),null);
  assert.equal(dl.suggestedFilename(),'知行札记-来源摘录.md');
  return fs.readFile(await dl.path());
 }
 async function setup(t,width,fixture=rows,canonical=true){
  const origin=getOrigin(),raw=JSON.stringify(fixture);
  const ctx=await getBrowser().newContext({viewport:{width,height:780},storageState:{cookies:[],origins:[{origin,localStorage:[
   {name:key,value:canonical?JSON.stringify([q('LEGACY-MUST-NOT-APPEAR')]):raw},{name:wall,value:JSON.stringify({id:'manga',auto:false})}]}]}});
  t.after(()=>ctx.close());
  await ctx.route('**/*',async route=>{
   const url=new URL(route.request().url());if(url.origin!==origin)return route.abort();
   if(url.pathname!=='/app.js')return route.continue();
   const response=await route.fetch();await route.fulfill({response,body:(await response.text()).replace('const categories=',()=>'initial.unshift(...'+JSON.stringify(sources)+');\nconst categories=')});
  });
  await ctx.addInitScript(()=>{
   window.writeCalls=[];window.readerCalls=0;
   for(const [proto,n,filter] of [[Storage.prototype,'setItem',()=>true],[Storage.prototype,'removeItem',()=>true],[Storage.prototype,'clear',()=>true],[IDBObjectStore.prototype,'put',()=>true],[IDBObjectStore.prototype,'delete',()=>true],[IDBDatabase.prototype,'transaction',args=>args[1]==='readwrite']]){
    const fn=proto[n];proto[n]=function(...args){if(filter(args))writeCalls.push(n);return fn.apply(this,args)};
   }
   const orig=IDBObjectStore.prototype.get;
   IDBObjectStore.prototype.get=function(...args){if(this.transaction.db.name==='zx-drafts-tx-v1'){
    readerCalls++;if(window.denyNotesRead)throw new DOMException('Injected read fault','NotReadableError');
   }return orig.apply(this,args)};
  });
  const other=await ctx.newPage();await other.goto(origin+'/manga.css');
  if(canonical)await writeRaw(other,key,raw);
  const p=await ctx.newPage(),requests=[],errors=[],downloads=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('request',req=>requests.push(req.url()));p.on('download',d=>downloads.push(d));
  await p.goto(origin+'/#notebook');await choose(p);
  await p.waitForFunction(()=>document.querySelector('#wallStatus')?.textContent==='当前壁纸：漫画手账');
  await p.evaluate(()=>{writeCalls.length=0});requests.length=0;
  t.after(()=>assert.deepEqual(errors,[]));return {p,other,requests,downloads,raw};
 }
 const digest=buf=>crypto.createHash('sha256').update(buf).digest('hex');
 function inspectBytes(buf,group,include){
  const text=buf.toString('utf8');
  assert.ok(Buffer.from(text).equals(buf),'valid UTF-8');
  assert.doesNotMatch(text,/source-private|local-private|local-ordinary|namesake|笔记标题非出处|日期-PRIVATE|摘要-PRIVATE|ORDINARY-SECRET|LEGACY-MUST|#post\//);
  if(!include)assert.doesNotMatch(text,/PRIVATE-THOUGHT|我的想法/);
  const expected=[title,...group.flatMap(n=>[n.excerpt.title,n.excerpt.text,...(include?[n.body]:[])])];
  for(const raw of expected)assert.notEqual(buf.indexOf(Buffer.from('\n'+raw+'\n')),-1,'exact field bytes including CRLF/tail');
  // Also parse the actual downloaded file using an HTML-enabled Markdown reader.
  // Markdown normalizes CR line endings, whereas the byte checks above do not.
  assert.deepEqual(md.parse(text,{}).filter(t=>t.type==='fence').map(t=>t.content),expected.map(s=>s.replace(/\r\n?|\n/g,'\n')+'\n'));
  assert.doesNotMatch(md.render(text),/<(?:a |img\b|script\b)/);
 }
 for(const [width,canonical] of [[320,true],[1280,false]])test('excerpt export download: complete source across pages, real bytes, optional thoughts, keyboard '+width,async t=>{
  const {p,requests,downloads,raw}=await setup(t,width,rows,canonical),group=sourceRows(rows);
  assert.equal(await p.locator('#excerptGroupStatus').textContent(),'共 15 条摘录');await p.locator('#excerptPage').selectOption('1');assert.equal(await p.locator('#excerptReviewRows section').count(),3);
  assert.equal(await p.locator('#excerptReviewRows blockquote').count(),2,'last long record is collapsed');
  const before=await p.evaluate(()=>[JSON.stringify({...localStorage}),location.href,history.length]);
  await open(p);assert.match(await ctl(p,'Scope').textContent(),/同名论文.*全部 15 条摘录.*所有分页/);
  assert.match(await ctl(p,'Privacy').textContent(),/不含私人想法/);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
  const plain=await download(p);inspectBytes(plain,group,false);
  await open(p);await ctl(p,'Thoughts').press('Space');assert.match(await ctl(p,'Privacy').textContent(),/转发/);
  const annotated=await download(p);inspectBytes(annotated,group,true);
  await open(p);await ctl(p,'Thoughts').press('Space');await ctl(p,'Thoughts').press('Escape');
  assert.ok(!await ctl(p,'Panel').isVisible());assert.equal(await p.evaluate(()=>document.activeElement.id),'excerptExport');
  assert.equal(downloads.length,2);assert.deepEqual(requests,[]);assert.deepEqual(await p.evaluate(()=>writeCalls),[]);
  assert.deepEqual(await p.evaluate(()=>[JSON.stringify({...localStorage}),location.href,history.length]),before);
  assert.equal(await readRaw(p,key),raw);assert.equal(await p.evaluate(async()=> (await indexedDB.databases()).some(d=>d.name==='zx-drafts-tx-v1')),canonical);
  t.diagnostic(JSON.stringify({width,canonical,whole:15,visible:3,plain:[plain.length,digest(plain)],annotated:[annotated.length,digest(annotated)],writes:0,requests:0}));
 });
 // Write from a second real same-origin page WITHOUT posting a notification.
 // Confirmation must not rely on focus, storage events, BC or rendered rows.
 async function silent(p,raw){await p.evaluate(raw=>new Promise((resolve,reject)=>{
  const r=indexedDB.open('zx-drafts-tx-v1');r.onsuccess=()=>{const db=r.result,t=db.transaction('data','readwrite');t.objectStore('data').put(raw,'raw');t.oncomplete=()=>{db.close();resolve()};t.onabort=()=>reject(t.error)};
 }),raw)}
 for(const kind of ['add','delete','other-page-quote','capture-title','same-count-new-id','thought-even-when-off','move-to-namesake','unrelated'])test('excerpt export confirmation: silent authoritative '+kind,async t=>{
  const {p,other,downloads}=await setup(t,320);await open(p);
  const changed=structuredClone(rows),target=changed.at(-1);
  if(kind==='add')changed.push(q('new'));
  else if(kind==='delete')changed.pop();
  else if(kind==='other-page-quote')target.excerpt.text+='改';
  else if(kind==='capture-title')target.excerpt.title+='改';
  else if(kind==='same-count-new-id')target.id+='new';
  else if(kind==='thought-even-when-off')target.body+='改';
  else if(kind==='move-to-namesake')target.excerpt.articleId=b;
  else changed.find(n=>!n.excerpt).body+='无关';
  const newRaw=JSON.stringify(changed);await silent(other,newRaw);
  if(kind==='unrelated')inspectBytes(await download(p),sourceRows(changed),false);
  else{
   await ctl(p,'Confirm').press('Enter');await status(p).filter({hasText:/重新核对|已发起本地下载|无法核对/}).waitFor();
   assert.match(await status(p).textContent(),/重新核对/);
   assert.ok(!await ctl(p,'Panel').isVisible());assert.equal(downloads.length,0);
   await p.waitForFunction(n=>document.querySelector('#excerptGroupStatus')?.textContent==='共 '+n+' 条摘录',sourceRows(changed).length);
   await open(p);inspectBytes(await download(p),sourceRows(changed),false);
  }
  assert.equal(await readRaw(p,key),newRaw);assert.deepEqual(await p.evaluate(()=>writeCalls),[]);
 });
 test('excerpt export confirmation: read failure does not export stale canonical, readable legacy, or mutate either',async t=>{
  const {p,other,downloads,raw}=await setup(t,1280);await open(p);
  const legacy=await p.evaluate(()=>localStorage.getItem('zx-drafts'));
  await p.evaluate(()=>{denyNotesRead=true});await ctl(p,'Confirm').click();await status(p).filter({hasText:/无法核对|已发起本地下载/}).waitFor();assert.match(await status(p).textContent(),/无法核对/);
  assert.equal(downloads.length,0);assert.equal(await readRaw(other,key),raw);assert.equal(await p.evaluate(()=>localStorage.getItem('zx-drafts')),legacy);
  assert.deepEqual(await p.evaluate(()=>writeCalls),[]);
 });
 test('excerpt export confirmation: Unicode errors on selected data and object URL failure are read-only; unchecked private text not encoded',async t=>{
  const r=rows.map(n=>structuredClone(n));r[0].body='\ud800';
  const {p,raw,downloads}=await setup(t,320,r);
  await open(p);inspectBytes(await download(p),sourceRows(r),false);
  await open(p);await ctl(p,'Thoughts').check();await ctl(p,'Confirm').click();
  await status(p).filter({hasText:'不完整的 Unicode'}).waitFor();assert.equal(downloads.length,1);
  await open(p);await p.evaluate(()=>{window.revoked=false;const revoke=URL.revokeObjectURL.bind(URL);URL.revokeObjectURL=v=>{revoked=true;revoke(v)};
   HTMLAnchorElement.prototype.click=function(){throw new Error('synthetic click denied')}
  });
  await ctl(p,'Confirm').click();await status(p).filter({hasText:'无法核对笔记或发起下载'}).waitFor();await p.waitForFunction(()=>window.revoked);
  assert.equal(downloads.length,1);assert.equal(await readRaw(p,key),raw);assert.deepEqual(await p.evaluate(()=>writeCalls),[]);
 });
 async function hold(dbPage){
  await dbPage.evaluate(()=>new Promise((held,reject)=>{
   const r=indexedDB.open('zx-drafts-tx-v1');r.onerror=()=>reject(r.error);
   r.onsuccess=()=>{
    const db=r.result,tx=db.transaction('data','readwrite'),store=tx.objectStore('data');
    window.releaseReader=false;window.holdDone=new Promise(finish=>{tx.oncomplete=()=>{db.close();finish()};tx.onabort=()=>{db.close();finish()}});
    function tick(){const g=store.get('synthetic-probe');g.onsuccess=()=>{held();if(!window.releaseReader)tick()}}tick();
   }
  }));
 }
 for(const action of ['cancel','switch','collapse','leave','pagehide'])test('excerpt export confirmation: queued real IDB read abandoned on '+action,async t=>{
  const {p,other,raw,downloads}=await setup(t,320);await open(p);await ctl(p,'Thoughts').check();await hold(other);
  const calls=await p.evaluate(()=>readerCalls);
  try{
   await ctl(p,'Confirm').click();await p.waitForFunction(n=>readerCalls>n,calls);
   if(action==='cancel')await ctl(p,'Cancel').press('Enter');
   if(action==='switch')await p.locator('#excerptSource').selectOption('1');
   if(action==='collapse')await p.locator('#excerptReview > summary').press('Enter');
   if(action==='leave'){await p.locator('[data-nav=articles]').click();await p.getByRole('heading',{name:'全部文章',exact:true}).waitFor()}
   if(action==='pagehide')await p.evaluate(()=>dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})));
  }finally{await other.evaluate(()=>{releaseReader=true;return holdDone})}
  assert.equal(await readRaw(p,key),raw);
  await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  assert.equal(downloads.length,0);assert.ok(!await ctl(p,'Panel').isVisible());assert.deepEqual(await p.evaluate(()=>writeCalls),[]);
  if(action==='switch'){await open(p);assert.match(await ctl(p,'Scope').textContent(),/全部 1 条摘录/)}
 });
 test('excerpt export confirmation: notified same-source change closes old opt-in; missing/future records stay separate and unverified',async t=>{
  const r=[q(0),q(1,'removed-private'),q(2,''),q(3,'')];r[3].excerpt.v=2;
  const {p,other,downloads}=await setup(t,1280,r);await open(p);await ctl(p,'Thoughts').check();
  const next=[{...q(55),body:'另一次记录'},...r];
  await writeRaw(other,key,JSON.stringify(next));
  await status(p).filter({hasText:'重新核对'}).waitFor();assert.ok(!await ctl(p,'Panel').isVisible());assert.equal(downloads.length,0);
  for(let i=1;i<=3;i++){
   await p.locator('#excerptSource').selectOption(String(i));await open(p);
   assert.match(await ctl(p,'Scope').textContent(),/来源无法核对.*全部 1 条/);
   const text=(await download(p)).toString();assert.match(text,/未能在当前目录核对/);
   assert.ok(text.includes('\n'+r[i].excerpt.text+'\n'));assert.doesNotMatch(text,/source-private|removed-private|local-private|PRIVATE|原文55/);
  }
  assert.deepEqual(await p.evaluate(()=>writeCalls),[]);
 });
};
