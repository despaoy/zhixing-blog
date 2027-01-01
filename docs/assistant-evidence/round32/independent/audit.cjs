/* Synthetic fixture only; local Chromium, live production UI and browser downloads. No application storage is shared with a user's profile. */
'use strict';
const fs=require('node:fs'), fsp=fs.promises, path=require('node:path'), cp=require('node:child_process'),
      http=require('node:http'), crypto=require('node:crypto'), assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'../../../..'),dist=path.join(root,'dist'),mode=process.argv[2]||'final',mutation=process.argv[3]||'';
const key='zx-drafts',A='article-opaque-591',B='article-opaque-872',lost='https://retired.invalid/removed-opaque-824';
const title='同题读书笔记',oldTitle='保存时旧题',literalTitle=' 读书 / C:\\private? <书>\n# 普通标题 [来源](https://literal.invalid/source) \n````\n二行 ';
const srcText='同题文章原文；用于独立核对。',newText='摘录确认期间在另一页添加的完整原文。';
const pub=[A,B].map(id=>({id,title,body:srcText+'\n\n'+newText,category:'生活日常',date:'2026-12-18',summary:srcText,tags:['读书']}));
const long='长段首🪶\r\n'+('引😀'.repeat(14)+'\n').repeat(900)+'\n长段的末字。';const manual='PRIVATE-THOUGHT-';
const literal='```javascript\n例子\n```\n\n~~~~~~\n原文\n~~~~~~\n\n <details open>仅是字面文字</details>\n[站外文字](https://literal.invalid/test)\n![插图](https://literal.invalid/photo)\n\n# 字面标题\n\n> 原文里已含 article-opaque-591\r\n\t  尾部保留  ';
const ordinary=id=>({id,title:'PRIVATE-NOTE-TITLE-'+id,body:'PRIVATE-ORDINARY-'+id,category:'私人分类',summary:'PRIVATE-SUMMARY-'+id,tags:['PRIVATE-TAG-'+id],date:'PRIVATE-DATE-'+id,local:true});
const note=(id,articleId,sourceTitle,text,v=1)=>({...ordinary(id),body:manual+sum(id).slice(0,10),excerpt:{v,articleId,title:sourceTitle,text}});
const rows=Array.from({length:27},(_,i)=>note('note-opaque-'+i,A,i===1?literalTitle:i%2?oldTitle:title,'选中组引文'+String(i).padStart(2,'0')+'。'+(i===0?literal:i===14?'  保留\n \n\n\t尾\n':i===25?long:'')));
const extras=[note('other-opaque',B,title,'WRONG-SOURCE-乙原文'),ordinary('no-opaque'),note('gone-opaque',lost,'撤下文章名','LOST-原文'),note('partial-opaque','',title,'PARTIAL-原文'),note('future-opaque',A,title,'FUTURE-原文',37)];
rows[3].body+='# 第 3 篇\n\n![私人的链接](https://literal.invalid/thought)\n````\n<details>想法</details>\n````';
const all=[rows[0],...extras, ...rows.slice(1)];
function sum(x){return crypto.createHash('sha256').update(x).digest('hex')}
let origin,browser,server,scriptHooks=0; const results=[], data={mode,mutation,checks:results};
const parentTree='de0a0537f8c2b1bbc559c1b6647ed68c384ae356';
const src=(name)=>mode==='baseline'?cp.execFileSync('git',['-C',root,'show',parentTree+':dist/'+name]):fs.readFileSync(path.join(dist,name)); // baseline must match the documented exact input tree
const app=name=>{let str=src(name).toString(); if(name==='app.js'){const marker='const categories=';assert.ok(str.includes(marker));str=str.replace(marker,()=> 'initial.unshift(...'+JSON.stringify(pub)+');\n'+marker);}
 if(mutation) str=mutate(name,str);
 return str;};
