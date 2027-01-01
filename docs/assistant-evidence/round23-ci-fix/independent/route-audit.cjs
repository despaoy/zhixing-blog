// #23 CI regression independent browser probe. Native Chrome reads/writes/
// transactions/navigation events. No app fake storage, events or longer waits.
// node route-audit.cjs <dist> <out.jsonl> <native|controlled> [repetitions]
'use strict';
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const [dist,out,mode='controlled',repetitions='10',selected]=process.argv.slice(2);
function log(r){const line=JSON.stringify(r);console.log(line);if(out)fs.appendFileSync(out,line+'\n')}
async function server(){return new Promise(resolve=>{const s=http.createServer((q,y)=>{const p=new URL(q.url,'http://localhost').pathname;if(p==='/hold'){y.setHeader('Content-Type','text/html');return y.end('<!doctype html><title>transaction holder</title>')};const f=path.resolve(dist,p==='/'?'index.html':'.'+p);if(!f.startsWith(path.resolve(dist)+'/')||!fs.existsSync(f))return y.writeHead(404).end();y.setHeader('Content-Type',({'.js':'application/javascript','.css':'text/css','.html':'text/html','.webp':'image/webp'})[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(y)});s.listen(0,'127.0.0.1',()=>resolve(s))})}
const state=p=>p.evaluate(()=>({href:location.href,key:navigation.currentEntry?.key,index:navigation.currentEntry?.index,token:history.state?.zxVisit??null,heading:document.querySelector('.article-title, #content h2')?.textContent??null,content:document.querySelector('#content')?.innerText?.slice(0,300),pending:document.querySelector('#content')?.textContent==='正在打开…',editor:document.querySelector('#body,#articleSource')?.value??null,events:window.navTrace??[]}));
const waitBody=(p,sel,val)=>p.waitForFunction(([s,v])=>document.querySelector(s)?.value===v,[sel,val],{timeout:4500});
async function track(ctx){await ctx.addInitScript(()=>{window.navTrace=[];for(const ev of ['currententrychange','navigate'])navigation.addEventListener(ev,e=>navTrace.push({ev,t:performance.now(),key:navigation.currentEntry?.key,from:e.from?.key,to:e.destination?.key,navType:e.navigationType,hash:location.hash}));for(const ev of ['hashchange','popstate','pageshow','load'])window.addEventListener(ev,()=>navTrace.push({ev,t:performance.now(),key:navigation.currentEntry?.key,hash:location.hash,token:history.state?.zxVisit??null}))})}
async function natural(b,origin,i){const c=await b.newContext(),r={kind:mode,i,driver:[]},p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));if(mode!=='native-untraced')p.on('framenavigated',f=>{if(f===p.mainFrame())r.driver.push(['event',f.url(),Date.now()])}); const mark=tag=>{if(mode!=='native-untraced')r.driver.push([tag,p.url(),Date.now()])};let stage='home';try{
 await p.goto(origin);mark('first goto returned');stage='goto/deep-link';await p.goto(origin+'/#post/point-dg');mark('fragment goto returned');
 if(mode==='native-ready'){
  stage='opened article before reload';await p.locator('.article-title').waitFor({timeout:30000});if(!p.url().endsWith('#post/point-dg'))throw Error('deep link did not open');
  mark('article mounted before reload');
 }
 stage='reload';await p.reload();mark('reload returned');stage='title';await p.locator('.article-title').waitFor({timeout:30000});
 r.title=await p.locator('.article-title').innerText();
 stage='back';await p.locator('.back').first().click();await p.locator('#posts').waitFor({timeout:8000});
 r.url=p.url();r.pass=r.title==='三维点云域泛化：从问题出发'&&p.url().endsWith('#articles')&&!errors.length;
}catch(e){r.failure=stage+': '+e.message.slice(0,400);r.state=await state(p)}finally{r.errors=errors;await c.close()}log(r)}
const notes=[{id:'local-review',title:'SYNTHETIC note',category:'生活日常',summary:'',body:'SYNTHETIC baseline note',tags:[],date:'2026-12-18',local:true}],articles={version:1,articles:[{id:'pub-review',title:'SYNTHETIC article',category:'测试',summary:'',body:'SYNTHETIC baseline article',revision:2,updated:'2026-12-18T00:00:00Z'}]};
async function seed(h,key,data){await h.evaluate(([key,data])=>new Promise((resolve,reject)=>{const q=indexedDB.open(key+'-tx-v1',1);q.onerror=()=>reject(q.error);q.onupgradeneeded=()=>q.result.createObjectStore('data').put(JSON.stringify(data),'raw');q.onsuccess=()=>{q.result.close();resolve()}}),[key,data])}
// Keep one real IDB readwrite transaction alive via get-success→get chain in
// a neutral independent page. Other connection's reads genuinely queue.
// No object-store row is written. Release the same transaction explicitly.
async function hold(h,key){await h.evaluate(key=>new Promise((resolve,reject)=>{let req=indexedDB.open(key+'-tx-v1',1);req.onerror=()=>reject(req.error);req.onsuccess=()=>{let d=req.result,t=d.transaction('data','readwrite'),s=t.objectStore('data');window.reviewGate={done:false,reads:0};t.oncomplete=()=>{d.close();reviewGate.done=true};window.releaseReview=()=>reviewGate.release=true;function tick(){const g=s.get('raw');g.onsuccess=()=>{reviewGate.reads++;if(reviewGate.reads===1)resolve();if(!reviewGate.release)tick()};g.onerror=()=>reject(g.error)}tick()}}),key)}
async function release(h){await h.evaluate(()=>releaseReview());await h.waitForFunction(()=>reviewGate.done)}
const peek=(h,key)=>h.evaluate(key=>new Promise((res,rej)=>{let q=indexedDB.open(key+'-tx-v1',1);q.onerror=()=>rej(q.error);q.onsuccess=()=>{const d=q.result,t=d.transaction('data'),g=t.objectStore('data').get('raw');t.oncomplete=()=>{res(g.result);d.close()}}}),key);
async function controlled(b,origin,kind){
 const c=await b.newContext();await track(c);const h=await c.newPage(),p=await c.newPage(),r={kind},checks={},errors=[];p.on('pageerror',e=>errors.push(e.message));let stage='setup',held=false;const route=kind==='public-held-key'||kind==='public-held-fallback'?'#post/point-dg':kind==='private-held-key'?'#post/local-review':'#compose/pub-review';
 try{
 await h.goto(origin+'/hold');await seed(h,'zx-drafts',notes);await seed(h,'zx-article-drafts-v1',articles);
 const key=kind==='article-held-key'?'zx-article-drafts-v1':'zx-drafts';
 if(kind==='late-diagnostic'||kind==='obsolete-diagnostic'){
  // Valid canonical notes become malformed (not a synthetic storage event).
  // The native read is pending behind a holder. Afterwards compare current
  // public reader node identity AND wait for the actual recovery notice.
  await h.evaluate(()=>new Promise((ok,bad)=>{const q=indexedDB.open('zx-drafts-tx-v1');q.onsuccess=()=>{const d=q.result,t=d.transaction('data','readwrite');t.objectStore('data').put('{BROKEN-SYNTHETIC-RAW','raw');t.oncomplete=()=>{d.close();ok()};t.onabort=()=>bad(t.error)};q.onerror=()=>bad(q.error)}));
  await hold(h,'zx-drafts');held=true;
  await p.addInitScript(()=>{const f=IDBDatabase.prototype.transaction;window.realRead={started:0,completed:0};IDBDatabase.prototype.transaction=function(...args){const t=f.apply(this,args);if(this.name==='zx-drafts-tx-v1'&&t.mode==='readonly'){realRead.started++;t.addEventListener('complete',()=>realRead.completed++)}return t}});
  stage='open public reader with actual diagnostic pending';await p.goto(origin+'/#post/point-dg');await p.locator('.article-title').waitFor({timeout:4500});
  await p.waitForFunction(()=>realRead.started>0&&realRead.completed===0);
  await p.evaluate(()=>{window.actualTitle=document.querySelector('.article-title')});
  if(kind==='obsolete-diagnostic'){
   const payload='SYNTHETIC typing private after old reader';
   await p.locator('[data-nav=studio]').click();await p.locator('a.primary[href="#compose"]').click();await p.locator('#articleSource').fill(payload);
   await p.evaluate(()=>{window.actualForm=document.querySelector('#articleForm')});
   await release(h);held=false;await p.waitForFunction(()=>realRead.completed>0);
   // Drive a real second note diagnostic barrier in the observer, then let
   // the app finish its old promises; current studio must stay untouched.
   await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   checks.oldDiagnosticIgnored=await p.evaluate(v=>document.querySelector('#articleForm')===actualForm&&document.querySelector('#articleSource').value===v&&[...document.querySelectorAll('.notice')].every(n=>n.hidden||!n.textContent.includes('无法读取本地笔记')),payload);
  }else{
   await release(h);held=false;
   stage='real late recovery notice';await p.getByRole('alert').filter({hasText:'无法读取本地笔记'}).waitFor({timeout:4500});
   checks.nativeReadCompleted=(await p.evaluate(()=>realRead.completed))>0;
   checks.sameTitleNode=await p.evaluate(()=>document.querySelector('.article-title')===actualTitle);
   checks.titleAndURL=(await state(p)).heading==='三维点云域泛化：从问题出发'&&p.url().endsWith('#post/point-dg');
   checks.noRawLeak=!(await p.locator('#content').innerText()).includes('BROKEN-SYNTHETIC-RAW');
  }
  checks.rawPreserved=(await peek(h,'zx-drafts'))==='{BROKEN-SYNTHETIC-RAW';
 }else if(kind==='note-detach'||kind==='article-detach'){
  const n=kind==='note-detach',src=n?'#write/local-review':'#compose/pub-review',dest=n?'#studio':'#notebook',body=n?'#body':'#articleSource',payload='SYNTHETIC-private-typing';
  await p.goto(origin+'/'+src);await p.locator(body).fill(payload);
  const targetKey=n?'zx-article-drafts-v1':'zx-drafts';
  await hold(h,targetKey);held=true;
  stage='departure';await p.locator('[data-nav='+(n?'studio':'notebook')+']').click();
  await p.waitForFunction(hash=>location.hash===hash,dest);
  await p.waitForFunction(s=>!document.querySelector(s),body,{timeout:3500});
  checks.privateGone=!(await p.locator('#content').innerText()).includes(payload);
  checks.pending=(await state(p)).pending;
  // Real same-document browser Back, while destination's actual read waits.
  stage='history back';await p.goBack({waitUntil:'commit'});await waitBody(p,body,payload);
  checks.parkedRestored=true;
  await release(h);held=false;
  checks.sourceRaw=(await peek(h,n?'zx-drafts':'zx-article-drafts-v1'))===JSON.stringify(n?notes:articles);
 }else if(kind==='same-hash-traverse'){
  // Create an additional real same-URL navigation entry before application
  // mount. Then traverse native history while its authoritative read waits.
  await hold(h,'zx-article-drafts-v1');held=true;
  await p.addInitScript(()=>{if(location.hash==='#compose/pub-review')history.pushState({syntheticSameHash:true},'',location.href)});
  await p.goto(origin+'/#compose/pub-review');await p.waitForFunction(()=>document.querySelector('#content')?.textContent==='正在打开…',{timeout:3500});
  const before=await state(p);r.before=before;
  stage='same URL Back';await p.goBack({waitUntil:'commit'});const back=await state(p);r.afterBack=back;
  checks.backKeyChangedSameURL=back.key!==before.key&&back.href===before.href;
  checks.nativePopstate=back.events.some(e=>e.ev==='popstate'&&e.key===back.key);
  stage='release';await release(h);held=false;
  stage='mount actual back entry';await waitBody(p,'#articleSource',articles.articles[0].body);r.after=await state(p);checks.correctVisit=r.after.key===back.key&&!!r.after.token;checks.noWrite=(await peek(h,'zx-article-drafts-v1'))===JSON.stringify(articles);
 }else if(kind==='public-held-fallback'){
  await hold(h,'zx-drafts');held=true;
  stage='direct link with held note authority';await p.goto(origin+'/#post/point-dg');await p.reload();
  await p.locator('.article-title').waitFor({timeout:4500});checks.titleHeld=(await state(p)).heading==='三维点云域泛化：从问题出发';
  stage='direct fallback while still held';await p.locator('.back').first().click();await p.locator('#posts').waitFor({timeout:4500});checks.listHeld=p.url().endsWith('#articles');
  stage='same document history Back while still held';await p.goBack();await p.locator('.article-title').waitFor({timeout:4500});checks.backHeld=p.url().endsWith('#post/point-dg');
  await release(h);held=false;checks.noPrivateDataChanged=(await peek(h,'zx-drafts'))===JSON.stringify(notes);
 }else{
  await hold(h,key);held=true;
  // Start at the same direct hash used by the failing test, with new doc.
  stage='direct';await p.goto(origin+'/'+route);await p.reload();
  const initial=await state(p);r.initial=initial;
  if(kind==='public-held-key'){
   // Even if product doesn't consult IDB for a public article, changing
   // history during an initial mount must not break usable direct fallback.
   checks.independentOfPrivateRead=!!initial.heading;
  }
  stage='actual same-URL new entry during preflight';
  await p.evaluate(()=>history.pushState({syntheticRouteFixture:true},'',location.href));
  const afterPush=await state(p);r.afterPush=afterPush;checks.nativeKeyReallyChanged=afterPush.key!==initial.key&&afterPush.href===initial.href;
  stage='release';await release(h);held=false;
  stage='target after key change';
  let sel=kind==='article-held-key'?'#articleSource':'.article-title';
  await p.locator(sel).waitFor({timeout:4500});
  const mounted=await state(p);r.mounted=mounted;checks.render=kind==='article-held-key'?(await p.locator(sel).inputValue())===articles.articles[0].body:mounted.heading===(kind==='private-held-key'?notes[0].title:'三维点云域泛化：从问题出发');
  if(kind!=='article-held-key'){
   stage='return';await p.locator('.back').first().click();await p.locator('#posts').waitFor();checks.fallback=p.url().endsWith(kind==='private-held-key'?'#notebook':'#articles');
  }
  checks.noteRaw=(await peek(h,'zx-drafts'))===JSON.stringify(notes);checks.articleRaw=(await peek(h,'zx-article-drafts-v1'))===JSON.stringify(articles);
 }
 checks.noPageError=!errors.length;r.pass=Object.values(checks).every(Boolean)
 }catch(e){r.failure=stage+': '+e.message.slice(0,400);r.state=await state(p)}finally{r.checks=checks;r.errors=errors;if(held)await release(h).catch(()=>{});await c.close()}
 log(r);
}
(async()=>{const s=await server(),origin='http://127.0.0.1:'+s.address().port,b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});try{if(mode.startsWith('native')){const n=+repetitions;for(let i=0;i<n;i+=5)await Promise.all(Array.from({length:Math.min(n-i,5)},(_,j)=>natural(b,origin,i+j)))}else for(const k of selected?selected.split(','):['public-held-fallback','public-held-key','private-held-key','article-held-key','note-detach','article-detach','same-hash-traverse','late-diagnostic','obsolete-diagnostic'])await controlled(b,origin,k)}finally{await b.close();s.close()}})().catch(e=>{console.error(e);process.exitCode=1})
