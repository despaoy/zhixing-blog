'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');const {chromium}=require('playwright');
const dir=process.argv[2],out=process.argv[3]||'evidence';let browser,server;
(async()=>{server=http.createServer((r,s)=>{const k=r.url==='/'?'index.html':r.url.slice(1),file=path.join(dir,'dist',k);if(!fs.existsSync(file)){s.writeHead(404);s.end();return;}s.setHeader('Content-Type',({'.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.html':'text/html'})[path.extname(k)]||'application/octet-stream');s.end(fs.readFileSync(file));});await new Promise(r=>server.listen(0,'127.0.0.1',r));const u='http://127.0.0.1:'+server.address().port;
browser=await chromium.launch({executablePath:process.env.CHROME||chromium.executablePath(),args:['--no-sandbox']});const p=await browser.newPage({viewport:{width:320,height:750}});await p.goto(u);const nav=async id=>{await p.goto(u+'/#'+id);await p.waitForTimeout(100);};
await p.evaluate(()=>{localStorage.setItem('zx-drafts',JSON.stringify([{local:true,id:'local-x',title:'PRIVATETITLE37',body:'PRIVATEBODY37',category:'私簿',summary:'PRIVATE37',date:'2027-01-01',tags:[]}]));});
await nav('post/local-x');await p.locator('#articleBody').waitFor();assert.equal(await p.locator('[data-article-print]').count(),0);
await p.pdf({path:path.join(out,'restricted-private.pdf'),format:'A4',preferCSSPageSize:true});
await nav('compose');await p.locator('#articleSource').fill('UNOPENEDPRIVATE37');await p.locator('#articleTitle').fill('UNOPENEDTITLE37');await p.pdf({path:path.join(out,'restricted-compose.pdf'),format:'A4',preferCSSPageSize:true});
await p.locator('#articleVersions').click();await p.locator('#versionCapture').click();await p.locator('#versionStatus').filter({hasText:'已保留'}).waitFor();await p.locator('#versionInspect').click();await p.locator('#versionReview:not([hidden])').waitFor();
await p.pdf({path:path.join(out,'restricted-version.pdf'),format:'A4',preferCSSPageSize:true});await p.keyboard.press('Escape');
const table=(hs,rs)=>[hs,hs.map(()=>'---'),...rs].map(r=>'| '+r.join(' | ')+' |').join('\n');
const body=['## 数学表头','# 以下为宽表，短表头应保持单一公式。',table(['$g_{42}$','推断','族谱','对照','类别','层数','结果'],[['VALUE1','B','C','D','E','F','G'],['VALUE2','b','c','d','e','f','g']]),
'## 无数据的宽表',table(Array.from({length:75},(_,i)=>'H'+String(i).padStart(3,'0')+'z'),[]),'末尾 AFTERTABLE37'].join('\n\n');
await p.locator('#articleSource').fill(body);await p.locator('#articlePreview').click();await p.evaluate(()=>{window.addEventListener('beforeprint',()=>{window.r37=document.querySelector('#articlePrintSheet')?.innerText;});});await p.pdf({path:path.join(out,'edge-table.pdf'),format:'A4',preferCSSPageSize:true});console.log(JSON.stringify({source:body,sheet:await p.evaluate(()=>window.r37)},null,2));
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();server?.close()});
