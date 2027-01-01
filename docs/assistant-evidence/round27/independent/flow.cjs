'use strict';
// Independent #27 browser acceptance. Synthetic fixture bytes only.
// DIST=/path/to/dist CHROMIUM_PATH=/path/to/chrome node flow.cjs baseline|candidate
const {chromium}=require('playwright'),A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {readRaw}=require('../../../../tests/draft-idb-probe.cjs');
const asFile=process.env.FILE_ENTRY==='1', {pathToFileURL}=require('node:url');
const sha=x=>require('node:crypto').createHash('sha256').update(x).digest('hex');
const mode=process.argv[2]||'candidate',root=path.resolve(process.env.DIST||path.join(__dirname,'../../../../dist'));
const entryFiles=['index.html','article-reference-check.js','article-studio.js','note-render.js','note-render.css','draft-store.js','vendor/markdown-it.min.js'];
const manifest=()=>Object.fromEntries(entryFiles.filter(x=>fs.existsSync(path.join(root,x))).map(x=>[x,sha(fs.readFileSync(path.join(root,x)))]));
const rows=['\ufeff# 合成研究记录 🎋','',
 '样例内 `[本地](C:/demo/not-real.csv)` 与 **中文**。','',
 '~~~md','[屏蔽](file:///C:/demo/fenced.txt)','[fence]: ./in-fence.png','~~~','',
 '    [屏蔽缩进](./in-code.png)','',
 '$\\text{[演示](./in-math.png)}$','',
 '$$', '\\text{[演示](./in-equation.png)}', '$$','',
 '甲😀 [本机](<C:\\Research\\group one\\only.pdf>) 丙。','[文件](file:///C:/Research/paper.pdf)','[共享](<\\\\nas\\team\\asset.csv>)','![几何图](../figs/a%20b.png "合成图")',
 '[同页](#结果)','[公开](https://example.org/paper?v=2#fig)','[两处][figure] 与 ![另一次][FIGURE]','',
 '[figure]: diagrams/fig(1).svg "标题"','',
 '> 引用内 [双份](./dup.png)，又一个 [双份](./dup.png)。','',
 '[路径转义](./data/a\\(b\\).pdf)','[站点根](/assets/cover.png)','[指回环](https://127.0.0.1/sample)','[内部](https://192.168.4.1/archive)','', '## 结果','收束。'];