let sessions=[];
async function start(){
 data.product={};for(const n of (mode==='baseline'?cp.execFileSync('git',['-C',root,'ls-tree','--name-only',parentTree+':dist']).toString().trim().split('\n'):fs.readdirSync(dist)).filter(n=>n.endsWith('.js')||n==='index.html'||n==='note-render.css'))data.product[n]=sum(src(n));
 server=http.createServer((req,res)=>{const pathname=new URL(req.url,'http://localhost').pathname;const name=pathname==='/'?'index.html':decodeURIComponent(pathname.slice(1));
  if(name.includes('..'))return res.writeHead(400).end();const mime={'.js':'text/javascript; charset=utf-8','.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp'};
  try{const body=name.endsWith('.js')&&!name.includes('/')?app(name):src(name);res.writeHead(200,{'Content-Type':mime[path.extname(name)]||'application/octet-stream'}).end(body);}
  catch(e){res.writeHead(404).end();}});
 await new Promise(done=>server.listen(0,'127.0.0.1',done));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});data.browser=await browser.version();
}
async function session(width=320,seed=all){
 const raw=JSON.stringify(seed),req=[],errors=[],downloads=[],ctx=await browser.newContext({viewport:{width,height:810},storageState:{cookies:[],origins:[{origin,localStorage:[{name:key,value:raw},{name:'zx-wall-state',value:'{"id":"manga","auto":false}'}]}]}});
 sessions.push(ctx);ctx.on('request',r=>req.push([r.method(),r.url()]));
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await ctx.addInitScript(()=>{window.writes=[]; window.idbReads=0;
 for(const [p,n,when] of [[Storage.prototype,'setItem',()=>true],[Storage.prototype,'clear',()=>true],[Storage.prototype,'removeItem',()=>true],[IDBObjectStore.prototype,'put',()=>true],[IDBObjectStore.prototype,'add',()=>true],[IDBObjectStore.prototype,'delete',()=>true],[IDBObjectStore.prototype,'clear',()=>true],[IDBDatabase.prototype,'transaction',a=>a[1]==='readwrite']]){
 const fn=p[n];p[n]=function(...args){if(when(args))writes.push(n);return fn.apply(this,args)};}
 const op=IDBFactory.prototype.open;IDBFactory.prototype.open=function(...args){if(args[0]==='zx-drafts-tx-v1'){idbReads++;if(window.failOpen)throw new DOMException('Simulated unavailable store','InvalidStateError')}return op.apply(this,args);};
 window.auditMade=[];window.auditRevoked=[];const blob=URL.createObjectURL,rv=URL.revokeObjectURL,click=HTMLAnchorElement.prototype.click;
 URL.createObjectURL=function(...args){if(window.failBlob)throw Error('Simulated Blob URL failure');const u=blob.apply(this,args);auditMade.push(u);return u;};
 URL.revokeObjectURL=function(u){auditRevoked.push(u);return rv.call(this,u);};
 HTMLAnchorElement.prototype.click=function(){if(window.failClick&&this.download)throw Error('Simulated dispatch failure');return click.call(this);};
 });
 const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('download',d=>downloads.push(d));
 p.setDefaultTimeout(8000);await p.goto(origin+'/#notebook');await p.locator('#excerptReview > summary').waitFor();await p.waitForLoadState('networkidle');
 return {ctx,p,req,errors,downloads,raw,width};
}
async function select(p,id=A){const picker=p.locator('#excerptSource');const opt=picker.locator('option').filter({hasText:id});assert.equal(await opt.count(),1,id);await picker.selectOption(await opt.getAttribute('value'));}
async function open(p,id=A){const s=p.locator('#excerptReview > summary');await s.focus();await s.press('Enter');await p.locator('#excerptSource').waitFor();await p.waitForFunction(()=>document.querySelector('#excerptSource').options.length>1);await select(p,id);}
async function snap(p){return p.evaluate(async()=>({writes:[...writes],stores:(await indexedDB.databases()).map(d=>d.name),local:{...localStorage},url:location.href,history:history.length,state:history.state}));}
async function check(name,fn){try{const info=await fn();results.push({name,ok:true,...info});process.stdout.write('PASS '+name+'\n');}
 catch(e){results.push({name,ok:false,error:String(e.message).slice(0,4200),at:String(e.stack).split('\n').slice(0,5)});process.stderr.write('FAIL '+name+': '+String(e.message).slice(0,1100)+'\n');}
 finally{await Promise.all(sessions.splice(0).map(c=>c.close().catch(()=>{})))}}
