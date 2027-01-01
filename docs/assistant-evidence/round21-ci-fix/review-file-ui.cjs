// Standalone user-facing file and HTTP two-page verification. All notes synthetic.
// Usage: CHROMIUM_PATH=... node review-file-ui.cjs dist [file-history|http|both|file] [320|1280]
'use strict';
const A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const root=fs.realpathSync(process.argv[2]),only=process.argv[3]||'both',width=+(process.argv[4]||320);
const KEY='zx-drafts',tag='合成专有_ZX21_FILE_ONLY';
const fac=(id,title,tags)=>({id,title,tags,category:'科研笔记',date:'2030-01-01',local:true,summary:'合成摘要',body:'PRIVATE_SYNTHETIC_'+id,extra:['保留',{x:1}]});
const list=[fac('syn-ci21-a','合成唯一标签A',[tag]),fac('syn-ci21-b','保留B',['共通']),fac('syn-ci21-c','保留C',['共通','共通'])];
const raw=JSON.stringify(list),changed=JSON.stringify(list.slice(1)),wall=JSON.stringify({id:'manga',auto:false});
const assets=new Map([['index.html','document'],['wallpapers/manga.webp','image'],...['manga','note-render'].map(s=>[s+'.css','stylesheet']),...['vendor/markdown-it.min','vendor/katex.min','vendor/prism-notes.min','note-render','reading-chapters','article-backup','article-markdown-import','article-studio','app','wall'].map(s=>[s+'.js','script'])]);
let server,browser,origin,fails=0;
const ids=p=>p.locator('#posts a.post').evaluateAll(as=>as.map(a=>a.hash.slice(6)));
async function two(entry){
 const ctx=await browser.newContext({viewport:{width,height:720}});const file=entry.startsWith('file'),start=file?pathToFileURL(root+'/index.html').href:origin+'/index.html',wallURL=new URL('wallpapers/manga.webp',start).href;
 const req=[],errs=[],visited=[];ctx.on('request',r=>req.push(r));ctx.on('page',p=>{p.on('pageerror',e=>errs.push(e.message));p.on('framenavigated',f=>{if(f===p.mainFrame())visited.push(f.url())})});
 await ctx.route(u=>file?u.protocol!=='file:':u.origin!==origin,r=>r.abort());
 await ctx.addInitScript(({raw,wall,key})=>{
  if(!['file:','http:'].includes(location.protocol))return;
  const seed=(new URL(location.href)).hash==='#notebook',first=localStorage.getItem(key);
  const original=Storage.prototype.setItem;
  window.__ci21probe={first,events:[],writes:[]};
  Storage.prototype.setItem=function(k,v){if(this===localStorage)window.__ci21probe.writes.push([k,v]);return original.call(this,k,v)};
  // Only the very first page seeds. Writer file opener URL and HTTP second
  // page enter #write, never silently seed a missing shared store.
  if(seed&&first===null){localStorage.setItem(key,raw);if(localStorage.getItem('zx-wall-state')===null)localStorage.setItem('zx-wall-state',wall)}
  addEventListener('storage',e=>{if(e.key===key)window.__ci21probe.events.push({trusted:e.isTrusted,old:e.oldValue,next:e.newValue,read:localStorage.getItem(key),url:e.url})});
 },{raw,wall,key:KEY});
 let cut=0,counts=[];
 async function ready(p){
  await p.waitForLoadState('load');await p.waitForFunction(url=>document.querySelector('#wallStatus')?.textContent==='当前壁纸：漫画手账'&&document.documentElement.style.getPropertyValue('--wall')==='url("wallpapers/manga.webp")'&&getComputedStyle(document.body).backgroundImage.includes('url("'+url+'")')&&(location.protocol==='file:'||performance.getEntriesByName(url,'resource').some(e=>e.responseEnd>0&&e.decodedBodySize>0)),wallURL);
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const segment=req.slice(cut),paths=[];
  for(const r of segment){const u=new URL(r.url());A.equal(u.search,'');A.equal(r.method(),'GET');A.equal(r.postData(),null);const name=new URL(r.url()).href.slice(start.slice(0,-'index.html'.length).length);A.equal(assets.get(name),r.resourceType(),'unexpected startup request '+name);const res=await r.response();A.ok(res?.ok());A.equal(await res.finished(),null);paths.push(name)}
  A.deepEqual([...new Set(paths)].sort(),[...assets.keys()].sort());counts.push(segment.length);cut=req.length;
 }
 async function quiet(p){await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));A.deepEqual(req.slice(cut).map(r=>r.url()),[],'interaction requests');A.deepEqual(errs,[]);A.ok(visited.every(u=>!u.includes(tag)&&!u.includes('PRIVATE_SYNTHETIC_')))}
 try{
  const p=await ctx.newPage();p.setDefaultTimeout(3000);await p.goto(start+'#notebook');await ready(p);
  A.deepEqual(await ids(p),list.map(x=>x.id));const select=p.locator('#tagFilter');await select.selectOption(tag);await select.focus();A.deepEqual(await ids(p),[list[0].id]);
  if(entry==='file-history'){
   // Actual same-file application, no assumptions about cross-tab file storage.
   // Delete a note through its actual manager, then traverse to the exact old list.
   await p.locator('.topbar a[href="#write"]').click();await p.locator('#draftManager [data-delete='+list[0].id+']').waitFor();
   p.once('dialog',d=>d.accept());await p.locator('#draftManager [data-delete='+list[0].id+']').click();
   await p.waitForFunction(({key,changed})=>localStorage.getItem(key)===changed,{key:KEY,changed});await p.locator('#draftManager [data-delete='+list[0].id+']').waitFor({state:'detached'});
   await p.goBack();await p.getByRole('heading',{name:'我的私人笔记',exact:true}).waitFor();await p.locator('#posts .empty').waitFor({timeout:2500});
   A.equal(await select.inputValue(),tag);A.ok((await select.locator('option:checked').textContent()).includes('已无记录'));A.equal(await p.locator('#count').innerText(),'0 篇笔记');A.deepEqual(await ids(p),[]);
   const focusInitial=await p.evaluate(()=>document.activeElement?.outerHTML.slice(0,140));
   let reached=false;for(let j=0;j<28;j++){if(await select.evaluate(e=>e===document.activeElement)){reached=true;break}await p.keyboard.press('Tab')}
   A.ok(reached&&await select.evaluate(e=>e.matches(':focus-visible')),'stale selector remains keyboard reachable');
   A.deepEqual(await p.evaluate(()=>__ci21probe.events),[],'same-page mutation must not pretend to dispatch cross-tab storage event');
   await p.locator('#clearFilters').click();A.equal(await select.inputValue(),'');A.ok(!(await select.locator('option').allTextContents()).includes('#'+tag));A.deepEqual(await ids(p),list.slice(1).map(x=>x.id));A.equal(await p.locator('#count').innerText(),'2 篇笔记');
   A.equal(await p.evaluate(k=>localStorage.getItem(k),KEY),changed);
   await p.locator('[data-nav=articles]').click();await p.getByRole('heading',{name:'全部文章',exact:true}).waitFor();A.equal(await p.locator('#count').innerText(),'6 篇文章');A.ok(!(await p.locator('#content').innerHTML()).includes(tag));A.ok(!(await p.locator('#content').innerHTML()).includes('PRIVATE_SYNTHETIC_'));await quiet(p);
   return {entry,width,actualFileManagerDeletion:true,historyRestoredObsoleteTopic:true,zeroHits:true,initialReturnFocus:focusInitial,staleSelectKeyboard:true,clearedRemaining:2,public:6,oldNoteExtraUnchanged:true,nativeCrossPageEvents:0,requestsPerBoot:counts,postBootRequests:0};
  }
  let writer;
  if(file){const pending=p.waitForEvent('popup');await p.evaluate(u=>{window.open(u,'_blank')},start+'#write');writer=await pending}
  else{writer=await ctx.newPage();await writer.goto(start+'#write')}
  writer.setDefaultTimeout(3000);await ready(writer);
  A.equal(await writer.evaluate(k=>window.__ci21probe.first),raw,'second page must inherit seeded shared storage, not seed a new one');
  A.equal(await writer.evaluate(()=>__ci21probe.writes.filter(x=>x[0]==='zx-drafts').length),0,'writer never fixtures notes on navigation');
  A.equal(await writer.locator('#draftManager [data-delete]').count(),3);await p.bringToFront();
  const oldFocus=await select.evaluate(e=>e===document.activeElement);A.ok(oldFocus);
  // Real user-facing delete, not a synthetic storage event or direct key write.
  writer.once('dialog',d=>d.accept());await writer.locator('#draftManager [data-delete='+list[0].id+']').click();
  // Some runners focus the writer during trusted clicks; restore p's front layer without selecting another element.
  await p.bringToFront();
  await p.locator('#posts .empty').waitFor({timeout:2500});
  A.equal(await select.inputValue(),tag);A.ok((await select.locator('option:checked').textContent()).includes('已无记录'));
  A.equal(await p.locator('#count').innerText(),'0 篇笔记');A.ok(await select.evaluate(e=>e===document.activeElement));A.deepEqual(await ids(p),[]);
  const event=await p.evaluate(()=>__ci21probe.events);
  A.equal(event.length,1,'native cross-page event');A.equal(event[0].trusted,true);A.equal(event[0].old,raw);A.equal(event[0].next,changed);A.equal(event[0].read,changed);
  A.equal(await p.evaluate(k=>localStorage.getItem(k),KEY),changed);A.equal(await writer.evaluate(k=>localStorage.getItem(k),KEY),changed);
  await p.locator('#clearFilters').click();A.equal(await select.inputValue(),'');A.ok(!(await select.locator('option').allTextContents()).includes('#'+tag));A.deepEqual(await ids(p),list.slice(1).map(x=>x.id));A.equal(await p.locator('#count').innerText(),'2 篇笔记');
  await p.locator('[data-nav=articles]').click();await p.getByRole('heading',{name:'全部文章',exact:true}).waitFor();A.equal(await p.locator('#count').innerText(),'6 篇文章');A.ok(!(await p.locator('#content').innerHTML()).includes(tag));A.ok(!(await p.locator('#content').innerHTML()).includes('PRIVATE_SYNTHETIC_'));
  await quiet(p);return {entry,width,firstRawLength:raw.length,writerSharedBeforeDelete:true,secondPageReseeds:0,deletedRawLength:changed.length,eventTrusted:event[0].trusted,staleTopicStillSelected:true,zeroHits:true,focusRetained:true,clearedRemaining:2,public:6,oldNoteExtraUnchanged:true,requestsPerBoot:counts,postBootRequests:0};
 }finally{await ctx.close()}
}
(async()=>{
 server=http.createServer((req,res)=>{const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname).slice(1),f=path.resolve(root,pathname||'index.html');if(!f.startsWith(root+'/')||!fs.existsSync(f)){res.writeHead(404).end();return}res.writeHead(200,{'Content-Type':{'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.webp':'image/webp'}[path.extname(f)]||'application/octet-stream','cache-control':'no-store'});fs.createReadStream(f).pipe(res)});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true});
 for(const entry of only==='both'?['file-history','http']:[only])try{console.log(JSON.stringify({status:'PASS',...await two(entry)}))}catch(e){fails++;console.log(JSON.stringify({entry,width,status:'FAIL',error:e.message,stack:e.stack.split('\n')[1]}))}
 process.exitCode=fails?1:0;
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();server?.close()});
