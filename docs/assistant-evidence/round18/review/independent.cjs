'use strict';
// Standalone review, synthetic only: semantic Markdown + UI/history/geometry checks on actual Chromium.
// Usage: NODE_PATH=... CHROMIUM_PATH=... node independent.cjs baseline|candidate <dist-dir> [report.json]
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path'),crypto=require('node:crypto');
const [mode,dist,output]=process.argv.slice(2),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
assert.ok(mode==='baseline'||mode==='candidate');const base=path.resolve(dist);
const server=http.createServer((req,res)=>{const rel=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname).replace(/^\/+/, '')||'index.html',f=path.resolve(base,rel);
 if(!f.startsWith(base+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);return res.end()}
 const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.webp':'image/webp'}[path.extname(f)]||'application/octet-stream';res.setHeader('Content-Type',mime+';'+(mime.startsWith('image/')?'':' charset=utf-8'));res.end(fs.readFileSync(f));});
const para=n=>Array.from({length:n},(_,i)=>'第'+(i+1)+'段合成观察。'+'本轮记录叶片长度、颜色和形状，同时核对每一组观测的日期。'.repeat(3)).join('\n\n');
const source=['# 观察记录',para(3),'重复小节\n--------',para(7),'### 分析 `trial_ID` 与 $t^2$',
'~~~md\n# 围栏伪标题\n## 假标题二\n~~~','    # 缩进伪标题',para(5),'## 重复小节',para(8),
'#### [讨论](https://example.invalid/reference) 和 **对照**',para(4),'##### <samp>纯文字</samp>',para(2),'###### 尾声',para(6)].join('\n\n');
const edited=source+'\n\n尚未保存的合成观察 S18';
const levels=['H1','H2','H3','H2','H4','H5','H6'];const savedKey='zx-article-drafts-v1';
const note= async(p)=>p.evaluate(()=>({href:location.href,hash:location.hash,length:history.length,key:history.state?.zxVisit,entries:window.navigation?.entries().map(e=>e.url),state:JSON.stringify(history.state)}));
const headings=body=>body.locator('h1,h2,h3,h4,h5,h6');
async function baseCheck(p,body){const h=await headings(body).evaluateAll(hs=>hs.map(h=>({tag:h.tagName,id:h.id,text:h.textContent})));
assert.deepEqual(h.map(x=>x.tag),levels);assert.equal(h[1].text,h[3].text);assert.equal(h[1].text,'重复小节');assert.match(h[2].text,/trial_ID/);assert.match(h[5].text,/<samp>纯文字<\/samp>/);
assert.equal(await body.locator('pre code').count(),2);assert.equal(await body.locator('.math-inline').count(),1);assert.equal(await body.locator('a[href="https://example.invalid/reference"]').count(),1);assert.equal(await body.locator('samp').count(),0);
return h;}
async function runWidth(browser,origin,width) {
 const ctx=await browser.newContext({viewport:{width,height:740},serviceWorkers:'block'}),bad=[],errors=[];await ctx.route(/^https?:/,rt=>{const r=rt.request();if(new URL(r.url()).origin===origin&&r.method()==='GET'&&!new URL(r.url()).search)return rt.continue();bad.push(r.method()+' '+r.url());return rt.abort()});
 const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(15000);p.setDefaultNavigationTimeout(60000);
 const report={width};try{
 await p.goto(origin+'/#studio'); await p.locator('#mdFile').setInputFiles({name:'合成观察.md',mimeType:'text/markdown',buffer:Buffer.from(source)});await p.locator('#mdApply').click();await p.locator('#mdOpen').click();await p.locator('#articleSource').waitFor();
 const draftHash=new URL(p.url()).hash;const raw=await p.evaluate(k=>localStorage.getItem(k),savedKey);assert.equal(JSON.parse(raw).articles[0].body,source);await p.locator('#articleSource').fill(edited);
 const preview=p.locator('#articlePreview');await preview.focus();const editorY=await p.evaluate(()=>scrollY);await p.keyboard.press('Enter');const dialog=p.locator('#articleProof[open]'),proof=dialog.locator('[data-proof=body]');const hs=await baseCheck(p,proof);assert.equal(await p.locator('#articleSource').inputValue(),edited);
 const stamp=await note(p);
 if(mode==='baseline'){report.proof={levels:hs.map(h=>h.tag),ids:hs.map(h=>h.id),directoryControls:await dialog.locator('nav,summary,[aria-controls]').count()}; assert.equal(report.proof.directoryControls,0);assert.equal(hs.filter(h=>h.id).length,0);}
 else await candidate(p,dialog,proof,report,'proof');
 assert.deepEqual(await note(p),stamp);await p.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});assert.equal(await p.locator('#articleSource').inputValue(),edited);if(mode==='candidate'){assert.equal(await p.evaluate(()=>document.activeElement?.id),'articlePreview');const editorReturned=await p.evaluate(()=>scrollY);assert.ok(Math.abs(editorY-editorReturned)<=2,'editing scroll changed');report.editorReturnScroll={before:editorY,after:editorReturned};}assert.equal(await p.evaluate(k=>localStorage.getItem(k),savedKey),raw);
 await p.getByRole('link',{name:'← 返回文章草稿箱'}).click();await p.locator('#returnEdit').waitFor();await p.locator('#returnEdit').click();await p.locator('#articleSource').waitFor();assert.equal(await p.locator('#articleSource').inputValue(),edited);assert.equal(new URL(p.url()).hash,draftHash);
 report.unsavedAndParkedPreserved=true;
 // Public-reader synthetic article: all six distributed seeds are short and headingless.
 // Only this throwaway tab's in-memory seed is changed. Reach the real #post through the catalog.
 await p.getByRole('link',{name:'← 返回文章草稿箱'}).click();await p.locator('#returnEdit').waitFor();
 await p.evaluate(s=>{initial.find(a=>a.id==='point-dg').body=s;},source);
 await p.locator('[data-nav][href="#articles"]').click();await p.locator('#search').fill('点云');await p.locator('#posts a[href="#post/point-dg"]').click();
 const reader=p.locator('.reading-sheet'),body=p.locator('#articleBody');const ph=await baseCheck(p,body),rs=await note(p);
 if(mode==='baseline'){report.reader={directoryControls:await reader.locator('nav,summary,[aria-controls]').count(),ids:ph.map(h=>h.id)};assert.equal(report.reader.directoryControls,0);assert.equal(ph.filter(h=>h.id).length,0);}
 else await candidate(p,reader,body,report,'reader');
 assert.deepEqual(await note(p),rs);
 if(mode==='candidate') {
 // Native Back then Forward stay with this entry; use browser keys so a pointer
 // on the distant footer/header does not itself move/record a different scroll.
 const ypos=await p.evaluate(()=>scrollY);
 await p.goBack(); await p.locator('#search').waitFor();assert.equal(await p.locator('#search').inputValue(),'点云');
 await p.goForward();await p.locator('#articleBody').waitFor();
 const after=await p.evaluate(()=>scrollY);assert.ok(Math.abs(ypos-after)<=2,`native forward restored scroll ${after} not ${ypos}`);
 assert.equal(await p.locator('#articleBody').innerText().then(t=>t.includes('重复小节')),true);assert.equal((await note(p)).key,rs.key);
 report.nativeHistoryReturn={before:ypos,after};
 }
 await p.locator('.back[data-return]').first().click();await p.locator('#search').waitFor();assert.equal(await p.locator('#search').inputValue(),'点云');assert.equal(new URL(p.url()).hash,'#articles');report.catalogReturn=true;
 if(mode==='candidate'){await menuOrigin(p,width,report);await dense(p,report);await quiet(p,report);}
 assert.deepEqual(bad,[]);assert.deepEqual(errors,[]);report.nonlocalRequests=bad;report.pageErrors=errors;return report;
 }finally{await ctx.close()}}
