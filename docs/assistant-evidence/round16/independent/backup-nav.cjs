const {assert,nav,row,st,dk,pk,seeds,records,title,bodyA,record,sha,openContext,launch,dlBytes}=require('./common.cjs');
launch(async(browser,port)=>{
const s=await openContext(browser,port,320),{p,context,origin,downloads,blocked,errors}=s;
try{
await nav(p).click();await row(p,'pub-a').click();const other=await context.newPage();await other.goto(origin+'/#studio');const before=await st(p);
const pkg={format:'zhixing.article-drafts',version:1,articles:[record('pub-import','无关文章','不能在导入未获确认时写入库')]};
const preview=async()=>{await p.locator('#articleImport').setInputFiles({name:'example.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(pkg))});await p.locator('#articleBackupStatus').filter({hasText:'预计新增 1 篇'}).waitFor();};
const apply=p.locator('#articleImportApply');
const hold=()=>other.evaluate(k=>new Promise(ready=>navigator.locks.request(k,()=>new Promise(resolve=>{window.releaseHeld=resolve;ready();}))),dk);
const start=async()=>{await preview();await hold();await apply.click();await p.waitForFunction(async k=>(await navigator.locks.query()).pending.some(l=>l.name===k),dk);};
const release=async()=>{await other.evaluate(()=>window.releaseHeld());await other.evaluate(k=>navigator.locks.request(k,()=>{}),dk);};
const compare=async()=>assert.deepEqual(await st(other),before);
await preview();const original=await p.locator('#articleBackupStatus').innerText();const d=await dlBytes(p,()=>p.locator('#articleMarkdown').click());
assert.deepEqual(d.bytes,Buffer.from(bodyA));const current=await p.locator('#articleBackupStatus').innerText();console.log('PREVIEW_COMPARISON',JSON.stringify({original,current,downloadBytes:d.len,apply:await apply.isVisible()}));
assert.equal(current,original);assert(await apply.isVisible());await compare();await p.locator('#articleImportCancel').click();
await start();await nav(p).click();await p.locator('#studioCount').waitFor();await p.goBack();await p.locator('#articleSource').waitFor();await release();await compare();assert(!(await apply.isVisible()));
console.log('HASH_NAVIGATION',JSON.stringify({wentBackToSameEditor:true,oldQueuedImportAbsent:true}));
await start();await p.reload();await p.locator('#articleSource').waitFor();await release();await compare();assert(!(await apply.isVisible()));
console.log('DOCUMENT_RELOAD',JSON.stringify({currentArticleUnchanged:true,oldQueuedImportAbsent:true}));
await start();const beforeQueued=p.locator('#articleBackupStatus');await beforeQueued.filter({hasText:'正在核对'}).waitFor();
const d2=await dlBytes(p,()=>p.locator('#articleMarkdown').click());assert.deepEqual(d2.bytes,Buffer.from(bodyA));assert((await beforeQueued.innerText()).includes('正在核对'));await compare();await release();await p.locator('#articleBackupStatus').filter({hasText:'导入完成'}).waitFor();const after=await st(p);assert.equal(JSON.parse(after[dk]).articles[0].id,'pub-import');assert.equal(after[pk],before[pk]);
assert.equal(downloads.length,2);assert.deepEqual(blocked,[]);assert.deepEqual(errors,[]);
console.log('DOWNLOAD_DURING_AUTHORIZED_QUEUED_IMPORT',JSON.stringify({currentArticle:d2.len,approvedAdditionCommittedOnce:JSON.parse(after[dk]).articles.filter(a=>a.id==='pub-import').length,privateUnchanged:true}));
}finally{await context.close();}
}).catch(e=>{console.error(e);process.exitCode=1;});
