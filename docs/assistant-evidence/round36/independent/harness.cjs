'use strict';
// Independent of product helpers and app tests: loopback static server, browser-level file IO,
// real durable IDB evidence and CDP enforcement. All fixtures here are synthetic.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),net=require('node:http'),crypto=require('node:crypto'),A=require('node:assert/strict');
const {chromium}=require('playwright');
const art='zx-article-drafts-v1',hist='zx-article-versions-v1',priv='zx-drafts';
const chr=process.env.CHROMIUM_PATH||path.resolve(__dirname,'../../round16b/chrome-headless-shell-linux64/chrome-headless-shell');
const exe={executablePath:chr,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']};
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const noteRaw=JSON.stringify([{local:true,id:'local-104',title:'SECRET_PRIVATE_NOTE',category:'笔记',summary:'private',body:'FORBIDDEN_PRIVATE_NOTE_BODY',date:'2027-01-01',tags:[]}]);
const stamp='2027-01-02T01:02:03.004Z',title=' 同名札记🏝 ';
const body='\ufeff# \u4e2d文\r\n\u0000\t| e\u0301\r😀\n正文\n<img src="/never-i36">\r\n';
const mk=(id,source='pub-gone',bodyText=body,n='说明🧪')=>({id,source,revision:source?4:null,created:stamp,note:n,fields:{title,category:' 二 次元 ',summary:'摘要🛰',body:bodyText}});
const draft={id:'pub-twin',title,category:'当前稿',summary:'稿件-only',body:'SECRET_SAVED_DRAFT',revision:6,updated:stamp};
const draftRaw=JSON.stringify({version:1,articles:[draft],ownerExtension:['keep as-is']});
const ser=rows=>JSON.stringify({version:1,rows});
const capture=async(p,note)=>{await p.locator('#versionNote').fill(note);await p.locator('#versionCapture').click();await p.locator('#versionStatus').filter({hasText:'已保留当前编辑框版本'}).waitFor();};
const open=async p=>{await p.locator('#articleVersions').click();await p.locator('#versionSpace').filter({hasText:'份，'}).waitFor();};
const close=p=>p.locator('#versionClose').click();
const restore=async(p,id)=>{await p.locator('#versionPick').selectOption(id);await p.locator('#versionInspect').click();await p.locator('#versionRestore').click();await p.locator('#versionStatus').filter({hasText:'已恢复为独立新稿'}).waitFor();return (await p.locator('#versionNew').getAttribute('href')).slice('#compose/'.length);};
async function listen(dist=path.join(__dirname,'baseline/dist')){
 const base=path.join(__dirname,'baseline/dist'),types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp','.woff2':'font/woff2'};
 const server=net.createServer((req,res)=>{const u=new URL(req.url,'http://127.0.0.1'),old=u.pathname.startsWith('/old/'),g=old?u.pathname.slice(4):u.pathname,r=old?base:dist,f=path.join(r,g==='/'?'index.html':g);if(!f.startsWith(r+'/')||!fs.existsSync(f)||!fs.statSync(f).isFile()||!['GET','HEAD'].includes(req.method))return res.writeHead(404).end();res.setHeader('Content-Type',types[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(res);});
 await new Promise(y=>server.listen(0,'127.0.0.1',y));return {server,origin:'http://127.0.0.1:'+server.address().port};
}
const log=[];
async function tap(ctx,origin){
 // Synthetic instrumentation records operations but does not supply storage, quotas or fake locks.
 await ctx.addInitScript(()=>{if(!/^https?:$/.test(location.protocol))return;window.i36={opens:[],reads:[],writes:[]}; const api=IDBFactory.prototype.open;
 IDBFactory.prototype.open=function(n,...rest){i36.opens.push(n);return api.call(this,n,...rest);};
 const record=(object,name,k,key)=>{const f=object[name];object[name]=function(...args){i36[k].push(key.apply(this,args));return f.apply(this,args);};};
 for(const n of ['put','add','delete','clear'])record(IDBObjectStore.prototype,n,'writes',function(){return this.transaction.db.name+':'+n});
 for(const n of ['get','getAll','openCursor'])record(IDBObjectStore.prototype,n,'reads',function(){return this.transaction.db.name+':'+n});
 record(Storage.prototype,'getItem','reads',k=>'LS:'+k); for(const n of ['setItem','removeItem','clear'])record(Storage.prototype,n,'writes',k=>'LS:'+n+':'+k);
 if(!localStorage.getItem('zx-wall-state'))localStorage.setItem('zx-wall-state',JSON.stringify({id:'manga',auto:false}));
 });
 const req=[],bad=[],errs=[];ctx.setDefaultTimeout(6000);await ctx.route('**/*',r=>{const q=r.request();const u=new URL(q.url()); req.push([u.pathname,u.search,q.method(),q.postData()!==null]);if(u.origin!==origin||u.search||q.method()!=='GET'||q.postData()!==null||u.pathname.includes('never-i36')){bad.push(u.pathname);return r.abort();}return r.continue();});
 ctx.on('page',p=>p.on('pageerror',e=>errs.push(e.message)));return {req,bad,errs};}
async function raw(p,key,mode='text'){
 return p.evaluate(async ([key,mode])=>{const n=key+'-tx-v1';const has=(await indexedDB.databases()).some(x=>x.name===n);
 const value=has?await new Promise((y,no)=>{const r=indexedDB.open(n,1);r.onerror=()=>no(r.error);r.onsuccess=()=>{const db=r.result,t=db.transaction('data');const g=t.objectStore('data').get('raw');t.oncomplete=()=>{db.close();y(g.result)};t.onabort=()=>{db.close();no(t.error)}};}):localStorage.getItem(key);
 if(mode==='digest'&&value!=null){const data=new TextEncoder().encode(value);return {bytes:data.length,sha256:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),c=>c.toString(16).padStart(2,'0')).join('')};}
 return value??null;},[key,mode]);
}
async function seed(p,key,value){
 await p.evaluate(([key,v])=>new Promise((y,no)=>{const n=key+'-tx-v1',r=indexedDB.open(n,1);r.onupgradeneeded=()=>r.result.createObjectStore('data');r.onerror=()=>no(r.error);r.onsuccess=()=>{const db=r.result,t=db.transaction('data','readwrite',{durability:'strict'});t.objectStore('data').put(v,'raw');t.oncomplete=()=>{db.close();const b=new BroadcastChannel(n);b.postMessage('changed');b.close();y();};t.onabort=()=>{db.close();no(t.error);};};}),[key,value]);
}
const go=(p,o,route,old=false)=>p.goto(o+(old?'/old/':'/')+'#'+route);
async function facts(p){return p.evaluate(()=>structuredClone(i36));}
async function reset(p){return p.evaluate(()=>{i36.opens=[];i36.writes=[];i36.reads=[];});}
const settle=p=>p.waitForLoadState('networkidle');
const hold=async q=>q.evaluate(k=>new Promise(y=>navigator.locks.request(k,()=>new Promise(r=>{window.i36unlock=r;y();}))),art);
const queued=async q=>q.waitForFunction(async k=>{let l=await navigator.locks.query(),h=l.held.filter(x=>x.name===k),p=l.pending.filter(x=>x.name===k);return h.length===1&&p.length===1&&h[0].clientId!==p[0].clientId;},art);
const release=async q=>q.evaluate(async k=>{i36unlock();await navigator.locks.request(k,()=>{});},art);
const quota=async(p,b)=>{const s=await p.context().newCDPSession(p),origin=new URL(p.url()).origin;await s.send('Storage.overrideQuotaForOrigin',{origin,quotaSize:b});return async()=>{await s.send('Storage.overrideQuotaForOrigin',{origin});await s.detach();};};
const dl=async(p,button)=>{const [d]=await Promise.all([p.waitForEvent('download'),p.locator(button).click()]);return {name:d.suggestedFilename(),bytes:fs.readFileSync(await d.path())};};
const file=async(p,selector,b)=>p.locator(selector).setInputFiles({name:'synthetic-版本.json',mimeType:'application/json',buffer:Buffer.isBuffer(b)?b:Buffer.from(b)});
const logCase=(name,data)=>{log.push({scenario:name,...data});process.stdout.write(JSON.stringify(log.at(-1))+'\n');};
module.exports={fs,path,os,crypto,chromium,A,art,hist,priv,chr,exe,hash,noteRaw,stamp,title,body,mk,draft,draftRaw,ser,capture,open,close,restore,listen,tap,raw,seed,go,settle,reset,facts,hold,queued,release,quota,dl,file,log,logCase};
