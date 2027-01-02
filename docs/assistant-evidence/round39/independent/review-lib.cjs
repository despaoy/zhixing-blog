'use strict';
const fs=require('fs'),path=require('path'),http=require('http'),crypto=require('crypto'),assert=require('assert/strict'),cp=require('child_process');
const {chromium}=require('playwright'),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const root=path.resolve(__dirname,'..'), DIST=process.env.REVIEW_DIST||path.join(root,'candidate','dist'), BASE=process.env.BASE_DIST||path.join(root,'base','dist'), LEGACY=process.env.LEGACY_DIST||path.join(root,'..','legacy-pinned','dist');
const browserPath=process.env.CHROMIUM_PATH||undefined;
const key='zx-drafts',mk=(id,title,b,ext={})=>({id,title,body:b,category:'生活日常',summary:'合成摘要 '+b.slice(0,21),tags:['样本'],date:'2027-01-01',local:true,...ext});
const ids=['local-fixture-39-source','local-fixture-39-ident-a','local-fixture-39-ident-b','local-fixture-39-ident-c'];
const T='同名-PRIVATE39',S='来源-PRIVATE39',mark='PRIVATE39',long=Array.from({length:68},(_,i)=>'第'+i+'段：合成科研笔记，用来核对浏览位置。对照用内容，绝非真实笔记。').join('\n\n');
const source=mk(ids[0],S,'SOURCEBODY-PRIVATE39\n\n'+long,{customFuture:{text:'U39',k:[true,3]},extraData:{k:'原样保留'}});
const n1=mk(ids[1],T,'B1-PRIVATE39\n\n'+long,{summary:'相同摘要'});
const n2=mk(ids[2],T,'B2-PRIVATE39\n\n'+long,{summary:'相同摘要'});
const n3=mk(ids[3],T,'B3-PRIVATE39\n\n'+long,{summary:'相同摘要'});
const rows=[source,n1,n2,n3];
async function app(){
 let roots={'current':DIST,base:BASE,old:LEGACY},requests=[];
 const s=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost'),parts=u.pathname.split('/'),name=parts[1],r=roots[name];requests.push({method:req.method,url:req.url});
 if(!r||req.method!=='GET')return res.writeHead(404).end();
 const filename=path.resolve(r,'.'+('/'+parts.slice(2).join('/')).replace(/^\/$/,'/index.html'));if(!filename.startsWith(r+path.sep)||!fs.statSync(filename,{throwIfNoEntry:false})?.isFile())return res.writeHead(404).end();
 res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.webp':'image/webp','.woff2':'font/woff2'})[path.extname(filename)]||'application/octet-stream');res.setHeader('cache-control','no-store');fs.createReadStream(filename).pipe(res);
 });
 await new Promise(r=>s.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+s.address().port;
 const b=await chromium.launch({headless:true,executablePath:browserPath});const sessions=new Set();
 return {origin,version:await b.version(),requests,async session(width=1280,data=null,live='current'){
 const raw=Array.isArray(data)?JSON.stringify(data):data,c=await b.newContext({viewport:{width,height:768},acceptDownloads:true,storageState:raw===null?undefined:{cookies:[],origins:[{origin,localStorage:[{name:key,value:raw}]}]}});
 const errors=[],network=[];sessions.add(c);c.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));c.on('request',r=>network.push([r.method(),r.url(),r.postData()]));
 await c.route(url=>url.origin!==origin,route=>route.abort());c.setDefaultTimeout(4500);
 const p=await c.newPage();p.on('dialog',d=>d.accept());const go=async(p,h,side=live)=>{await p.goto(origin+'/'+side+'/'+h);};
 const more=async()=>{const p=await c.newPage();p.on('dialog',d=>d.accept());return p};
 await go(p,'#about');return {p,c,go,more,errors,network,close:async()=>{sessions.delete(c);await c.close()}};
 },close:async()=>{for(const c of sessions)await c.close();await b.close();await new Promise(r=>s.close(r));}};
}
async function raw(p){
 return p.evaluate(async k=>{
 if(!(await indexedDB.databases()).some(d=>d.name===k+'-tx-v1'))return localStorage.getItem(k);
 return new Promise((ok,no)=>{const r=indexedDB.open(k+'-tx-v1',1);r.onerror=()=>no(r.error);r.onsuccess=()=>{const db=r.result,tx=db.transaction('data'),get=tx.objectStore('data').get('raw');tx.oncomplete=()=>{ok(get.result);db.close()};tx.onabort=()=>no(tx.error)};})
 },key);
}
async function json(p){return JSON.parse(await raw(p))}
async function dl(p,sel){const d=p.waitForEvent('download');await p.locator(sel).click();const o=await d;return fs.readFileSync(await o.path())}
async function check(p,selector){await p.locator(selector).first().waitFor({state:'visible'})}
async function save(p,id){await p.locator('#editor button[type=submit]').click();await p.waitForURL(id?'**/#post/'+encodeURIComponent(id):'**/#post/*');await check(p,'#articleBody')}
async function submitFile(p,data,needle='导入完成'){const file=Buffer.isBuffer(data)?data:Buffer.from(JSON.stringify(data));await p.locator('#draftImport').setInputFiles({name:'synthetic-39.json',mimeType:'application/json',buffer:file});await p.locator('#draftImportStatus').filter({hasText:needle}).waitFor();return p.locator('#draftImportStatus').innerText()}
const filepdf=async p=>{const pdf=await p.pdf({preferCSSPageSize:true}),v=cp.spawnSync('pdftotext',['-layout','-','-'],{input:pdf});assert.equal(v.status,0);return {bytes:pdf.length,sha:sha(pdf),text:v.stdout.toString()}};
module.exports={fs,path,assert,sha,root,DIST,BASE,LEGACY,mk,ids,T,S,mark,long,source,n1,n2,n3,rows,app,raw,json,dl,check,save,submitFile,filepdf};
