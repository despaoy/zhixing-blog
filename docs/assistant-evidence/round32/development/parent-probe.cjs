'use strict';
// Run from the repository root against the unchanged #31 distribution.
const {chromium}=require('playwright'), http=require('node:http'), fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
(async()=>{
 const dir=path.resolve(process.argv[2]||'dist');
 const server=http.createServer((req,res)=>{const p=path.join(dir,req.url==='/'?'index.html':req.url);if(!fs.existsSync(p))return res.writeHead(404).end();fs.createReadStream(p).pipe(res)});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 let browser;try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  const notes=Array.from({length:13},(_,i)=>({id:'local-synthetic-'+i,local:true,title:'读书条目',date:'2026-12-31',summary:'',tags:[],category:'科研笔记',body:'自己的想法',excerpt:{v:1,articleId:'lora',title:'旧篇名',text:'引文 '+i}}));
  const ctx=await browser.newContext({storageState:{cookies:[],origins:[{origin,localStorage:[{name:'zx-drafts',value:JSON.stringify(notes)}]}]}});
  const p=await ctx.newPage();await p.goto(origin+'/#notebook');
  await p.locator('#excerptReview > summary').click();await p.selectOption('#excerptSource','0');
  await p.selectOption('#excerptPage','1');
  const result={engine:browser.version(),scope:await p.locator('#excerptGroupStatus').textContent(),secondPageQuotes:await p.locator('#excerptReviewRows blockquote').allTextContents(),controlCount:await p.locator('#excerptReview button').filter({hasText:/导出|下载/}).count()};
  assert.equal(result.scope,'共 13 条摘录');assert.deepEqual(result.secondPageQuotes,['引文 12']);assert.equal(result.controlCount,0);
  console.log(JSON.stringify(result));
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1});