const md=rows.join('\r\n')+'\r\n',normal=md.replace(/\r\n/g,'\n');
const marker='ZX27-PRIVATE-SYNTHETIC-ONLY', title='合成审核稿-27';
async function server() {
 let requests=[];const s=http.createServer((req,res)=>{const p=decodeURIComponent(new URL(req.url,'http://localhost').pathname).replace(/^\/$/,'/index.html');requests.push(p);const target=path.resolve(root,'.'+p);
 if(!target.startsWith(root+path.sep)||!fs.existsSync(target)) return res.writeHead(404).end();res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp'})[path.extname(target)]||'application/octet-stream');fs.createReadStream(target).pipe(res);});await new Promise(r=>s.listen(0,'127.0.0.1',r));return {s,requests,origin:'http://127.0.0.1:'+s.address().port};
}
async function instrumentation() {
 window.events27=[];window.armed27=false;
 const wrap=(obj,key,type,pred=null)=>{if(!obj||typeof obj[key]!=='function')return;const old=obj[key];obj[key]=function(...a){if(window.armed27&&(!pred||pred(a)))window.events27.push(type+'.'+key);return old.apply(this,a);};};
 for(const k of ['setItem','removeItem','clear']) wrap(Storage.prototype,k,'Storage');
 for(const k of ['put','add','delete','clear']) wrap(IDBObjectStore.prototype,k,'IDB');
 for(const k of ['arrayBuffer','text','stream','bytes']) wrap(Blob.prototype,k,'Blob');
 for(const k of ['readAsText','readAsArrayBuffer','readAsBinaryString','readAsDataURL']) wrap(FileReader.prototype,k,'FileReader');
 for(const k of ['showOpenFilePicker','showDirectoryPicker','showSaveFilePicker','fetch','open'])wrap(window,k,'Window');
 wrap(XMLHttpRequest.prototype,'open','XHR');wrap(Navigator.prototype,'sendBeacon','navigator');
 wrap(navigator.storage,'getDirectory','OPFS');
 for (const k of ['getFileHandle','getDirectoryHandle','entries'])wrap(window.FileSystemDirectoryHandle?.prototype,k,'LocalFS');
 wrap(window.FileSystemFileHandle?.prototype,'getFile','LocalFS');
}
async function ctxSetup(browser,width,origin){
 const ctx=await browser.newContext({viewport:{width,height:850},acceptDownloads:true,serviceWorkers:'block'}),network=[],errors=[],forbidden=[];
 let armed=false;
 if(asFile)ctx.on('request',req=>{if(armed)network.push([req.method(),new URL(req.url()).protocol]);});
 await ctx.route('**/*', rt=>{const u=rt.request().url();if(!(asFile?u.startsWith(pathToFileURL(root).href+'/'):u.startsWith(origin+'/'))&&!u.startsWith('blob:')){forbidden.push(new URL(u).protocol);return rt.abort();}if(armed)network.push([rt.request().method(),new URL(u).pathname]);return rt.continue();});
 await ctx.addInitScript(instrumentation);const p=await ctx.newPage();p.setDefaultTimeout(4000);p.on('pageerror',e=>errors.push(e.message));
 await p.goto(asFile?pathToFileURL(path.join(root,'index.html')).href:origin);await p.evaluate(m=>{localStorage.setItem('zx-drafts',JSON.stringify([{id:'local-note27',title:m,category:'其他',body:m,summary:'仅测试',tags:[],date:'2026-09-01',local:true}]));},marker);
 await p.getByRole('link',{name:'文章草稿',exact:true}).click();await p.locator('#mdFile').setInputFiles({name:title+'.md',mimeType:'text/markdown',buffer:Buffer.from(md)});await p.locator('#mdApply').click();await p.locator('#mdOpen').click();await p.locator('#articleSource').waitFor();A.equal(await p.locator('#articleSource').inputValue(),normal);await p.waitForLoadState('networkidle');return {ctx,p,network,errors,forbidden,arm:async(value)=>{await p.evaluate(x=>{window.armed27=x;if(x)window.events27=[];},value);armed=value;}};
}
async function db(p){return [await readRaw(p,'zx-article-drafts-v1'),await readRaw(p,'zx-drafts')];}
async function download(p,sel){const [d]=await Promise.all([p.waitForEvent('download'),p.locator(sel).click()]);const f=await d.path();A.equal(await d.failure(),null);return fs.readFileSync(f);}
(async()=>{const {s,origin}=await server(),b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true}); const evidence={mode,entry:asFile?'file':'loopback',modules:manifest(),chromium:b.version(),playwright:require('playwright/package.json').version,fixtureBytes:Buffer.byteLength(md),fixtureSHA256:sha(md),widths:{}};
 try{for(const w of (process.env.WIDTH?[Number(process.env.WIDTH)]:[320,1280])){
 const {ctx,p,arm,forbidden,network,errors}=await ctxSetup(b,w,origin);const before=await db(p);A.equal(JSON.parse(before[0]).articles[0].body,md);const res=evidence.widths[w]={};
 if(mode==='baseline'){
  const buttonLabels=await p.locator('#articleForm button').allTextContents(); A.ok(!buttonLabels.some(x=>/检查|排查|复查/.test(x)));res.checkButtonCount=0;res.formButtons=buttonLabels;
  await p.locator('#articlePreview').click();const proof=p.locator('[data-proof="body"]');res.previewAnchors=await proof.locator('a[href]').evaluateAll(es=>es.map(e=>e.getAttribute('href')));res.renderedImages=await proof.locator('img').count();res.inertExamples=await proof.locator('pre code').count();await p.locator('#returnToDraft').click();
  A.deepEqual(await download(p,'#articleMarkdown'),Buffer.from(md)); const backup=JSON.parse((await download(p,'#articleExport')).toString());A.equal(backup.articles[0].body,md);A.equal(backup.articles.length,1);A.deepEqual(await db(p),before);res.exportedExact=true;
 } else {await require(mode==='scope'?'./scope.cjs':'./candidate-flow.cjs')({p,origin,w,md,normal,A,res,before,db,download,arm,network,errors,forbidden,sha,marker});}
 A.deepEqual(forbidden,[]);A.deepEqual(errors,[]);await ctx.close();
 }A.deepEqual(manifest(),evidence.modules,'candidate source changed during run; repeat with a frozen tree');console.log(JSON.stringify(evidence,null,2));}finally{await b.close();await new Promise(r=>s.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1});
