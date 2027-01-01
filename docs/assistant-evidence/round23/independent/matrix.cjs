// Independent #23 review. All inputs synthetic. One writer page per operation,
// separate native lock holder, native queued grants and separate browser launches.
// Usage NODE_PATH=... CHROMIUM_PATH=... node matrix.cjs <dist> [native|stale|both] [notes|articles|both] [output.jsonl]
// By default checks raw legacy and discovers v1 transaction DB via native IDB APIs.
'use strict';
const {chromium}=require('playwright'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http');
const [dist,which='both',kinds='both',output,selectCases='both',orderSel='both']=process.argv.slice(2);
const log=o=>{let s=JSON.stringify(o);console.log(s);if(output)fs.appendFileSync(output,s+'\n')};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const note={id:'local-legacy',title:'保留的标题',category:'生活日常',summary:'合成摘要',date:'2026-12-18',local:true,tags:['alpha','研究'],body:'SYNTHETIC-legacy-文\r\n二行',extra:{saved:true}};
const article={id:'pub-legacy',title:'保留的标题',category:'自定义',summary:'合成摘要',updated:'2026-12-18T19:00:00.000Z',revision:4,body:'SYNTHETIC-legacy-文\r\n二行',extension:'kept'};
const keys={notes:'zx-drafts',articles:'zx-article-drafts-v1'},db=n=>n+'-tx-v1';
const markers=['SYNTHETIC-A-中\nsecond A','SYNTHETIC-B-表\nsecond B','SYNTHETIC-import-α'];
const pubBackup=a=>({format:'zhixing.article-drafts',version:1,articles:a.map(x=>{return Object.fromEntries(['id','title','category','summary','body','revision','updated'].map(k=>[k,x[k]]));})});
const makeRaw=(type,arr)=>JSON.stringify(type==='notes'?arr:{version:1,articles:arr,extension:'db-extension'},null,2);
const decoded=(type,raw)=>type==='notes'?JSON.parse(raw):JSON.parse(raw).articles;
async function serve(){
 return new Promise(r=>{let s=http.createServer((q,y)=>{const p=new URL(q.url,'http://localhost').pathname;if(p==='/hold'){y.setHeader('Content-Type','text/html');return y.end('<!doctype html><title>queue holder</title>')}const f=path.resolve(dist,p==='/'?'index.html':'.'+p);if(!f.startsWith(path.resolve(dist)+'/')||!fs.existsSync(f))return y.writeHead(404).end();y.setHeader('Content-Type',({'.js':'application/javascript','.css':'text/css','.html':'text/html','.webp':'image/webp'})[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(y)});s.listen(0,'127.0.0.1',()=>r(s))})
}
async function raw(p,key){return p.evaluate(async({key,dbName})=>{
 const legacy=localStorage.getItem(key),names=await indexedDB.databases();
 if(!names.some(n=>n.name===dbName))return {legacy,idb:null};
 return new Promise((resolve,reject)=>{const req=indexedDB.open(dbName);req.onsuccess=()=>{let d=req.result,tx=d.transaction('data','readonly'),q=tx.objectStore('data').get('raw');tx.oncomplete=()=>{resolve({legacy,idb:q.result??null});d.close()};tx.onabort=()=>reject(tx.error)};req.onerror=()=>reject(req.error)});
 },{key,dbName:db(key)})}
async function install(p,key,frozen){
 await p.evaluate(({key,frozen})=>{window.__trace={grants:0,forced:0,sets:0,commits:0,errors:[],bc:[],lastAck:null};const t=window.__trace;
 const manager=navigator.locks,request=manager.request.bind(manager);
 const get=Storage.prototype.getItem,set=Storage.prototype.setItem,org=get.call(localStorage,key);let depth=0;
 // Freeze ONLY this key's read by this writer while its REAL native grant is live.
 if(frozen)Storage.prototype.getItem=function(k){if(k===key&&this===localStorage&&depth){t.forced++;return org}return get.call(this,k)};
 Storage.prototype.setItem=function(k,v){if(k===key)t.sets++;return set.apply(this,arguments)};
 Object.defineProperty(manager,'request',{value:(name,...args)=>{if(name!==key)return request(name,...args);const f=args.pop();return request(name,...args,async l=>{t.grants++;depth++;try{return await f(l)}finally{depth--}})}});
 const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){let s=this;if(s.transaction.db.name===key+'-tx-v1')s.transaction.addEventListener('complete',()=>t.commits++);return put.apply(this,args)};
 },{key,frozen})
}
async function lockState(h,key,expected,empty=false){
 const until=Date.now()+9000;let seen=[];
 do {
  seen=await h.evaluate(async ([key,empty])=>{const q=await navigator.locks.query();return (empty?[...q.held,...q.pending]:q.pending).filter(x=>x.name===key).map(x=>x.clientId)},[key,empty]);
  if(seen.length===expected&&new Set(seen).size===expected)return seen;
  await wait(12)
 } while(Date.now()<until);
 throw Error('expected '+expected+' distinct '+(empty?'active':'pending')+' lock clients; observed '+JSON.stringify(seen));
}
const queue=(h,k,n)=>lockState(h,k,n);
async function inspectWriter(p,n){
 return p.evaluate(n=>({hash:location.hash,body:document.querySelector(n?'#body':'#articleSource')?.value||null,title:document.querySelector(n?'#title':'#articleTitle')?.value||null,error:n?document.querySelector('.notice[role="alert"]')?.textContent:document.querySelector('#studioError')?.textContent,status:document.querySelector(n?'#saveStatus':'#studioStatus')?.textContent,importStatus:document.querySelector(n?'#draftImportStatus':'#articleBackupStatus')?.textContent,importError:document.querySelector('#articleBackupError')?.textContent,trace:window.__trace}),n)
}
async function run(server,type,mode,kind,order){
 const prefix=type==='notes'?'local-':'pub-',k=keys[type],isN=type==='notes',old=isN?note:article,seed=makeRaw(type,[old]),otherKey=isN?keys.articles:keys.notes;
 const ctrl=await fs.promises.mkdtemp(path.join(os.tmpdir(),'zx23-review-')),origin='http://127.0.0.1:'+server.address().port;
 let c,lastStage='',reqs=[],errors=[],dialogs=[],writes={},result={type,mode,kind,order};
 const track=async()=>{const ctx=await chromium.launchPersistentContext(ctrl,{executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--disable-dev-shm-usage']});ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));ctx.on('request',r=>reqs.push({method:r.method(),url:r.url(),data:r.postData()}));return ctx};
 const guard=async(p,fn,ms=6500)=>p.waitForFunction(fn,null,{timeout:ms});
 try{
 lastStage='seed';c=await track();const h=await c.newPage();await h.goto(origin+'/hold');
 const otherSeed=isN?makeRaw('articles',[article]):makeRaw('notes',[note]);
 await h.evaluate(([k,s,k2,s2])=>{localStorage.setItem(k,s);localStorage.setItem(k2,s2);localStorage.setItem('zx-wall-state','{"id":"manga","auto":false}')},[k,seed,otherKey,otherSeed]);
 const p=[await c.newPage(),await c.newPage()],hasImp=kind==='edit-import',newPair=kind==='new-new';
 const editor=isN?'#write':'#compose', title=isN?'#title':'#articleTitle',body=isN?'#body':'#articleSource',save=isN?'#editor button[type=submit]':'#articleSave';
 const rows=[old,{...old,id:prefix+'import',body:markers[2],title:'合成导入'}];
 for(let i=0;i<2;i++){
  const imp=hasImp&&i===1;lastStage='boot'+i;await p[i].goto(origin+'/'+(imp?(isN?'#write':'#studio'):editor+(newPair?'':'/'+old.id)),{waitUntil:'networkidle'});
  if(!imp){await p[i].locator(body).waitFor();if(!newPair&&await p[i].locator(body).inputValue()!==old.body.replace(/\r\n/g,'\n'))throw Error('wrong original editor');await p[i].locator(title).fill('writer '+i);await p[i].locator(body).fill(markers[i])}
  else if(!isN){await p[i].locator('#articleImport').setInputFiles({name:'synthetic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(pubBackup(rows)))});await p[i].locator('#articleImportApply').waitFor()}
  if(imp&&isN)p[i].on('dialog',async d=>{dialogs.push(d.message());await d.accept()});
  await install(p[i],k,mode==='stale'&&order[1]===i);
 }
 const initReqCount=reqs.length;
 lastStage='hold';await h.evaluate(k=>{window.__holding=false;void navigator.locks.request(k,()=>new Promise(r=>{window.__release=r;window.__holding=true}))},k);await guard(h,()=>window.__holding);
 const action=async i=>{if(hasImp&&i===1){if(isN)return p[i].locator('#draftImport').setInputFiles({name:'synthetic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(rows))});return p[i].locator('#articleImportApply').click()}return p[i].locator(save).click()};
 lastStage='queue first';await action(order[0]);await queue(h,k,1);
 lastStage='queue second';await action(order[1]);await queue(h,k,2);
 const lockQueue=await h.evaluate(async k=>(await navigator.locks.query()).pending.filter(x=>x.name===k).map(x=>x.clientId),k);
 if(new Set(lockQueue).size!==2)throw Error('not two browser lock clients');
 await h.evaluate(()=>window.__release());
 lastStage='settle';await lockState(h,k,0,true);
 for(let i=0;i<2;i++){
  if(hasImp&&i===1){await p[i].waitForFunction(n=>{const txt=document.querySelector(n?'#draftImportStatus':'#articleBackupStatus')?.textContent;return /完成|失败/.test(txt||'')||/失败/.test(document.querySelector('#articleBackupError')?.textContent||'')},isN,{timeout:5000})}
  else{await p[i].waitForFunction(n=>location.hash.startsWith('#post/')||(!n&&location.hash.startsWith('#compose/pub-')&&document.querySelector('#content h2')?.textContent.includes('无法打开'))||!!document.querySelector(n?'#editor button[type=submit]:not(:disabled)':'#articleSave:not(:disabled)'),isN,{timeout:4500})}
 }
 writes=await Promise.all(p.map(x=>inspectWriter(x,isN)));
 const publicRequests=reqs.slice(initReqCount);result.runtimeRequests=publicRequests;
 let before=await raw(h,k), raw1=before.idb??before.legacy;
 result.got=decoded(type,raw1).map(x=>({id:x.id,body:x.body,rev:x.revision,extension:x.extension||x.extra}));result.writers=writes;result.lockClients=lockQueue.length;
 const accepted=(w,i)=>hasImp&&i===1 ? /完成/.test(w.importStatus||'') : isN ? w.hash.startsWith('#post/') : w.hash.startsWith('#compose/pub-')&&/已保存/.test(w.status||'');
 const expectedBodies=(newPair?[old.body,...markers.slice(0,2)]:hasImp?[markers[0],markers[2]]:[markers[order[0]]]).sort();
 const checks={bothClients:lockQueue.length===2,receipts:writes.every(w=>w.trace.grants===1),contents:JSON.stringify(result.got.map(x=>x.body).sort())===JSON.stringify(expectedBodies),otherStore:(await raw(h,otherKey)).legacy===otherSeed,privateRequests:!publicRequests.length};
 checks.visibleReceipts=writes.every((w,i)=>kind==='edit-edit'&&i===order[1]?w.body===markers[i]&&/修改|删除|冲突/.test(w.error||''):accepted(w,i));
 if(kind==='edit-edit'){const lose=writes[order[1]];checks.loserRecoverable=lose.body===markers[order[1]]&&/修改|删除|冲突/.test(lose.error)&&!/已保存到当前入口|本页已提交保存/.test(lose.status||'');if(!isN)checks.revOnce=result.got[0].rev===old.revision+1}
 if(hasImp)checks.importReport=/新增 1 篇/.test(writes[1].importStatus)&&new RegExp(order[0]===0?'冲突 1 篇':'重复 1 篇').test(writes[1].importStatus);
 if(!isN)checks.wrapper=JSON.parse(raw1).extension==='db-extension';
 checks.legacyField=result.got.find(x=>x.id===old.id)?.extension!==undefined;
 lastStage='both reload';for(const pg of p){await pg.reload({waitUntil:'load'});const rr=await raw(pg,k);if((rr.idb??rr.legacy)!==raw1)throw Error('inconsistent on reload')}
 checks.bothReload=true;
 lastStage='new browser process';await c.close();c=await track();let fresh=await c.newPage();await fresh.goto(origin+'/hold');let newRaw=await raw(fresh,k);checks.afterRestart=(newRaw.idb??newRaw.legacy)===raw1;
 result.usesIDB=before.idb!==null;result.legacySeedRetained=before.legacy===seed;
 lastStage='download';await fresh.goto(origin+'/'+(isN?'#write':'#studio'));const ex=fresh.locator(isN?'#export':'#articleExport');await ex.waitFor();let down=fresh.waitForEvent('download');await ex.click();const file=JSON.parse(await fs.promises.readFile(await (await down).path(),'utf8'));
 checks.portable=isN?Array.isArray(file)&&JSON.stringify(file)===JSON.stringify(JSON.parse(raw1)):JSON.stringify(file)===JSON.stringify(pubBackup(decoded(type,raw1)));
 lastStage='re-open each body from UI';
 checks.openEditors=true;
 for(const row of decoded(type,raw1)){
  await fresh.goto(origin+'/'+editor+'/'+encodeURIComponent(row.id));
  await fresh.waitForFunction(([sel,body])=>document.querySelector(sel)?.value===body,[body,row.body.replace(/\r\n?/g,'\n')],{timeout:5000});
 }
 if(before.idb!==null){checks.retiredLegacy=before.legacy===null;checks.actualCommits=writes.map(x=>x.trace.commits).reduce((a,b)=>a+b,0)===(kind==='edit-edit'?1:2)}
 checks.errors=!errors.length;result.checks=checks;result.passed=Object.values(checks).every(Boolean);
 }catch(e){result.harnessError=lastStage+': '+e.message.slice(0,500);result.writers=writes;result.errors=errors}finally{if(c)await c.close();await fs.promises.rm(ctrl,{recursive:true,force:true})}
 log(result)
}
module.exports={lockState,serve,raw,note,article,keys,markers,makeRaw,pubBackup,decoded,wait,inspectWriter};
if(require.main===module)(async()=>{const s=await serve(),cases=selectCases==='both'?['new-new','edit-edit','edit-import']:selectCases.split(',');try{for(const ty of kinds==='both'?['notes','articles']:[kinds])for(const mo of which==='both'?['native','stale']:[which])for(const kind of cases)for(const order of orderSel==='both'?[[0,1],[1,0]]:orderSel==='ab'?[[0,1]]:[[1,0]])await run(s,ty,mo,kind,order)}finally{await new Promise(r=>s.close(r))}})().catch(e=>{console.error(e);process.exitCode=1});
