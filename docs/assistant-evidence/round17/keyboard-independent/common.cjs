'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const {chromium}=require('playwright');
const sha=x=>createHash('sha256').update(x).digest('hex');
const A='zx-article-drafts-v1',N='zx-drafts',W='zx-wall-state';
const wall=JSON.stringify({id:'manga',auto:false});
const name='同题中文 🦉';
const old={id:'pub-same-keep',title:name,category:'随记',summary:'原有独立稿',body:'已保存文本，不应替换\n',revision:4,updated:'2026-08-31',extension:{marker:'old'}};
const original=JSON.stringify({version:1,articles:[old],extension:['keep']},null,2);
const priv=JSON.stringify([{id:'local-only-synthetic',title:'私人哨兵',category:'随笔',summary:'私',body:'私人笔记只在本机。\n',tags:[],date:'2026-08-31',local:true}],null,2);
const initial=[original,priv,wall],keys=[A,N,W];
const raw=p=>p.evaluate(ks=>ks.map(k=>localStorage.getItem(k)),keys);
const source='\uFEFF \r\n# 导入练习\r\n\r\n中文“札记” 🪶　e\u0301  \r分隔\n行\r\n\r\n'+String.raw`$\alpha_i=\frac{1}{n}$`+'\r\n$$\r\n'+String.raw`\sum_{i=1}^n x_i^2`+'\r\n$$\n\n| 类别 | 数量 |\n|:---|---:|\r\n| 草稿 | 2 |  \r\n\n```js\r\n\tconst p = "C:\\\\docs";  \n```\n\n'+'[普通外链](https://reading.example.invalid/guide)\n![附图](https://assets.example.invalid/fern.png)\n<img src="https://media.example.invalid/fern.png" alt="原样显示">\n<link rel="stylesheet" href="https://styles.example.invalid/theme.css">\n<style>/* 文件中的示例 */</style>\n<script>/* 文档里的一段普通源码 */</script>\n\r\n末行不加换行，保留尾空白。  ';
const normalized=s=>s.replace(/\r\n?/g,'\n');
async function runtime(root){
 root=path.resolve(root);const allowed=new Set();
 (function tree(p){for(let x of fs.readdirSync(p,{withFileTypes:true})){let z=path.join(p,x.name);if(x.isDirectory())tree(z);else allowed.add('/'+path.relative(root,z).replaceAll(path.sep,'/'));}})(root);
 const srv=http.createServer((req,res)=>{let pathname=new URL(req.url,'http://localhost').pathname;if(pathname==='/')pathname='/index.html';if(!allowed.has(pathname))return res.writeHead(404).end();res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp','.woff2':'font/woff2'})[path.extname(pathname)]||'application/octet-stream');fs.createReadStream(path.join(root,pathname)).pipe(res);});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+srv.address().port;
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true}); console.log('NODE',process.version,'CHROMIUM',browser.version(), 'PW',require('playwright/package.json').version);
 async function setup(width=1280,noLocks=false){
  const ctx=await browser.newContext({viewport:{width,height:800},acceptDownloads:true,serviceWorkers:'block'}),rejected=[],errors=[],opened=[];
  await ctx.route(/^https?:/,r=>{const q=r.request(),url=new URL(q.url());if(q.method()==='GET'&&url.origin===origin&&(allowed.has(url.pathname)||url.pathname==='/'))return r.continue();rejected.push(q.method()+' '+q.url());return r.abort();});
  if(noLocks)await ctx.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined}));
  ctx.on('page',page=>{opened.push(page);page.on('pageerror',e=>errors.push(e.message));});
  const p=await ctx.newPage();await p.goto(origin);await p.evaluate(([ks,vs])=>ks.forEach((k,i)=>localStorage.setItem(k,vs[i])),[keys,initial]);await p.reload();
  const goStudio=async()=>{await p.getByRole('link',{name:'文章草稿',exact:true}).click();await p.locator('#articleDraftList').waitFor();};
  await goStudio();
  const finish=async()=>{try{assert.deepEqual(rejected,[],'no nonapp network or upload');assert.deepEqual(errors,[],'no uncaught page error');}finally{await ctx.close();}};
  return {p,ctx,origin,rejected,errors,opened,goStudio,finish};
 }
 return {setup,origin,close:async()=>{await browser.close();await new Promise(r=>srv.close(r));}};
}
module.exports={fs,path,assert,sha,A,N,W,keys,old,original,priv,wall,name,raw,initial,source,normalized,runtime};