const navUI=(p,root)=>root.locator('nav.chapter-nav');
const pos=body=>body.evaluate(b=>(b.closest('dialog')||document.scrollingElement).scrollTop);
async function tabTo(p,target,back=false,limit=24){for(let i=0;i<=limit;i++){if(await target.evaluate(e=>e===e.ownerDocument.activeElement))return i;await p.keyboard.press(back?'Shift+Tab':'Tab');}
 throw Error('keyboard could not reach '+String(target));}
async function candidate(p,surface,body,report,kind) {
 const nav=navUI(p,surface),summary=nav.locator('summary'),det=nav.locator('details'),list=nav.locator('.chapter-panel li button'),undo=nav.getByRole('button',{name:'返回跳转前'}),hs=headings(body);
 assert.equal(await nav.count(),1);const paths=[];const reachable=await tabTo(p,summary);
 // Scroll as if reading; sticky summary already has keyboard focus. Opening/closing
 // the panel should not reset this real reading position to the heading list.
 await body.evaluate(b=>{const s=b.closest('dialog')||document.scrollingElement;s.scrollTop=1100;});
 let from=await pos(body);assert.ok(from>=1000);
 await p.keyboard.press('Enter');
 const rows=await list.allTextContents();assert.deepEqual(rows.map(t=>Number(/H(\d)/.exec(t)[1])),[1,2,3,2,4,5,6]);
 assert.match(rows[2],/trial_ID.*\$t\^2\$/);assert.equal(rows[2].split('t^2').length,2);
 assert.match(rows[5],/<samp>纯文字<\/samp>/);assert.equal(await nav.locator('samp,a[href],math').count(),0);
 assert.equal(await list.nth(6).evaluate(e=>e.getBoundingClientRect().left>=0&&e.getBoundingClientRect().right<=innerWidth),true);
 await p.keyboard.press('Escape');assert.equal(await det.evaluate(e=>e.open),false);assert.equal(await summary.evaluate(e=>e===document.activeElement),true);
 const check=async(i)=>{
  await p.keyboard.press('Enter');await tabTo(p,list.nth(i));await p.keyboard.press('Enter');
  const g=await hs.nth(i).evaluate(h=>{const b=h.closest('dialog')?.querySelector('.proof-toolbar')||h.closest('article').querySelector('.chapter-nav'),r=h.getBoundingClientRect(),t=b.getBoundingClientRect(),y=Math.min(r.top+8,r.bottom-1);
   const x=r.left+Math.min(13,r.width/2),hit=document.elementFromPoint(x,y);return {focused:document.activeElement===h,top:r.top,bottom:r.bottom,barBottom:t.bottom,barHeight:t.height,visible:!!hit&&h.contains(hit),overflow:document.documentElement.scrollWidth-innerWidth,open:b.querySelector('details').open};});
  assert.ok(g.focused,'focus not on actual heading '+i);assert.ok(!g.open);assert.ok(g.top>=g.barBottom-.75&&g.top<740&&g.visible,JSON.stringify(g));assert.ok(g.overflow<=0);assert.ok(g.barHeight<145);paths.push({ordinal:i+1,...g});
 };
 await check(3);const to=await pos(body);assert.ok(Math.abs(to-from)>100);
 await tabTo(p,undo,true);await p.keyboard.press('Enter');const restored=await pos(body);assert.ok(Math.abs(from-restored)<=2,JSON.stringify({from,restored,kind}));
 // Same text, different heading. Jump again by keyboard, then preserve its
 // position for reader's real browser Back / Forward; preview Escape returns editor.
 await tabTo(p,summary,true);await check(1);assert.notEqual(await pos(body),to);
 report[kind]={rows,reachableTabs:reachable,paths,preJump:from,returned:restored};
}

