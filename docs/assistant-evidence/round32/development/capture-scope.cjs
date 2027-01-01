// Local synthetic confirmation panels, not production profiles or Windows runs.
'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
(async()=>{
 const dir=path.resolve('dist'),mime={'.css':'text/css','.js':'text/javascript','.html':'text/html','.webp':'image/webp'};
 const server=http.createServer((req,res)=>{const name=path.join(dir,req.url==='/'?'index.html':req.url);if(!fs.existsSync(name))return res.writeHead(404).end();res.setHeader('Content-Type',(mime[path.extname(name)]||'application/octet-stream')+';charset=utf-8');fs.createReadStream(name).pipe(res)});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 let browser;try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  const fixture=Array.from({length:14},(_,i)=>({id:'local-test-'+i,local:true,title:'阅读条目',date:'2026-12-31',summary:'',body:'我对这一段的想法。',tags:[],category:'学习',excerpt:{v:1,articleId:'lora',title:'LoRA 聚合中的一个矩阵问题',text:i===0?'分别平均两个因子，与平均它们的乘积有什么区别？':i===13?'最后回看：用两个客户端的例子验证。':'梳理这一段的推导。'}}));
  for(const width of [320,1280]){
   const ctx=await browser.newContext({viewport:{width,height:800},storageState:{cookies:[],origins:[{origin,localStorage:[{name:'zx-drafts',value:JSON.stringify(fixture)}]}]}});
   try{await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());const p=await ctx.newPage();await p.goto(origin+'/#notebook');
    await p.locator('#excerptReview > summary').press('Enter');await p.selectOption('#excerptSource','0');await p.selectOption('#excerptPage','1');
    await p.locator('#excerptExport').press('Enter');await p.waitForFunction(()=>document.activeElement.id==='excerptExportThoughts');
    if(width===1280)await p.locator('#excerptExportThoughts').press('Space');
    const panel=p.locator('#excerptExportPanel');await panel.screenshot({path:path.join(__dirname,'confirm-'+width+'.png')});
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
    console.log(JSON.stringify({width,scope:await p.locator('#excerptExportScope').innerText(),checked:await p.locator('#excerptExportThoughts').isChecked(),panel:await panel.boundingBox()}));
   }finally{await ctx.close()}
  }
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1});
