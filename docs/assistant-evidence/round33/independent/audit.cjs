// Independent local-only, synthetic Chromium rehearsal; no real profile, papers or network.
'use strict';
const fs=require('fs'),path=require('path'),cp=require('child_process'),crypto=require('crypto'),http=require('http'),assert=require('assert/strict');
const {chromium}=require('playwright');
const base='ccf9b392780b3ecc49884d08303d92cd3823b02a', root=path.resolve(__dirname,'../../../..'), dist=path.join(root,'dist');
const mode=process.argv[2]||'final', variant=process.argv[3]||'', K='zx-article-drafts-v1', N='zx-drafts';
const C='#articleCompare',D='#articleDiffDialog',X='#articleDiffClose',T='#articleDiffStatus',A='#articleDiffAuthority',R='#articleDiffRows';
const noise='不应出现在差异里的另一稿413', privateText='笔记区隔离987';
const original=['# 研究记录','逐步核对。','','重复甲','重复甲','仅旧行','重复甲','锚甲','  $$ g_{i}=a_i $$','~~~python','    mean = total / old_n','~~~','','缩进结束','字面 <img src="/PRIVATE-echo.png"> ![图](https://offline.invalid/pic)','删去实验笔记','锚乙','结尾',''].join('\n');
const revised=['# 研究记录','逐步核对。','','重复甲','重复甲','重复甲','锚甲','  $$ g_{i}=b_i $$','~~~python','    mean = total / new_n','~~~','','缩进结束','字面 <img src="/PRIVATE-echo.png"> ![图](https://offline.invalid/pic)','锚乙','仅新增行一','','仅新增行二','结尾',''].join('\n');
const make=(id,body)=>({id,title:'题名（同名）',category:'分类：研究',summary:'摘要 2026',body,revision:9,updated:'2026-12-01',future:{flags:['not-exported']}});
const record=make('pub-research-1',original),other=make('pub-research-2',noise);
const sha=v=>crypto.createHash('sha256').update(v).digest('hex');
const git=(...args)=>cp.execFileSync('git',['-C',root,...args],{maxBuffer:32*1024*1024});
const data={mode,variant,pinnedBase:base,results:[]};let server,browser,origin;
const files=new Map(),active=new Set();const timeout=x=>new Promise(r=>setTimeout(r,x));
const contents=f=>mode==='baseline'?git('show',base+':dist/'+f):fs.readFileSync(path.join(dist,f));
async function start(){
 server=http.createServer((req,res)=>{try{const url=new URL(req.url,'http://127.0.0.1'),f=decodeURIComponent(url.pathname.slice(1))||'index.html';
 if(f.includes('..')||url.search||req.method!=='GET')throw Error('rejected');
 if(!files.has(f))files.set(f,contents(f)); const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.webp':'image/webp','.woff2':'font/woff2'};
 res.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});res.end(files.get(f));}
 catch{res.writeHead(404).end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});data.browser=browser.version();
}
async function test(name,fn){const before=new Set(active);try{const detail=await fn();data.results.push({name,ok:true,detail});console.log('PASS',name);}
 catch(e){data.results.push({name,ok:false,error:e.stack});console.error('FAIL',name,e.message);}
 finally{for(const c of [...active])if(!before.has(c)){active.delete(c);await c.close();}}}
