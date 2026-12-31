// Controlled interleaving of a real hash navigation and the shared file input.
// Run from repo root with Node+Playwright and optional CHROMIUM_PATH.
'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(process.argv[2]||'dist');
const key='zx-article-drafts-v1', format='zhixing.article-drafts';
const article=(id,summary,body)=>({id:'pub-'+id,title:'同名合成稿',category:'验收',summary,body,revision:1,updated:'2027-01-01'});
const records=[article('a','甲稿','正文 A'),article('b','乙稿','合成原文\r\n$$x$$\r\n')];
const raw=JSON.stringify({version:1,articles:records}), incoming=article('c','待导入','另一个稿件');
const payload={name:'fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format,version:1,articles:[incoming]}))};
async function state(p){return p.evaluate(()=>({
 hash:location.hash,editor:!!document.querySelector('#articleForm'),list:!!document.querySelector('#articleDraftList'),
 status:document.querySelector('#articleBackupStatus')?.textContent,
 error:document.querySelector('#articleBackupError')?.textContent,
 applyVisible:document.querySelector('#articleImportControls')?.hidden===false,
 oldInputConnected:window.oldInput?.isConnected,
 changes:window.fileChangeLog
}));}
(async()=>{
 const server=http.createServer((req,res)=>{
  const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html'));
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return res.writeHead(404).end();
  const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp'};
  res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port,b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true});
 try{
  for(const mode of ['old-probe','wait-editor']){
   const ctx=await b.newContext({viewport:{width:320,height:800},acceptDownloads:true});
   try{
    const external=[];await ctx.route(/^https?:/,r=>{if(new URL(r.request().url()).origin===origin&&r.request().method()==='GET')return r.continue();external.push(r.request().url());return r.abort();});
    const p=await ctx.newPage();
    await p.addInitScript(()=>{
     // Capture the genuine departure before the app's listener. Hold only its
     // delivery to app.js; never fake the location or a successful file read.
     let held,replaying=false;
     window.fileChangeLog=[];
     document.addEventListener('change',e=>{if(e.target.id==='articleImport')window.fileChangeLog.push({hash:location.hash,editor:!!document.querySelector('#articleForm'),list:!!document.querySelector('#articleDraftList'),file:e.target.files?.[0]?.name});},true);
     window.addEventListener('hashchange',e=>{
      if(!replaying&&!held&&new URL(e.oldURL).hash==='#studio'&&new URL(e.newURL).hash==='#compose/pub-b'){
       held={oldURL:e.oldURL,newURL:e.newURL};window.captured=true;e.stopImmediatePropagation();
      }
     },true);
     window.releaseRoute=()=>{if(!held)throw Error('no native hashchange held');replaying=true;window.dispatchEvent(new HashChangeEvent('hashchange',held));};
    });
    await p.goto(origin+'/#studio');
    await p.evaluate(([k,v])=>localStorage.setItem(k,v),[key,raw]);await p.reload();
    await p.locator('#articleDraftList a[href="#compose/pub-b"]').waitFor();
    await p.evaluate(()=>window.oldInput=document.querySelector('#articleImport'));
    await p.locator('#articleDraftList a[href="#compose/pub-b"]').click();
    await p.waitForFunction(()=>window.captured===true);
    assert.equal(new URL(p.url()).hash,'#compose/pub-b');
    assert.equal(await p.locator('#articleForm').count(),0,'old list still mounted despite target URL');
    if(mode==='old-probe'){
     // Exact original locator and sequence. This is a stale list input, not
     // the input associated with the editor.
     await p.locator('#articleImport').setInputFiles(payload);
     const pre=await state(p);assert.deepEqual(pre.changes,[{hash:'#compose/pub-b',editor:false,list:true,file:payload.name}]);
     assert.equal(pre.applyVisible,false);assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),raw);
     console.log(JSON.stringify({mode,stage:'file selected while old list mounted',...pre}));
     await p.evaluate(()=>window.releaseRoute());await p.locator('#articleForm').waitFor();
     const after=await state(p);assert.equal(after.oldInputConnected,false);
     assert.equal(after.status,'');assert.equal(after.error,'');assert.equal(after.applyVisible,false);
     console.log(JSON.stringify({mode,stage:'new editor mounted, original selector would wait forever for an import preview that never belonged to it',...after}));
     // The same original assertion fails after mount as it did in CI. The
     // short timeout is only a bounded observation in this deliberate red
     // experiment, not a timing assumption in the production regression.
     await assert.rejects(p.locator('#articleBackupStatus').filter({hasText:'预计新增 1 篇'}).waitFor({timeout:1000}),/Timeout/);
     console.log(JSON.stringify({mode,result:'original preview wait rejected with TimeoutError',...await state(p)}));
    }else{
     // Start the corrected sequence while the native event is still held.
     const editor=p.locator('#articleForm');
     const wait=editor.waitFor();
     const before=await state(p);assert.equal(before.editor,false);assert.deepEqual(before.changes,[]);
     console.log(JSON.stringify({mode,stage:'waiting for editor DOM, no file selected',...before}));
     await p.evaluate(()=>window.releaseRoute());await wait;
     assert.equal(await p.locator('#articleSummary').inputValue(),'乙稿');
     assert.equal(await p.locator('#articleSource').inputValue(),records[1].body.replaceAll('\r\n','\n'));
     await p.locator('.studio-page:has(#articleForm) #articleImport').setInputFiles(payload);
     const counts=p.locator('#articleBackupStatus');
     await counts.filter({hasText:'预计新增 1 篇'}).waitFor();
     const countText=await counts.innerText();
     const mid=await state(p);assert.deepEqual(mid.changes,[{hash:'#compose/pub-b',editor:true,list:false,file:payload.name}]);
     assert.equal(mid.applyVisible,true);console.log(JSON.stringify({mode,stage:'new editor preview',...mid}));
     const [d]=await Promise.all([p.waitForEvent('download'),p.locator('#articleMarkdown').click()]);
     const bytes=fs.readFileSync(await d.path());assert.deepEqual(bytes,Buffer.from(records[1].body,'utf8'));
     assert.equal(await counts.innerText(),countText);assert.ok(await p.locator('#articleImportApply').isVisible());
     assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),raw);
     await p.locator('#articleImportApply').click();await counts.filter({hasText:'导入完成'}).waitFor();
     assert.deepEqual(JSON.parse(await p.evaluate(k=>localStorage.getItem(k),key)).articles,[incoming,...records]);
     console.log(JSON.stringify({mode,stage:'real Markdown download preserved preview; explicit confirmation imported',filename:d.suggestedFilename(),bytes:bytes.length,...await state(p)}));
    }
    assert.deepEqual(external,[]);
   }finally{await ctx.close();}
  }
  console.log(JSON.stringify({browser:b.version(),result:'controlled interleaving verified'}));
 }finally{await b.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
