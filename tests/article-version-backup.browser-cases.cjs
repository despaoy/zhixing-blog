// #36: all files, origins, data and user-data directories below are disposable.
'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {chromium}=require('playwright'),{readRaw,writeRaw,waitQueue,setQuota}=require('./draft-idb-probe.cjs');
const key='zx-article-versions-v1',lock='zx-article-drafts-v1',priv='zx-drafts',format='zx.articlelog.v1',LIMIT=33554432;
const bytes=x=>Buffer.from(x,'utf8'),file=x=>({name:'历史.json',mimeType:'application/json',buffer:Buffer.isBuffer(x)?x:bytes(x)});
const pack=rows=>JSON.stringify({[format]:rows}),store=rows=>JSON.stringify({version:1,rows}),articles=rows=>JSON.stringify({version:1,articles:rows});
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const row=(id,body=id)=>({id:'v-'+id,source:'pub-'+id,revision:3,created:'2027-01-02T00:00:00.000Z',note:'版本备注:合成',fields:{title:'同题',category:' 生物观察 ',summary:'带 : 和 " 的摘要',body}});
const article=r=>({id:r.source,...r.fields,revision:r.revision,updated:'2027-01-01'});
const status=(p,s)=>p.locator('#versionBackupStatus').filter({hasText:s}).waitFor();
const open=async p=>{await p.locator('#articleVersions').click();await p.locator('#versionSpace').filter({hasText:'份，'}).waitFor();};
async function capture(p,n){await open(p);await p.locator('#versionNote').fill(n);await p.locator('#versionCapture').click();await p.locator('#versionStatus').filter({hasText:'已保留当前编辑框版本'}).waitFor();}
const choose=async(p,data)=>{await p.locator('#versionImport').setInputFiles(data);};
const preview=async(p,rows)=>{await choose(p,file(pack(rows)));await status(p,'导入预览');};
const apply=p=>p.locator('#versionBackupApply').click();
const cancel=p=>p.locator('#versionBackupCancel').click();
async function download(p){await p.locator('#versionExport').click();await status(p,'导出预览');const [dl]=await Promise.all([p.waitForEvent('download'),apply(p)]);return fs.readFileSync(await dl.path());}
const hold=p=>p.evaluate(k=>new Promise(r=>navigator.locks.request(k,()=>new Promise(d=>{window.release36=d;r();}))),lock);
const release=p=>p.evaluate(k=>{release36();return navigator.locks.request(k,()=>{});},lock);
// node:test cleanup hooks run FIFO. Close all owned browser processes before
// removing their user-data directory: open profile files cannot be unlinked on Windows.
const profiles=new WeakMap();
const tmp=t=>{const d=fs.mkdtempSync(path.join(os.tmpdir(),'zhixing-history-'));t.after(async()=>{
  for(const ctx of profiles.get(t)||[])await ctx.close();
  fs.rmSync(d,{recursive:true,force:true,maxRetries:8,retryDelay:100});
});return d;};
module.exports=({test,assert,getBrowser,getOrigin})=>{
  async function setup(t,persist,width=320){
    const origin=getOrigin(),opt={viewport:{width,height:850},serviceWorkers:'block'};
    const ctx=persist?await chromium.launchPersistentContext(persist,{...opt,executablePath:process.env.CHROMIUM_PATH||undefined,headless:true}):await getBrowser().newContext(opt);
    if(persist){const list=profiles.get(t)||[];list.push(ctx);profiles.set(t,list);}
    const attempts=[],errors=[];await ctx.addInitScript(()=>{if(!localStorage.getItem('zx-wall-state'))localStorage.setItem('zx-wall-state','{"id":"manga","auto":false}');});
    await ctx.route('**/*',r=>{const q=r.request(),u=new URL(q.url());attempts.push([u.pathname,q.method()]);if(q.method()!=='GET'||q.postData()!==null||u.origin!==origin||u.search||u.pathname.includes('private36')){errors.push('unexpected '+q.method()+' '+u.pathname);return r.abort();}return r.continue();});
    const p=ctx.pages()[0]||await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(origin+'/#studio');await p.locator('#articleVersions').waitFor();
    t.after(async()=>{await ctx.close();assert.deepEqual(errors,[]);});return {p,ctx,attempts,url:hash=>origin+'/#'+hash};
  }
  test('history backup: exact all-history download across filtered same-title drafts; new persistent profile, restart, independent restore',async t=>{
    const d=tmp(t),A=await setup(t,path.join(d,'A'),1280),p=A.p;
    const one=row('one','\ufeff# 缩进\r\n  原样\r<!-- /private36 -->\n\ud800'),two=row('two','另一篇同题\n'),unrelated=row('unrelated','ONLY-DRAFT-36');
    const anonNote='ONLY-PRIVATE-36';await p.evaluate(([k,s])=>localStorage.setItem(k,JSON.stringify([{local:true,id:'local-36',title:s,category:'私人',body:s,date:'2027-01-01',summary:'',tags:[]}])),[priv,anonNote]);
    await writeRaw(p,lock,articles([one,two,unrelated].map(article)));
    await p.goto(A.url('compose/'+two.source));await capture(p,'同题乙');await p.keyboard.press('Escape');
    await p.goto(A.url('compose/'+one.source));await capture(p,'同题甲');const original=JSON.parse(await readRaw(p,key));
    assert.equal(original.rows.length,2);assert.deepEqual(original.rows.map(r=>r.fields),[one.fields,two.fields]);await p.locator('#versionQuery').fill('同题甲');
    assert.equal(await p.locator('#versionPick option').count(),1);const dirtyHash=await readRaw(p,lock,true),privHash=await readRaw(p,priv,true),checkStart=A.attempts.length;
    await p.locator('#versionExport').click();const summary=await p.locator('#versionBackupStatus').filter({hasText:'全部 2 份'}).innerText();assert.match(summary,/未加密/);
    const [dl]=await Promise.all([p.waitForEvent('download'),apply(p)]);const disk=path.join(d,'backup.json');await dl.saveAs(disk);const data=fs.readFileSync(disk),decoded=JSON.parse(data);assert.match(summary,new RegExp(data.length+' 字节'));assert.equal(dl.suggestedFilename(),'知行札记-文章历史版本-v1.json');
    assert.deepEqual(Object.keys(decoded),[format]);assert.deepEqual(decoded[format],original.rows);assert.equal(data.includes(anonNote),false);assert.equal(data.includes(unrelated.fields.body),false);assert.deepEqual(A.attempts.slice(checkStart),[]);assert.equal(await readRaw(p,lock,true),dirtyHash);assert.equal(await readRaw(p,priv,true),privHash);
    await A.ctx.close();
    const B=await setup(t,path.join(d,'B'));const local=article(row('other','本机同名稿，非来源'));await writeRaw(B.p,lock,articles([local]));
    await open(B.p);await choose(B.p,disk);await status(B.p,'共 2 份；新增 2 份');assert.equal(await readRaw(B.p,key),null);await apply(B.p);await status(B.p,'导入完成');assert.deepEqual(JSON.parse(await readRaw(B.p,key)).rows,original.rows);assert.equal(await readRaw(B.p,lock),articles([local]));assert.equal(await readRaw(B.p,priv),null);
    await B.ctx.close();const C=await setup(t,path.join(d,'B'));await C.p.goto(C.url('compose/'+local.id));await open(C.p);assert.equal(await C.p.locator('#versionPick option').count(),0);
    await C.p.locator('#versionScope').selectOption('all');await C.p.locator('#versionPick').selectOption(original.rows[0].id);await C.p.locator('#versionInspect').click();await C.p.locator('#versionInfo').filter({hasText:one.source}).waitFor();
    await C.p.evaluate(()=>{let n=0;crypto.randomUUID=()=>['one','two','other','restored'][n++];});await C.p.locator('#versionRestore').click();await C.p.locator('#versionStatus').filter({hasText:'已恢复为独立新稿'}).waitFor();
    assert.equal(await C.p.locator('#versionNew').getAttribute('href'),'#compose/pub-restored');const [rest,old]=JSON.parse(await readRaw(C.p,lock)).articles;assert.deepEqual(old,local);assert.equal(rest.revision,1);for(const k in one.fields)assert.equal(rest[k],one.fields[k]);assert.equal(await readRaw(C.p,key),store(original.rows));assert.ok(await C.p.locator('#versionDialog').evaluate(e=>e.scrollWidth<=e.clientWidth));t.diagnostic('fresh profile A → B → reopen B; bytes='+data.length+' sha256='+sha(data));
  });
  test('history backup: exact duplicate no-op even with reordered keys; conflicting ID blocks entire mixed file',async t=>{
    const {p}=await setup(t),a=row('a'),b=row('b');const original=JSON.stringify({rows:[a],version:1},null,1);await writeRaw(p,key,original);await open(p);
    const eq=Object.fromEntries(Object.entries(a).reverse());await preview(p,[eq]);await status(p,'新增 0 份，完全重复 1 份，编号冲突 0 份');await apply(p);await status(p,'导入完成');assert.equal(await readRaw(p,key),original);
    for(const diff of [{note:'碰撞'}, {source:b.source},{created:'2027-01-01T00:00:00.000Z'},{revision:4},{fields:{...a.fields,summary:a.fields.summary+' '}}]){
      await preview(p,[b,{...a,...diff}]);await status(p,'编号冲突 1 份');assert.ok(await p.locator('#versionBackupApply').isDisabled());assert.equal(await readRaw(p,key),original);await cancel(p);
    }
    await preview(p,[eq,b]);await apply(p);await status(p,'导入完成：新增 1 份，完全重复 1 份');assert.equal(await readRaw(p,key),store([b,a]));
  });
  test('history backup: malformed UTF-8, duplicate object keys & rows, invalid provenance or wrong collection leave first store absent',async t=>{
    const {p}=await setup(t),a=row('a');await open(p);
    const docs=[Buffer.from([0xc3,0x28]),'',pack([a]).slice(0,-2),pack([a,a]),pack([{...a,source:null}]),pack([{...a,revision:0}]),pack([{...a,extra:1}]),pack([{...a,created:'2027-02-31T00:00:00.000Z'}]),pack([{...a,fields:{...a.fields,extra:1}}]),pack([a]).replace('"note":','"note":"1","note":'),JSON.stringify({format:'zhixing.article-drafts',version:1,articles:[article(a)]}),'[]',store([a]),JSON.stringify({'zx.articlelog.v2':[a]})];
    for(const doc of docs){await choose(p,file(doc));await status(p,'无法准备备份');assert.ok(await p.locator('#versionBackupActions').isHidden());assert.equal(await readRaw(p,key),null);}
    await preview(p,[a]);await cancel(p);assert.equal(await readRaw(p,key),null);
    await writeRaw(p,key,'{"version":99,"rows":[]}');await p.locator('#versionStatus').filter({hasText:'格式异常'}).waitFor();assert.ok(await p.locator('#versionImport').isDisabled());assert.equal(await readRaw(p,key),'{"version":99,"rows":[]}');
  });
  test('history backup: concurrent tabs merge atomic additions; queued conflict/vanished duplicate invalidates whole approval',async t=>{
    const {p,ctx,url}=await setup(t),q=await ctx.newPage();await q.goto(url('studio'));await Promise.all([open(p),open(q)]);
    const a=row('a'),b=row('b'),c=row('c'),d=row('d');await Promise.all([preview(p,[a,b]),preview(q,[b,c])]);await Promise.all([apply(p),apply(q)]);await Promise.all([status(p,'导入完成'),status(q,'导入完成')]);
    const db=JSON.parse(await readRaw(q,key));assert.deepEqual(db.rows.map(x=>x.id).sort(),[a.id,b.id,c.id]);assert.equal(db.rows.length,3);
    for(const [incoming,concurrent] of [[[d],{...db,rows:[...db.rows,{...d,note:'其他页写入'}]}],[[b,d],{...db,rows:[a,c]}]]){
      await writeRaw(q,key,JSON.stringify(db));await preview(p,incoming);await hold(q);await apply(p);await waitQueue(q,lock,1);await writeRaw(q,key,JSON.stringify(concurrent));await release(q);await status(p,'整批未写');assert.equal(await readRaw(q,key),JSON.stringify(concurrent));
    }
    await p.locator('#versionExport').click();await status(p,'导出预览');await writeRaw(q,key,store([a,b,c]));await apply(p);await status(p,'请重新预览全部版本');assert.equal(await readRaw(q,key),store([a,b,c]));
  });
  test('history backup: Escape/cancel/rapid leave and Back withdraw queued import, repeated activation delivers once',async t=>{
    const {p,ctx,url}=await setup(t),q=await ctx.newPage();await q.goto(url('studio'));await open(p);
    const a=row('a');for(const action of ['cancel','escape','away']){
      await preview(p,[a]);await hold(q);await apply(p);await waitQueue(q,lock,1);
      if(action==='cancel')await cancel(p);
      if(action==='escape')await p.keyboard.press('Escape');
      if(action==='away'){await p.evaluate(()=>{document.querySelector('[data-nav=about]').click();history.back();});await p.waitForURL('**/#studio');}
      await release(q);assert.equal(await readRaw(q,key),null);if(action!=='cancel')await open(p);
    }
    await preview(p,[a]);await hold(q);await p.locator('#versionBackupApply').evaluate(e=>{e.click();e.dispatchEvent(new MouseEvent('click'));});await waitQueue(q,lock,1);await release(q);await status(p,'导入完成：新增 1 份');assert.equal(await readRaw(q,key),store([a]));assert.equal(await readRaw(q,lock),null);
  });
  test('history backup: native IDB quota abort retains old bytes, repeat succeeds; missing Web Locks read-only export',async t=>{
    // A renderer with a warm bucket can still spend its existing grant after a CDP
    // quota override. Restart the actual profile so this is a real IDB abort.
    const dir=path.join(tmp(t),'quota'),warm=await setup(t,dir);
    const a=row('a'),b=row('b',crypto.randomBytes(128*1024).toString('base64')),old=store([a]);
    await writeRaw(warm.p,key,old);await warm.ctx.close();
    const {p}=await setup(t,dir);await open(p);await preview(p,[b]);
    await p.evaluate(k=>{window.native36=[];const create=IDBDatabase.prototype.transaction;
      IDBDatabase.prototype.transaction=function(...args){const tx=create.apply(this,args);if(this.name===k+'-tx-v1'&&tx.mode==='readwrite'){
        tx.addEventListener('abort',()=>native36.push(tx.error?.name));tx.addEventListener('complete',()=>native36.push('complete'));}return tx;};
    },key);
    const reset=await setQuota(p,1);try{await apply(p);await status(p,'空间不足');assert.equal(await readRaw(p,key),old);
      assert.deepEqual(await p.evaluate(()=>native36),['QuotaExceededError']);t.diagnostic('cold existing ledger: native IndexedDB QuotaExceededError, old raw identical');}finally{await reset();}
    await preview(p,[b]);await apply(p);await status(p,'导入完成');const after=await readRaw(p,key,true);
    await p.evaluate(()=>Object.defineProperty(navigator,'locks',{value:undefined,configurable:true}));await preview(p,[row('c')]);await apply(p);await status(p,'Web Locks');assert.equal(await readRaw(p,key,true),after);assert.deepEqual(JSON.parse(await download(p))[format],[b,a]);assert.equal(await readRaw(p,lock),null);
  });
  test('history backup: exact 32 MiB roundtrip and actual file/merged-ledger one-byte overflow; no eviction',async t=>{
    const {p}=await setup(t),{p:q}=await setup(t),dir=tmp(t),a=row('large'),extra=row('small','');a.fields.body='\ufeff测\r\n"\\\ud800';a.fields.body+='x'.repeat(LIMIT-Buffer.byteLength(pack([a])));
    const data=pack([a]),name=path.join(dir,'exact.json');assert.equal(Buffer.byteLength(data),LIMIT);fs.writeFileSync(name,data);
    await open(p);await choose(p,name);await status(p,'合并后 '+LIMIT+' / '+LIMIT+' 字节');await apply(p);await status(p,'导入完成');const digest=await readRaw(p,key,true);assert.equal(digest,sha(store([a])));
    const full=await download(p);assert.equal(full.length,LIMIT);assert.equal(sha(full),sha(data));
    const too=path.join(dir,'plus-one.json');fs.writeFileSync(too,Buffer.concat([full,Buffer.from(' ')]));await choose(p,too);await status(p,'单文件最大 32 MiB');assert.equal(await readRaw(p,key,true),digest);
    // Each standalone file is legal. Their exact stored UTF-8 sum is LIMIT + 1.
    const overhead=Buffer.byteLength(store([extra,{...a,fields:{...a.fields,body:''}}]))-Buffer.byteLength(store([{...a,fields:{...a.fields,body:''}}]));
    a.fields.body=a.fields.body.slice(0,-(overhead-1));assert.equal(Buffer.byteLength(store([extra,a])),LIMIT+1);fs.writeFileSync(name,pack([a]));
    await open(q);await choose(q,name);await status(q,'导入预览');await apply(q);await status(q,'导入完成');const before=await readRaw(q,key,true);await preview(q,[extra]);await status(q,'合并后 '+(LIMIT+1));assert.ok(await q.locator('#versionBackupApply').isDisabled());assert.equal(await readRaw(q,key,true),before);assert.equal(await readRaw(p,key,true),digest);t.diagnostic('exact limit='+LIMIT+' re-export SHA256='+sha(full)+'; refused '+(LIMIT+1)+' file and merged collection');
  });
};