async function baseline(){
 for(const w of [320,1280])await check('parent lacks a source-only export '+w,async()=>{
 const s=await session(w);const {p}=s;await open(p);const total=await p.locator('#excerptGroupStatus').textContent();
 const counts=[];for(const value of ['0','1','2']){await p.locator('#excerptPage').selectOption(value);counts.push(await p.locator('.excerpt-review-row').count());}
 const longRows=await p.locator('.excerpt-full > summary').count();assert.equal(longRows,1);
 await p.locator('.excerpt-full > summary').press('Enter');const full=await p.locator('.excerpt-full blockquote').textContent();assert.equal(full,rows[25].excerpt.text);
 const exportControls=await p.locator('#excerptReview button, #excerptReview a[download], #excerptReview input[type=checkbox]').count();assert.equal(exportControls,0);assert.match(total,/27/);assert.deepEqual(counts,[12,12,3]);
 return {width:w,total,pages:counts,lastPageLongChars:full.length,sourceExportOrConsentControls:exportControls};});
}
async function run(){await start();if(mode==='baseline')await baseline();else if(mutation)await negative();else await final();}
run().catch(e=>{data.fatal=e.stack;process.exitCode=1;}).finally(async()=>{
 data.mutationInjected=scriptHooks;await browser?.close();await new Promise(r=>server?server.close(r):r());data.ok=!data.fatal&&results.length>0&&results.every(r=>r.ok);
 fs.writeFileSync(path.join(__dirname,(mode==='baseline'?'baseline':mutation?'negative-'+mutation:mode)+'.json'),JSON.stringify(data,null,2)+'\n');if(!data.ok)process.exitCode=1;
});
const P='#excerptExportPanel',C='#excerptExportConfirm',T='#excerptExportThoughts',D='#excerptExport',S='#excerptExportStatus';
async function ready(p){await p.waitForFunction(()=>document.querySelector('#excerptExportConfirm')?.offsetWidth&&!document.querySelector('#excerptExportConfirm').disabled);}
async function begin(p){await p.locator(D).press('Enter');await ready(p);}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function dl(p){const got=p.waitForEvent('download',{timeout:3500});await p.locator(C).press('Enter');const d=await got,bytes=await fsp.readFile(await d.path());
 assert.equal(await d.failure(),null);assert.equal(d.suggestedFilename(),'知行札记-来源摘录.md');return bytes;}
