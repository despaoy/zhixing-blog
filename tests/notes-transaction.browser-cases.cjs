// Issue #23: real writer/editor/import UI, native Web Lock and IDB. Only
// the explicit stale-cache cases alter getItem while a lock callback runs.
'use strict';
const fs=require('node:fs');
const {readRaw,writeRaw}=require('./draft-idb-probe.cjs');
module.exports=({test,assert,isolated,go,note})=>{
 const key='zx-drafts';
 const submit=p=>p.locator('#editor button[type=submit]').click();
 const fill=async(p,title,body)=>{await p.locator('#title').fill(title);await p.locator('#body').fill(body)};
 const fresh=async(p)=>JSON.parse(await readRaw(p,key));
 async function exported(p){
  const pending=p.waitForEvent('download');await p.locator('#export').click();
  return JSON.parse(fs.readFileSync(await(await pending).path(),'utf8'));
 }
 async function setUp(t,type,stale){
  const {context,page:holder}=await isolated(t);
  const original=[{...note('one'),body:'原文\r\n一'}, {...note('two'),extra:{unknown:['保留',0]}}];
  const raw=JSON.stringify(original,null,2);
  await holder.evaluate(([key,raw])=>localStorage.setItem(key,raw),[key,raw]);
  const [a,b]=await Promise.all([context.newPage(),context.newPage()]);
  await Promise.all([go(a,'#write/'+original[0].id),go(b,type==='same'?'#write/one':type==='edit'?'#write/two':'#write')]);
  await fill(a,'甲','甲\n改稿A');await fill(b,'乙','乙\n未覆盖B');
  for(const p of [a,b]){
   if(stale)await p.evaluate(([key,raw])=>{
    const get=Storage.prototype.getItem,lock=navigator.locks.request.bind(navigator.locks);let depth=0;
    Storage.prototype.getItem=function(k){return depth&&k===key?raw:get.call(this,k)};
    navigator.locks.request=(name,...args)=>{
     if(name!==key)return lock(name,...args);
     const cb=args.pop();
     return lock(name,...args,async(...a)=>{depth++;try{return await cb(...a)}finally{depth--}});
    };
   },[key,raw]);
  }
  if(stale)await holder.evaluate(k=>new Promise(ready=>{
   navigator.locks.request(k,()=>new Promise(release=>{window.releaseNoteGate=release;ready()}));
  }),key);
  return {context,holder,a,b,original,raw,stale};
 }
 async function pair(f,bFirst,actionB=()=>submit(f.b)){
  const actions=[()=>submit(f.a),actionB];if(bFirst)actions.reverse();
  if(!f.stale)return Promise.all(actions.map(act=>act()));
  const queued=async n=>{
   const deadline=Date.now()+8000;
   for(;;){
    const q=await f.holder.evaluate(async k=>{
     const {held,pending}=await navigator.locks.query();
     return {held:held.filter(x=>x.name===k).map(x=>x.clientId),pending:pending.filter(x=>x.name===k).map(x=>x.clientId)};
    },key);
    if(q.held.length===1&&q.pending.length===n){assert.equal(new Set([...q.held,...q.pending]).size,n+1);return q.pending}
    if(Date.now()>=deadline)throw Error('Native writer lock queue not observed: '+JSON.stringify(q));
    await new Promise(r=>setTimeout(r,15));
   }
  };
  const p1=actions[0](),[first]=await queued(1);const p2=actions[1](),[front]=await queued(2);assert.equal(front,first);
  await f.holder.evaluate(()=>window.releaseNoteGate());await Promise.all([p1,p2]);
 }
 for(const [kind,order,stale] of [['edit',false,false],['edit',false,true],['edit',true,true],['same',false,true],['same',true,true],['import',false,true],['import',true,true]]){
  test('notes transaction: '+(stale?'controlled stale cache ':'natural concurrent ')+kind+' order '+(order?'B-A':'A-B'),async t=>{
   const f=await setUp(t,kind,stale),{context,a,b,original}=f;
   const incoming={...note('restore'),body:'备份\r\n原样',extra:[2,'三']};
   if(kind==='import')b.on('dialog',d=>d.accept());
   await pair(f,order,kind!=='import'?undefined:()=>b.locator('#draftImport').setInputFiles({name:'synthetic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([incoming]))}));
   const winner=kind==='same'&&order?b:a,loser=winner===a?b:a;
   await winner.waitForURL('**/#post/*');
   if(kind==='edit')await b.waitForURL('**/#post/*');
   if(kind==='same'){
    await loser.locator('#saveStatus').filter({hasText:'未保存，输入仍保留'}).waitFor({timeout:3000});
    assert.equal(await loser.locator('#body').inputValue(),order?'甲\n改稿A':'乙\n未覆盖B');
    assert.equal(await loser.locator('#body').isEditable(),true);
   } else if(kind==='import'){
    await b.locator('#draftImportStatus').filter({hasText:'新增 1 篇'}).waitFor();
    assert.equal(await b.locator('#body').inputValue(),'乙\n未覆盖B');
   }
   // Observer has neither writer's injected cache; verify disk + UI/portable
   // export, reload, close and reopen in same disposable browser profile.
   const check=async observer=>{
    await go(observer,'#write');const actual=await fresh(observer);
    assert.equal(actual.length,kind==='import'?3:2);
    const one=actual.find(n=>n.id==='one'),two=actual.find(n=>n.id==='two');
    assert.deepEqual([one.title,one.body],kind==='same'&&order?['乙','乙\n未覆盖B']:['甲','甲\n改稿A']);
    if(kind==='edit')assert.deepEqual([two.title,two.body,two.extra],['乙','乙\n未覆盖B',original[1].extra]);
    else assert.deepEqual(two,original[1]);
    if(kind==='import')assert.deepEqual(actual.find(n=>n.id==='restore'),incoming);
    assert.deepEqual(await exported(observer),actual);return actual;
   };
   const obs=await context.newPage(),actual=await check(obs);await obs.reload();assert.deepEqual(await exported(obs),actual);
   await obs.close();const reopened=await context.newPage();assert.deepEqual(await check(reopened),actual);
  });
 }
 test('notes transaction: failed first migration leaves raw intact, clean retry retires exactly imported bytes',async t=>{
  const {page:p}=await isolated(t),record={...note('legacy'),extra:{nested:'v1'},body:'  原\r\n文 '},raw=JSON.stringify([record],null,2);
  await p.evaluate(([key,raw])=>localStorage.setItem(key,raw),[key,raw]);await go(p,'#write/legacy');
  await p.locator('#summary').fill('只改摘要');
  await p.evaluate(key=>{
   const put=IDBObjectStore.prototype.put;window.livePut=put;
   IDBObjectStore.prototype.put=function(...args){if(this.transaction.db.name===key+'-tx-v1')throw new DOMException('synthetic quota','QuotaExceededError');return put.apply(this,args)};
  },key);
  await submit(p);await p.locator('#saveStatus').filter({hasText:'未保存，输入仍保留'}).waitFor();
  assert.equal(await p.locator('#summary').inputValue(),'只改摘要');assert.equal(await readRaw(p,key),raw);
  assert.equal(await p.evaluate(async k=>(await indexedDB.databases()).some(db=>db.name===k+'-tx-v1'),key),false);
  assert.deepEqual(await exported(p),[record]);await p.evaluate(()=>{IDBObjectStore.prototype.put=window.livePut});
  await submit(p);await p.waitForURL('**/#post/*');await p.reload();await p.locator('#articleBody').waitFor();
  assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),null);
  assert.deepEqual(await fresh(p),[{...record,summary:'只改摘要',date:await p.evaluate(()=>new Date().toLocaleDateString('sv-SE'))}]);
 });
 test('notes transaction: retained different legacy recovery survives reopen; empty canonical store never resurrects it',async t=>{
  const {context,page:p}=await isolated(t),old=JSON.stringify([note('old')],null,2),other=JSON.stringify([note('old-writer')]);
  await p.evaluate(([k,v])=>localStorage.setItem(k,v),[key,old]);await go(p,'#write/old');
  await p.locator('#summary').fill('明确迁移');
  // Simulate an old build changing the legacy bytes AFTER the migration
  // snapshot but before its IDB transaction completes. Never remove those
  // different bytes, and never re-import them as if they were latest.
  await p.evaluate(([k,v])=>{
   const put=IDBObjectStore.prototype.put;
   IDBObjectStore.prototype.put=function(...a){const r=put.apply(this,a);if(this.transaction.db.name===k+'-tx-v1'){
    r.addEventListener('success',()=>localStorage.setItem(k,v),{once:true});IDBObjectStore.prototype.put=put;
   }return r};
  },[key,other]);
  await submit(p);await p.waitForURL('**/#post/*');assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),other);
  const observer=await context.newPage();await go(observer,'#write');
  await observer.getByRole('alert').filter({hasText:'旧版笔记数据尚未清理'}).waitFor();
  assert.deepEqual((await exported(observer)).map(x=>x.id),['old']);
  observer.once('dialog',d=>d.accept());await observer.locator('[data-delete="old"]').click();
  await observer.locator('#draftManager').filter({hasText:'还没有本地笔记'}).waitFor();
  await observer.reload();await observer.locator('#draftManager').filter({hasText:'还没有本地笔记'}).waitFor();
  assert.equal(await observer.evaluate(k=>localStorage.getItem(k),key),other);assert.deepEqual(await fresh(observer),[]);
 });
 test('notes transaction: missing canonical record fails closed and exposes only labelled legacy raw recovery',async t=>{
  const {page:p}=await isolated(t),old=JSON.stringify([note('older-only')],null,2);
  await p.evaluate(([k,v])=>new Promise((resolve,reject)=>{
   localStorage.setItem(k,v);
   const r=indexedDB.open(k+'-tx-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('data');
   r.onsuccess=()=>{r.result.close();resolve()};r.onerror=()=>reject(r.error);
  }),[key,old]);
  await go(p,'#write');await fill(p,'请勿写入','保留此处');
  const warning=p.getByRole('alert').filter({hasText:'升级前的原始笔记备份'});
  await warning.waitFor();await submit(p);await p.locator('#saveStatus').filter({hasText:'未保存，输入仍保留'}).waitFor();
  await warning.waitFor();assert.equal(await p.locator('#body').inputValue(),'保留此处');
  const pending=p.waitForEvent('download');await p.getByRole('button',{name:'下载原始笔记数据'}).click();
  assert.equal(fs.readFileSync(await(await pending).path(),'utf8'),old);
  await assert.rejects(()=>readRaw(p,key),/Missing or invalid/);
 });

 test('notes transaction: two individually valid payloads cannot grow the portable backup past 32 MiB',async t=>{
  const {page:p}=await isolated(t);
  // Intentionally seed an authoritative array at EXACTLY the portable ceiling.
  // Keep the multi-MiB string in the browser rather than shipping over CDP.
  const existing=note('near-cap');
  await p.evaluate(({key,existing})=>new Promise((ok,no)=>{
   const base=JSON.stringify([existing]),remaining=32*1024*1024-new Blob([base]).size;
   existing.body+='a'.repeat(remaining);const exact=JSON.stringify([existing]);
   if(new Blob([exact]).size!==32*1024*1024)throw Error('fixture not exact');
   const r=indexedDB.open(key+'-tx-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('data');
   r.onsuccess=()=>{const db=r.result,tx=db.transaction('data','readwrite');tx.objectStore('data').put(exact,'raw');tx.oncomplete=()=>{db.close();ok()};tx.onabort=()=>no(tx.error)};
   r.onerror=()=>no(r.error);
  }),{key,existing});
  await go(p,'#write');await fill(p,'第二篇','完整原稿仍在');await submit(p);
  await p.getByRole('alert').filter({hasText:'合并后超过 32 MiB'}).waitFor();
  assert.equal(await p.locator('#body').inputValue(),'完整原稿仍在');
  const download=p.waitForEvent('download');await p.locator('#export').click();
  const bytes=fs.readFileSync(await(await download).path());assert.equal(bytes.length,32*1024*1024);
  const rows=JSON.parse(bytes);assert.equal(rows.length,1);assert.equal(rows[0].id,existing.id);
 });
 test('notes transaction: malformed raw UTF-16 can be rescued without Unicode replacement',async t=>{
  const {page:p}=await isolated(t);
  const corrupt='{invalid:'+String.fromCharCode(0xd800)+'!';await writeRaw(p,key,corrupt);await go(p,'#write');
  const pending=p.waitForEvent('download');await p.getByRole('button',{name:'下载原始笔记数据'}).click();const file=await pending;
  assert.match(file.suggestedFilename(),/\.utf16le\.bin$/);
  assert.deepEqual(fs.readFileSync(await file.path()),Buffer.from(corrupt,'utf16le'));
  assert.equal(await readRaw(p,key),corrupt);
 });
};
