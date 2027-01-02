'use strict';
// Two disposable Chromium profiles, same localhost origin, synthetic data only.
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict'),{chromium}=require('playwright');
(async()=>{const root=path.resolve(process.env.BASELINE_DIST||path.join(__dirname,'../baseline/dist'));
 const server=http.createServer((q,r)=>{const p=path.join(root,new URL(q.url,'http://localhost').pathname.replace(/^\/$/,'/index.html'));if(!fs.existsSync(p)){r.writeHead(404).end();return;}fs.createReadStream(p).pipe(r);});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const site='http://127.0.0.1:'+server.address().port+'/';
 const br=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{const a=await br.newContext(),p=await a.newPage();await p.goto(site+'#compose');await p.locator('#articleTitle').fill('合成未发布草稿');await p.locator('#articleSource').fill('原稿内容');await p.locator('#articleSave').click();await p.waitForURL('**/#compose/pub-*');
 await p.locator('#articleSource').fill('历史专用正文36');await p.locator('#articleVersions').click();await p.locator('#versionNote').fill('仅历史备注36');await p.locator('#versionCapture').click();await p.locator('#versionStatus').filter({hasText:'已保留'}).waitFor();
 const stale=await p.locator('#versionDialog').innerText();assert.match(stale,/不随文章草稿 JSON 导出/);assert.equal(await p.locator('#versionDialog input[type=file]').count(),0);
 await p.goto(site+'#studio');await p.locator('#articleExport').waitFor();const [d]=await Promise.all([p.waitForEvent('download'),p.locator('#articleExport').click()]);const raw=fs.readFileSync(await d.path());const backup=JSON.parse(raw);assert.equal(backup.articles.length,1);assert.ok(!raw.toString().includes('仅历史备注36'));
 const fresh=await br.newContext(),q=await fresh.newPage();await q.goto(site+'#studio');await q.locator('#articleImport').setInputFiles({name:'drafts.json',mimeType:'application/json',buffer:raw});await q.locator('#articleImportApply').click();await q.locator('#articleBackupStatus').filter({hasText:'导入完成'}).waitFor();
 await q.locator('#articleVersions').click();const count=await q.locator('#versionSpace').filter({hasText:'0 份'}).innerText();console.log(JSON.stringify({sha:'e48aa84',browser:br.version(),sourceHistoryCount:1,fileScope:Object.keys(backup.articles[0]),draftImportOnFreshProfile:1,historyCountAfterDraftImport:count,historyFileInputCount:0,versionNoteWasInDraftBackup:false}));}
 finally{await br.close();server.close();}})().catch(e=>{console.error(e);process.exitCode=1});