async function menuOrigin(p,width,report) {
 // The directory is visible but near the bottom of this viewport. Tabbing
 // between menu items can scroll the OUTER document, not just the popup.
 await p.setViewportSize({width,height:width===320?640:600});
 await p.locator('#posts a[href="#post/point-dg"]').click();
 const nav=p.locator('.chapter-nav'),summary=nav.locator('summary'),body=p.locator('#articleBody');
 await tabTo(p,summary);
 const from=await pos(body);const bottom=await summary.evaluate(e=>e.getBoundingClientRect().bottom);
 assert.ok(bottom>0&&bottom<(width===320?640:600),'summary not initially visible');
 await p.keyboard.press('Enter');await tabTo(p,nav.locator('.chapter-panel li button').last());const selecting=await pos(body);
 await p.keyboard.press('Enter');const dst=await pos(body);await nav.locator('.chapter-back').click();const restored=await pos(body);
 assert.ok(Math.abs(dst-from)>200);assert.ok(Math.abs(restored-from)<=2,JSON.stringify({width,from,bottom,selecting,dst,restored}));
 report.edgeOfViewportMenu={from,bottom,selecting,dst,restored};
 await p.locator('.back[data-return]').first().click();await p.locator('#search').waitFor();
 await p.setViewportSize({width,height:740});
}
async function dense(p,report){
 const content=Array.from({length:41},(_,i)=>'## '+(i===40?'最终对照':'合成小节 '+(i+1))+'\n\n仔细区分当天的两组样本。').join('\n\n');
 await p.evaluate(md=>initial.find(x=>x.id==='point-dg').body=md,content);await p.locator('#posts a[href="#post/point-dg"]').click();
 const nav=p.locator('.chapter-nav'),toggle=nav.locator('summary'),rows=nav.locator('li button'),det=nav.locator('details'),body=p.locator('#articleBody');
 await tabTo(p,toggle);await p.keyboard.press('Enter');assert.equal(await rows.count(),40);
 const name='第 41 节，2 级标题，最终对照';await tabTo(p,nav.getByRole('button',{name:'下一组'}),false,45);await p.keyboard.press('Enter');
 assert.equal(await det.evaluate(e=>e.open),true);assert.equal(await rows.count(),1);assert.equal(await rows.first().evaluate(e=>e.getAttribute('aria-label')),name);assert.equal(await rows.first().evaluate(e=>e===document.activeElement),true);
 await tabTo(p,nav.getByRole('button',{name:'上一组'}));await p.keyboard.press('Enter');assert.equal(await det.evaluate(e=>e.open),true);assert.equal(await rows.count(),40);
 const search=nav.locator('input');await tabTo(p,search,true);await search.fill('最终对照');assert.equal(await rows.count(),1);await p.keyboard.press('Tab');await p.keyboard.press('Enter');
 assert.equal(await headings(body).nth(40).evaluate(e=>e===document.activeElement),true);
 await p.locator('.back[data-return]').first().click();await p.locator('#search').waitFor();report.dense={total:41,firstPage:40,finalPage:1,search:name};
}
async function quiet(p,report){
 const check=async(sel,hasSource=false)=>{const root=p.locator(sel);await root.waitFor();assert.equal(await navUI(p,root).count(),0,'short/source display must have no outline UI');if(hasSource){const b=p.locator('#articleBody');assert.ok(await b.evaluate(e=>e.classList.contains('source-only')));}};
 const article=p.locator('#posts a[href="#post/point-dg"]');
 for(const [name,md,fb] of [['short','## A\n\n### B\n\n末尾。',false],['headingless',para(22),false],['budget','# A\n\n'+('界'.repeat(128*1024))+'\n\n## B\n\n尾标',true]]){
  await p.evaluate(md=>initial.find(x=>x.id==='point-dg').body=md,md);await article.click();await check('.reading-sheet',fb);
  if(fb)assert.equal(await p.locator('#articleBody').textContent(),md);await p.locator('.back[data-return]').first().click();await p.locator('#search').waitFor();
  (report.quiet||=[]).push(name);
 }
 // Same dialog mount, long -> short -> long -> rich-render fallback. No stale heading list or undo bookmark.
 await p.locator('[data-nav][href="#studio"]').click();await p.locator('#articleDraftList a').first().click();await p.locator('#articleSource').waitFor();
 for(const [name,md] of [['long',source],['short','# 单节\n\n正文。'],['long-again',source],['fallback','## 稿首\n\n'+('草'.repeat(128*1024))+'\n\n尾部已保留']]){
  await p.locator('#articleSource').fill(md);await p.locator('#articlePreview').click();const proof=p.locator('#articleProof[open]');await proof.waitFor();
  if(name.startsWith('long'))assert.equal(await navUI(p,proof).count(),1);else assert.equal(await navUI(p,proof).count(),0);
  if(name==='fallback')assert.equal(await proof.locator('[data-proof=body]').textContent(),md);
  await p.locator('#returnToDraft').click();await proof.waitFor({state:'hidden'});assert.equal(await p.locator('#articleSource').inputValue(),md);
 }
 report.stalePreviewCleared=true;
}

(async()=>{await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});let browser;try{browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
 const results=[];for(const width of [320,1280])results.push(await runWidth(browser,'http://127.0.0.1:'+server.address().port,width));
 const out={mode,browser:browser.version(),viewportHeight:740,sourceHash:hash(source),sourceUnits:source.length,files:Object.fromEntries(fs.readdirSync(base).filter(n=>/\.(css|js|html)$/.test(n)).map(n=>[n,hash(fs.readFileSync(path.join(base,n)))])),results};if(output)fs.writeFileSync(output,JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify(out,null,2));
 }finally{if(browser)await browser.close();server.close();}})().catch(e=>{console.error(e);process.exitCode=1});