const md=require(path.join(dist,'vendor/markdown-it.min.js'))({html:true,linkify:true});
function contents(bytes,expected,include,verified=true){
 const out=new TextDecoder('utf-8',{fatal:true}).decode(bytes);assert.equal(Buffer.from(out).compare(bytes),0);
 const tokens=md.parse(out,{}),tree=tokens.flatMap(t=>[t,...(t.children||[])]),unsafe=tree.filter(t=>['link_open','image','html_inline','html_block'].includes(t.type));assert.equal(unsafe.length,0,'field became Markdown link/image/HTML');
 const code=tokens.filter(t=>t.type==='fence').map(t=>t.content);
 const planned=(verified?[title]:[]).concat(expected.flatMap(n=>[n.excerpt.title,n.excerpt.text,...(include?[n.body]:[])])).filter((t,i)=>t!=='');
 const norm=s=>s.replace(/\r\n?/g,'\n')+'\n';
 assert.equal(code.length,planned.length,'missing, extra or partial fenced fields');for(let i=0;i<planned.length;i++){
  assert.ok(bytes.includes(Buffer.from(planned[i])),'raw UTF-8 field bytes missing at index '+i);
  assert.ok(code[i]===norm(planned[i]),'field '+i+' modified, reordered, foreign or not completely protected by its literal block');
 }
 const numbers=tokens.map((t,i)=>t.type==='heading_open'&&t.tag==='h2'?tokens[i+1].content:null).filter(x=>x!==null);
 assert.deepEqual(numbers,expected.map((_,i)=>'摘录 '+(i+1)));
 for(const marker of ['PRIVATE-NOTE-TITLE','PRIVATE-SUMMARY','PRIVATE-TAG','PRIVATE-DATE',A,B,'note-opaque-','other-opaque','gone-opaque','future-opaque','partial-opaque','removed-opaque-824','PRIVATE-ORDINARY']){
  const count=t=>t.split(marker).length-1;
  assert.equal(count(out),planned.reduce((n,s)=>n+count(s),0),'non-exportable internal/private metadata: '+marker);
 }
 if(!include){assert.ok(!out.includes(manual),'implicit private thought');assert.ok(!out.includes('我的想法：'),'implicit thought field');}
 return {bytes:bytes.length,sha256:sum(bytes),quotedFields:code.length,headings:numbers.length,interpretedLinksImagesHtml:unsafe.length};
}
async function privateOnly(p){for(const [route,heading] of [['articles','全部文章'],['home','最近文章'],['archive','文章归档'],['later','稍后阅读'],['studio','文章草稿箱']]){
 await p.locator('[data-nav='+route+']').click();await p.locator('#content').getByRole('heading',{level:2,name:heading,exact:true}).waitFor();
 assert.equal(await p.locator(D+','+P).count(),0);assert.doesNotMatch(await p.locator('#content').innerHTML(),/选中组引文|PRIVATE-THOUGHT|note-opaque|长段首|PRIVATE-SUMMARY/);
}}
async function basic(w){
 const s=await session(w),{p}=s;await open(p);const start=await snap(p),net=s.req.length;
 await p.locator('#search').fill('完全不匹配');assert.equal(await p.locator('#posts .post').count(),0);
 await p.locator('#excerptPage').selectOption('2');assert.equal(await p.locator('.excerpt-review-row').count(),3);assert.equal(await p.locator('.excerpt-full blockquote').count(),0);
 await begin(p);assert.equal(await p.locator(T).isChecked(),false,'explicit default must be OFF');assert.equal(await p.evaluate(()=>document.activeElement.id),'excerptExportThoughts');
 const scope=await p.locator('#excerptExportScope').innerText(),privacy=await p.locator('#excerptExportPrivacy').innerText();
 assert.match(scope,/27/);assert.ok(scope.includes(title));assert.match(scope,/所有分页|全部分页/);assert.match(privacy,/不含私人想法/);assert.match(privacy,/不上传/);
 assert.doesNotMatch(await p.locator(P).innerText(),/PRIVATE-THOUGHT|note-opaque|article-opaque-591|PRIVATE-ORDINARY/);
 const overflow=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);assert.equal(overflow,0);if(w===320&&mode==='final')await p.locator(P).screenshot({path:path.join(__dirname,'consent-320.png')});
 await p.keyboard.press('Tab');assert.equal(await p.evaluate(()=>document.activeElement.id),'excerptExportConfirm');
 const off=contents(await dl(p),rows,false);
 await begin(p);await p.locator(T).press('Space');assert.equal(await p.locator(T).isChecked(),true);assert.match(await p.locator('#excerptExportPrivacy').innerText(),/私人想法/);
 const on=contents(await dl(p),rows,true);
 await begin(p);assert.equal(await p.locator(T).isChecked(),false);await p.locator(T).press('Escape');await p.locator(P).waitFor({state:'hidden'});assert.equal(await p.evaluate(()=>document.activeElement.id),'excerptExport');
 assert.equal(s.req.length,net,'export fetched network');assert.deepEqual(await snap(p),start);assert.equal(s.downloads.length,2);assert.deepEqual(s.errors,[]);
 const history=await p.evaluate(()=>JSON.stringify(navigation.entries().map(e=>[e.url,e.getState()])));assert.doesNotMatch(history,/PRIVATE|选中组|同题|opaque-/);
 await privateOnly(p);return {w,scope,off,on,overflow,extraNetworkRequests:0,storageChanges:0,publicRoutesChecked:5};
}
async function restored(){
 const s=await session(320,[]),{p}=s;await p.goto(origin+'/#write');const importFile=p.locator('#draftImport');await importFile.waitFor();p.once('dialog',d=>d.accept());
 await importFile.setInputFiles({name:'合成备份.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([rows[0],...extras]))});await p.locator('[data-delete="future-opaque"]').waitFor();
 await p.reload();await p.locator('[data-delete="future-opaque"]').waitFor();await p.locator('[data-nav=notebook]').click();await open(p);const old=await snap(p),net=s.req.length;
 const report=[];
 for(const [index,target,verified] of [[0,null,true],[0,B,true],[2,lost,false],[3,'partial-opaque',false],[4,'future-opaque',false]]){
  if(target)await select(p,target);
  await begin(p);const n=target===null?rows[0]:extras[index];const out=contents(await dl(p),[n],false,verified);
  const lookup=target===null||target===B?'known':'unverified';
  report.push({provenance:lookup,...out});
 }
 assert.equal(s.req.length,net);assert.deepEqual(await snap(p),old);return {fromJson:true,cases:report};
}
async function others(s,hash='#write'){const p=await s.ctx.newPage();p.setDefaultTimeout(6200);await p.goto(origin+'/'+hash);await p.locator(hash.startsWith('#post/')?'.reader-excerpt':'#editor').waitFor();return p;}
async function save(p,title,body){if(title!==null)await p.locator('#title').fill(title);await p.locator('#body').fill(body);await p.locator('#editor button[type=submit]').click();await p.waitForURL(u=>u.hash.startsWith('#post/'));await p.locator('.article-title').waitFor();}
async function removed(other,id){await other.goto(origin+'/#write');const del=other.locator('[data-delete="'+id+'"]');await del.waitFor();other.once('dialog',d=>d.accept());await del.click();await del.waitFor({state:'detached'});}
async function stale(silent=false){
 const s=await session(320),{p}=s;
 if(silent){ // Omit only refresh hints; read/check still uses the real, cross-tab authority.
  await p.addInitScript(()=>{const original=window.BroadcastChannel;window.BroadcastChannel=class extends original{set onmessage(fn){if(this.name!=='zx-drafts-tx-v1')super.onmessage=fn;}}; for(const n of ['focus','visibilitychange','pageshow','storage']) (n==='visibilitychange'?document:window).addEventListener(n,e=>e.stopImmediatePropagation(),true);});
  await p.reload();await p.locator('#excerptReview > summary').waitFor();
 }
 await open(p);const other=await others(s);await begin(p);await p.locator(T).check();
 await other.goto(origin+'/#write/'+rows[26].id);await other.locator('#body').waitFor();await save(other,null,'新想法·变更另页未显示的第 27 条');
 if(silent){assert.ok(await p.locator(P).isVisible(),'preview unexpectedly auto-refreshed');await p.locator(C).press('Enter');}
 await p.locator(P).waitFor({state:'hidden'});assert.match(await p.locator(S).innerText(),/变化|重新核对/);assert.equal(s.downloads.length,0,'stale data downloaded');
 await begin(p);assert.equal(await p.locator(T).isChecked(),false,'consent carried into a new review');
 const updated=structuredClone(rows);updated[26].body='新想法·变更另页未显示的第 27 条';updated.unshift(updated.pop());
 await p.locator(T).check();const repaired=contents(await dl(p),updated,true);return {revalidated:true,suppressedHints:silent,repaired};
}
async function change(){
 const s=await session(320,[rows[0],extras[0]]),{p}=s;await open(p);const other=await others(s,'#post/'+A);await begin(p);await p.locator(T).check();
 const selected=await other.locator('#articleBody p').last().evaluate(e=>{const r=new Range();r.selectNodeContents(e);const s=getSelection();s.removeAllRanges();s.addRange(r);return s.toString()});assert.equal(selected,newText);
 await other.keyboard.press('Alt+Shift+N');await other.locator('.note-excerpt').waitFor();await other.locator('#body').fill('真实新增的想法');await other.locator('#editor button[type=submit]').click();await other.locator('.reader-excerpt').waitFor();await p.locator(P).waitFor({state:'hidden'});assert.equal(s.downloads.length,0);
 await begin(p);assert.match(await p.locator('#excerptExportScope').innerText(),/2 条/);assert.equal(await p.locator(T).isChecked(),false);
 await select(p,B);await p.locator(P).waitFor({state:'hidden'});await begin(p);const single=contents(await dl(p),[extras[0]],false);
 await begin(p);await removed(other,extras[0].id);await p.locator(P).waitFor({state:'hidden'});await p.locator(D).waitFor({state:'hidden'});assert.match(await p.locator('#excerptGroupStatus').innerText(),/已无/);
 return {nativeCrossTabSelectionSaves:1,targetGroupAfterSave:2,manualSwitchReset:true,deletedLastMember:true,namesakeFallback:false,single};
}
async function unrelated(){
 const s=await session(320,[rows[0],extras[0]]),{p}=s;await open(p);const b=await others(s);await begin(p);await p.locator(T).check();await save(b,'外页普通笔记','私人普通文字，不得泄露');
 await p.locator('#posts .post').filter({hasText:'外页普通笔记'}).waitFor();await ready(p);assert.equal(await p.locator(T).isChecked(),true);
 const bytes=await dl(p);assert.ok(!bytes.toString().includes('私人普通文字'));const actual=contents(bytes,[rows[0]],true);return {unrelatedCommitDidNotChangeSelectedRange:true,...actual};
}
async function bad(){
 const s=await session(320),{p}=s;await open(p);const old=await snap(p),net=s.req.length;
 for(const err of ['failOpen','failBlob','failClick']){
  await begin(p);await p.locator(T).check();await p.evaluate(key=>window[key]=true,err);await p.locator(C).click();await p.locator(P).waitFor({state:'hidden'});await p.evaluate(key=>window[key]=false,err);
  assert.equal(s.downloads.length,0);assert.match(await p.locator(S).innerText(),/原笔记未改动/);assert.deepEqual(await snap(p),old);
 }
 await p.waitForFunction(()=>auditMade.length>0&&auditMade.every(u=>auditRevoked.includes(u)));
 await p.evaluate(()=>window.failOpen=true);await p.locator(D).click();await p.waitForFunction(()=>document.querySelector('#excerptExportStatus').textContent.includes('无法'));assert.ok(!(await p.locator(P).isVisible()));await p.evaluate(()=>window.failOpen=false);
 const repaired=contents((await begin(p),await dl(p)),rows,false);assert.equal(s.req.length,net);return {readFailureTwice:true,blobUrlFailure:true,failedDispatchRevokedBlob:true,storageUnchanged:true,newConsentRequired:true,repaired};
}
async function surrogate(){
 const only=structuredClone(rows[2]);only.body+='\ud800';const broken=structuredClone(extras[0]);broken.excerpt.text+='\udcff';const s=await session(320,[only,broken]),{p}=s;await open(p);const old=await snap(p);
 await begin(p);const valid=contents(await dl(p),[only],false);await begin(p);await p.locator(T).check();await p.locator(C).click();await p.locator(P).waitFor({state:'hidden'});assert.match(await p.locator(S).innerText(),/Unicode|UTF-8|无损/);
 await select(p,B);await begin(p);await p.locator(C).click();await p.locator(P).waitFor({state:'hidden'});assert.match(await p.locator(S).innerText(),/Unicode|UTF-8|无损/);assert.deepEqual(await snap(p),old);assert.equal(s.downloads.length,1);
 return {badThoughtExcluded:valid,badIncludedThoughtRejected:true,badQuoteRejected:true,storageUnchanged:true};
}
async function final(){
 await check('default and opt-in exact Markdown bytes + approved public surfaces (320)',()=>basic(320));
 await check('default and opt-in exact Markdown bytes + approved public surfaces (1280)',()=>basic(1280));
 await check('public/private metadata after real JSON restore and reload',restored);
 await check('real two-tab save refreshes nonvisible last row',()=>stale(false));
 await check('fresh authority check catches silent nonvisible last row edit',()=>stale(true));
 await check('native selection/save, change source, delete last item',change);
 await check('unrelated ordinary note does not broaden or poison export',unrelated);
 await check('authority/Blob failure never falls back and retries',bad);
 await check('invalid UTF-16 rejected without losing valid exports',surrogate);
 await check('canonical authority never replaced by old copy or unavailable read',authority);
 await check('pending authority read cancelled/closed/navigated',pending);
}
async function pending(){
 const s=await session(320,[rows[0],extras[0]]),{p}=s;const other=await others(s);await save(other,'触发首次事务','建立测试用权威存储');await p.locator('#posts .post').filter({hasText:'触发首次事务'}).waitFor();await open(p);
 const observed=[];for(const action of ['cancel','switch','close','route']){
  await begin(p);await p.locator(T).check();
  await other.evaluate(()=>new Promise((resolve,reject)=>{const req=indexedDB.open('zx-drafts-tx-v1',1);req.onerror=()=>reject(req.error);req.onsuccess=()=>{
   const db=req.result,tx=db.transaction('data','readwrite'),store=tx.objectStore('data');window.unblockAudit=false;
   window.holdDone=new Promise(done=>{tx.oncomplete=()=>{db.close();done()};tx.onabort=()=>{db.close();done()}});
   const keep=()=>{const x=store.get('raw');x.onsuccess=()=>{resolve();if(!window.unblockAudit)keep()};};keep();};}));
  const initial=await p.evaluate(()=>idbReads);await p.locator(C).press('Enter');await p.waitForFunction(n=>window.idbReads>n,initial);assert.equal(await p.locator(C).isDisabled(),true);
  if(action==='cancel')await p.locator('#excerptExportCancel').press('Enter');
  if(action==='switch')await select(p,B);
  if(action==='close')await p.locator('#excerptReview > summary').press('Enter');
  if(action==='route'){await p.locator('[data-nav=articles]').click();await p.locator('#content').getByRole('heading',{level:2,name:'全部文章',exact:true}).waitFor();}
  await other.evaluate(async()=>{window.unblockAudit=true;await window.holdDone});await p.evaluate(()=>new Promise(r=>{let req=indexedDB.open('zx-drafts-tx-v1',1);req.onsuccess=()=>{let db=req.result,tx=db.transaction('data');tx.objectStore('data').get('raw');tx.oncomplete=()=>{db.close();r()}}}));await delay(80);assert.equal(s.downloads.length,0,'pending confirm downloaded after '+action);
  if(action==='switch')await select(p,A);
  if(action==='close')await open(p);
  observed.push(action);
 }
 return {realIdbTransactionsHeld:4,actions:observed,lateDownloads:0};
}
function mutate(name,s){
 const replacements={
  'mixed':['app.js','"source:"+x.source','"source:"+(publicArticles.get(x.source)?.title??x.source)'],
  'page':['excerpt-export.js','data.rows.entries()','data.rows.slice(0,12).entries()'],
  'optin':['excerpt-export.js','plan=fresh;loading=false;','plan=fresh;check.checked=true;loading=false;'],
  'implicit':['excerpt-export.js','if(include){parts.push','if(true){parts.push'],
  'metadata':['excerpt-export.js','parts.push("本组共','parts.push(data.key+"\\n");parts.push("本组共'],
  'fence':['excerpt-export.js','const f=fence(text);','const f="```";'],
  'stale':['excerpt-export.js','if(!matches(approved,fresh))','if(!fresh)']
 };const [target,from,to]=replacements[mutation];if(name!==target)return s;
 const index=s.indexOf(from);assert.ok(index>=0,'mutator cannot find '+from);scriptHooks++;return s.replace(from,to);
}
async function negative(){
 await check('independent browser oracle rejects injected '+mutation,async()=>{
 let caught;try{
 if(mutation==='stale')await stale(true);
 else{
  const {p}=await session();await open(p);await begin(p);assert.equal(await p.locator(T).isChecked(),false,'DEFAULT WAS NOT OFF');
  contents(await dl(p),rows,false);
 }
 }catch(e){caught=String(e.message);}
 assert.ok(scriptHooks>0,'no mutation ran');assert.ok(caught,'fault not caught');
 const patterns={mixed:/missing, extra or partial|field .*modified/,page:/missing, extra or partial/,optin:/DEFAULT WAS NOT OFF/,implicit:/missing, extra or partial|implicit private/,metadata:/non-exportable internal\/private/,fence:/became Markdown|missing, extra or partial|modified, reordered/,stale:/变化\|重新核对|stale data downloaded/};
 assert.match(caught,patterns[mutation],'unexpected failure, cannot count as mutation caught');
 return {specificDetection:caught.slice(0,450),servedMutatedScripts:scriptHooks};
 });
}
async function authority(){
 const s=await session(320,[rows[0],extras[0]]),{p}=s;const other=await others(s);await save(other,'迁移标记','只用于合成测试');
 const wrong=structuredClone(rows[0]);wrong.excerpt.text='过期旧副本，从来不应被导出。';const legacy=JSON.stringify([wrong]);await other.evaluate(([key,raw])=>localStorage.setItem(key,raw),[key,legacy]);
 await p.locator('#posts .post').filter({hasText:'迁移标记'}).waitFor();await open(p);const initial=await snap(p);const canonical=async()=>other.evaluate(()=>new Promise((resolve,reject)=>{
  const r=indexedDB.open('zx-drafts-tx-v1',1);r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,t=db.transaction('data');const get=t.objectStore('data').get('raw');t.oncomplete=()=>{db.close();resolve(get.result)}};}));
 const original=await canonical();assert.notEqual(original,legacy);assert.equal(await p.evaluate(()=>localStorage.getItem('zx-drafts')),legacy);
 await begin(p);await p.evaluate(()=>window.failOpen=true);await p.locator(C).press('Enter');await p.locator(P).waitFor({state:'hidden'});assert.equal(s.downloads.length,0);
 await p.evaluate(()=>window.failOpen=false);await begin(p);const good=await dl(p);assert.ok(!good.toString().includes(wrong.excerpt.text));contents(good,[rows[0]],false);
 assert.deepEqual(await snap(p),initial);assert.equal(await canonical(),original);return {oldCopyUntouched:true,canonicalUntouched:true,canonicalUnavailableDidNotUseLegacy:true,downloadedOnlyCanonical:true};
}