async function session(width,rows=[record,other],canonical=false,wallAuto=false){
 const ctx=await browser.newContext({viewport:{width,height:760},serviceWorkers:'block'});active.add(ctx);const req=[], bad=[], errors=[];
 await ctx.route('**/*',r=>{const u=new URL(r.request().url());req.push([u.origin===origin?u.pathname:u.origin,r.request().method(),u.search]);if(u.origin!==origin||u.search||r.request().method()!=='GET'){bad.push(u.pathname);return r.abort();}return r.continue();});
 ctx.on('page',pg=>pg.on('pageerror',e=>errors.push(e.toString())));
 await ctx.addInitScript(auto=>{if(location.protocol==='http:'&&!localStorage.getItem('zx-wall-state'))localStorage.setItem('zx-wall-state',JSON.stringify({id:'manga',auto,interval:10,excluded:[]}));},wallAuto);
 const p=await ctx.newPage();await p.goto(origin);await p.evaluate(([key,raw,pv])=>{localStorage.setItem(key,raw);localStorage.setItem('zx-drafts',pv);},[K,JSON.stringify({version:1,articles:rows}),JSON.stringify([{id:'local-private',body:privateText}])]);
 if(canonical)await rawPut(p,JSON.stringify({version:1,articles:rows}),false);
 await p.locator('[data-nav=studio]').first().click();await p.locator('#studioQuery').waitFor();
 await p.locator(rows.length?'#articleDraftList a[href="#compose/'+rows[0].id+'"]':'a[href="#compose"]').first().click();
 await p.locator('#articleSource').waitFor();await p.evaluate(()=>document.fonts.ready);await timeout(150);
 return {p,ctx,req,bad,errors,width};
}
async function rawPut(p,raw,signal=false){await p.evaluate(async([key,raw,signal])=>await new Promise((yes,no)=>{
 const d=indexedDB.open(key+'-tx-v1',1);d.onupgradeneeded=()=>d.result.createObjectStore('data');
 d.onsuccess=()=>{const db=d.result,tx=db.transaction('data','readwrite');tx.objectStore('data').put(raw,'raw');tx.oncomplete=()=>{db.close();if(signal){const b=new BroadcastChannel(key+'-tx-v1');b.postMessage('changed');b.close();}yes()};tx.onabort=()=>no(tx.error);};d.onerror=()=>no(d.error);
 }),[K,raw,signal]);}
async function storage(p){const x=await p.evaluate(async k=>{const names=(await indexedDB.databases()).map(x=>x.name).sort();
 const raw=!names.includes(k+'-tx-v1')?null:await new Promise((r,j)=>{const q=indexedDB.open(k+'-tx-v1',1);q.onsuccess=()=>{const db=q.result,tx=db.transaction('data'),v=tx.objectStore('data').get('raw');tx.oncomplete=()=>{db.close();r(v.result)};};q.onerror=()=>j(q.error)});
 return {names,raw,loc:Object.fromEntries(Object.entries(localStorage).sort()),session:Object.fromEntries(Object.entries(sessionStorage).sort())};},K);return x;}
async function meter(p){await p.evaluate(()=>{
 const log=window.__aud={writes:[],deniedReads:false,privateReads:[],events:[]};
 const wrap=(o,k,fn)=>{const f=o[k];o[k]=function(...args){fn.call(this,...args);return f.apply(this,args)}};
 for(const k of ['setItem','removeItem','clear'])wrap(Storage.prototype,k,()=>log.writes.push('local/session:'+k));
 for(const k of ['put','add','clear','delete'])wrap(IDBObjectStore.prototype,k,()=>log.writes.push('idb:'+k));
 wrap(IDBDatabase.prototype,'transaction',(n,mode)=>{if(mode==='readwrite')log.writes.push('idb:readwrite')});
 wrap(Storage.prototype,'getItem',k=>{if(k==='zx-drafts')log.privateReads.push('legacy notebook')});
 wrap(IDBFactory.prototype,'open',n=>{if(n==='zx-drafts-tx-v1')log.privateReads.push('notebook database');if(log.deniedReads&&n==='zx-article-drafts-v1-tx-v1')throw Error('injected local read failure')});
 for(const k of ['compositionstart','compositionend','input'])document.querySelector('#articleSource').addEventListener(k,e=>log.events.push([e.type,e.isTrusted,e.isComposing||false]));
 });}
async function snapEditor(p){return p.evaluate(()=>({fields:[...document.querySelectorAll('#articleTitle,#articleCategory,#articleSummary,#articleSource')].map(n=>[n.value,n.selectionStart,n.selectionEnd,n.selectionDirection,n.scrollTop,n.scrollLeft]),url:location.href,active:document.activeElement.id}));}
async function conserve(s,pre,n,allowPrivate=false){assert.deepEqual(s.req.slice(n),[],'network request while comparing');assert.deepEqual(s.bad,[]);assert.deepEqual(s.errors,[]);
 const m=await s.p.evaluate(()=>window.__aud);assert.deepEqual(m.writes,[],'storage write while comparing');if(!allowPrivate)assert.deepEqual(m.privateReads,[]);
 assert.deepEqual(await storage(s.p),pre,'durable data/schema changed');return {extraRequests:0,privateReads:m.privateReads.length,storeMutations:0};}
