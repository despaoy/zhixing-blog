// Independent real Chromium integration probe. Tests application through buttons and routes.
// Storage/transaction/event observers do not implement a mock DB. Fault modes explicitly abort
// or delay a real DB operation or stale localStorage observation; normal cases are native.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),{chromium}=require('playwright');
const {createHash}=require('node:crypto'),sha=x=>createHash('sha256').update(x).digest('hex');
const [distArg,out,modes='normal-pq,normal-qp,empty-pq,empty-qp,migration,legacy-invalid,db-invalid,abort-first,abort-later,no-idb,no-lock,missing-event,delayed-read,cleanup-fail,navigate,focus,private,file,restore']=process.argv.slice(2),dist=path.resolve(distArg);
const K='zx-read-later-v1',A='point-dg',B='rwkv-key',C='lora',gone='gone-r22-review',N='zx-drafts',D='zx-article-drafts-v1',wall='{"id":"manga","auto":false}';
const priv=JSON.stringify([{id:'local-review22',title:'合成私人标记',body:'SYNTH-PRIVATE-R22',category:'生活日常',summary:'合成',tags:['合成'],date:'2026-12-18',local:true}]);
const draft=JSON.stringify({version:1,articles:[{id:'pub-review22',revision:1,title:'合成草稿',body:'SYNTH-UNPUBLISHED-R22',category:'技术学习',summary:'合成',updated:'2026-12-18T00:00:00.000Z'}]});
const files=new Map([['/','document'],['/manga.css','stylesheet'],['/note-render.css','stylesheet'],['/wallpapers/manga.webp','image'],...fs.readdirSync(dist).filter(x=>x.endsWith('.js')).map(x=>['/'+x,'script']),...fs.readdirSync(path.join(dist,'vendor')).filter(x=>x.endsWith('.js')).map(x=>['/vendor/'+x,'script'])]);
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost'),f=path.join(dist,u.pathname==='/'?'index.html':'.'+u.pathname);
 if(!f.startsWith(dist+path.sep)||!fs.existsSync(f)||!files.has(u.pathname))return res.writeHead(404).end();res.writeHead(200,{'Content-Type':{'.js':'application/javascript','.html':'text/html','.css':'text/css','.webp':'image/webp'}[path.extname(f)]});fs.createReadStream(f).pipe(res)});
