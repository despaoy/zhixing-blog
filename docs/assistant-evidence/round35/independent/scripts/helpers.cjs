'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {chromium}=require('playwright');
const key='zx-article-drafts-v1', privateKey='zx-drafts', mark='独立35审合成';
const A={id:'pub-ind-a',title:'同名模型笔记',category:'科研🔖',summary:'已保存摘要 '+mark,body:'\ufeff# '+mark+'\r\n\r\n$$x^2$$\r\n重复\n重复\r\n<img src="/private-sentinel">',revision:7,updated:'2027-01-01T08:00:00.000Z',extension:{future:['keep',35]}};
const B={...A,id:'pub-ind-b',body:'同标题不同身份',extension:{future:['keep-twin',36]}};
const notes=JSON.stringify([{id:'local-independent',title:'隔离私簿',body:'笔记内容永不随稿导出',category:'合成',summary:'',tags:[],date:'2027-01-02',local:true}]);
const raw=JSON.stringify({version:1,articles:[B,A],metadata:{keep:'intact'}});
const {readRaw,writeRaw,setQuota,waitQueue}=require(path.resolve(process.env.REVIEW_BASE||path.join(__dirname,'../review-base'),'tests/draft-idb-probe.cjs'));
const sha=v=>crypto.createHash('sha256').update(v).digest('hex'), sl=s=>new Promise(r=>setTimeout(r,s));
async function spin(test){const stop=Date.now()+3500;let err;do {try{const out=await test();if(out)return out;}catch(e){err=e;}await sl(25);}while(Date.now()<stop);throw err||Error('condition unfulfilled');}
async function setup(root,{width=320}={}){
 let errors=[],requests=[],blocked=[],url;
 const dist=path.resolve(root,'dist');
 const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://local'),file=path.resolve(dist,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!file.startsWith(dist+'/')||!fs.existsSync(file)){res.writeHead(404);return res.end();}res.setHeader('content-type',({'.js':'text/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp'})[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));url='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||chromium.executablePath()});
 async function context(){
 let ctx=await browser.newContext({viewport:{width,height:840},serviceWorkers:'block'});
 ctx.setDefaultTimeout(4500);
 await ctx.addInitScript(()=>{if(location.protocol==='http:'&&!localStorage.getItem('zx-wall-state'))localStorage.setItem('zx-wall-state',JSON.stringify({id:'manga',auto:false}));});
 ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
 await ctx.route('**/*',r=>{let q=r.request(),u=new URL(q.url());requests.push([q.method(),u.pathname,u.search,q.postData()]);if(u.origin!==url||u.search||q.method()!=='GET'||q.postData()!==null||u.pathname.includes('sentinel')){blocked.push(q.url());return r.abort();}return r.continue();});return ctx;}
 const ctx=await context();
 const page=await ctx.newPage(), other=await ctx.newPage();await page.goto(url);await page.evaluate(([k,v])=>localStorage.setItem(k,v),[privateKey,notes]);await writeRaw(page,key,raw);
 async function go(p,h){await p.goto(url+'/'+h);await p.locator(h.startsWith('#compose')?'#articleSource':h==='#studio'?'#articleDraftList':'#app, main').first().waitFor();}
 async function down(p,sel){const [f]=await Promise.all([p.waitForEvent('download'),p.locator(sel).click()]);return fs.readFileSync(await f.path(),'utf8');}
 async function close(){await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);}
 return {ctx,page,other,context,go,down,close,requests,errors,blocked,url,browser,version:browser.version()};
}
module.exports={setup,A,B,key,privateKey,notes,mark,raw,sha,readRaw,writeRaw,waitQueue,setQuota,assert,fs,path,spin};