async function baseline(){for(const w of [320,1280])await test('exact parent; real studio provides reading preview only '+w,async()=>{
 const s=await session(w),p=s.p;await p.locator('#articleSource').fill(revised);const pre=await storage(p),n=s.req.length;await meter(p);
 const controls=await p.locator('#articleForm button').allTextContents();assert.doesNotMatch(controls.join('|'),/差异|核对改动|对比修改|对照修改/);assert.equal(await p.locator(C+','+D).count(),0);
 await p.locator('#articlePreview').press('Enter');await p.locator('#articleProof').waitFor();assert.ok((await p.locator('[data-proof=body]').textContent()).includes('new_n'));assert.ok(!(await p.locator('[data-proof=body]').textContent()).includes('old_n'));
 await p.keyboard.press('Escape');await p.locator('#articleProof').waitFor({state:'hidden'});assert.equal(await p.locator('#articleSource').inputValue(),revised);
 // Preview may legitimately lazily load KaTeX fonts; record it separately rather than crediting compare with it.
 assert.deepEqual(await storage(p),pre);return {draftButtons:controls,onlyCurrentPreview:true,comparisonControlCount:0,unchangedStoredSource:sha(pre.loc[K]),previewAssets:s.req.slice(n).map(a=>a[0])};
 });}
async function main(){await start();try{if(mode==='baseline')await baseline();else await candidate();}finally{await browser.close();await new Promise(r=>server.close(r));}
 data.product=Object.fromEntries([...files].filter(([f])=>f.endsWith('.js')&&!f.startsWith('vendor/')||['index.html','manga.css'].includes(f)).map(([f,b])=>[f,sha(b)]));data.ok=!!data.results.length&&data.results.every(x=>x.ok);fs.writeFileSync(path.join(__dirname,variant?'neg-'+variant+'.json':mode+'.json'),JSON.stringify(data,null,2)+'\n');if(!data.ok)process.exitCode=1;}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
async function preloadDiff(p){await p.locator(C).waitFor();await p.locator(C).press('Enter');await p.locator(D+'[open]').waitFor();
 await p.waitForFunction(()=>{const e=document.querySelector('#articleDiffStatus'),a=document.querySelector('#articleDiffAuthority');return e&&e.textContent&&a&&a.textContent&&!/正在/.test(e.textContent+a.textContent)},{},{timeout:4000});}
