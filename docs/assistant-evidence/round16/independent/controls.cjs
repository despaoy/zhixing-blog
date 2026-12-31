const {source,assert,fs,path,sha,nav,row,st,dk,pk,record,pText,seeds,records,title,bodyA,dirtyA,openContext,launch,dlBytes}=require('./common.cjs');
const asset=p=>p.getByRole('button',{name:/导出.*Markdown/i});
const wallpaperDigest=async p=>p.evaluate(async()=>{const rows=await new Promise((resolve,reject)=>{const r=indexedDB.open('zx-wallpapers',1);r.onsuccess=()=>{const db=r.result,t=db.transaction('images'),req=t.objectStore('images').getAll();t.oncomplete=()=>{db.close();resolve(req.result);};t.onerror=()=>reject(t.error);};r.onerror=()=>reject(r.error);});return Promise.all(rows.map(async ({id,name,blob})=>[id,name,blob.size,[...new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()))].map(b=>b.toString(16).padStart(2,'0')).join('')]));});
launch(async(browser,port)=>{
 const s=await openContext(browser,port,320),{p,context,origin,requests,downloads,blocked,errors}=s;
 try{
 const privateNote=JSON.parse(seeds[pk])[0];privateNote.id='pub-a';const rawPriv=JSON.stringify([privateNote]);
 const long='原文小节。\r\n'.repeat(24000)+'\t EOF  ';
 const raw=JSON.stringify({version:1,articles:[{...records[1],body:long,summary:'屏幕摘要不应导出',extension:'独立存储扩展'},records[0]],irrelevant:'不得导出的内部字段'},null,2);
 await p.evaluate(([dk,raw,pk,priv])=>{localStorage.setItem(dk,raw);localStorage.setItem(pk,priv);},[dk,raw,pk,rawPriv]);
 await p.locator('#wallSettings').click();await p.locator('#wallUpload').setInputFiles({name:'WALL-SENTINEL-914.webp',mimeType:'image/webp',buffer:fs.readFileSync(path.join(source,'wallpapers','sakura.webp'))});
 await p.locator('.wall-item').filter({hasText:'WALL-SENTINEL-914.webp'}).waitFor();await p.locator('#wallClose').click();const wallBefore=await wallpaperDigest(p);assert.equal(wallBefore.length,1);assert.equal(wallBefore[0][1],'WALL-SENTINEL-914.webp');
 await nav(p).click();await row(p,'pub-a').click();const before=await st(p);await p.locator('#articlePreview').click();
 const feedback=await p.locator('#articleProof').innerText();assert(feedback.includes('排版上限'));await p.locator('#returnToDraft').click();
 const n=requests.length;const d=await dlBytes(p,()=>asset(p).click());assert.deepEqual(d.bytes,Buffer.from(long));assert.equal(requests.length,n);assert.deepEqual(await st(p),before);assert.deepEqual(await wallpaperDigest(p),wallBefore);
 console.log('LARGE_REAL_DOWNLOAD',JSON.stringify({bytes:d.len,sha:d.sha256,filename:d.file,privateID:privateNote.id,wallpaper:wallBefore.map(([i,n,sz,h])=>[n,sz,h]),equalStores:true,withoutTruncation:true}));
 // Queue a real save, ascertain that natural button action stays disabled; leave before releasing lock; return to the parked edit.
 const other=await context.newPage();await other.goto(origin+'/#studio');await other.evaluate(k=>new Promise(ready=>navigator.locks.request(k,()=>new Promise(resolve=>{window.releaseTestLock=resolve;ready();}))),dk);
 const text='未保存且排队｜正文\n$0$\n\n';await p.locator('#articleSource').fill(text);await p.locator('#articleSave').click();
 await p.waitForFunction(async k=>(await navigator.locks.query()).pending.some(l=>l.name===k),dk);assert(await asset(p).isDisabled());assert.equal(downloads.length,1);
 await nav(p).click();await other.evaluate(()=>window.releaseTestLock());await other.evaluate(k=>navigator.locks.request(k,()=>{}),dk);
 assert.deepEqual(await st(p),before);await p.locator('#returnEdit').click();assert.equal(await p.locator('#articleSource').inputValue(),text);
 const d2=await dlBytes(p,()=>asset(p).click());assert.deepEqual(d2.bytes,Buffer.from(text));assert.deepEqual(await st(p),before);assert.deepEqual(await wallpaperDigest(p),wallBefore);
 // Import preview exists: single export neither applies nor clears the separate queue.
 const importBody='只在待导入 JSON 存在，不能串入正文',imported=record('pub-pending','同名新稿',importBody);
 const file={format:'zhixing.article-drafts',version:1,articles:[imported]};
 await p.locator('#articleImport').setInputFiles({name:'import.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
 await p.locator('#articleBackupStatus').filter({hasText:'预计新增 1 篇'}).waitFor();const backupState=await p.locator('#articleBackupStatus').innerText();
 const d3=await dlBytes(p,()=>asset(p).click());assert.deepEqual(d3.bytes,Buffer.from(text));assert.equal(await p.locator('#articleBackupStatus').innerText(),backupState);assert((await p.locator('#articleImportApply').isVisible()));assert.deepEqual(await st(p),before);assert.deepEqual(await wallpaperDigest(p),wallBefore);
 await p.locator('#articleImportCancel').click();await p.locator('#articleTitle').focus();await p.keyboard.press('Enter');await p.locator('#studioStatus').filter({hasText:'已保存到当前入口'}).waitFor();
 assert.equal(downloads.length,3);const saved=await st(p);assert.equal(JSON.parse(saved[dk]).articles[0].body,text);assert.equal(saved[pk],before[pk]);assert.deepEqual(await wallpaperDigest(p),wallBefore);
 assert.deepEqual(blocked,[]);assert.deepEqual(errors,[]);console.log('CONTROL_PASS',JSON.stringify({queuedDisablesExport:true,parkedSource:d2.sha256,bytes:d2.len,pendingImportPreserved:true,nativeSaveDidNotDownload:true,localOnly:true}));
 }finally{await context.close();}
}).catch(e=>{console.error(e);process.exitCode=1;});
