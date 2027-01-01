// #23. Controlled localStorage *reads* model a renderer that still has its
// previous view. Lock grants, IDB, localStorage writes and downloads are real.
// The source test is intentionally limited to synthetic local records.
'use strict';
const fs=require('node:fs');
const {readRaw,writeRaw,waitQueue}=require('./draft-idb-probe.cjs');
const key='zx-article-drafts-v1',db=key+'-tx-v1';
const row={id:'pub-seed',title:'相同标题',category:'混合',summary:'',body:'旧稿\r\n二行',revision:9,updated:'2026-12-11',extra:{preserve:true}};
const source=JSON.stringify({version:1,articles:[row],extra:'原样扩展'},null,2);
const portable=a=>Object.fromEntries(['id','title','category','summary','body','revision','updated'].map(k=>[k,a[k]]));
const backup=articles=>JSON.stringify({format:'zhixing.article-drafts',version:1,articles:articles.map(portable)});
const legacy=p=>p.evaluate(k=>localStorage.getItem(k),key);
async function hold(holder){await holder.evaluate(k=>new Promise(held=>{navigator.locks.request(k,()=>new Promise(done=>{window.unblock23=done;held()}))}),key)}
module.exports=({test,assert,isolated,go})=>{
 for(const kind of ['new/new','edit/edit','edit/import']) for(const first of [0,1])
  test('article transaction: '+kind+' while second writer sees old v1 bytes, '+first+' first',async t=>{
   const {page:h,context}=await isolated(t);await h.evaluate(([k,v])=>localStorage.setItem(k,v),[key,source]);
   const pages=[await context.newPage(),await context.newPage()];
   await hold(h);
   for(const [i,p] of pages.entries()){
    const importing=kind==='edit/import'&&i===1;
    await go(p,importing?'#studio':kind==='new/new'?'#compose':'#compose/'+row.id);
    if(importing){
     await p.locator('#articleImport').setInputFiles({name:'fixture.json',mimeType:'application/json',buffer:Buffer.from(backup([row,{...row,id:'pub-new',body:'独立新增'}]))});
     await p.locator('#articleBackupStatus').filter({hasText:'预计新增 1 篇，重复 1 篇，冲突 0 篇'}).waitFor();
    }else{
     await p.locator('#articleTitle').fill(row.title);
     await p.locator('#articleSource').fill('未覆盖的源稿 '+i);
    }
    await p.evaluate(([k,v,freeze])=>{
     const get=Storage.prototype.getItem,set=Storage.prototype.setItem,put=IDBObjectStore.prototype.put;
     const real=navigator.locks.request.bind(navigator.locks);let active=false;
     window.trace23={grants:0,cached:0,sets:0,commits:0,puts:0};
     navigator.locks.request=(name,...args)=>{if(name!==k)return real(name,...args);const fn=args.pop();
      return real(name,...args,async lock=>{trace23.grants++;active=true;try{return await fn(lock)}finally{active=false}})};
     Storage.prototype.getItem=function(name){if(this===localStorage&&name===k&&active&&freeze){trace23.cached++;return v}return get.apply(this,arguments)};
     Storage.prototype.setItem=function(name){if(this===localStorage&&name===k)trace23.sets++;return set.apply(this,arguments)};
     IDBObjectStore.prototype.put=function(){if(this.transaction.db.name===k+'-tx-v1'){trace23.puts++;this.transaction.addEventListener('complete',()=>trace23.commits++,{once:true})}return put.apply(this,arguments)};
    },[key,source,i!==first]);
   }
   for(const [n,i] of [first,1-first].entries()){await pages[i].locator(kind==='edit/import'&&i===1?'#articleImportApply':'#articleSave').click();await waitQueue(h,key,n+1)}
   await h.evaluate(k=>{unblock23();return navigator.locks.request(k,()=>{})},key);
   const target=JSON.parse(await readRaw(h,key));
   const traces=await Promise.all(pages.map(p=>p.evaluate(()=>trace23)));
   t.diagnostic(JSON.stringify({kind,first,rows:target.articles.length,revisions:target.articles.map(a=>a.revision),
    storedBodies:target.articles.map(a=>a.body),traces}));
   assert.equal(target.extra,'原样扩展');assert.deepEqual(traces.map(r=>r.grants),[1,1]);
   assert.equal(traces[1-first].cached,0,'second writer must not consult legacy bytes once canonical exists');
   assert.equal(traces.reduce((s,r)=>s+r.sets,0),0,'no writable legacy mirror');
   assert.equal(traces.reduce((s,r)=>s+r.puts,0),kind==='edit/edit'?1:2);
   assert.ok(traces.every(r=>r.puts===r.commits));
   if(kind==='new/new'){
    assert.deepEqual(target.articles.find(a=>a.id===row.id),row);
    assert.deepEqual(target.articles.filter(a=>a.id!==row.id).map(a=>a.body).sort(),['未覆盖的源稿 0','未覆盖的源稿 1']);
    assert.equal(new Set(target.articles.map(a=>a.id)).size,3);
   }else{
    const winner=target.articles.find(a=>a.id===row.id);
    assert.equal(winner.body,'未覆盖的源稿 '+(kind==='edit/edit'?first:0));assert.equal(winner.revision,10);assert.deepEqual(winner.extra,row.extra);
    if(kind==='edit/edit'){
     assert.equal(target.articles.length,1);
     const loser=pages[1-first]; await loser.locator('#studioError').filter({hasText:'其他标签页'}).waitFor();
     assert.equal(await loser.locator('#articleSource').inputValue(),'未覆盖的源稿 '+(1-first));
     const download=loser.waitForEvent('download');await loser.locator('#articleMarkdown').click();
     assert.equal(fs.readFileSync(await(await download).path(),'utf8'),'未覆盖的源稿 '+(1-first));
    }else{
     assert.equal(target.articles.length,2);assert.equal(target.articles.find(a=>a.id==='pub-new').body,'独立新增');
     await pages[1].locator('#articleBackupStatus').filter({hasText:first?'新增 1 篇，重复 1 篇，冲突 0 篇':'新增 1 篇，重复 0 篇，冲突 1 篇'}).waitFor();
    }
   }
   assert.equal(await legacy(h),null);
   await go(h,'#studio');await h.reload();
   const event=h.waitForEvent('download');await h.locator('#articleExport').click();
   assert.deepEqual(JSON.parse(fs.readFileSync(await(await event).path(),'utf8')),JSON.parse(backup(target.articles)));
  });
 test('article transaction: bad canonical JSON can be downloaded exactly, no fallback to valid legacy, IDB failure refuses save',async t=>{
  const {page:p}=await isolated(t);
  const damaged=' \r\n{未能解析 🪴\t';
  await p.evaluate(([k,v])=>localStorage.setItem(k,v),[key,source]);await writeRaw(p,key,damaged);
  await go(p,'#compose');await p.locator('#studioError').filter({hasText:'草稿库格式异常'}).waitFor();
  const event=p.waitForEvent('download');await p.locator('#articleRaw').click();
  assert.equal(fs.readFileSync(await(await event).path(),'utf8'),damaged);
  await p.locator('#articleTitle').fill('保留输入');await p.locator('#articleSource').fill('仍在编辑');
  await p.locator('#articleSave').click();await p.locator('#articleSave:not([disabled])').waitFor();
  assert.equal(await readRaw(p,key),damaged);assert.equal(await legacy(p),source);
  const surrogate=damaged+'\ud800';
  await writeRaw(p,key,surrogate);await p.reload();await p.locator('#articleRaw').waitFor();
  const binary=p.waitForEvent('download');await p.locator('#articleRaw').click();const artifact=await binary;
  assert.match(artifact.suggestedFilename(),/utf16le\.bin$/);
  assert.deepEqual(fs.readFileSync(await artifact.path()),Buffer.from(surrogate,'utf16le'));
  await p.locator('#articleTitle').fill('保留输入');await p.locator('#articleSource').fill('仍在编辑');
  await writeRaw(p,key,source);
  await p.evaluate(name=>{const get=IDBObjectStore.prototype.get;IDBObjectStore.prototype.get=function(){if(this.transaction.db.name===name)throw new DOMException('injected read failure','UnknownError');return get.apply(this,arguments)}},db);
  await p.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await p.locator('#studioError').filter({hasText:'可能不含最新修改'}).waitFor();
  const rescued=p.waitForEvent('download');await p.getByRole('button',{name:'下载升级前旧版文章草稿副本'}).click();
  const legacyCopy=await rescued;assert.match(legacyCopy.suggestedFilename(),/旧版/);
  assert.equal(fs.readFileSync(await legacyCopy.path(),'utf8'),source);
  await p.locator('#articleSave').click();await p.locator('#studioError').filter({hasText:'输入仍保留'}).waitFor();
  assert.equal(await p.locator('#articleSource').inputValue(),'仍在编辑');assert.equal(await legacy(p),source);
  await p.reload();assert.equal(await readRaw(p,key),source);
 });
 test('article transaction: aggregate backup limit refuses one-byte overflow, existing oversized authority has exact raw recovery',async t=>{
  const {page:p}=await isolated(t), cap=32*1024*1024;
  const small={...portable(row),id:'pub-pending',body:'a'};
  const initial={...portable(row),body:''};
  // Use a large multibyte body and adjust the final one or two ASCII bytes.
  const addition=cap+1-Buffer.byteLength(backup([initial,small]));
  const old={...initial,body:'界'.repeat(Math.floor(addition/3))+'s'.repeat(addition%3)};
  assert.equal(Buffer.byteLength(backup([old,small])),cap+1);
  const before=JSON.stringify({version:1,articles:[old]});
  // Build this repetitive corpus in the browser. Shipping >30 MiB each way
  // over CDP tests the automation transport, not the real storage boundary.
  const populate=(oversize)=>p.evaluate(([k,r,s,n,oversize])=>new Promise((res,rej)=>{
   const old={...r,body:'界'.repeat(Math.floor(n/3))+'s'.repeat(n%3)};
   const json=oversize?JSON.stringify({version:1,articles:[s,old],privateExtension:'retained'},null,2):JSON.stringify({version:1,articles:[old]});
   const q=indexedDB.open(k+'-tx-v1',1);q.onerror=()=>rej(q.error);q.onupgradeneeded=()=>q.result.createObjectStore('data');
   q.onsuccess=()=>{const d=q.result,tx=d.transaction('data','readwrite');tx.objectStore('data').put(json,'raw');
    tx.onabort=()=>{d.close();rej(tx.error)};tx.oncomplete=()=>{d.close();res()}};
  }),[key,initial,small,addition,oversize]);
  const hash=x=>require('node:crypto').createHash('sha256').update(x).digest('hex');
  await populate(false);await go(p,'#studio');await p.locator('#articleDraftList a').waitFor();
  const incoming=p.locator('#articleImport');
  await incoming.setInputFiles({name:'small.json',mimeType:'application/json',buffer:Buffer.from(backup([small]))});
  await p.locator('#articleImportApply').click();await p.locator('#articleBackupError').filter({hasText:'32 MiB'}).waitFor();
  assert.equal(await readRaw(p,key,true),hash(before));
  const justFits={...small,body:''};
  await incoming.setInputFiles({name:'exact.json',mimeType:'application/json',buffer:Buffer.from(backup([justFits]))});
  await p.locator('#articleImportApply').click();await p.locator('#articleBackupStatus').filter({hasText:'导入完成'}).waitFor();
  const exported=p.waitForEvent('download');await p.locator('#articleExport').click();const saved=fs.readFileSync(await(await exported).path());
  assert.equal(saved.length,cap);assert.ok(saved.equals(Buffer.from(backup([justFits,old]))));
  // Foreign data might pre-date this budget. It stays readable and can be
  // rescued as actual raw bytes rather than a truncated 'portable' file.
  const foreign=JSON.stringify({version:1,articles:[small,old],privateExtension:'retained'},null,2);
  await populate(true);await p.reload();await p.locator('#articleOversize').waitFor();
  const ev=p.waitForEvent('download');await p.locator('#articleRaw').click();
  assert.ok(fs.readFileSync(await(await ev).path()).equals(Buffer.from(foreign)));
  assert.equal(await readRaw(p,key,true),hash(foreign));
 });

};