const close=async p=>{await p.keyboard.press('Escape');await p.locator(D).waitFor({state:'hidden'});await timeout(40);};
const source=p=>p.locator('#articleSource');const vis=async p=>({status:await p.locator(T).innerText(),authority:await p.locator(A).innerText(),dialog:await p.locator(D).innerText()});
async function realEdit(p,text){await source(p).focus();await p.keyboard.press('Control+a');await p.keyboard.insertText(text);}
const fieldProof=(left,right)=>{assert.deepEqual(left.fields,right.fields,'editor value/selection/direction/scroll changed');assert.equal(left.url,right.url);};
async function bytesDownload(p,selector){const dl=p.waitForEvent('download');await p.locator(selector).click();const d=await dl;assert.equal(await d.failure(),null);return fs.readFileSync(await d.path());}
const projected=rows=>rows.map(({id,title,category,summary,body,revision,updated})=>({id,title,category,summary,body,revision,updated}));
async function conflicts(kind){
 const rows=[record,other],s=await session(320,rows,true),{p,ctx}=s,b=await ctx.newPage();await b.goto(origin+'/#compose/'+record.id);await source(b).waitFor();
 await realEdit(p,revised);await preloadDiff(p);let wanted,loss=false;
 if(kind==='notified save'){await realEdit(b,'另一页真实保存');await b.locator('#articleSave').click();await b.waitForFunction(()=>document.querySelector('#studioStatus').textContent.includes('已保存到'));wanted=JSON.parse((await storage(b)).raw).articles[0];}
 else{const changed={...record,future:{flags:['independent extension, same revision and visible fields']}};
 const save=kind.includes('delete')?[other]:[changed,other];await rawPut(b,JSON.stringify({version:1,articles:save}),!kind.includes('silent'));wanted=changed;loss=kind.includes('delete');}
 if(!kind.includes('silent'))await p.waitForFunction(()=>/删除|变化|改变|改变过|其他/.test(document.querySelector('#articleDiffAuthority').textContent),{},{timeout:3500});
 await close(p);const pre=await storage(p),n=s.req.length;await meter(p);await preloadDiff(p);
 const v=await vis(p);assert.match(v.authority,/修改|变化|删除|不同|不一致|有变/);assert.match(v.authority,/原|载入|打开/);
 assert.ok(!v.dialog.includes(noise));assert.ok(v.dialog.includes('old_n')&&v.dialog.includes('new_n'),'uses original editor base, not externally replaced or empty base');
 await close(p);assert.equal(await source(p).inputValue(),revised);const purity=await conserve(s,pre,n);
 await p.locator('#articleSave').click();await p.waitForFunction(()=>document.querySelector('#studioError').textContent.includes('请先复制'));
 assert.deepEqual(await storage(p),pre,'explicit stale save mutated store');const r=JSON.parse(pre.raw).articles.find(x=>x.id===record.id);
 assert.ok(loss?!r:r&&JSON.stringify(r)===JSON.stringify(wanted));return {authority:v.authority,casRejected:true,revisedBufferUnchanged:true,...purity};
}
async function failedRead(){const s=await session(1280,[record,other],true),p=s.p;await realEdit(p,revised);
 await source(p).evaluate(e=>{e.focus();e.setSelectionRange(12,21,'backward');});const pre=await storage(p),before=await snapEditor(p),n=s.req.length;await meter(p);await p.evaluate(()=>window.__aud.deniedReads=true);
 await preloadDiff(p);const v=await vis(p);assert.match(v.dialog,/无法|失败|不可|未能/);assert.doesNotMatch(v.dialog,/old_n|new_n/,'failed read did not invalidate previously rendered comparison');
 await close(p);fieldProof(before,await snapEditor(p));await p.evaluate(()=>window.__aud.deniedReads=false);const purity=await conserve(s,pre,n);
 await preloadDiff(p);const recovered=await vis(p);assert.ok(recovered.dialog.includes('old_n')&&recovered.dialog.includes('new_n'));await close(p);
 return {readFailure:v.authority+' '+v.status,afterReadRecovers:true,...purity};}
async function epochGate(){const s=await session(320,[record,other],true),p=s.p;await realEdit(p,revised);
 // Hold the real IDB readonly transaction behind another connection's readwrite hold. No spy reads app state.
 const b=await s.ctx.newPage();await b.goto(origin+'/#about');await b.evaluate(async k=>{
 const db=await new Promise(r=>{const q=indexedDB.open(k+'-tx-v1',1);q.onsuccess=()=>r(q.result)});
 const tx=db.transaction('data','readwrite'),st=tx.objectStore('data');window.__keep=true;const loop=()=>{if(window.__keep)st.get('raw').onsuccess=loop};loop();
 tx.oncomplete=()=>db.close();},K);
 await p.locator(C).click();await p.locator(D+'[open]').waitFor();await p.keyboard.press('Escape');await p.locator(D).waitFor({state:'hidden'});await p.goBack();await p.locator('#studioQuery').waitFor({timeout:500}).catch(()=>{});
 await b.evaluate(()=>window.__keep=false);await p.locator('#studioQuery').waitFor();await p.locator('#articleDraftList a[href="#compose/'+other.id+'"]').click();await source(p).waitFor();await timeout(120);
 assert.equal(await source(p).inputValue(),noise);assert.equal(await p.locator(D+'[open]').count(),0);await preloadDiff(p);
 const d=await vis(p);assert.doesNotMatch(d.dialog,/old_n|new_n|PRIVATE-echo|仅旧行/);await close(p);return {lateReadDidNotPopulateNewEditor:true};
}
async function eolCase(){const old='A\r\n\uFEFF重复\rB\n\t 代码\r\n\r\n结尾',s=await session(320,[make(record.id,old)],true),p=s.p;
 const pre=await storage(p);await p.locator('#articleSummary').fill('仅修改摘要');let n=s.req.length;await meter(p);await preloadDiff(p);const v=await vis(p);
 assert.match(v.dialog,/仅修改摘要/);assert.doesNotMatch(v.dialog,/正文.*[1-9] 处修改/);await close(p);const purity=await conserve(s,pre,n);
 const exact=await bytesDownload(p,'#articleMarkdown');assert.deepEqual(exact,Buffer.from(old));await p.locator('#articleSave').click();await p.waitForFunction(()=>document.querySelector('#studioStatus').textContent.includes('已保存到'));
 const db=JSON.parse((await storage(p)).raw);assert.equal(db.articles[0].body,old);assert.deepEqual(db.articles[0].future,record.future);
 await source(p).focus();await p.keyboard.press('Control+End');await p.keyboard.insertText('改');const edited=(await source(p).inputValue());
 await preloadDiff(p);const d=await vis(p);assert.match(d.dialog,/CRLF/);assert.match(d.dialog,/LF/);await close(p);
 assert.deepEqual(await bytesDownload(p,'#articleMarkdown'),Buffer.from(edited));return {metadataOnlyExactUtf8Sha:sha(exact),afterEditUtf8Sha:sha(edited),mixedCrCrLfLf:true,...purity};}
