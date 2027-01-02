'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright'),{pubs}=require('./fixture.cjs');
const assert=require('node:assert/strict');
const {readRaw,writeRaw}=require(path.join(process.env.REVIEW_REPO||path.resolve(__dirname,'../zhixing-blog'),'tests/draft-idb-probe.cjs'));
const sha=bytes=>require('node:crypto').createHash('sha256').update(bytes).digest('hex');
const keys=['zx-article-drafts-v1','zx-article-versions-v1','zx-drafts'];
const mime={'.js':'text/javascript; charset=utf-8','.css':'text/css','.html':'text/html; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'};
async function server(dir,mutate){
const srv=http.createServer((req,res)=>{const u=new URL(req.url,'http://127.0.0.1');let p=path.join(dir,u.pathname==='/'?'index.html':u.pathname);if(!fs.existsSync(p)){res.writeHead(404);res.end();return;}
let b=fs.readFileSync(p);if(u.pathname==='/app.js'){let src=b.toString('utf8');assert.ok(src.includes('const categories='));b=Buffer.from(src.replace('const categories=',()=> 'initial.unshift(...'+JSON.stringify(pubs)+');\nconst categories='));}if(mutate)b=mutate(u.pathname,b);res.writeHead(200,{'Content-Type':mime[path.extname(p)]||'application/octet-stream'});res.end(b)});
await new Promise((r,j)=>{srv.on('error',j);srv.listen(0,'127.0.0.1',r)});
return {origin:'http://127.0.0.1:'+srv.address().port,close:()=>new Promise(r=>srv.close(r))};
}
const pathBrowser=process.env.CHROMIUM_PATH||path.resolve(__dirname,'../../round16b/chrome-headless-shell-linux64/chrome-headless-shell');
const boot=()=>chromium.launch({headless:true,executablePath:pathBrowser,args:['--no-sandbox']});
async function session(br,srv,width){
const ctx=await br.newContext({viewport:{width,height:760},serviceWorkers:'block',acceptDownloads:true}),p=await ctx.newPage(),requests=[],bad=[],errors=[];
await ctx.addInitScript(()=>{if(!localStorage.getItem('zx-wall-state'))localStorage.setItem('zx-wall-state',JSON.stringify({id:'manga',auto:false}));});
await ctx.route('**/*',r=>{const q=r.request(),u=new URL(q.url());requests.push([q.method(),u.pathname]);if(u.origin!==srv.origin||q.method()!=='GET'||u.search||q.postData()!==null){bad.push(q.url());return r.abort();}return r.continue()});
p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(5000);
return {ctx,p,requests,bad,errors,go:async h=>{await p.goto(srv.origin+'/#'+h);}};
}
const snap=async p=>({rows:await Promise.all(keys.map(k=>readRaw(p,k))),local:await p.evaluate(()=>JSON.stringify({...localStorage})),session:await p.evaluate(()=>JSON.stringify({...sessionStorage})),DB:await p.evaluate(()=>indexedDB.databases())});
const frame=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const url=p=>p.evaluate(()=>[location.href,JSON.stringify(history.state),history.length]);
const changes=async p=>p.evaluate(()=>{window.changed38=[];for(const [o,k] of [[Storage.prototype,'setItem'],[Storage.prototype,'removeItem'],[Storage.prototype,'clear'],[IDBObjectStore.prototype,'put'],[IDBObjectStore.prototype,'add'],[IDBObjectStore.prototype,'delete'],[IDBObjectStore.prototype,'clear']]){const orig=o[k];o[k]=function(...a){window.changed38.push(k);return orig.apply(this,a);}}});
module.exports={assert,path,fs,server,boot,session,snap,url,sha,frame,changes,keys,readRaw,writeRaw};
