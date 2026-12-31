'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {chromium}=require('playwright');
const product=path.resolve(process.env.REVIEW_DIST||'dist');
const title='前景：椅背与采样',akey='zx-article-drafts-v1',nkey='zx-drafts';
const research=' \r\n# 复核采样 🌱  \r\n\r\n'+String.raw`行内 $\alpha_i=\frac{1}{n}$。`+'\n\n$$\r\n'+String.raw`\sum_{i=1}^{n} x_i^2`+'\r\n$$\r\n\r\n```python\r\nfor x in data:\r\n\tprint(x)  \r\n```\n\n'+'| 组别 | 结果 |\n| --- | ---: |\n| 甲 | 0.25 |\r仅限此稿。  ';
const article=(id,body,summary)=>({id:'pub-'+id,title,body,summary,category:'观测',revision:1,updated:'2026-12-30'});
const db=[article('red','同名甲稿的唯一正文\n','红组甲稿'),article('blue',research,'蓝组乙稿')];
const incoming=article('green','待确认导入的另一篇','绿组');
const privateRaw=JSON.stringify([{id:'local-only',title:'私人笔记-不要分享',body:'私人观察-不要分享',category:'生活日常',summary:'摘要',tags:['生活'],date:'2026-12-18',local:true}]);
const initial=[JSON.stringify({version:1,articles:db}),privateRaw];
const inputPayload={name:'green.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'zhixing.article-drafts',version:1,articles:[incoming]}))};
const stored=p=>p.evaluate(([a,n])=>[localStorage.getItem(a),localStorage.getItem(n)],[akey,nkey]);
const snapshot=p=>p.evaluate(()=>({
 hash:location.hash,editor:!!document.querySelector('#articleForm'),status:document.querySelector('#articleBackupStatus')?.textContent,error:document.querySelector('#articleBackupError')?.textContent,apply:document.querySelector('#articleImportControls')?.hidden===false,trace:window.__trace
}));
async function run(browser,origin,mode){
 const ctx=await browser.newContext({viewport:{width:320,height:800},acceptDownloads:true});
 const denied=[],errors=[];await ctx.route(/^https?:/,r=>{if(new URL(r.request().url()).origin===origin&&r.request().method()==='GET')return r.continue();denied.push(r.request().url());return r.abort();});
 try{
 const p=await ctx.newPage();p.on('pageerror',e=>errors.push(String(e)));
 await p.addInitScript(()=>{
   const trace=window.__trace=[];let delayed=null,oldInput=null;
   const add=EventTarget.prototype.addEventListener;
   // Delay only the real route continuation from a native hashchange. The
   // native hashchange still reaches any other listeners. No new event object,
   // no synthetic dispatch, and all the product APIs execute unchanged.
   EventTarget.prototype.addEventListener=function(type,fn,options){
      if(this!==window||type!=='hashchange'||fn.name!=='route')return add.call(this,type,fn,options);
      return add.call(this,type,function(e){
        if(!delayed&&new URL(e.oldURL).hash==='#studio'&&new URL(e.newURL).hash==='#compose/pub-blue'){
           oldInput=document.querySelector('#articleImport');
           trace.push({stage:'hold route',native:e.isTrusted,oldHash:new URL(e.oldURL).hash,newHash:new URL(e.newURL).hash,editor:!!document.querySelector('#articleForm')});
           delayed={fn,e,receiver:this};return;
        }
        return fn.call(this,e);
      },options);
   };
   window.__hasDelay=()=>!!delayed;
   window.__release=()=>{
     const {fn,e,receiver}=delayed;
     trace.push({stage:'resume same native event',native:e.isTrusted,oldConnected:oldInput.isConnected,hash:location.hash});
     fn.call(receiver,e);
     trace.push({stage:'new editor mounted',editor:!!document.querySelector('#articleForm'),oldConnected:oldInput.isConnected});
   };
   document.addEventListener('change',e=>{if(e.target.id==='articleImport')trace.push({stage:'file change',targetOld:e.target===oldInput,hash:location.hash,editor:!!e.target.closest('section.editor'),file:e.target.files?.[0]?.name});},true);
   window.navigation?.addEventListener('navigate',e=>{if(e.downloadRequest!=null)trace.push({stage:'download navigate',native:e.isTrusted,name:e.downloadRequest});});
 });
 await p.goto(origin);
 await p.evaluate(([a,n,v])=>{localStorage.setItem(a,v[0]);localStorage.setItem(n,v[1]);},[akey,nkey,initial]);
 await p.getByRole('link',{name:'文章草稿',exact:true}).click();
 await p.getByRole('link').filter({hasText:'蓝组乙稿'}).click();await p.waitForFunction(()=>window.__hasDelay());
 assert.equal(new URL(p.url()).hash,'#compose/pub-blue');assert(!await p.locator('#articleForm').count());
 if(mode==='old'){
   await p.locator('#articleImport').setInputFiles(inputPayload);
   const s=await snapshot(p);assert(s.trace.some(e=>e.stage==='file change'&&e.targetOld&&!e.editor));assert.deepEqual(await stored(p),initial);console.log('OLD_SELECTED_LIST',JSON.stringify(s));
   await p.evaluate(()=>window.__release());await p.locator('#articleForm').waitFor();
   // Retain existing timeout rather than shortening or relying on a sleep.
   const counts=p.locator('#articleBackupStatus');let timeout=false;
   try{await counts.filter({hasText:'预计新增 1 篇'}).waitFor();}catch(e){assert.equal(e.name,'TimeoutError');timeout=true;}
   assert.equal(timeout,true);const after=await snapshot(p);
   assert.equal(after.status,'');assert.equal(after.error,'');assert.equal(after.apply,false);assert.deepEqual(await stored(p),initial);
   console.log('RED_ORIGINAL_TIMEOUT',JSON.stringify(after));
 }else{
   // Current candidate's exact UI barriers and editor-scoped locator.
   const select=(async()=>{
     await p.waitForURL(/#compose\/pub-blue$/);
     const editor=p.locator('.studio-page:has(#articleForm)');
     await editor.locator('#articleSource').waitFor();
     assert.equal(await editor.locator('#articleSummary').inputValue(),'蓝组乙稿');
     assert.equal(await editor.locator('#articleSource').inputValue(),research.replace(/\r\n?/g,'\n'));
     await editor.locator('#articleImport').setInputFiles(inputPayload);return editor;
   })();
   assert(!(await snapshot(p)).trace.some(e=>e.stage==='file change'));
   await p.evaluate(()=>window.__release());const editor=await select;const counts=editor.locator('#articleBackupStatus');
   await counts.filter({hasText:'预计新增 1 篇'}).waitFor();const s=await snapshot(p);
   assert(s.trace.some(e=>e.stage==='file change'&&!e.targetOld&&e.editor));assert(s.apply);
   const before=await counts.innerText();const event=p.waitForEvent('download',{timeout:5000});await p.getByRole('button',{name:'导出当前正文（Markdown）',exact:true}).click();
   const d=await event;assert.equal(await d.failure(),null);assert.equal(d.suggestedFilename(),title+'.md');const bytes=fs.readFileSync(await d.path());
   assert.deepEqual(bytes,Buffer.from(research));assert.equal(await counts.innerText(),before);assert(await p.locator('#articleImportApply').isVisible());assert.deepEqual(await stored(p),initial);
   await p.locator('#articleImportApply').click();await counts.filter({hasText:'导入完成'}).waitFor();const after=await stored(p);
   assert.deepEqual(JSON.parse(after[0]).articles,[incoming,...db]);assert.equal(after[1],initial[1]);
   console.log('GREEN_SCOPED_EDITOR',JSON.stringify({bytes:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex'),result:await snapshot(p)}));
 }
 assert.deepEqual(denied,[]);assert.deepEqual(errors,[]);
 }finally{await ctx.close();}
}
(async()=>{const types={'.js':'text/javascript','.html':'text/html','.css':'text/css','.webp':'image/webp'};const server=http.createServer((req,res)=>{const file=path.resolve(product,'.'+new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html'));if(!file.startsWith(product+path.sep)||!fs.existsSync(file))return res.writeHead(404).end();res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);});await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;try{browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true});const origin='http://127.0.0.1:'+server.address().port;console.log('BROWSER',browser.version());for(const mode of (process.env.ORDER||'fixed,old').split(','))await run(browser,origin,mode);console.log('PASS controlled native event continuation');
 }finally{await browser?.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exitCode=1;});
