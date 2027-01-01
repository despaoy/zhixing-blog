'use strict';
// Independent black-box review. Usage: node independent.cjs baseline|candidate|negative <dist> <report.json>
// The negative mode injects a fault in the *test tab*, not in program source.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto');
const {chromium}=require('playwright');
const [mode,dir,output]=process.argv.slice(2);assert.ok(['baseline','candidate','negative'].includes(mode));const dist=path.resolve(dir);
const h=buf=>crypto.createHash('sha256').update(buf).digest('hex');
function files(d){return fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name,'en')).flatMap(e=>e.isDirectory()?files(path.join(d,e.name)):[path.join(d,e.name)]);}
const manifest=Object.fromEntries(files(dist).map(f=>[path.relative(dist,f).split(path.sep).join('/'),h(fs.readFileSync(f))]));
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname).slice(1)||'index.html';
 if(!Object.hasOwn(manifest,name)){res.writeHead(404);return res.end()}res.writeHead(200,{'content-type':mime[path.extname(name)]||'application/octet-stream'});res.end(fs.readFileSync(path.join(dist,name)));});
const bodyMarker='SYNTH_PRIVATE_ONLY_19',studioMarker='STUDIO_DRAFT_ONLY_19';
const formula=String.raw`$F[i+1] = (x<y) ? a*b : c\\d;$`,literal='<b data-example="r19">literal&text</b>',long='LeNgTh_'.repeat(240);
const mk=(id,body,title,summary,tags=['无关标签'])=>({id,title,summary,tags,date:'2026-12-11',category:'技术学习',body});
const pub=[
 mk('p-synth','A'.repeat(4000)+' 矩阵前 生态环线 矩阵后 '+'B'.repeat(4200)+'\n末段前 MiXeD_Key 末段后\n'+formula+'\n'+literal+' END','公开合成记录 Q_Tail','Q_Head 较短的静态摘要',['TAG_ONLY','edge-last']),
 mk('p-synth-unicode','İ'.repeat(1800)+'区前🙂𠮷MiXeD_Span𠮷🙂区后\n词尾 ΟΣ 终点','校准笔记','字形摘要'),
 mk('p-synth-long','🙂'.repeat(60000)+'左'+long+'右','长稿','无关概要'),
 mk('p-synth-start','body-head 紧邻后文','合成短文','已显示摘要',['cross-tag']),
 mk('p-synth-pivot','旁边的内容','类别对照','不参加本类筛选'),
];pub.at(-1).category='日常思考';
const privateRecord={...mk('local-review-7','E'.repeat(220)+' 私前 '+bodyMarker+' 私后 '+'F'.repeat(200),'隐私合成样本','隐私摘要'),local:true};
const article={...mk('pub-synthetic','测试草稿 '+studioMarker,'草稿隔离示例','草稿专属摘要'),updated:'2026-12-01T00:00:00.000Z',revision:1};
async function run(browser,origin,width){
 const ctx=await browser.newContext({viewport:{width,height:740},serviceWorkers:'block'});
 const blocked=[],requests=[],errors=[];await ctx.route('**/*',async r=>{const q=r.request(),u=new URL(q.url());if(['data:','blob:'].includes(u.protocol))return r.continue();
 requests.push([q.method(),u.pathname,u.search]);const ok=u.origin===origin&&q.method()==='GET'&&!q.postData()&&!u.search&&!Object.values(q.headers()).some(v=>[bodyMarker,studioMarker].some(m=>String(v).toLowerCase().includes(m.toLowerCase())))&&(u.pathname==='/'||Object.hasOwn(manifest,decodeURIComponent(u.pathname.slice(1))));
 if(!ok){blocked.push([q.method(),u.origin,u.pathname,!!u.search]);return r.abort()}return r.continue()});
 const p=await ctx.newPage();p.setDefaultTimeout(6000);p.on('pageerror',e=>errors.push(String(e)));
 const cases=[],timings=[];
 async function check(name,f){try{const d=await f();cases.push({name,ok:true,...(d||{})})}catch(e){cases.push({name,ok:false,reason:String(e.message).slice(0,380)})}}
 const list=async hash=>{await p.evaluate(h=>location.hash=h,hash);await p.waitForFunction(h=>view.page===h&&!!document.querySelector('#search'),hash)};
 const search=async q=>{const box=p.locator('#search');await box.fill(q);return p.locator('#posts .post').allTextContents()};
 const ids=()=>p.locator('#posts .post').evaluateAll(rows=>rows.map(r=>r.getAttribute('href').slice(6)));
 const cards=p.locator('#posts');
 const hitText=async(q,id,exact,prefix,suffix)=>{await search(q);assert.deepEqual(await ids(),[id]);let card=cards.locator('a.post').first();
 if(mode==='negative'&&q==='生态环线'){
   // Simulate a partial regression: keep the correct result/link/count but draw its original summary only.
   await card.locator('p').evaluateAll(ps=>ps.forEach((e,i)=>{if(i===0)e.textContent='Q_Head 较短的静态摘要';else e.remove()}));
 }
 const s=await card.innerText(),marker=prefix+exact+suffix;assert.ok(s.includes(marker),'selected correct card but original adjacent source text absent: '+marker);
 assert.ok(s.length<620,'entire body or excessive prefix drawn');
 const visual=await card.evaluate((a,needle)=>{
 const nodes=[],walk=document.createTreeWalker(a,NodeFilter.SHOW_TEXT);for(let n;(n=walk.nextNode());)nodes.push(n);
 const full=nodes.map(t=>t.data).join(''),i=full.indexOf(needle);if(i<0)return {visible:false};
 let off=0,r=document.createRange(),start=false;for(const n of nodes){let end=off+n.length;if(!start&&i<end){r.setStart(n,i-off);start=true}if(start&&i+needle.length<=end){r.setEnd(n,i+needle.length-off);break}off=end}
 let parent=r.commonAncestorContainer;if(parent.nodeType!==1)parent=parent.parentElement;let clipLeft=0,clipRight=innerWidth,clipTop=-Infinity,clipBottom=Infinity;
 for(let e=parent;e;e=e.parentElement){const rect=e.getBoundingClientRect(),css=getComputedStyle(e);if(/hidden|clip/.test(css.overflowX)){clipLeft=Math.max(clipLeft,rect.left);clipRight=Math.min(clipRight,rect.right)}if(/hidden|clip/.test(css.overflowY)){clipTop=Math.max(clipTop,rect.top);clipBottom=Math.min(clipBottom,rect.bottom)}}
 const lines=[...r.getClientRects()].filter(rect=>rect.width>0&&rect.height>0);return {visible:lines.length>0&&lines.every(rect=>rect.left>=clipLeft-1&&rect.right<=clipRight+1&&rect.top>=clipTop-1&&rect.bottom<=clipBottom+1),lineRects:lines.length};
 },exact);assert.ok(visual.visible,'source text exists but is hidden/clipped in the card');
 return {matched:id,visibleChars:s.length,probe:marker,visual};
 };
 try{
 await p.goto(origin+'/#articles');await p.locator('#posts .post').first().waitFor();
 // Replace distributed demo entries in this tab only; a fresh profile holds strictly synthetic private/store records.
 await p.evaluate(({pub,privateRecord,article})=>{initial.splice(0,initial.length,...pub);localStorage.setItem('zx-drafts',JSON.stringify([privateRecord]));
 localStorage.setItem('zx-article-drafts-v1',JSON.stringify({format:'zhixing.article-drafts',version:1,articles:[article]}));renderList()},{pub,privateRecord,article});
 const sourceStores=await p.evaluate(()=>[localStorage.getItem('zx-drafts'),localStorage.getItem('zx-article-drafts-v1')]);
 const moment=()=>p.evaluate(()=>({hash:location.hash,len:history.length,state:history.state}));const initialHistory=await moment();
 await check('plain summary / empty query',async()=>{await search('');assert.equal(await cards.locator('.post').count(),5);assert.ok((await cards.innerText()).includes('Q_Head 较短的静态摘要'));assert.ok(!(await cards.innerText()).includes('生态环线'))});
 await check('mid-body Chinese source context',()=>hitText('生态环线','p-synth','生态环线','矩阵前 ',' 矩阵后'));
 await check('tail-body ASCII case preserved',()=>hitText('mixed_key','p-synth','MiXeD_Key','末段前 ',' 末段后'));
 await check('fold expansion before supplementary chars',()=>hitText('mixed_span','p-synth-unicode','MiXeD_Span','区前🙂𠮷','𠮷🙂区后'));
 await check('contextual final sigma intact',()=>hitText('ος','p-synth-unicode','ΟΣ','词尾 ',' 终点'));
 await check('literal formula punctuation',()=>hitText(formula.toLowerCase(),'p-synth',formula,'',''));
 await check('inert HTML text never becomes element',async()=>{const out=await hitText(literal,'p-synth',literal,'',' END');assert.equal(await cards.locator('b[data-example],script,iframe,object,embed').count(),0);return out});
 await check('metadata-only, category and legacy field bridge membership',async()=>{for(const [q,n] of [['Q_Tail Q_Head',1],['cross-tag body-head',1],['TAG_ONLY',1],['技术学习',4],['  Q_Tail',0],[' Q_Tail ',1]]){
 await search(q);assert.equal((await ids()).length,n,q);if(n&&q!=='cross-tag body-head')assert.ok(!(await cards.innerText()).includes('生态环线'))}
 return {tested:6}});
 await check('case-expanded term retains card',async()=>{await search('i\u0307i\u0307');assert.deepEqual(await ids(),['p-synth-unicode']);if(mode!=='baseline')assert.ok((await cards.innerText()).includes('İİ'));});
 await check('long literal key: no card/page x-overflow, bounded snippet',async()=>{await search(long.toLowerCase());assert.deepEqual(await ids(),['p-synth-long']);
 const rect=await cards.locator('.post').evaluate(a=>({chars:a.innerText.length,overflow:document.documentElement.scrollWidth-innerWidth,cardOverflow:a.scrollWidth-a.clientWidth,text:a.innerText}));
 assert.ok(rect.text.includes('LeNgTh_LeNgTh_'),'long source match not identifiable');assert.ok(rect.chars<620,'long query leaked whole hit to DOM');
 assert.ok(rect.overflow<=1&&rect.cardOverflow<=1);return {renderedChars:rect.chars,documentOverflow:rect.overflow,cardOverflow:rect.cardOverflow}});
 await check('body and title overlap: attribute snippet to the body; cross-field phrase never gets a fake body hit',async()=>{
 const synthetic=mk('p-synth-double','W'.repeat(380)+' 来源两边 BOTH_BODY_TITLE 正文中定界 '+'X'.repeat(280),'标题 BOTH_BODY_TITLE','正常摘要');
 await p.evaluate(one=>{initial.unshift(one);renderList()},synthetic);try{
 await hitText('both_body_title','p-synth-double','BOTH_BODY_TITLE','来源两边 ',' 正文中定界');
 await search('cross-tag body-head');assert.deepEqual(await ids(),['p-synth-start']);assert.equal(await cards.locator('mark,.body-hit').count(),0);
 }finally{await p.evaluate(()=>{initial.splice(initial.findIndex(r=>r.id==='p-synth-double'),1);renderList()})}
 });
 await check('compact source context across dozens of blank lines, visible target in light/dark',async()=>{
 const synthetic=mk('p-synth-breaks','上段'+'\n'.repeat(31)+'SYNTH_BREAKS'+'\n'.repeat(45)+'下段','合成段落','短摘要');
 await p.evaluate(one=>{initial.unshift(one);renderList()},synthetic);
 try{await search('synth_breaks');
 const cardP=cards.locator('p').first();assert.ok((await cardP.innerText()).includes('SYNTH_BREAKS'),'source missing');
 const detail=[];for(const theme of ['light','dark']){if(await p.locator('html').getAttribute('data-theme')!==theme)await p.locator('#theme').click();
 const probe=await cardP.evaluate(el=>{let target=el.querySelector('mark');if(!target)return {height:el.offsetHeight};
 const lum=text=>{const v=text.match(/[\d.]+/g).slice(0,3).map(v=>v/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);return .2126*v[0]+.7152*v[1]+.0722*v[2]};
 const st=getComputedStyle(target),ls=[lum(st.color),lum(st.backgroundColor)].sort((a,b)=>a-b);
 return {height:el.offsetHeight,markY:Math.round(target.getBoundingClientRect().top-el.getBoundingClientRect().top),contrast:+((ls[1]+.05)/(ls[0]+.05)).toFixed(2)}});
 assert.ok(probe.height<240&&probe.markY<180,'blank lines conceal the match: '+JSON.stringify(probe));assert.ok(probe.contrast>=4.5,'low highlight contrast: '+probe.contrast);detail.push({theme,...probe})}
 return {detail}
 }finally{if(await p.locator('html').getAttribute('data-theme')==='dark')await p.locator('#theme').click();await p.evaluate(()=>{initial.splice(initial.findIndex(r=>r.id==='p-synth-breaks'),1);renderList()})}
 });
 await check('rapid input clears result, no stale text or focus loss',async()=>{const result=await p.evaluate(()=>{const s=document.querySelector('#search');s.focus();let log=[];for(const q of ['生态环线','NO_MATCH_review','mixed_key','','TAG_ONLY']){
 s.value=q;s.dispatchEvent(new Event('input',{bubbles:true}));log.push({q,count:document.querySelectorAll('#posts .post').length,old:document.querySelector('#posts').innerText.includes('生态环线'),summary:document.querySelector('#posts').innerText.includes('Q_Head 较短的静态摘要')})}return {log,focused:document.activeElement.id}});
 assert.deepEqual(result.log.map(x=>x.count),[1,0,1,5,1]);assert.ok(!result.log[1].old&&!result.log[3].old&&result.log[3].summary);assert.equal(result.focused,'search');return result});
 await check('zero query-driven URL, state, or history entries',async()=>{assert.deepEqual(await moment(),initialHistory)});
 await check('list to reader / application return / browser back restores card/category/query',async()=>{await p.locator('.chip[data-cat="技术学习"]').click();await search('mixed_key');const target=cards.locator('a.post').first();
 for(const how of ['link','back']){await target.click();await p.locator('#articleBody').waitFor();if(how==='back')await p.goBack();else await p.locator('a.back[data-return]').first().click();
 await p.locator('#search').waitFor();assert.equal(await p.locator('#search').inputValue(),'mixed_key');assert.equal(await p.locator('.chip.active').innerText(),'技术学习');
 assert.equal(await p.evaluate(()=>document.activeElement.getAttribute('href')),'#post/p-synth');assert.deepEqual(await ids(),['p-synth']);if(mode!=='baseline')assert.ok((await cards.innerText()).includes('末段前 MiXeD_Key 末段后'))}
 });
 await check('home articles public scopes never include private or studio records',async()=>{for(const loc of ['home','articles']){await list(loc);for(const q of [bodyMarker,studioMarker]){await search(q);assert.deepEqual(await ids(),[]);assert.ok(!(await cards.innerText()).includes(q))}}});
 await check('private notebook context + return + clear',async()=>{await list('notebook');await hitText(bodyMarker.toLowerCase(),'local-review-7',bodyMarker,'私前 ',' 私后');
 await cards.locator('a.post').click();await p.locator('#articleBody').waitFor();await p.locator('a.back[data-return]').first().click();await p.locator('#search').waitFor();
 assert.equal(await p.locator('#search').inputValue(),bodyMarker.toLowerCase());assert.deepEqual(await ids(),['local-review-7']);assert.equal(await p.evaluate(()=>document.activeElement.getAttribute('href')),'#post/local-review-7');
 await search(studioMarker);assert.deepEqual(await ids(),[]);await search('');assert.ok((await cards.innerText()).includes('隐私摘要'));assert.ok(!(await cards.innerText()).includes(bodyMarker))});
 await check('scope switching retains its own query, studio store is valid and isolated',async()=>{
 await list('articles');await search('tag_only');await list('notebook');await search(bodyMarker.toLowerCase());await list('articles');
 assert.equal(await p.locator('#search').inputValue(),'tag_only');assert.deepEqual(await ids(),['p-synth']);
 assert.ok(!(await p.locator('#content').innerText()).toLowerCase().includes(bodyMarker.toLowerCase()));
 await p.evaluate(()=>location.hash='studio');await p.locator('#studioQuery').waitFor();
 await p.locator('#studioQuery').fill(studioMarker);assert.equal(await p.locator('#articleDraftList .post').count(),1);
 await p.locator('#studioQuery').fill(bodyMarker);assert.equal(await p.locator('#articleDraftList .post').count(),0);
 await list('notebook');assert.equal(await p.locator('#search').inputValue(),bodyMarker.toLowerCase());assert.deepEqual(await ids(),['local-review-7']);
 });
 await check('new public navigation and archive cannot display private data',async()=>{for(const loc of ['articles','archive']){if(loc==='archive'){await p.evaluate(()=>location.hash='archive');await p.locator('.page .post-list').waitFor()}else {await list(loc);await search('')}
 const content=await p.locator('#content').innerText();for(const s of [bodyMarker,studioMarker,'隐私合成样本'])assert.ok(!content.includes(s))}});
 await check('immutable source stores, no query/marker in browsing entries',async()=>{const after=await p.evaluate(()=>({stores:[localStorage.getItem('zx-drafts'),localStorage.getItem('zx-article-drafts-v1')],entries:navigation.entries().map(e=>[e.url,JSON.stringify(e.getState())])}));assert.deepEqual(after.stores,sourceStores);
 for(const [url,state]of after.entries){for(const s of [bodyMarker,studioMarker,'mixed_key','生态环线'])assert.ok(!decodeURIComponent(url+' '+state).toLowerCase().includes(s.toLowerCase()))}});
 // Descriptive per-key cost, synchronous input dispatch through the user's oninput route; no pass threshold.
 await list('articles');await p.locator('.chip[data-cat="全部"]').click();
 timings.push(...await p.evaluate(()=>{const b=document.querySelector('#search');let t=[];for(let n=0;n<30;n++){b.value=n%2?'LeNgTh_':'not_present_270';
 const start=performance.now();b.dispatchEvent(new Event('input',{bubbles:true}));void document.querySelector('#posts').offsetHeight;t.push(+(performance.now()-start).toFixed(2))}return t.sort((x,y)=>x-y)}));
 await check('requests: only known static local GET, no read errors',async()=>{assert.deepEqual(blocked,[]);assert.deepEqual(errors,[])});
 return {width,height:740,cases,syntheticFixtureBodyCodeUnits:pub[2].body.length,synchronousInputAndForcedLayoutMs:{n:timings.length,p50:timings[14],p95:timings[28],max:timings[29]},uniqueStaticRequests:[...new Set(requests.map(r=>r[1]))],blocked,errors};
 }finally{await ctx.close()}
}
(async()=>{await new Promise((ok,err)=>server.listen(0,'127.0.0.1',ok).once('error',err));let b;try{
 b=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 const data={mode,chromium:b.version(),manifest,viewports:[]};
 for(const w of [320,1280])data.viewports.push(await run(b,'http://127.0.0.1:'+server.address().port,w));
 const failures=data.viewports.flatMap(v=>v.cases.filter(c=>!c.ok).map(c=>v.width+' '+c.name+': '+c.reason));
 data.failureCount=failures.length;
 fs.writeFileSync(output,JSON.stringify(data,null,2)+'\n');console.log(mode+': '+data.viewports.map(v=>v.width+'px '+v.cases.filter(c=>c.ok).length+'/'+v.cases.length).join('; '));for(const f of failures)console.log(f);
 if(mode==='candidate'&&failures.length||mode==='negative'&&(!data.viewports.every(v=>v.cases.filter(c=>!c.ok).length===1&&v.cases.find(c=>c.name==='mid-body Chinese source context')?.ok===false)))process.exitCode=1;
 }finally{if(b)await b.close();await new Promise(ok=>server.close(ok))}})().catch(e=>{console.error(e);process.exitCode=1});