async function imeUndo(){const s=await session(320),p=s.p,c=await s.ctx.newCDPSession(p);await meter(p);await source(p).focus();await p.keyboard.press('Control+End');await p.keyboard.insertText('文字前缀');
 const before=await source(p).inputValue();await c.send('Input.imeSetComposition',{text:'yix',selectionStart:3,selectionEnd:3});await c.send('Input.insertText',{text:'已核验'});let after=await source(p).inputValue();assert.equal(after,before+'已核验');
 const saved=await storage(p),net=s.req.length;await preloadDiff(p);await close(p);assert.equal(await source(p).inputValue(),after);await source(p).focus();
 await p.keyboard.press('Control+z');let undo=await source(p).inputValue();assert.notEqual(undo,after);assert.equal(undo,before,'comparison destroyed/separated native OS edit history');
 await p.keyboard.press('Control+Shift+z');assert.equal(await source(p).inputValue(),after);const m=await p.evaluate(()=>window.__aud.events);
 assert.ok(m.some(e=>e[0]==='compositionstart'&&e[1])&&m.some(e=>e[0]==='input'&&e[1]&&e[2])&&m.some(e=>e[0]==='compositionend'),JSON.stringify(m));return {observedCompositionEventsIncludingTrustFlags:m.filter(e=>e[0]!=='input'),nativeUndoRedo:true,...await conserve(s,saved,net)};}
