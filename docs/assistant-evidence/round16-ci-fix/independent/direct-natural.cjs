'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const source=path.resolve(process.env.REVIEW_DIST||'dist'),width=320;
const mode=process.env.MODE||'red', cp=Number(process.env.CPU||1), times=Number(process.env.N||20), tracing=process.env.TRACE!=='0';
const title='前景：椅背与采样',akey='zx-article-drafts-v1',nkey='zx-drafts';
const research=' \r\n# 复核采样 🌱  \r\n\r\n'+String.raw`行内 $\alpha_i=\frac{1}{n}$。`+'\n\n$$\r\n'+String.raw`\sum_{i=1}^{n} x_i^2`+'\r\n$$\r\n\r\n```python\r\nfor x in data:\r\n\tprint(x)  \r\n```\n\n'+'| 组别 | 结果 |\n| --- | ---: |\n| 甲 | 0.25 |\r仅限此稿。  ';
const article=(id,body,summary)=>({id:'pub-'+id,title,body,summary,category:'观测',revision:1,updated:'2026-12-30'});
const db=[article('red','同名甲稿的唯一正文\n','红组甲稿'),article('blue',research,'蓝组乙稿')];
const incoming=article('green','待确认导入的另一篇','绿组');
const privateRaw=JSON.stringify([{id:'local-only',title:'私人笔记-不要分享',body:'私人观察-不要分享',category:'生活日常',summary:'摘要',tags:['生活'],date:'2026-12-18',local:true}]);
const initial=[JSON.stringify({version:1,articles:db}),privateRaw];
const file={format:'zhixing.article-drafts',version:1,articles:[incoming]};
const inputPayload={name:'green.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))};
const stored=p=>p.evaluate(([a,n])=>[localStorage.getItem(a),localStorage.getItem(n)],[akey,nkey]);
async function run(browser,origin,n){
 const ctx=await browser.newContext({viewport:{width,height:800},acceptDownloads:true});
 const errors=[],denied=[]; const p=await ctx.newPage();p.on('pageerror',e=>errors.push(String(e)));
 try{
 await ctx.route(/^https?:/,r=>{if(new URL(r.request().url()).origin===origin&&r.request().method()==='GET')return r.continue();denied.push(r.request().url());return r.abort();});
 if(tracing)await p.addInitScript(()=>{
  const ids=new WeakMap();let next=0;const identity=n=>{if(!n)return null;if(!ids.has(n))ids.set(n,++next);return ids.get(n);};
  const trace=window.__trace=[];const observedInputs=new WeakSet();const capture=(event,more={})=>{trace.push({event,t:Math.round(performance.now()*10)/10,h:location.hash, editor:!!document.querySelector('#articleSource'), input:identity(document.querySelector('#articleImport')), crumb:document.querySelector('#crumb')?.textContent,status:document.querySelector('#articleBackupStatus')?.textContent,...more});};
  for(const type of ['hashchange','popstate','pagehide'])window.addEventListener(type,e=>capture(type,{oldURL:e.oldURL,newURL:e.newURL,isTrusted:e.isTrusted}),true);
  window.navigation?.addEventListener('navigate',e=>capture('navigate',{newURL:e.destination.url,downloadRequest:e.downloadRequest,trusted:e.isTrusted}),true);
  for(const type of ['click','input','change'])document.addEventListener(type,e=>{if(type==='click'||e.target.id==='articleImport')capture(type,{target:e.target.id||e.target.href||e.target.textContent, targetInsideEditor:!!e.target.closest('#articleForm,section.editor'),targetIdentity:identity(e.target),isTrusted:e.isTrusted});},true);
  new MutationObserver(()=>{const source=document.querySelector('#articleImport');if(source&&!observedInputs.has(source)){observedInputs.add(source);for(const type of ['input','change'])source.addEventListener(type,e=>capture('direct-'+type,{target:identity(source),connected:source.isConnected,editor:!!source.closest('section.editor'),isTrusted:e.isTrusted}));}const stat=document.querySelector('#articleBackupStatus')?.textContent;const state=[location.hash,identity(source),stat].join('|');if(window.__lastState!==state){window.__lastState=state;capture('dom');}}).observe(document,{childList:true,subtree:true,characterData:true});
 });
 await p.goto(origin);
 if(cp>1){const cdp=await ctx.newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:cp});}
 await p.evaluate(([a,n,data])=>{localStorage.setItem(a,data[0]);localStorage.setItem(n,data[1]);},[akey,nkey,initial]);
 await p.getByRole('link',{name:'文章草稿',exact:true}).click();
 await p.getByRole('link').filter({hasText:'蓝组乙稿'}).click();
 if(mode==='green'){
   await p.waitForURL(/#compose\/pub-blue$/);const editor=p.locator('.studio-page:has(#articleForm)');await editor.locator('#articleSource').waitFor();assert.equal(await editor.locator('#articleSummary').inputValue(),'蓝组乙稿');assert.equal(await editor.locator('#articleSource').inputValue(),research.replace(/\r\n?/g,'\n'));
 }
 // No delay or extra page call between click and input, as in original test.
 const scope=mode==='green'?p.locator('.studio-page:has(#articleForm)'):p;await scope.locator('#articleImport').setInputFiles(inputPayload);
 const counts=scope.locator('#articleBackupStatus');
 try{await counts.filter({hasText:'预计新增 1 篇'}).waitFor({timeout:Number(process.env.WAIT||30000)});}catch(e){
   const result=await p.evaluate(()=>({trace:window.__trace,state:{hash:location.hash,status:document.querySelector('#articleBackupStatus')?.textContent,error:document.querySelector('#articleBackupError')?.textContent,editor:!!document.querySelector('#articleSource')},db:[localStorage.getItem('zx-article-drafts-v1'),localStorage.getItem('zx-drafts')]}));
   assert.deepEqual(result.db,initial);
   console.log('FAIL_BEFORE_DOWNLOAD',JSON.stringify({n,cp,mode,denied,errors,...result}));return false;
 }
 const before=await counts.innerText();const event=p.waitForEvent('download',{timeout:5000});await p.getByRole('button',{name:'导出当前正文（Markdown）',exact:true}).click();const d=await event;
 assert.equal(await d.failure(),null);assert.equal(d.suggestedFilename(),title+'.md');const bytes=fs.readFileSync(await d.path());assert.deepEqual(bytes,Buffer.from(research));assert.equal(await counts.innerText(),before);assert(await p.locator('#articleImportApply').isVisible());assert.deepEqual(await stored(p),initial);
 await p.locator('#articleImportApply').click();await counts.filter({hasText:'导入完成'}).waitFor();assert.deepEqual(JSON.parse((await stored(p))[0]).articles,[incoming,...db]);assert.equal((await stored(p))[1],initial[1]);assert.deepEqual(errors,[]);assert.deepEqual(denied,[]);
 if(tracing&&n===1)console.log('FIRST_PASS_TRACE',JSON.stringify(await p.evaluate(()=>window.__trace)));
 console.log('PASS',JSON.stringify({n,mode,cp,bytes:bytes.length}));return true;
 }finally{await ctx.close();}
}
(async()=>{const types={'.js':'text/javascript','.html':'text/html','.css':'text/css','.webp':'image/webp'};const server=http.createServer((req,res)=>{const file=path.resolve(source,'.'+new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html'));if(!file.startsWith(source+path.sep)||!fs.existsSync(file))return res.writeHead(404).end();res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);});await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;try{browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true});const origin='http://127.0.0.1:'+server.address().port;console.log('BROWSER',browser.version(),mode,cp);
 let fails=0;for(let i=1;i<=times;i++){if(!await run(browser,origin,i)){fails++;if(process.env.STOP==='1')break;}}console.log('RESULT',{mode,cp,requested:times,fails});
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
