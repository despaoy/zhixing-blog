// Independent #20 browser audit. Only synthetic note contents, official bundled public examples,
// a disposable profile and read-only loopback static serving. No production testing hooks.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=fs.realpathSync(process.argv[2]||'dist'),mode=process.argv[3]||'candidate',out=process.argv[4];
const sample='点云', secret='内页限定_A20',body='私人草图_B20',title='私人记录_Q20';
const long='long_tag_'+'a🧭'.repeat(155)+'_20',literal='校样 <made-up> & “双引” / ?%# =',reserved='全部标签';
const add=(id,name,category,tags,words)=>({id:'s20-'+id,local:true,title:title+name,category,tags,date:'2027-01-01',body:body+' '+words,summary:'原摘要留存'+name,legacy:{extra:['保留',17]}});
const notes=[add('01','甲','科研笔记',[sample,secret,sample,literal,long,reserved,'__proto__',''], '蓝石 QZ4'),
 add('02','乙','技术学习',[sample,'互补标签'],'蓝石'),add('03','丙','科研笔记',[sample+'云','诊断用'],'蓝石 点云'),
 add('04','丁','科研笔记',[sample],'橙石'),add('05','戊','科研笔记',[],'蓝石'),
 add('06','己','科研笔记',['line\r\nbreak','null\0unit','A/B#20','rwkv','RWKV'],'额外边界')];
