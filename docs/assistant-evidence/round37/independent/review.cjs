'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto');
const {chromium}=require('playwright'), fixture=require('./fixture.cjs');
const {readRaw,writeRaw}=require(path.resolve(process.argv[2],'tests/draft-idb-probe.cjs'));
const dir=process.argv[2],mode=process.argv[3],out=process.argv[4]||'evidence',hash=s=>crypto.createHash('sha256').update(s).digest('hex');fs.mkdirSync(out,{recursive:true});
const {body,title,summary,category,privateWord,historyWord,twinWord,staleWord}=fixture;
const browserExe=process.env.CHROME||chromium.executablePath();
const key='zx-article-drafts-v1',ledger='zx-article-versions-v1',priv='zx-drafts';
let server,browser;
(async()=>{const errors=[],httpRequests=[];
server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost'),p=u.pathname==='/'?'index.html':decodeURIComponent(u.pathname.slice(1));httpRequests.push([req.method,u.pathname+u.search]);const file=path.join(dir,'dist',p);if(!fs.existsSync(file)){res.writeHead(404);res.end();return;}res.setHeader('Content-Type',({'html':'text/html;charset=utf-8','js':'text/javascript;charset=utf-8','css':'text/css;charset=utf-8','svg':'image/svg+xml','woff2':'font/woff2'})[path.extname(file).slice(1)]||'application/octet-stream');res.end(fs.readFileSync(file))});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
browser=await chromium.launch({executablePath:browserExe,args:['--no-sandbox','--disable-dev-shm-usage']});const results={version:browser.version(),mode};
for(const [width,id] of mode==='baseline'?[[320,'draft'],[1280,'public']]:
  mode.startsWith('mutate')?[[320,'draft']]:[[320,'draft'],[1280,'public'],[1280,'draft'],[320,'public']]){
 const ctx=await browser.newContext({viewport:{width,height:760},serviceWorkers:'block',acceptDownloads:true}),net=[],calls=[],pdfJobs=[];const entry=id+'-'+width;
 ctx.on('page',page=>page.on('pageerror',e=>errors.push(e.message)));
 await ctx.route('**/*',async route=>{const r=route.request(),u=new URL(r.url());net.push([r.method(),u.href]);if(u.origin!==origin||r.method()!=='GET'||u.search||r.postData()!==null){errors.push('unexpected request '+u.href);return route.abort();}return route.continue();});
 await ctx.addInitScript(()=>{if(location.origin!=='null'&&!localStorage.getItem('zx-wall-state'))localStorage.setItem('zx-wall-state',JSON.stringify({id:'manga',auto:false}));});
 const p=await ctx.newPage();p.setDefaultTimeout(5000);
 await p.goto(origin);const base={id:'pub-review37',title:'旧标题',body:staleWord,summary:'已保存',category,revision:7,updated:'2027-01-01'},twin={...base,id:'pub-twin37',title,body:twinWord,summary:'另一篇'};
 await writeRaw(p,key,JSON.stringify({version:1,articles:[base,twin]}));
 await p.evaluate(([k,word])=>localStorage.setItem(k,JSON.stringify([{local:true,id:'local-review37',title:'本机笔记',category:'私簿',summary:word,body:word+'-body',date:'2027-01-01',tags:[]}])),[priv,privateWord]);
 if(id==='draft'){
   await p.goto(origin+'/#compose/pub-review37');await p.locator('#articleSource').waitFor();
   await p.locator('#articleSource').fill(historyWord);await p.locator('#articleVersions').click();await p.locator('#versionCapture').click();await p.locator('#versionStatus').filter({hasText:'已保留'}).waitFor();await p.keyboard.press('Escape');
   await p.locator('#articleTitle').fill(title);await p.locator('#articleSummary').fill(summary);await p.locator('#articleSource').fill(body);
   await p.locator('#articleSource').evaluate(e=>{e.setSelectionRange(163,178,'backward');e.scrollTop=141;});await p.locator('#articlePreview').click();await p.locator('#articleProof[open]').waitFor();
 }else{await p.goto(origin+'/#post/point-dg');await p.locator('#articleBody').waitFor();}
 await p.evaluate(()=>document.fonts.ready);await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const getStore=()=>Promise.all([key,ledger,priv].map(k=>readRaw(p,k,true)));
 await p.evaluate(()=>{window.write37=[];for(const [obj,fn] of [[Storage.prototype,'setItem'],[Storage.prototype,'removeItem'],[Storage.prototype,'clear'],[IDBObjectStore.prototype,'put'],[IDBObjectStore.prototype,'add'],[IDBObjectStore.prototype,'delete'],[IDBObjectStore.prototype,'clear']]){const old=obj[fn];obj[fn]=function(...a){window.write37.push(fn);return old.apply(this,a)}}});
 const prev=await getStore(),baseNet=net.length;
 const initial={href:p.url().slice(origin.length),inputs:id==='draft'?await p.locator('#articleSource').evaluate(e=>[e.selectionStart,e.selectionEnd,e.selectionDirection,e.scrollTop]):null};
 const buttons=p.getByRole('button',{name:/打印|另存.*PDF/});
 const count=await buttons.count(),f=path.join(out,mode+'-'+entry+'.pdf');
 let focused=null,callsN=0;
 if(mode==='baseline'){assert.equal(count,0);await p.pdf({path:f,format:'A4',displayHeaderFooter:false,preferCSSPageSize:true,printBackground:true});}
 else{
   assert.ok(count===1||count===2, 'print entry count '+count);
   const trigger=p.locator('[data-article-print]:visible');assert.equal(await trigger.count(),1);await trigger.scrollIntoViewIfNeeded();const help=await p.locator('#articlePrintHelp').innerText();assert.match(help,/页眉和页脚/);assert.equal(await trigger.getAttribute('aria-describedby'),'articlePrintHelp');const bounds=await trigger.boundingBox();assert.ok(bounds.x>=0&&bounds.x+bounds.width<=width+1,'in-viewport control '+JSON.stringify(bounds));
   // Keyboard activates the real product handler. Replace only the native dialog endpoint.
   // page.pdf below drives real print lifecycle + Chromium's PDF compositor, not CSS text emulation.
   await p.exposeBinding('requestPDF37',({page})=>{calls.push('print');const options={path:f,format:'A4',displayHeaderFooter:false,preferCSSPageSize:true,printBackground:true};const q=page.pdf(options);pdfJobs.push(q);return q.then(()=>{});});
   await p.evaluate(()=>{window.print=()=>{void window.requestPDF37()};});
   await p.evaluate(mode=>{window.events37=[];for(const name of ['beforeprint','afterprint'])window.addEventListener(name,()=>{window.events37.push(name);const sheet=document.querySelector('#articlePrintSheet');if(name==='beforeprint'&&sheet){window.seen37={sheetText:sheet.textContent,resources:[...sheet.querySelectorAll('[src],[srcset],link,iframe,object,embed,a[href],input,button')].map(x=>x.outerHTML.slice(0,90))};if(mode==='mutate-privacy')sheet.append(' HISTORY_SENTINEL_37');
if(mode==='mutate-code')sheet.querySelector('pre').style.cssText+=';max-height:40px;overflow:hidden';
if(mode==='mutate-formula')sheet.querySelector('.print-tex').textContent=sheet.querySelector('.print-tex').textContent.replace('z_{799}','');
if(mode==='mutate-margin')sheet.style.transform='translateX(22mm)';
if(mode==='mutate-blank'){const e=document.createElement('div');e.style.cssText='break-before:page;height:1in';sheet.append(e);}}});},mode);
   await trigger.focus();focused=await p.evaluate(()=>document.activeElement?.textContent);await trigger.press('Enter');await p.waitForFunction(()=>window.events37.includes('beforeprint'));await Promise.all(pdfJobs);
   assert.equal(calls.length,1);callsN=calls.length;assert.equal(p.url().slice(origin.length),initial.href);
   if(id==='draft'){
     assert.equal(await p.locator('#articleProof').evaluate(e=>e.open),true);
     const old=await p.locator('#articleProof').evaluate(e=>{e.scrollTop=257;return e.scrollTop});assert.ok(old>100);
     await p.pdf({path:path.join(out,mode+'-'+entry+'-position.pdf'),format:'A4',preferCSSPageSize:true,displayHeaderFooter:width===320});
     assert.equal(await p.locator('#articleProof').evaluate(e=>e.scrollTop),old);initial.proofPosition=old;
     // Explicit no-output lifecycle only; no native OS modal exists in headless mode.
     await p.evaluate(()=>{window.print=()=>{dispatchEvent(new Event('beforeprint'));dispatchEvent(new Event('afterprint'))};document.querySelector('[data-article-print]').click()});
     assert.equal(await p.locator('#articleProof').evaluate(e=>e.scrollTop),old);initial.cancelSimulated=true;
   }
 }
 let md;
 if(id==='draft'){
   await p.locator('#returnToDraft').click();const inp=await p.locator('#articleSource').evaluate(e=>[e.selectionStart,e.selectionEnd,e.selectionDirection,e.scrollTop]);assert.equal(await p.locator('#articleSource').inputValue(),body);assert.deepEqual(inp,initial.inputs);const [d]=await Promise.all([p.waitForEvent('download'),p.locator('#articleMarkdown').click()]);const data=fs.readFileSync(await d.path());assert.deepEqual(data,Buffer.from(body));md={bytes:data.length,sha256:hash(data)};
   await p.locator('#articleSource').press('End');await p.keyboard.insertText('可继续编辑');assert.ok((await p.locator('#articleSource').inputValue()).includes('可继续编辑'));
 }else if(mode!=='baseline'){
   // At a non-top reading position, native beforeprint/afterprint without navigation
   // (do not scroll the real article up again to locate the top-of-page action).
   await p.evaluate(()=>window.scrollTo(0,Math.min(180,document.scrollingElement.scrollHeight-innerHeight)));const here=await p.evaluate(()=>scrollY);
   await p.pdf({path:path.join(out,mode+'-'+entry+'-position.pdf'),format:'A4',preferCSSPageSize:true});
   assert.equal(await p.evaluate(()=>scrollY),here);initial.readingPosition=here;
 }
 const post=await getStore();assert.deepEqual(post,prev);const storageWrites=await p.evaluate(()=>window.write37);assert.deepEqual(storageWrites,[]);const extra=net.slice(baseNet);assert.deepEqual(extra,[]);
 const audit=await p.evaluate(()=>({events:window.events37,sheetPresent:!!document.querySelector('#articlePrintSheet'),isolated:window.seen37?{words:window.seen37.sheetText.length,resources:window.seen37.resources}:null}));results[entry]={initial,entryCount:count,boundsOK:mode!=='baseline',calls:callsN,focused,md,pdfBytes:fs.statSync(f).size,sha256:hash(fs.readFileSync(f)),storeHashBefore:prev,storeHashAfter:post,storageWrites,extraRequests:extra,audit};
 console.log(JSON.stringify({stage:mode,entry,bytes:fs.statSync(f).size,md,initial,audit}));await ctx.close();
}
assert.deepEqual(errors,[]);results.errors=errors;fs.writeFileSync(path.join(out,mode+'-browser.json'),JSON.stringify(results,null,2));
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();server?.close();});
