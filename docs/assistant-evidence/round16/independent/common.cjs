const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto');
const {chromium}=require('playwright');
const source=path.resolve(process.env.REVIEW_DIST || 'dist');
const pk='zx-drafts',dk='zx-article-drafts-v1',wk='zx-wall-state';
const title='点云：同名/表|格? *"引用"';
const bodyA=['  研究笔记📏  ','','式：$L=\\beta I(Z;X)-I(Z;Y)$','$$','\\sum_{i=1}^n x_i','$$','','```python','print("  x  ")','','```','','| 组 | 分数 |','|---|---:|','| A | 91 |','两空格硬换行  ','下一行','\t缩进  ','',''].join('\r\n');
const bodyB='兄弟草稿的独有标记 OTHER-DRAFT-814\r\n', dirtyA=bodyA.replace(/\r\n/g,'\n')+'未保存🪁\n# draft\n\n\n', pText='秘密记录 PRIVATE-FIXTURE-441';
const record=(id,title,body)=>({id,title,body,summary:'摘要不等于正文',category:'科研',updated:'2026-01-01T01:00:00.000Z',revision:1});
const records=[record('pub-b',title,bodyB),record('pub-a',title,bodyA)];
const seeds={ [dk]:JSON.stringify({version:1,articles:records}),[pk]:JSON.stringify([{id:'local-a', local:true,title,category:'笔记',summary:'', tags:[], date:'2026-01-01',body:pText}]),[wk]:JSON.stringify({id:'manga',auto:false})};
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const nav=p=>p.locator('a[data-nav=studio]'); const row=(p,id)=>p.locator('#articleDraftList a[href="#compose/'+id+'"]');
const st=p=>p.evaluate(()=>Object.fromEntries(Object.entries(localStorage)));
async function openContext(browser,port,width){
 let origin='http://127.0.0.1:'+port;const context=await browser.newContext({viewport:{width,height:800},acceptDownloads:true,serviceWorkers:'block'}),requests=[],blocked=[],errors=[];
 await context.route('**/*',async r=>{const u=new URL(r.request().url());if(u.origin!==origin||r.request().method()!=='GET'||u.search){blocked.push([u.origin,u.pathname,r.request().method()]);return r.abort();} requests.push(u.pathname);return r.continue();});
 context.on('page',p=>p.on('pageerror',e=>errors.push(String(e))));
 const p=await context.newPage();p.setDefaultTimeout(20000);p.setDefaultNavigationTimeout(60000);await p.goto(origin);await p.evaluate(seeds=>Object.entries(seeds).forEach(([k,v])=>localStorage.setItem(k,v)),seeds);await p.reload();
 const downloads=[];p.on('download',d=>downloads.push(d));
 return {context,p,requests,blocked,errors,downloads,origin};
}
async function launch(run){
 const root=path.resolve(source), mime={'.js':'text/javascript','.html':'text/html','.css':'text/css','.webp':'image/webp'};
 const server=http.createServer((req,res)=>{const url=new URL(req.url,'http://127.0.0.1'), file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return res.writeHead(404).end();res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res);});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{ browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true});console.log('Chromium',browser.version());await run(browser,server.address().port);}finally{await browser?.close();await new Promise(r=>server.close(r));}
}
const dlBytes=async (p,action)=>{
 const [d]=await Promise.all([p.waitForEvent('download'),action()]); assert.equal(await d.failure(),null);
 const bytes=fs.readFileSync(await d.path());return {file:d.suggestedFilename(),bytes,len:bytes.length,sha256:sha(bytes)};
};
module.exports={source,assert,fs,path,crypto,chromium,bodyA,bodyB,dirtyA,pText,record,records,seeds,title,dk,pk,wk,sha,nav,row,st,openContext,launch,dlBytes};