const raw=JSON.stringify(notes),baseIDs=['anime-sample','life-sample','lora','point-dg','reading','rwkv-key'];
const forbidden=[secret,body,title,'蓝石',literal,long];
const filter='#tagFilter', box='#search', cards='#posts a[href^="#post/"]';
let server,origin,browser;const results=[];
function decode(s){try{return decodeURIComponent(s)}catch{return s}}
const regex=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
async function nav(p,hash){await p.locator(`[data-nav="${hash}"]`).click();await p.waitForURL('**/#'+hash);await p.waitForFunction(h=>location.hash==='#'+h&&document.querySelector('[data-nav="'+h+'"]')?.getAttribute('aria-current')==='page',hash)}
async function go(p,hash){await p.goto(origin+'/#'+hash);await p.waitForURL('**/#'+hash)}
function post(p,id){return p.locator('a[href="#post/'+id+'"]').filter({has:p.locator('h3')})}
async function cardOpen(p,id){
 const link=p.locator('a[href="#post/'+id+'"]').filter({has:p.locator('h3')});
 const target=await link.count()?link.first():p.locator('a[href="#post/'+id+'"]').first();
 await target.click();await p.waitForURL('**/#post/'+id);await p.locator('.article-title').waitFor();
}
async function ids(p){return [...new Set(await p.locator(cards).evaluateAll(as=>as.map(a=>decodeURIComponent(a.hash.slice(6)))))].sort()}
async function expectIDs(p,values){assert.deepEqual(await ids(p),[...values].sort());assert.equal(Number.parseInt(await p.locator('#count').textContent()),values.length,'visible count must be scoped result size')}
function prefixIDs(str){return str.split('').map(x=>'s20-0'+x)}
const opts=p=>p.locator(filter).evaluate(s=>Array.from(s.options,o=>({t:o.textContent,v:o.value})));
async function option(p,t){
 let options=await opts(p), candidates=options.slice(1).filter(o=>o.t===t||o.t==='#'+t||o.v===t||o.t.startsWith('#'+t+'（')||o.t.startsWith(t+'（')||o.t.startsWith(t+' ('));
 assert.equal(candidates.length,1,'one exact UI option for '+JSON.stringify(t));return candidates[0];
}
async function choose(p,t){let o=await option(p,t);await p.locator(filter).selectOption({value:o.v});return o}
async function selected(p,t){assert.equal(await p.locator(filter).inputValue(),(await option(p,t)).v)}
function button(p,t,region='#content'){return p.locator(region+' button').filter({hasText:new RegExp('^\\s*#?'+regex(t)+'\\s*$')})}
async function keyTo(p,target,start){
 if(start)await start.focus(); const handle=await target.elementHandle();assert.ok(handle);
 for(let i=0;i<100;i++){if(await handle.evaluate(e=>e===document.activeElement))return;await p.keyboard.press('Tab')}
 throw Error('not reachable in 100 sequential Tab presses');
}
async function fit(p,units){const actual=await p.evaluate(units=>({viewport:innerWidth,doc:document.documentElement.scrollWidth,
 bounds:units.flatMap(u=>[...document.querySelectorAll(u)].filter(e=>e.getBoundingClientRect().height>0).map(e=>{const r=e.getBoundingClientRect();return [e.tagName,e.id||e.className,+r.left.toFixed(1),+r.right.toFixed(1),e.clientWidth,e.scrollWidth]}))}),units);
 assert.ok(actual.doc<=actual.viewport,`doc ${actual.doc} > ${actual.viewport}`);
 for(const [tag,name,l,r,c,s] of actual.bounds){assert.ok(l>=-1&&r<=actual.viewport+1,'offscreen '+JSON.stringify([tag,name,l,r,c,s]));if(tag==='BUTTON')assert.ok(s<=c+1,'overflowing button '+JSON.stringify([name,c,s]))}return actual.viewport;
}
async function publicFingerprint(p){return p.locator('#content').evaluate(e=>JSON.stringify({text:e.textContent,options:[...e.querySelectorAll('option')].map(o=>[o.text,o.value]),rows:[...e.querySelectorAll('[href^="#post/"]')].map(a=>a.getAttribute('href'))}))}
async function cleanPublic(p){const html=await p.locator('body').innerHTML();for(const t of forbidden){assert.ok(!html.includes(t),'private text in public DOM: '+t.slice(0,30))}}
async function importNotes(p){
 await p.locator('.topbar a[href="#write"]').click();await p.locator('#draftImport').waitFor();
 p.once('dialog',d=>d.accept());await p.locator('#draftImport').setInputFiles({name:'synthetic-legacy-array.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(notes,null,2))});
 await p.waitForFunction(()=>/导入完成/.test(document.querySelector('#draftImportStatus')?.textContent||''));
 assert.equal(await p.evaluate(()=>localStorage.getItem('zx-drafts')),raw);
}
async function exportCheck(p){
 await p.locator('.topbar a[href="#write"]').click();await p.locator('#export').waitFor();
 const [d]=await Promise.all([p.waitForEvent('download'),p.locator('#export').click()]);const data=fs.readFileSync(await d.path(),'utf8');
 assert.equal(d.suggestedFilename(),'知行札记-本地笔记.json');assert.deepEqual(JSON.parse(data),notes);assert.equal(data,raw);
}
function eventMonitor(c){
 let journal=[],routes=[],errors=[];
 c.on('request',r=>journal.push({url:r.url(),method:r.method(),data:r.postData(),frame:r.frame().url(),headers:r.headers()}));
 c.on('page',page=>{page.on('framenavigated',f=>{if(f===page.mainFrame())routes.push(f.url())});page.on('pageerror',e=>errors.push(e.message))});
 return {journal,routes,check(){
  for(const i of journal){const url=new URL(i.url);assert.equal(url.origin,origin);assert.equal(url.search,'');assert.equal(i.method,'GET');assert.equal(i.data,null);for(const t of forbidden)assert.ok(!decode(JSON.stringify(i)).includes(t),'request leakage '+t.slice(0,20))}
  for(const u of routes)for(const t of [...forbidden,sample])assert.ok(!decode(u).includes(t),'URL leakage '+t.slice(0,20));
  assert.deepEqual(errors,[]);
 }};
}
async function start(width){
 const c=await browser.newContext({viewport:{width,height:760},acceptDownloads:true,serviceWorkers:'block'});
 const monitor=eventMonitor(c);
 await c.route(url=>!['blob:','data:'].includes(url.protocol)&&url.origin!==origin,r=>r.abort());
 const p=await c.newPage();p.setDefaultTimeout(3500);
 await p.goto(origin+'/#articles');await p.locator('#posts .post').first().waitFor();
 await p.waitForFunction(()=>performance.getEntriesByType('resource').some(e=>e.name.endsWith('/wallpapers/manga.webp')&&e.responseEnd>0&&e.decodedBodySize>0)&&/漫画手账/.test(document.querySelector('#wallStatus')?.textContent||''));
 await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
 return {c,p,monitor};
}
async function snap(p,name){if(out)await p.screenshot({path:path.join(out,'review-'+name+'.png'),fullPage:false})}
async function run(label,width,fn){
 const {p,c,monitor}=await start(width);
 try{const detail=await fn(p,c,monitor);monitor.check();results.push({case:label,width,status:'PASS',detail:detail||null});}
 catch(e){results.push({case:label,width,status:'FAIL',error:e.message.split('\n').slice(0,16).join('\n'),stack:e.stack.split('\n').filter(s=>s.includes('review-acceptance')).slice(0,3)})}
 finally{await c.close()}
 console.log(JSON.stringify(results.at(-1)));
}
async function baseline(p){
 const prior=await publicFingerprint(p);await importNotes(p);await nav(p,'articles');assert.equal(await publicFingerprint(p),prior);await cleanPublic(p);
 assert.equal(await p.locator(filter).count(),0);await p.locator(box).fill(sample);await expectIDs(p,['point-dg','rwkv-key']);await cardOpen(p,'point-dg');
 assert.equal(await button(p,sample,'.reading-head').count(),0);await nav(p,'notebook');assert.equal(await p.locator(filter).count(),0);
 await p.locator(box).fill(sample);await expectIDs(p,prefixIDs('1234'));
 return {oldFreeTextIncludesSubstringAndBody:await ids(p),oldReaderTopicButtons:0,nativeTagFilter:0,publicTitlesUnaffected:true};
}
async function scopeMatrix(p,c,m){
 const before=await publicFingerprint(p);await importNotes(p);let cursor=m.journal.length;
 await nav(p,'articles');await cleanPublic(p);await expectIDs(p,baseIDs);assert.equal(await publicFingerprint(p),before,'public tags, choices, count and listed ids must be identical with/without notebook');
 await choose(p,sample);await expectIDs(p,['point-dg']);await p.getByRole('button',{name:'技术学习',exact:true}).click();await expectIDs(p,[]);await p.locator('#clearFilters').click();await expectIDs(p,baseIDs);
 await nav(p,'notebook');await expectIDs(p,prefixIDs('123456'));await choose(p,sample);await expectIDs(p,prefixIDs('124'));
 await p.getByRole('button',{name:'科研笔记',exact:true}).click();await expectIDs(p,prefixIDs('14'));await p.locator(box).fill('蓝石');await expectIDs(p,['s20-01']);
 await p.locator(box).fill('无此研究词');await expectIDs(p,[]);assert.equal(parseInt(await p.locator('#count').textContent()),0);assert.ok((await p.locator('#posts').innerText()).trim().length>0);
 await selected(p,sample);await p.locator('#clearFilters').click();await expectIDs(p,prefixIDs('123456'));assert.equal(await p.locator(box).inputValue(),'');
 for(const route of ['home','archive','articles']){await nav(p,route);await cleanPublic(p);if(route!=='archive')await expectIDs(p,baseIDs)}
 assert.deepEqual(m.journal.slice(cursor).map(r=>r.url.replace(origin,'')),[],'filters should have no new requests');await exportCheck(p);return{scopedRows:[1,3],privateCategory:2,privateThreeWay:1,recovery:6,postStartupRequests:m.journal.length-cursor,backupUnchanged:true}
}
async function history(p,c,m,width){
 await importNotes(p);const requestCursor=m.journal.length;await nav(p,'notebook');await choose(p,sample);await p.getByRole('button',{name:'科研笔记',exact:true}).click();await p.locator(box).fill('蓝石');await expectIDs(p,['s20-01']);
 await cardOpen(p,'s20-01');const same=button(p,sample,'.reading-head');await same.press('Space');
 await p.locator(filter).waitFor();await selected(p,sample);await expectIDs(p,prefixIDs('124'));
 await p.goBack();await p.locator('.article-title').waitFor();assert.equal(await same.evaluate(e=>e===document.activeElement),true);
 const rb=button(p,secret,'.reading-head');assert.equal(await rb.count(),1);
 await keyTo(p,rb,p.locator('.article-title'));await p.keyboard.press('Enter');await p.waitForURL('**/#notebook');await selected(p,secret);
 assert.equal(await p.locator(box).inputValue(),'');assert.equal(await p.getByRole('button',{name:'全部',exact:true}).getAttribute('aria-pressed'),'true');await expectIDs(p,['s20-01']);assert.ok(await p.locator('#content :focus').count());
 await p.goBack();await p.locator('.article-title').waitFor();await p.goBack();await p.locator(filter).waitFor();await selected(p,sample);assert.equal(await p.locator(box).inputValue(),'蓝石');await expectIDs(p,['s20-01']);
 assert.equal(await p.evaluate(()=>document.activeElement.getAttribute('href')),'#post/s20-01');await p.goForward();await p.locator('.article-title').waitFor();await p.goForward();await p.locator(filter).waitFor();await selected(p,secret);
 await nav(p,'articles');await cleanPublic(p);await expectIDs(p,baseIDs);await choose(p,'RWKV');await expectIDs(p,['rwkv-key']);
 await nav(p,'notebook');await selected(p,secret);await nav(p,'articles');await selected(p,'RWKV');await cleanPublic(p);
 for(const entry of await p.evaluate(()=>navigation.entries().map(e=>[e.url,e.getState()]))){assert.ok(!decode(JSON.stringify(entry)).includes(secret));}
 assert.deepEqual(await p.evaluate(()=>Object.keys(history.state)),['zxVisit']);assert.deepEqual(m.journal.slice(requestCursor).map(r=>r.url.replace(origin,'')),[],'reader/list history should have no new requests');await fit(p,[filter,'#clearFilters']);return{backToOrigin:'tag+category+keyword+focused original card',forward:'tag-only related visit',crossScope:true};
}
async function literalAndKeyboard(p,c,m,width){
 await importNotes(p);await nav(p,'notebook');
 for(const t of [literal,reserved,'__proto__',long]){await choose(p,t);await expectIDs(p,['s20-01']);}
 await fit(p,[filter,'#clearFilters','#posts button']);assert.equal(await p.locator('#content made-up').count(),0);
 await p.locator('#clearFilters').click();
 // Navigate to select, then choose the known shared tag via native arrow keys, not selectOption.
 const picker=p.locator(filter),og=await option(p,sample);const idx=(await opts(p)).findIndex(o=>o.v===og.v);
 await keyTo(p,picker,p.getByRole('button',{name:'全部',exact:true}));await picker.press('Home');for(let k=0;k<idx;k++)await picker.press('ArrowDown');await picker.press('Enter');await selected(p,sample);await expectIDs(p,prefixIDs('124'));
 const alt=await option(p,reserved), sentinel=(await opts(p))[0];
 assert.notEqual(alt.t,sentinel.t,'all-tags sentinel must be distinguishable from actual tag named 全部标签');
 const f=p.locator('a[href="#post/s20-01"]').first();
 const cardTopics=(await f.locator('.post-footer span').last().textContent()).split('　');
 assert.deepEqual(cardTopics,[...new Set(notes[0].tags.filter(t=>t.trim()))].map(t=>'#'+t),'legacy duplicate and blank tags must not reappear as extra card labels');
 await keyTo(p,f,picker);
 assert.equal(await f.evaluate(e=>e.matches(':focus-visible')),true);assert.equal(await p.locator('#posts a button,#posts button a').count(),0);
 await snap(p,'list-'+width);await p.keyboard.press('Enter');await p.locator('.article-title').waitFor();
 assert.equal(await button(p,sample,'.reading-head').count(),1,'repeated legacy tags collapse to one action');await fit(p,['.reading-head button']);
 const rd=button(p,secret,'.reading-head');await keyTo(p,rd,p.locator('.article-title'));assert.ok(await rd.evaluate(e=>e.matches(':focus-visible')));
 await snap(p,'reader-'+width);await p.keyboard.press('Space');await p.locator(filter).waitFor();await selected(p,secret);await expectIDs(p,['s20-01']);assert.ok(await picker.evaluate(e=>e===document.activeElement));
 await p.goBack();await p.locator('.article-title').waitFor();assert.ok(await rd.evaluate(e=>e===document.activeElement));
 if(width===320)await p.locator('a[data-return]').first().click();else await p.goBack();await p.locator(filter).waitFor();await selected(p,sample);assert.ok(await f.evaluate(e=>e===document.activeElement));await expectIDs(p,prefixIDs('124'));
 return{nativeSelectKeyboard:true,cardEnter:true,readerSpace:true,restored:'reader button then originating card',duplicatesCollapsed:true,longTagUTF16Units:long.length,sentinelVsReal:[sentinel.t,alt.t],viewport:width};
}
async function exotic(p){
 await importNotes(p);await nav(p,'notebook');
 for(const t of ['A/B#20','__proto__','rwkv','RWKV','line\r\nbreak','null\0unit']){
  await choose(p,t);await expectIDs(p,t==='__proto__'?['s20-01']:['s20-06']);
  await cardOpen(p,t==='__proto__'?'s20-01':'s20-06');const b=button(p,t,'.reading-head');assert.equal(await b.count(),1,'literal reader button '+JSON.stringify(t));await b.press('Enter');
  await p.locator(filter).waitFor();await selected(p,t);await expectIDs(p,t==='__proto__'?['s20-01']:['s20-06']);
 }
 return {legacyText:'punctuation, reserved key, case pairs, CRLF and NUL'};
}
async function coldScope(p,c,m){
 const reference=await publicFingerprint(p);
 const twin=await c.newPage();await twin.goto(origin+'/#write');await twin.locator('#draftImport').waitFor();
 await p.evaluate(()=>{window.reviewStorage=new Promise(resolve=>{
  const h=e=>{if(e.key==='zx-drafts'){removeEventListener('storage',h);requestAnimationFrame(resolve)}};addEventListener('storage',h);
 })});await importNotes(twin);await p.evaluate(()=>window.reviewStorage);
 await cleanPublic(p);await expectIDs(p,baseIDs);assert.equal(await publicFingerprint(p),reference,'unchanged public observer on actual cross-tab import');
 await p.reload();await p.locator(filter).waitFor();await cleanPublic(p);await expectIDs(p,baseIDs);assert.equal(await publicFingerprint(p),reference,'new document public default with notes already in storage');
 return {emptyVsImportedPublicFingerprint:'identical, including tag option labels, values, count and article hrefs',realCrossTabStorage:true,coldReload:true};
}
async function normalAuthor(p,c,m){
 const cursor=m.journal.length;
 await p.locator('.topbar a[href="#write"]').click();await p.locator('#title').fill(title+'普通新建');await p.locator('#category').selectOption('技术学习');
 await p.locator('#body').fill(body+' 正文只放不同的词');await p.locator('#tags').fill(sample+'，RWKV, '+secret);
 await p.locator('#editor button[type="submit"]').click();await p.locator('.article-title').waitFor();
 const id=decode(new URL(p.url()).hash.slice(6));
 for(const label of [sample,'RWKV',secret])assert.equal(await button(p,label,'.reading-head').count(),1);
 await button(p,'RWKV','.reading-head').click();await p.locator(filter).waitFor();await selected(p,'RWKV');await expectIDs(p,[id]);
 await choose(p,sample);await expectIDs(p,[id]);await choose(p,secret);await expectIDs(p,[id]);
 await nav(p,'articles');await cleanPublic(p);await choose(p,'RWKV');await expectIDs(p,['rwkv-key']);
 assert.deepEqual(m.journal.slice(cursor).map(r=>r.url.replace(origin,'')),[],'ordinary editor to facets should have no new requests');
 return {multipleTopicsFromRealEditor:3,privateSharedTopicCount:1,publicSharedTopicCount:1,postStartupRequests:0};
}
async function externalChange(p,c,m){
 await importNotes(p);await nav(p,'notebook');await choose(p,secret);
 const twin=await c.newPage();await twin.goto(origin+'/#write');await twin.locator('button[data-delete="s20-01"]').waitFor();twin.once('dialog',d=>d.accept());await twin.locator('button[data-delete="s20-01"]').click();
 await p.waitForFunction(()=>document.querySelector('#count')?.textContent.trim().startsWith('0'));
 await expectIDs(p,[]);await selected(p,secret);await p.locator('#clearFilters').click();await expectIDs(p,prefixIDs('23456'));
 assert.ok(!(await opts(p)).slice(1).some(o=>o.v===secret||o.t===secret));await nav(p,'articles');await cleanPublic(p);
 return{orphan:'zero until explicit reset',afterClear:5};
}
async function directArchive(p){
 await importNotes(p);await nav(p,'archive');await cardOpen(p,'point-dg');await button(p,sample,'.reading-head').press('Enter');await p.waitForURL('**/#articles');await p.locator(filter).waitFor();await expectIDs(p,['point-dg']);
 await p.goBack();await p.locator('.article-title').waitFor();await p.locator('a[data-return]').first().click();await p.waitForURL('**/#archive');await cleanPublic(p);
 // Fresh document opened directly from a bookmark; no current list or cached scope.
 const q=await p.context().newPage();await q.goto(origin+'/#post/s20-01');await button(q,secret,'.reading-head').press('Enter');await q.waitForURL('**/#notebook');await q.locator(filter).waitFor();await expectIDs(q,['s20-01']);await selected(q,secret);
 await nav(q,'articles');await cleanPublic(q);await expectIDs(q,baseIDs);return{archive:'public catalogue',privateBookmark:'notebook',publicDoesNotInheritNotebook:true};
}
(async()=>{
 server=http.createServer((req,res)=>{const q=new URL(req.url,'http://localhost'),pathname=q.pathname==='/'?'/index.html':q.pathname;const file=path.resolve(root,'.'+pathname);
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return res.writeHead(404).end();
 res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp'})[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res)});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
 for(const w of [320,1280]){
  if(mode==='baseline'){await run('baseline-free-text-is-not-a-facet',w,baseline);continue}
  for(const [label,fn] of [['scope-and-intersections',scopeMatrix],['per-visit-history',history],['keyboard-layout-literal-duplicates',literalAndKeyboard],['archive-and-cold-private-reader',directArchive],['legacy-control-strings',exotic],['orphaned-active-tag',externalChange],['ordinary-editor-three-topics',normalAuthor],['cold-public-and-live-private-import',coldScope]]){
   if(process.env.ONLY&&!label.includes(process.env.ONLY))continue;await run(label,w,(p,c,m)=>fn(p,c,m,w));
  }
 }
 console.log('summary '+JSON.stringify({mode,chromium:browser.version(),playwright:require('playwright/package.json').version,counts:[results.filter(r=>r.status==='PASS').length,results.filter(r=>r.status==='FAIL').length]}));if(results.some(r=>r.status==='FAIL'))process.exitCode=1;
 }finally{await browser.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1});