const log={node:process.version,distHashes:Object.fromEntries([...files.keys()].map(k=>[k,sha(fs.readFileSync(path.join(dist,k==='/'?'index.html':'.'+k)))])),cases:[]};
let browser,origin;const delay=ms=>new Promise(r=>setTimeout(r,ms)),put=()=>fs.writeFileSync(out,JSON.stringify(log,null,1)+'\n');
function instrumentation({K,old,mode,N,D,priv,draft,wall}){
 if(!['http:','file:'].includes(location.protocol))return;
 const S=Storage.prototype,raw=S.getItem,write=S.setItem,remove=S.removeItem;
 window.revBefore={raw:raw.call(localStorage,K),private:raw.call(localStorage,N),draft:raw.call(localStorage,D),wall:raw.call(localStorage,'zx-wall-state')};
 if(location.protocol==='file:'||mode==='restore'&&location.search==='?P'){
  // Fixed startup wallpaper, legacy bytes only before the first actual #articles entry.
  if(revBefore.wall===null)write.call(localStorage,'zx-wall-state',wall);
  if(location.hash==='#articles'&&revBefore.raw===null&&old!==null)write.call(localStorage,K,old);
  if(location.hash==='#articles'&&revBefore.private===null)write.call(localStorage,N,priv);
  if(location.hash==='#articles'&&revBefore.draft===null)write.call(localStorage,D,draft);
 }
 const trace=window.revTrace=[],record=(what,more={})=>trace.push({what,t:performance.timeOrigin+performance.now(),...more});
 window.revLegacy=()=>raw.call(localStorage,K);
 window.revPrivate=()=>[raw.call(localStorage,N),raw.call(localStorage,D)];window.revStale=false;
 S.getItem=function(k){if(k===K&&this===localStorage){const real=raw.call(this,k);if(window.revStale){record('legacy-stale',{real,returned:old});return old}record('legacy-read',{raw:real});}return raw.apply(this,arguments)};
 S.setItem=function(k,v){const res=write.apply(this,arguments);if(this===localStorage)record('ls-put',{key:k,value:v});return res};
 S.removeItem=function(k){if(k===K&&window.revFailCleanup){record('cleanup-suppressed');throw new DOMException('controlled cleanup denied','SecurityError')}
  const res=remove.apply(this,arguments);if(this===localStorage)record('ls-delete',{key:k});return res};
 if(mode==='no-idb'){Object.defineProperty(window,'indexedDB',{value:undefined});return}
 const initialBC=globalThis.BroadcastChannel;
 if(initialBC){const f=initialBC.prototype.postMessage;initialBC.prototype.postMessage=function(v){record('bc-post',{name:this.name,message:v});if(window.revDropBroadcast)return;return f.apply(this,arguments)};
  const BC=class extends initialBC{constructor(name){super(name);this.addEventListener('message',e=>record('bc-message',{name,message:e.data,isTrusted:e.isTrusted}))}};globalThis.BroadcastChannel=BC;
 }
 if(!globalThis.indexedDB)return;
 const fac=IDBFactory.prototype,open=fac.open;fac.open=function(...a){record('db-open',{args:a});if(window.revFailOpen)throw new DOMException('controlled open denied','SecurityError');return open.apply(this,a)};
 const txp=IDBDatabase.prototype,tx=txp.transaction;let counter=0,tm=new WeakMap();
 txp.transaction=function(...a){const t=tx.apply(this,a),id=++counter;tm.set(t,id);record('tx',{id,name:this.name,args:a,mode:t.mode});
  t.addEventListener('complete',()=>record('complete',{id}));t.addEventListener('abort',()=>record('abort',{id,error:t.error?.name}));return t};
 const op=IDBObjectStore.prototype;
 for(const method of ['put','add','delete','clear','get','getAll','getAllKeys']){
  const f=op[method];op[method]=function(...a){const t=this.transaction,i=tm.get(t)||0;
   record('db-'+method,{id:i,store:this.name,args:a});const req=f.apply(this,a);
   const read=method==='get'||method.startsWith('getAll');
   req.addEventListener('success',()=>{record('db-'+method+'-ok',{id:i,value:req.result});
    if(!read&&window.revAbortNext){window.revAbortNext=false;record('forced-abort',{id:i});t.abort()}
   });return req};
 }
 // Query authority through its own new actual read-only transaction; bypass test observation.
 window.revDump=async()=>{
  const all=await indexedDB.databases(),result=[];
  for(const dd of all){
   if(!dd.name)continue;
   const db=await new Promise((ok,no)=>{const r=open.call(indexedDB,dd.name);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
   try{
    for(const store of db.objectStoreNames){
     const t=tx.call(db,store,'readonly'),o=t.objectStore(store),r1=o.getAll(),r2=o.getAllKeys(),
      [records,keys]=await Promise.all([r1,r2].map(r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})));
     result.push({db:dd.name,version:db.version,store,records,keys});
    }
   }finally{db.close()}
  }
  return result;
 };
}
function snapshot([A,B,C]){
 const ctl=id=>{const n=document.querySelector('button[data-later="'+id+'"]');return n?[n.getAttribute('aria-pressed'),n.disabled,n.textContent]:null};
 return {buttons:[A,B,C].map(ctl),status:document.querySelector('#laterStatus')?.textContent,raw:revLegacy(),private:revPrivate(),before:revBefore,route:location.hash,
  shelf:[...document.querySelectorAll('#laterEntries a.post')].map(e=>e.getAttribute('href')),focus:document.activeElement?.getAttribute('href')||document.activeElement?.id,
  visibility:document.visibilityState,trace:revTrace.slice()};
}
function dumpIds(d){const nonempty=d.filter(x=>x.records.length>0);assert.equal(nonempty.length,1,'single authoritative store');
 const vals=nonempty[0].records;assert.equal(vals.length,1,'single atomic record');const v=vals[0];
 // Exact record format supplied by schema discovery, not UI result/current-legacy bytes.
 if(Array.isArray(v))return v;
 for(const key of ['ids','members','bookmarks','value','saved'])if(Array.isArray(v[key]))return v[key];
 throw Error('Unrecognized authoritative record schema: '+JSON.stringify(v));
}
function puts(tr){return tr.filter(t=>['db-put','db-add','db-delete','db-clear'].includes(t.what)&&t.id&&tr.some(e=>e.what==='complete'&&e.id===t.id))}
function readStatus(s){return s.status||''}
async function run(mode){
 const r={mode,boots:[],checks:[],trace:[]};log.cases.push(r);
 const old=mode==='legacy-invalid'?'[broken':mode.startsWith('empty')||['restore','file','private'].includes(mode)?null:mode==='migration'||mode==='cleanup-fail'?JSON.stringify([C,gone]):JSON.stringify([C]);
 const useFile=mode==='file',seed={name:K,value:old},entries=[{name:'zx-wall-state',value:wall},{name:N,value:priv},{name:D,value:draft},...old===null?[]:[seed]],profile=mode==='restore'?fs.mkdtempSync(path.join(os.tmpdir(),'zx22-reviewdb-')):null;
 r.legacyOld=old;let ctx,net=[],errors=[],cursor=0,pages=[];
 async function create(fresh=false){
  ctx=profile?await chromium.launchPersistentContext(profile,{executablePath:process.env.CHROMIUM_PATH,headless:true}):await browser.newContext({storageState:useFile?undefined:{cookies:[],origins:[{origin,localStorage:entries}]}});
  ctx.setDefaultTimeout(8000);net=[];errors=[];cursor=0;pages=[];
  if(profile){const c=await ctx.browser().newBrowserCDPSession(),j=await c.send('SystemInfo.getProcessInfo');await c.detach();
   r.browserPids??=[];r.browserPids.push(j.processInfo.find(x=>x.type==='browser')?.id);assert.ok(r.browserPids.at(-1));}
  ctx.on('request',req=>net.push(req));ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
  await ctx.route(u=>u.origin!==origin&&u.protocol!=='file:',req=>req.abort());
  await ctx.addInitScript(instrumentation,{K,old,mode,N,D,priv,draft,wall});return ctx;
 }
 async function open(name,route='articles'){
  const p=await ctx.newPage();pages.push(p);const entry=useFile?'file://'+path.join(dist,'index.html'):origin+'/',url=entry+'?'+name+'#'+route;
  assert.equal(net.length,cursor);await p.goto(url);await p.waitForLoadState('load');
  await p.waitForFunction(file=>document.querySelector('#wallStatus')?.textContent.startsWith('当前壁纸：漫画手账')&&getComputedStyle(document.body).backgroundImage.includes('wallpapers/manga.webp')&&(file||performance.getEntriesByType('resource').some(e=>e.name.endsWith('/wallpapers/manga.webp')&&e.decodedBodySize>0&&e.responseEnd>0)),useFile);
  await p.evaluate(()=>new Promise(d=>requestAnimationFrame(()=>requestAnimationFrame(d))));
  const req=net.slice(cursor);for(const x of req){
   const u=new URL(x.url()),nm=useFile?'/'+path.relative(dist,decodeURIComponent(u.pathname)):u.pathname,kind=nm==='/index.html'?'/':nm;
   assert.equal(files.get(kind),x.resourceType(),'unexpected startup '+x.url());assert.equal(x.method(),'GET');assert.equal(x.postData(),null);
   const res=await x.response();assert.ok(res?.ok());assert.equal(await res.finished(),null);
  }
  assert.ok(req.some(x=>x.url().endsWith('/wallpapers/manga.webp')));r.boots.push({name,route,requests:req.map(x=>x.url().replace(origin,''))});cursor=net.length;
  return p;
 }
 const ctl=(p,id)=>p.locator('button[data-later="'+id+'"]');
 async function snapshots(){return await Promise.all(pages.map(p=>p.evaluate(snapshot,[A,B,C])))}
 async function ready(p,id,value){await p.locator('button[data-later="'+id+'"][aria-pressed="'+value+'"]:not([disabled])').waitFor({state:'attached',timeout:8000})}
 async function waitCheck(tag,fn){const start=performance.now();let last;do{try{const v=await fn();r.checks.push({tag,ms:Math.round(performance.now()-start),...v});return v}catch(e){last=e;await delay(40)}}while(performance.now()-start<8000);throw Error(tag+': '+last)}
 async function stage(tag,desired,expectedWrites,prior=0){
  return waitCheck(tag,async()=>{
   const pending=await pages[0].evaluate(async k=>{const q=await navigator.locks.query();return [...q.held,...q.pending].filter(l=>l.name===k).length},K);
   assert.equal(pending,0,'all intents resolved before stage assertion');
   const states=await snapshots(),dumps=await Promise.all(pages.map(p=>p.evaluate(()=>revDump())));
   for(const [i,s] of states.entries()){
    const d=dumps[i],ids=dumpIds(d);assert.deepEqual(ids.slice().sort(),desired.slice().sort());
    for(const [i,id] of [A,B,C].entries()){const b=s.buttons[i];if(b){assert.equal(b[0],String(ids.includes(id)));assert.equal(b[1],false);assert.equal(b[2],ids.includes(id)?'取消收藏':'加入收藏')}}
   }
   const w=states.flatMap(s=>puts(s.trace));assert.equal(w.length-prior,expectedWrites,'committed logical writes');
   for(const s of states){
    const tr=s.trace;const changes=puts(tr);
    const actual=tr.filter(e=>e.what==='db-put'&&e.id&&tr.some(t=>t.what==='tx'&&t.id===e.id&&t.name==='zx-read-later-v2'));
    assert.equal(actual.length,changes.length,'no redundant/aborted put attempt in normal path');
    const sent=tr.filter(e=>e.what==='bc-post'&&e.name==='zx-read-later-v2');
    assert.equal(sent.length,changes.length,'exactly one signal for each committed changed intent');
    assert.ok(sent.every(e=>e.message==='changed'),'no IDs/private data in signal');
    for(let i=0;i<sent.length;i++){const c=tr.find(e=>e.what==='complete'&&e.id===changes[i].id);assert.ok(c&&sent[i].t>=c.t,'signal emitted after actual commit')}
   }
   return {dumps,committedTotal:w.length,states:states.map(s=>({buttons:s.buttons,shelf:s.shelf,status:s.status,raw:s.raw}))};
  });
 }
 async function gate(p,q,x,y,reverse=false){
  await p.evaluate(k=>new Promise(held=>navigator.locks.request(k,()=>new Promise(release=>{window.guardRelease=release;held()}))),K);
  try{
   const second=reverse?p:q;await second.evaluate(()=>revStale=true);
   const btns=reverse?[ctl(q,y),ctl(p,x)]:[ctl(p,x),ctl(q,y)];for(const b of btns)await b.click();
   await waitCheck('genuine two queued',async()=>{
    const v=await p.evaluate(async k=>{const s=await navigator.locks.query();return [s.held.filter(l=>l.name===k).length,s.pending.filter(l=>l.name===k).length,new Set(s.pending.filter(l=>l.name===k).map(l=>l.clientId)).size]},K);assert.deepEqual(v,[1,2,2]);return {locks:v};
   });
  }finally{await p.evaluate(()=>window.guardRelease())}
 }
 try{
  await create();
  const p=await open('P',mode==='passive-private'?'notebook':'articles');
  if(mode==='no-idb'){
   await p.locator('#laterStatus').filter({hasText:'无法读取'}).waitFor();assert.ok(await ctl(p,A).isDisabled());assert.equal(await p.evaluate(()=>revLegacy()),old);await p.locator('a[href="#post/'+A+'"]').click();await p.locator('.article-title').waitFor();
  }else if(mode==='legacy-invalid'){
   await p.locator('#laterStatus').filter({hasText:'无法读取'}).waitFor();assert.equal(await ctl(p,A).isDisabled(),true);assert.equal(await p.evaluate(()=>revLegacy()),old);assert.ok((await p.evaluate(()=>revDump())).every(s=>s.records.length===0));
   await p.locator('a.post[href="#post/'+A+'"]').click();await p.locator('.article-title').waitFor();
  }else if(mode==='no-lock'){
   await ready(p,A,false);await p.evaluate(()=>Object.defineProperty(navigator,'locks',{value:undefined}));
   // No-idb mode is injected preboot below after actual API path known.
   await ctl(p,A).click();await p.locator('#laterStatus').filter({hasText:mode==='no-lock'?'Web Locks':'不可用'}).waitFor();assert.equal(await p.evaluate(()=>revLegacy()),old);
  }else if(mode==='normal-pq'||mode==='normal-qp'||mode==='empty-pq'||mode==='empty-qp'||mode==='restore'){
   const q=await open('Q'),reverse=mode.endsWith('qp'),base=old===null?[]:[C];
   for(const x of [p,q])await ready(x,A,false);
   const pre=await Promise.all(pages.map(x=>x.evaluate(()=>revDump())));assert.ok(pre.every(d=>d.every(s=>s.records.length===0)&&d.every(s=>s.db!=='zx-read-later-v2')),'passive reader does not create or migrate shelf database');
   await gate(p,q,A,B,reverse);let s=await stage('different add',base.concat([A,B]),2);
   await gate(p,q,A,A,reverse);s=await stage('same remove',base.concat([B]),1,s.committedTotal);
   await gate(p,q,A,A,reverse);s=await stage('same add',base.concat([A,B]),1,s.committedTotal);
   await gate(p,q,B,B,reverse);s=await stage('same remove B',base.concat([A]),1,s.committedTotal);
   if(mode==='restore'){
    const last=s.dumps[0];r.beforeClose={dump:last,states:await snapshots()};await ctx.close();ctx=null;await create(true);
    assert.notEqual(r.browserPids[0],r.browserPids[1],'new Chrome process on same profile');const pp=await open('R','later');
    await pp.locator('#laterEntries a[href="#post/'+A+'"]').waitFor();assert.equal(await pp.locator('#laterCount').innerText(),'1 篇文章');assert.deepEqual(await pp.evaluate(()=>revDump()),last);r.reopen=true;
   }
  }else if(mode==='bypass-lock'){
   const q=await open('Q');await ready(p,A,false);await ready(q,B,false);
   // Deliberate fault: bypass Web Locks coordinator while leaving the IDB
   // transactions entirely native. The app's transaction is the safety net.
   await Promise.all(pages.map(x=>x.evaluate(k=>{
    const req=navigator.locks.request.bind(navigator.locks);
    navigator.locks.request=function(name,...a){if(name!==k)return req(name,...a);return Promise.resolve(a.at(-1)())};
   },K)));
   await Promise.all([ctl(p,A).click(),ctl(q,B).click()]);await stage('no coordinator, transactional merge',[C,A,B],2);
  }else if(mode==='migration'||mode==='cleanup-fail'){
   await ready(p,C,true);assert.equal(await p.evaluate(()=>revLegacy()),old);
   assert.ok((await p.evaluate(()=>revDump())).every(x=>x.records.length===0&&x.db!=='zx-read-later-v2'),'read did not create or write authoritative database');
   if(mode==='cleanup-fail')await p.evaluate(()=>revFailCleanup=true);
   await ctl(p,A).click();await stage('first explicit migration',[C,A,gone],1);
   await p.locator('[data-nav=later]').click();await p.locator('#clearMissingLater').waitFor();
   await p.locator('#clearMissingLater').click();await stage('explicit cleanup missing',[C,A],1,1);
   if(mode==='cleanup-fail')assert.equal(await p.evaluate(()=>revLegacy()),old);
   await ctl(p,A).click();await stage('remove A',[C],1,2);
   await ctl(p,C).click();await stage('remove last',[],1,3);
   // Remount with stale legacy bytes: empty committed state must not re-import.
   await p.evaluate(([K,old])=>localStorage.setItem(K,old),[K,old]);
   await p.locator('[data-nav=articles]').click();await ready(p,C,false);assert.deepEqual(dumpIds(await p.evaluate(()=>revDump())),[]);
  }else if(mode==='abort-first'||mode==='abort-later'){
   await ready(p,A,false);
   if(mode==='abort-later'){await ctl(p,A).click();await stage('saved before abort',[A,C],1)}
   await p.evaluate(()=>revAbortNext=true);const before=await p.evaluate(()=>revDump());
   const id=mode==='abort-first'?A:B;await ctl(p,id).click();
   await waitCheck('abort genuinely observed',async()=>{const t=await p.evaluate(()=>revTrace);assert.ok(t.some(x=>x.what==='forced-abort'));assert.ok(t.some(x=>x.what==='abort'));return {}});
   await delay(100);const after=await p.evaluate(()=>revDump());if(mode==='abort-first'){assert.deepEqual(after.filter(x=>x.db!=='zx-read-later-v2'),before);assert.ok(after.filter(x=>x.db==='zx-read-later-v2').every(x=>x.records.length===0));assert.equal(puts(await p.evaluate(()=>revTrace)).length,0)}else assert.deepEqual(after,before);
   if(mode==='abort-first')assert.equal(await p.evaluate(()=>revLegacy()),old);
   assert.equal(await ctl(p,id).getAttribute('aria-pressed'),'false');assert.doesNotMatch(await p.locator('#laterStatus').innerText(),/已加入稍后阅读/);
  }else if(mode==='missing-event'||mode==='missing-event-nav'){
   await ready(p,A,false);await ctl(p,A).click();await stage('migrate normally',[C,A],1);
   const q=await open('Q');await ready(q,A,true);await ready(q,B,false);await p.evaluate(()=>revDropBroadcast=true);await ctl(p,B).click();
   await ready(p,B,true);await waitCheck('authority written',async()=>{assert.deepEqual(dumpIds(await q.evaluate(()=>revDump())).sort(),[A,B,C].sort());return {}});
   // A missed notification is allowed to stay stale until a real lifecycle trigger.
   const before=await ctl(q,B).getAttribute('aria-pressed');assert.equal(before,'false','missed signal actually left peer stale before catch-up');
   if(mode==='missing-event-nav'){
    await q.locator('[data-nav=later]').click();await q.locator('#laterEntries a[href="#post/'+B+'"]').waitFor();assert.equal(await q.locator('#laterCount').innerText(),'3 篇文章');
   }else{await q.bringToFront();await q.evaluate(()=>window.dispatchEvent(new Event('focus')));await ready(q,B,true);r.focusTriggerSynthetic=true;}
   r.catchupBefore=before;assert.equal(puts(await q.evaluate(()=>revTrace)).length,0,'peer reread is read-only');
  }else if(mode==='navigate'){
   await ready(p,A,false);
   await p.evaluate(k=>new Promise(held=>navigator.locks.request(k,()=>new Promise(release=>{window.guardRelease=release;held()}))),K);
   try{await ctl(p,A).click();await waitCheck('queued',async()=>{assert.equal(await p.evaluate(async k=>(await navigator.locks.query()).pending.filter(l=>l.name===k).length,K),1);return {}});await p.locator('[data-nav=about]').click();await p.locator('#crumb').filter({hasText:'关于'}).waitFor();}
   finally{await p.evaluate(()=>window.guardRelease())}
   await delay(250);assert.ok((await p.evaluate(()=>revDump())).every(x=>x.records.length===0));assert.equal(await p.evaluate(()=>revLegacy()),old);
  }else if(mode==='focus'){
   const q=await open('Q');await ready(p,A,false);await ctl(p,A).click();await stage('first',[C,A],1);
   await q.locator('[data-nav=later]').click();const link=q.locator('#laterEntries a[href="#post/'+C+'"]');await link.waitFor();await link.focus();await ctl(p,B).click();
   await q.locator('#laterEntries a[href="#post/'+B+'"]').waitFor();assert.equal(await q.evaluate(()=>document.activeElement.getAttribute('href')),'#post/'+C);
   await ctl(p,C).click();await link.waitFor({state:'detached'});assert.ok(await q.evaluate(()=>!!document.activeElement.closest('#laterEntries,#laterHeading')));
  }else if(mode==='passive-private'){
   await p.locator('a[href="#post/local-review22"]').click();await p.locator('.article-title').waitFor();await p.locator('[data-nav=studio]').click();await p.locator('a[href="#compose/pub-review22"]').waitFor();await p.locator('a[href="#compose/pub-review22"]').click();await p.locator('#articleTitle').waitFor();
   assert.equal(await p.evaluate(()=>revTrace.filter(x=>x.what==='db-open'&&x.args[0]==='zx-read-later-v2').length),0,'private-only routes never open shelf DB');
   assert.ok((await p.evaluate(()=>revDump())).every(x=>x.db!=='zx-read-later-v2'));
  }else if(mode==='private'){
   await ready(p,A,false);await p.locator('[data-nav=notebook]').click();await p.locator('a[href="#post/local-review22"]').waitFor();assert.equal(await p.locator('button[data-later]').count(),0);
   await p.locator('[data-nav=studio]').click();await p.locator('a[href="#compose/pub-review22"]').waitFor();assert.equal(await p.locator('button[data-later]').count(),0);
  }else if(mode==='invalid-after-boot'){
   await ready(p,A,false);
   await p.evaluate(k=>localStorage.setItem(k,'[invalid-after-boot'),K);
   await ctl(p,A).click();await p.locator('#laterStatus').filter({hasText:'无法读取'}).waitFor();assert.ok(await ctl(p,A).isDisabled());
   assert.equal(await p.evaluate(()=>revLegacy()),'[invalid-after-boot');assert.ok((await p.evaluate(()=>revDump())).every(x=>x.db!=='zx-read-later-v2'||x.records.length===0));assert.equal(puts(await p.evaluate(()=>revTrace)).length,0);
  }else if(mode==='return-stale-neighbor'){
   const q=await open('Q');await ready(p,A,false);await ctl(p,A).click();await stage('seed shelf',[C,A],1);
   await p.locator('[data-nav=later]').click();const link=p.locator('#laterEntries a[href="#post/'+A+'"]');await link.waitFor();await link.click();await p.locator('.article-title').waitFor();
   await ctl(q,A).click();await ready(p,A,false);
   await q.evaluate(()=>revDropBroadcast=true);await ctl(q,A).click();await ready(q,A,true);
   assert.equal(await ctl(p,A).getAttribute('aria-pressed'),'false');
   await p.goBack();await link.waitFor();
   assert.equal(await p.evaluate(()=>document.activeElement.getAttribute('href')),'#post/'+A,'return restores desired card after stale neighbor fallback');
  }else if(mode==='route-back-delay'||mode==='route-tab-away'){
   // Start from a real shelf with two valid saved articles, and navigate into the
   // second. Force a read failure on the current reader, recovering while Back
   // enters the shelf. The proper article should obtain focus when it reappears.
   await ready(p,A,false);await ctl(p,A).click();await stage('seed shelf',[C,A],1);
   await p.locator('[data-nav=later]').click();const link=p.locator('#laterEntries a[href="#post/'+A+'"]');await link.waitFor();await link.click();await p.locator('.article-title').waitFor();
   await p.evaluate(()=>revFailOpen=true);await p.evaluate(()=>window.dispatchEvent(new Event('focus')));await p.locator('#laterStatus').filter({hasText:'无法读取'}).waitFor();
   await p.evaluate(tabAway=>{
    revFailOpen=false;
    if(tabAway){
     const nativeTransaction=IDBDatabase.prototype.transaction;
     IDBDatabase.prototype.transaction=function(...ar){
      const tx=nativeTransaction.apply(this,ar);
      if(this.name==='zx-read-later-v2'&&tx.mode==='readonly'&&location.hash==='#later'&&!window.holdShelfRead){
       window.holdShelfRead=true;
       let callback;Object.defineProperty(tx,'oncomplete',{get(){return callback},set(fn){callback=fn;tx.addEventListener('complete',ev=>{window.releaseShelfRead=()=>fn.call(tx,ev)})}});
      }return tx;
     };
    }
   },mode==='route-tab-away');await p.goBack();
   if(mode==='route-tab-away'){
    await p.waitForFunction(()=>typeof window.releaseShelfRead==='function');await p.locator('#laterHeading').focus();
    await p.keyboard.press('Tab');const focused=await p.evaluate(()=>({href:document.activeElement.getAttribute('href'),id:document.activeElement.id}));assert.notEqual(focused.id,'laterHeading');
    await p.evaluate(()=>releaseShelfRead());await link.waitFor();await ready(p,A,true);
    assert.deepEqual(await p.evaluate(()=>({href:document.activeElement.getAttribute('href'),id:document.activeElement.id})),focused,'async return does not steal focus after Tab');
   }else{
    await link.waitFor();await ready(p,A,true);
    assert.equal(await p.evaluate(()=>document.activeElement.getAttribute('href')),'#post/'+A,'return focus on restored shelf link');
   }
  }else if(mode==='file'){
   await ready(p,A,false);await ctl(p,A).click();await stage('file same-page save',[A],1);await p.locator('[data-nav=later]').click();await p.locator('#laterEntries a[href="#post/'+A+'"]').waitFor();
   await ctl(p,A).click();await p.locator('#laterEntries a[href="#post/'+A+'"]').waitFor({state:'detached'});assert.deepEqual(dumpIds(await p.evaluate(()=>revDump())),[]);
   await p.locator('[data-nav=articles]').click();await ready(p,A,false);await ctl(p,A).click();await ready(p,A,true);
   const beforeReload=await p.evaluate(()=>revDump());assert.deepEqual(dumpIds(beforeReload),[A]);
   await p.locator('[data-nav=later]').click();await p.locator('#laterEntries a[href="#post/'+A+'"]').waitFor();
   assert.equal(net.length,cursor);await p.reload();await p.waitForLoadState('load');
   await p.waitForFunction(()=>document.querySelector('#wallStatus')?.textContent.startsWith('当前壁纸：漫画手账')&&getComputedStyle(document.body).backgroundImage.includes('wallpapers/manga.webp'));
   await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const rr=net.slice(cursor);
   assert.ok(rr.some(q=>q.url().endsWith('/wallpapers/manga.webp')));
   for(const x of rr){const u=new URL(x.url()),nm='/'+path.relative(dist,decodeURIComponent(u.pathname));assert.equal(files.get(nm==='/index.html'?'/':nm),x.resourceType());assert.equal(x.method(),'GET');assert.equal(x.postData(),null);const response=await x.response();assert.ok(response?.ok());assert.equal(await response.finished(),null)}
   cursor=net.length;r.boots.push({name:'P',route:'later-reload',requests:rr.map(x=>x.url())});
   await p.waitForFunction(()=>document.querySelector('#laterCount')?.textContent!==''||document.querySelector('#laterStatus')?.textContent.includes('无法读取'));
   const d=await p.evaluate(()=>revDump()),v=await p.evaluate(()=>revBefore);
   const shelf=d.find(x=>x.db==='zx-read-later-v2');
   if(!shelf){assert.ok(Object.values(v).every(x=>x===null),'no record only acceptable if previous whole LS and DB scope unavailable');assert.ok(d.every(x=>x.db!=='zx-read-later-v2'));assert.equal(await p.locator('#laterEntries a.post').count(),0);r.fileScope='all-prior-storage-unavailable-before-boot';}
   else{assert.deepEqual(dumpIds(d),[A]);await p.locator('#laterEntries a[href="#post/'+A+'"]').waitFor();assert.equal(await p.locator('#laterCount').innerText(),'1 篇文章');r.fileScope='retained-IDB';}
   assert.equal(puts(await p.evaluate(()=>revTrace)).length,0,'reload never writes shelf');
  }else if(mode==='db-invalid'){
   await ready(p,A,false);await ctl(p,A).click();await stage('valid before corruption',[C,A],1);
   const bad={not:'an array'};await p.evaluate(bad=>new Promise((ok,no)=>{
    const r=indexedDB.open('zx-read-later-v2',1);r.onerror=()=>no(r.error);r.onsuccess=()=>{
     const db=r.result,t=db.transaction('shelf','readwrite');t.objectStore('shelf').put(bad,'ids');t.oncomplete=()=>{db.close();ok()};t.onabort=()=>{db.close();no(t.error)};
    };
   }),bad);await p.locator('[data-nav=home]').click();
   await p.locator('#laterStatus').filter({hasText:'无法读取'}).waitFor();assert.ok(await ctl(p,A).isDisabled());
   const d=await p.evaluate(()=>revDump());assert.deepEqual(d[0].records,[bad]); // bad data remains untouched
  }else if(mode==='delayed-read'){
   // Deliberately delay a completed OLD read callback, not a storage request or transaction.
   // Hold the first post-commit application's read result at JS resolution; a newer
   // focus-triggered read obtains the updated state. Release old completion and prove epoch.
   await ready(p,A,false);
   await ctl(p,A).click();await stage('initial save',[C,A],1);
   await p.evaluate(()=>{
    const f=IDBDatabase.prototype.transaction;window.revDelayRead=true;
    IDBDatabase.prototype.transaction=function(...a){
     const tx=f.apply(this,a);
     if(this.name==='zx-read-later-v2'&&tx.mode==='readonly'&&window.revDelayRead){
      window.revDelayRead=false;let completion;
      Object.defineProperty(tx,'oncomplete',{get(){return completion},set(fn){
       completion=fn;tx.addEventListener('complete',ev=>{window.releaseRead=()=>fn.call(tx,ev)});
      }});
     }return tx;
    };
    window.dispatchEvent(new Event('focus'));
   });
   await p.waitForFunction(()=>typeof window.releaseRead==='function');
   // Another independent real writer changes the authority, latest normal notification/read wins.
   const q=await open('Q');await ready(q,A,true);await ctl(q,B).click();await ready(q,B,true);await ready(p,B,true);
   await p.evaluate(()=>window.releaseRead());await delay(150);await ready(p,B,true);await stage('late read does not regress',[C,A,B],1,1);
  }
  else throw Error('unknown mode '+mode);
  r.ok=true;
 }catch(e){r.ok=false;r.error=String(e.stack)}
 try{r.final=await snapshots();r.network=net.slice(cursor).map(x=>x.url());r.errors=errors;assert.deepEqual(r.network,[]);assert.deepEqual(r.errors,[]);
  for(const s of r.final){if(!profile&&!useFile)assert.deepEqual(s.private,[priv,draft]);assert.ok(s.trace.filter(x=>x.what==='ls-put').every(x=>[K,'zx-theme'].includes(x.key)));}
 }catch(e){if(r.ok){r.ok=false;r.error=String(e.stack)}}
 finally{await ctx?.close();if(profile)fs.rmSync(profile,{recursive:true,force:true})}
 put();console.log(mode,r.ok,r.error?.split('\n')[0]);
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true});log.browser=browser.version();for(const m of modes.split(','))await run(m);})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();await new Promise(r=>server.close(r));put();if(log.cases.some(x=>!x.ok))process.exitCode=1});