async function backupRoundTrip(){const s=await session(1280,[record,other],true),p=s.p;await realEdit(p,revised);await preloadDiff(p);await close(p);
 await p.locator('#articleExport').click();assert.match(await p.locator('#articleBackupError').innerText(),/未保存/);assert.deepEqual(await bytesDownload(p,'#articleMarkdown'),Buffer.from(revised));
 const added=make('pub-new','仅恢复插入');const changed={...record,body:'冲突不能覆盖'},input={format:'zhixing.article-drafts',version:1,articles:projected([changed,other,added])};
 const file={name:'local-test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(input))};
 await p.locator('#articleImport').setInputFiles(file);await p.locator('#articleImportApply').waitFor();const status=await p.locator('#articleBackupStatus').innerText();assert.match(status,/新增 1 篇，重复 1 篇，冲突 1 篇/);
 const pre=await storage(p);await p.locator('#articleImportCancel').click();assert.deepEqual(await storage(p),pre);
 await p.locator('#articleImport').setInputFiles(file);await p.locator('#articleImportApply').click();await p.waitForFunction(()=>document.querySelector('#articleBackupStatus').textContent.includes('导入完成'));
 assert.equal(await source(p).inputValue(),revised);await p.locator('a[href="#studio"].back').click();await p.locator('#studioQuery').waitFor();const backup=JSON.parse(await bytesDownload(p,'#articleExport'));
 assert.deepEqual(backup.articles,projected([added,record,other]));return {savedOnlyImported:backup.articles.map(a=>a.id),keys: Object.keys(backup.articles[0]),noOverwrite:true};}
const emptyMeta={title:'',category:'',summary:''};
function split(s){const a=[];for(let i=0;i<s.length;){let j=i;while(j<s.length&&s[j]!=='\r'&&s[j]!=='\n')j++;const v=s.slice(i,j);let k=j;if(s[k]==='\r')k++;if(s[k]==='\n')k++;a.push({value:v,eol:s.slice(j,k),line:a.length+1});i=k;}return a;}
function lcs(a,b){let prev=Array(b.length+1).fill(0);for(const x of a){const next=[0];for(let j=0;j<b.length;j++)next.push(x.value===b[j].value?prev[j]+1:Math.max(next[j],prev[j+1]));prev=next;}return prev.at(-1);}
// Independent line readback and conservative sequential replay. No row matching/labeling implementation is reused.
function reconstruct(before,now,rows,counts,optimal=true){const a=split(before),b=split(now);let i=0,j=0,matches=0,correct={edit:0,del:0,add:0},ra='',rb='';
 const append=(t,o)=>{assert.equal(o.value,t.value,'wrong source segment');assert.equal(o.eol,t.eol,'wrong delimiter');assert.equal(o.line,t.line,'wrong occurrence address');return o.value+o.eol;};
 const skip=()=>{assert.ok(a[i]&&b[j]);assert.equal(a[i].value+a[i].eol,b[j].value+b[j].eol,'unreported diff');ra+=a[i].value+a[i].eol;rb+=b[j].value+b[j].eol;i++;j++;matches++;};
 for(const r of rows.filter(r=>r.field==='正文')){const {before:u,after:v}=r;const dx=u?u.line-1-i:undefined,dy=v?v.line-1-j:undefined;if(u&&v)assert.equal(dx,dy,'undisclosed or duplicated changes');const span=dx??dy;assert.ok(span>=0&&Number.isInteger(span));for(let g=0;g<span;g++)skip();
 const k=!u?'add':!v?'del':'edit';assert.equal(r.kind,k);correct[k]++;if(u)ra+=append(a[i++],u);if(v)rb+=append(b[j++],v);if(u&&v){assert.notEqual(u.value+u.eol,v.value+v.eol,'unchanged pair reported as changed');if(u.value===v.value)matches++;}}
 while(i<a.length||j<b.length)skip();assert.deepEqual(Buffer.from(ra),Buffer.from(before));assert.deepEqual(Buffer.from(rb),Buffer.from(now));
 for(const k in correct)assert.equal(counts[k],correct[k],'summary differs from replay');if(optimal)assert.equal(matches,lcs(a,b),'non-maximal ordered matching of unchanged text');
 return {oldBytes:Buffer.byteLength(ra),newBytes:Buffer.byteLength(rb),matchedTextLines:matches,counts:correct};}
async function extractRows(p){const all=[];do{const rows=await p.locator(R+' > li').evaluateAll(items=>items.map(li=>{
 const field=li.querySelector('strong').textContent.split(' · ')[0],result={kind:li.dataset.kind,field,before:null,after:null};
 for(const d of li.querySelectorAll(':scope > div')){const label=d.querySelector('small').textContent, key=label.startsWith('原稿')?'before':'after',value=d.querySelector('pre').textContent;
 const m=label.match(/第 (\d+) 行 · (CRLF|LF|CR|无换行)/);if(field==='正文'&&!m)throw Error('source line lacks occurrence/EOL');
 if(!value&&m&&!label.includes('空行'))throw Error('empty line is invisible');result[key]=m?{value,line:+m[1],eol:({CRLF:'\r\n',LF:'\n',CR:'\r',无换行:''})[m[2]]}:{value};}return result;
 }));all.push(...rows);const more=p.locator('#articleDiffNext');if(!await more.isVisible()||await more.isDisabled())break;await more.press('Enter');}while(all.length<10000);return all;}
function parseCounts(s){const m=/正文新增 (\d+) 行，删除 (\d+) 行，修改 (\d+) 行/.exec(s);assert.ok(m,s);return {add:+m[1],del:+m[2],edit:+m[3]};}
const longHead=Array.from({length:240},(_,i)=>'研读实验 '+(i+1)+'：重复结论在这一步不代表因果证明。').join('\n')+'\n';
const longSrc=longHead+original, longRev=longHead+revised.replace('字面 <img','字面 <a href="https://offline.invalid/">链接</a> <img');
async function normal(w){
 const s=await session(w,[make(record.id,longSrc),other]),p=s.p;await p.locator('#articleTitle').fill('  修订题名  ');await p.locator('#articleSummary').fill('修订摘要');await p.locator('#articleCategory').fill('');await realEdit(p,longRev);
 const src=source(p);await src.evaluate(e=>{e.focus();e.setSelectionRange(e.value.length-100,e.value.length-75,'backward');e.scrollTop=e.scrollHeight-20;});await timeout(40);
 const pre=await storage(p),before=await snapEditor(p),n=s.req.length;await meter(p);
 // Enter via ordinary Tab sequence, not a JS event on the compare control.
 let tabs=0;while(await p.evaluate(()=>document.activeElement.id)!=='articleCompare'&&tabs++<12)await p.keyboard.press('Tab');assert.ok(tabs<12);
 await preloadDiff(p);const v=await vis(p);assert.equal(await p.evaluate(()=>document.activeElement.id),'articleDiffClose');
 const rows=await extractRows(p);const details=reconstruct(longSrc,longRev,rows,parseCounts(v.status),false);
 const meta=rows.filter(r=>r.field!=='正文');assert.deepEqual(meta.map(x=>[x.field,x.kind,x.before?.value,x.after?.value]),[['标题','edit',record.title,'修订题名'],['分类','del',record.category,undefined],['摘要','edit',record.summary,'修订摘要']]);
 assert.match(v.status,/元数据变化 3 项/);assert.ok(v.dialog.includes('<img')&&v.dialog.includes('<a href'));assert.equal(await p.locator(R+' img, '+R+' a, '+R+' script, '+R+' iframe, '+R+' svg, '+R+' math').count(),0);
 const dims=await p.locator(D).evaluate(d=>({doc:document.documentElement.scrollWidth-innerWidth,dialog:d.scrollWidth-d.clientWidth,card:Math.max(...[...d.querySelectorAll('li')].map(x=>x.scrollWidth-x.clientWidth))}));assert.ok(Math.max(...Object.values(dims))<=1,JSON.stringify(dims));
 if(!variant&&['final','freeze-v2','capture'].includes(mode)&&w===320)await p.screenshot({path:path.join(__dirname,'review-320.png')});
 await p.locator(X).press('Enter');await p.locator(D).waitFor({state:'hidden'});await timeout(40);const after=await snapEditor(p);fieldProof(before,after);assert.equal(after.active,'articleSource');assert.deepEqual(await p.locator(R+' > li').count(),0);
 const purity=await conserve(s,pre,n);return {width:w,authority:v.authority,status:v.status,baseline:sha(longSrc),current:sha(longRev),tabs,dims,fieldsRoundTrip:4,backwardsSelection:before.fields[3].slice(1),...details,...purity};
}
async function immensity(){
 const a=Array.from({length:999},(_,i)=>'旧'+i+'甲'.repeat(40)+'\n').join(''),b=Array.from({length:999},(_,i)=>'新'+i+'乙'.repeat(40)+'\n').join('');
 const s=await session(320,[make(record.id,a),other]),p=s.p;await realEdit(p,b);const pre=await storage(p),n=s.req.length;await meter(p);
 const ts=Date.now();await preloadDiff(p);let v=await vis(p),renderMs=Date.now()-ts;assert.ok(v.status.includes('修改 999 行'));const nodes=await p.locator(R+' *').count(),num=await p.locator(R+' > li').count();assert.equal(num,32);assert.ok(nodes<350);const rows=await extractRows(p);assert.equal(rows.length,999);reconstruct(a,b,rows,parseCounts(v.status),false);
 await close(p);const cases=[];
 for(const [body,word] of [[b+'多一行\n','1000000'],['\n'.repeat(4097),'4096'],['甲'.repeat(131073),'131072']]){
 await realEdit(p,body);const t=Date.now();await preloadDiff(p);v=await vis(p);assert.match(v.status,/无法完整|超出/);assert.ok(v.status.includes(word));assert.match(v.status,/未展示部分|不显示|不展示/);
 assert.equal(await p.locator(R+' > li').count(),0);await close(p);assert.equal(await source(p).inputValue(),body);cases.push({limit:word,timeToDialogMs:Date.now()-t});}
 return {atMillionCells:{renderMs,changes:rows.length,pages:32,visibleRows:num,domDescendants:nodes},overBudget:cases,...await conserve(s,pre,n)};
}
async function newAndHistory(){
 const s=await session(320,[]),p=s.p;await p.locator('#articleTitle').fill('新建稿');const body=longHead+'四十二\n\n';
 await realEdit(p,body);await source(p).evaluate(e=>{e.setSelectionRange(30,41,'backward');e.scrollTop=180;});const before=await snapEditor(p),pre=await storage(p),n=s.req.length;await meter(p);
 await preloadDiff(p);const v=await vis(p);assert.match(v.authority,/新稿.*空白/);const rows=await extractRows(p);reconstruct('',body,rows,parseCounts(v.status),false);await close(p);fieldProof(before,await snapEditor(p));
 await p.locator('a[href="#studio"].back').click();await p.locator('#studioQuery').waitFor();await p.goBack();await source(p).waitFor();assert.equal(await source(p).inputValue(),body);const pos=await snapEditor(p);
 assert.deepEqual(pos.fields[3].slice(1),before.fields[3].slice(1));await preloadDiff(p);await close(p);return {parkedDraftHasSameSelection:true,emptyBaseNoDBCreated:true,...await conserve(s,pre,n)};
}
async function finiteCorpus(){
 const s=await session(1280),p=s.p;const seeds=await p.evaluate(()=>{
 const trials=[];let seed=123456;const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)>>>5),words=['同','同','不同','', ' ', '\t', '末尾🌳','<b>字面','$$x-y$$','    v = 0'];
 const gen=()=>{let v='';for(let n=rand()%14;n--;){v+=words[rand()%words.length]+['\n','\r','\r\n'][rand()%3];}if(rand()%2)v+='末尾🌳';return v;};
 for(let i=0;i<800;i++){const a=gen(),b=gen(),r=ZXArticleCompare.compare({title:'',summary:'',category:'',body:a},{title:'',summary:'',category:'',body:b});trials.push([a,b,r]);}return trials;});
 for(const [a,b,r] of seeds)reconstruct(a,b,r.rows,r.counts);return {cases:seeds.length,validated:'independent occurrence + UTF-8 byte replay + exact LCS length + reported counts'};
}
async function candidate(){const tests=[['actual desktop review with Chinese manuscript, source literals, backward selection & no writes',()=>normal(1280)],['actual narrow keyboard-only review & intact selection/scroll',()=>normal(320)],['byte/EOL comparison for imported mixed delimiters vs textarea normalization',eolCase],['trusted input method composition and undo redo',imeUndo],['absence baseline and parked Back navigation',newAndHistory],['read unavailable: no result or output mutation; recovered read succeeds',failedRead],['late pending IDB read, cancel, navigation and switched draft',epochGate],...['notified save','notified delete','silent extension','silent delete'].map(k=>['cross-tab '+k,()=>conflicts(k)]),['native Markdown/JSON backup, import cancel and changed-ID restore',backupRoundTrip],['exact/over work limit, pages and DOM not truncated',immensity],['800 deterministic short-text replay cases',finiteCorpus]];
 for(const [n,f] of tests)if(!process.env.REVIEW_ONLY||n.includes(process.env.REVIEW_ONLY))await test(n,f);}
// Sharing harness code does not share algorithm/oracle or host application sources.
module.exports={start,stop:async()=>{for(const c of active)await c.close();active.clear();await browser.close();await new Promise(r=>server.close(r));},endSession:async s=>{active.delete(s.ctx);await s.ctx.close();},files,contents,session,K,original,revised,record,other,make,C,A,D,R,T,preloadDiff,close,source,realEdit,vis,storage,meter,conserve,fieldProof,snapEditor,reconstruct,parseCounts,extractRows,sha,rawPut};
