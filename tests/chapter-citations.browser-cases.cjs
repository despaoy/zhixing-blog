'use strict';
// All browser profiles, published fixture records, and clipboard read/write
// substitutes are isolated. Never request a system clipboard permission.
const {pathToFileURL}=require('node:url'),path=require('node:path');
const {readRaw,writeRaw}=require('./draft-idb-probe.cjs');
module.exports=({test,assert,getBrowser,getOrigin,note})=>{
 const long='本段仅作网页排版测试。'.repeat(210), A='相同章节甲的记录。', B='相同章节乙的记录。';
 const sections=[['概览',long],['同名',A+long],['同名',B+long],['对照 $x_i$ 与 `k`',long],['结尾',long]];
 const id='研究/示例',route='#post/'+encodeURIComponent(id);
 const makeBody=entries=>entries.map(([title,body])=>'## '+title+'\n\n'+body).join('\n\n');
 async function session(t,width=320,{entries=sections,clip='success',builtin=false}={}){
  const context=await getBrowser().newContext({viewport:{width,height:720}});t.after(()=>context.close());
  const origin=getOrigin();let content=makeBody(entries);
  if(!builtin)await context.route(origin+'/app.js',async r=>{
   const res=await r.fetch(),src=await res.text();
   const pub={...note(id,'章节引用的合成科研文章'),body:content};delete pub.local;
   await r.fulfill({response:res,body:src.replace('const categories=',()=>`initial.unshift(${JSON.stringify(pub)});\nconst categories=`)});
  });
  await context.addInitScript(mode=>{
   window.citeWrites=[];window.citeMode=mode;
   Object.defineProperty(navigator,'clipboard',{value:mode==='absent'?undefined:{writeText(text){
    citeWrites.push(text);
    if(citeMode==='deny')return Promise.reject(new Error('拒绝'));
    if(citeMode==='throw')throw Error('拒绝');
    if(citeMode==='unconfirmed')return undefined;
    if(citeMode==='pending')return new Promise(resolve=>{window.finishCitation=resolve});
    return Promise.resolve();
   }}});
  },clip);
  const page=await context.newPage(),external=[];context.on('request',r=>{const u=new URL(r.url());if(u.protocol.startsWith('http')&&u.origin!==origin)external.push(u.origin);});
  await context.route(u=>u.protocol.startsWith('http')&&u.origin!==origin,r=>r.abort());t.after(()=>assert.deepEqual(external,[]));
  return {origin,context,p:page,replace:xs=>{content=makeBody(xs)}};
 }
 const field=p=>p.locator('.chapter-share input'),status=p=>p.locator('.chapter-share [role=status]');
 const position=p=>p.evaluate(()=>scrollY);
 async function copy(p,i,ok=true){
  const details=p.locator('.chapter-nav details');
  if(!await details.evaluate(e=>e.open))await details.locator('summary').press('Enter');
  await details.locator('.chapter-copy').nth(i).press('Enter');
  if(ok)await status(p).filter({hasText:/已复制/}).waitFor();
  return field(p).inputValue();
 }
 async function landed(p,i){
  const h=p.locator('#articleBody :is(h1,h2,h3,h4,h5,h6)').nth(i);
  await p.waitForFunction(i=>document.activeElement===document.querySelectorAll('#articleBody :is(h1,h2,h3,h4,h5,h6)')[i],i,{timeout:4000});
  const m=await h.evaluate(el=>{
   const r=el.getBoundingClientRect(),bar=document.querySelector('.chapter-nav').getBoundingClientRect(),probe=document.elementFromPoint(r.left+5,r.top+4);
   return {top:r.top,bottom:r.bottom,bar:bar.bottom,viewport:innerHeight,visible:el===probe||el.contains(probe),over:document.documentElement.scrollWidth-innerWidth};
  });
  assert.ok(m.visible&&m.top>=m.bar-1&&m.bottom<=m.viewport&&m.over<=1,JSON.stringify(m));
  return {gap:Math.round((m.top-m.bar)*10)/10,y:await position(p)};
 }
 for(const width of [320,1280])test('chapter citations: actual public UI, cold entry, refresh and per-visit progress at '+width,async t=>{
  const {origin,context,p}=await session(t,width);await p.goto(origin+'/?unused=private-query#articles');
  await p.locator('#search').fill('章节引用的合成科研文章');await p.locator('#posts .post').click();await p.locator('#articleBody').waitFor();
  const state=await p.evaluate(()=>[location.href,history.state,history.length]),links=[];
  for(let i=1;i<=3;i++)links.push(await copy(p,i));
  assert.equal(new Set(links).size,3);
  for(const link of links){const u=new URL(link);assert.equal(u.origin,origin);assert.equal(u.pathname,'/');assert.equal(u.search,'');assert.equal(u.hash.split('/').length,3);assert.equal(u.hash.split('/')[1],encodeURIComponent(id));assert.match(u.hash.split('/')[2],/^s1-[0-9a-f]{16}$/);}
  assert.deepEqual(await p.evaluate(()=>citeWrites),links);
  assert.deepEqual(await p.evaluate(()=>[location.href,history.state,history.length]),state);
  assert.equal(await field(p).inputValue(),links[2]);assert.match(await p.locator('.chapter-copy').nth(3).getAttribute('aria-label'),/对照 \$x_i\$ 与 k/);
  // Reader receives the copied URL, not a visit state from the sender tab.
  const reader=await context.newPage();await reader.goto(links[1]);const entry=await landed(reader,2);
  assert.match(await reader.locator('#articleBody h2').nth(2).evaluate(h=>h.nextElementSibling.textContent),new RegExp(B));
  await reader.evaluate(()=>scrollBy(0,238));const readY=await position(reader);
  await reader.reload();const reload=await landed(reader,2);assert.ok(Math.abs(entry.y-reload.y)<=2);
  await reader.evaluate(()=>scrollBy(0,340));const yA=await position(reader);
  await reader.goto(links[2]);await landed(reader,3);await reader.evaluate(()=>scrollBy(0,190));const yB=await position(reader);
  await reader.goBack();await reader.locator('#articleBody').waitFor();assert.ok(Math.abs(await position(reader)-yA)<=2);
  await reader.goForward();await reader.locator('#articleBody').waitFor();assert.ok(Math.abs(await position(reader)-yB)<=2);
  t.diagnostic(JSON.stringify({width,entry,reload,readY,yA,yB}));
 });
 test('chapter citations: published point-dg card to second chapter without a catalogue fixture',async t=>{
  const {origin,p}=await session(t,320,{builtin:true});await p.goto(origin+'/#articles');await p.locator('.post[href="#post/point-dg"]').click();
  const link=await copy(p,1);assert.match(link,/#post\/point-dg\/s1-/);await p.goto(link);
  await landed(p,1);assert.equal(await p.locator('#articleBody h2').nth(1).innerText(),'如何评估未见域');
 });
 test('chapter citations: same-name insert, reorder, edit, delete and identical-pair ambiguity',async t=>{
  const {origin,p,replace}=await session(t);await p.goto(origin+'/'+route);
  const link=await copy(p,2),twins=[['同名',B+long],['同名',B+long],['末尾',long]];
  for(const [edited,i] of [
   [[['同名','新增，不应顶替'],sections[2],sections[0],sections[1],sections[3]],1],
   [[sections[0],sections[2],sections[1],sections[3]],1],
   [[sections[0],sections[1],sections[3]],-1],[[sections[0],sections[1],['同名','正文已替换']],-1],[twins,-1]
  ]){
   replace(edited);await p.goto(link);await p.reload();
   if(i>=0){await landed(p,i);assert.match(await p.locator('#articleBody h2').nth(i).evaluate(e=>e.nextElementSibling.textContent),new RegExp(B));}
   else {await p.getByRole('status').filter({hasText:/引用的章节已不存在/}).waitFor();assert.equal(await p.locator('.article-title').innerText(),'章节引用的合成科研文章');assert.equal(await p.evaluate(()=>document.activeElement.className),'article-title');}
  }
  const twinsLinks=[await copy(p,0),await copy(p,1)];assert.notEqual(...twinsLinks);
  for(let i=0;i<2;i++){await p.goto(twinsLinks[i]);await landed(p,i);}
  replace([twins[0],twins[2]]);await p.reload();await p.getByRole('status').filter({hasText:/引用的章节已不存在/}).waitFor();
 });
 test('chapter citations: denied, unavailable or unconfirmed copies give an operative manual selection',async t=>{
  for(const clip of ['absent','deny','throw','unconfirmed']){
   const {origin,p}=await session(t,320,{clip});await p.goto(origin+'/'+route);
   const url=await copy(p,2,false);await status(p).filter({hasText:/未能自动复制/}).waitFor();
   assert.ok(!(await status(p).innerText()).includes('已复制'));assert.equal(await field(p).evaluate(e=>e===document.activeElement&&e.readOnly&&e.selectionStart===0&&e.selectionEnd===e.value.length),true);
   assert.match(url,/#post\/.+\/s1-/);await p.keyboard.press('Escape');assert.equal(await p.locator('.chapter-nav details').evaluate(e=>e.open),false);
  }
 });
 test('chapter citations: overlapping native attempts cannot confirm the wrong manual field',async t=>{
  const {origin,p}=await session(t,320,{clip:'pending'});await p.goto(origin+'/'+route);
  const first=await copy(p,0,false);assert.ok(!(await status(p).innerText()).includes('已复制'));
  const next=await copy(p,2,false);assert.notEqual(first,next);
  await status(p).filter({hasText:'上次复制尚未完成'}).waitFor();
  await p.evaluate(async()=>{finishCitation();await Promise.resolve();window.citeMode='success';});
  assert.ok(!(await status(p).innerText()).includes('已复制'));assert.equal(await field(p).inputValue(),next);
  assert.deepEqual(await p.evaluate(()=>citeWrites),[first]);await copy(p,2);assert.deepEqual(await p.evaluate(()=>citeWrites),[first,next]);
 });
 test('chapter citations: section URLs never resolve private notebook records or expose draft-only text',async t=>{
  const {p,origin}=await session(t,320);await p.goto(origin+'/#articles');const secret='仅本机-不应被带出', record={...note('private-only','私人标题'),body:makeBody([['私人标题'+secret,long],['第二节',long]])};
  const raw=JSON.stringify([record]);await writeRaw(p,'zx-drafts',raw);await p.goto(origin+'/#post/private-only');await p.locator('.chapter-nav').waitFor();
  assert.equal(await p.locator('.chapter-copy,.chapter-share').count(),0);
  await p.goto(origin+'/#post/private-only/s1-madeup');await p.getByRole('heading',{name:'文章不存在'}).waitFor();
  assert.ok(!(await p.locator('#content').innerText()).includes(secret));assert.equal(await readRaw(p,'zx-drafts'),raw);
  await p.goto(origin+'/#compose');await p.locator('#articleSource').fill(record.body);await p.locator('#articlePreview').click();await p.locator('.chapter-nav').waitFor();
  assert.equal(await p.locator('.chapter-copy,.chapter-share').count(),0);await p.locator('#returnToDraft').click();assert.equal(await p.locator('#articleSource').inputValue(),record.body);
  assert.deepEqual(await p.evaluate(()=>citeWrites),[]);assert.equal(await readRaw(p,'zx-article-drafts-v1'),null);
 });
 test('chapter citations: malformed or missing section stays on the public article, even in source fallback',async t=>{
  const {origin,p,replace}=await session(t);const base=origin+'/'+route;
  for(const tail of ['/%E0%A4%A','/','/one/extra']){
   await p.goto(base+tail);await p.getByRole('status').filter({hasText:/引用的章节已不存在/}).waitFor();assert.equal(await p.locator('.article-title').innerText(),'章节引用的合成科研文章');
  }
  replace([['超长稿','字'.repeat(131073)]]);await p.reload();await p.locator('#articleBody.source-only').waitFor();
  await p.getByRole('status').filter({hasText:/引用的章节已不存在/}).waitFor();assert.equal(await p.locator('.chapter-copy').count(),0);
 });
 test('chapter citations: MathML and literal-TeX readers resolve the same real Markdown heading/source',async t=>{
  const data=[['开头',long],['比较 $x_i$ 与 `k`','正文 $y = x^2$。\n\n$$\n\\sum_i x_i\n$$\n\n```md\n## 代码不是标题\n```\n\n'+long],['结束',long]];
  const normal=await session(t,1280,{entries:data}),plain=await session(t,320,{entries:data});
  await plain.context.addInitScript(()=>{const supports=CSS.supports.bind(CSS);CSS.supports=(...a)=>a[0]==='math-style'?false:supports(...a);});
  await normal.p.goto(normal.origin+'/'+route);const url=await copy(normal.p,1);
  assert.equal(await normal.p.locator('#articleBody math').count(),3);assert.equal(await normal.p.locator('#articleBody h2').count(),3);
  await plain.p.goto(url);assert.equal(await plain.p.locator('#articleBody math').count(),0);assert.equal(await plain.p.locator('#articleBody .math-source').count(),3);
  await landed(plain.p,1);assert.equal(await copy(plain.p,1),url);
 });
 test('chapter citations: nested distribution retains public path only, without current query or credentials',async t=>{
  const {origin,p,context}=await session(t,320,{builtin:true}),folder='/subsite/dist';
  await context.route(u=>u.pathname.startsWith(folder+'/'),async r=>{
   const src=new URL(r.request().url());src.pathname=src.pathname.slice(folder.length);src.search='';src.username=src.password='';
   await r.fulfill({response:await r.fetch({url:src.href})});
  });
  const src=new URL(origin+folder+'/index.html?search=synthetic-private-query#post/point-dg');src.username='fixture';src.password='not-a-credential';
  await p.goto(src.href);const url=await copy(p,1);assert.ok(url.startsWith(origin+folder+'/index.html#post/point-dg/s1-'));assert.ok(!/fixture|credential|query|search/.test(url));
  await p.goto(url);await landed(p,1);
 });
 test('chapter citations: file preview offers only a portable fragment, never its local path',async t=>{
  const {p}=await session(t,320,{builtin:true});
  await p.goto(pathToFileURL(path.resolve(__dirname,'../dist/index.html')).href+'?search=local#post/point-dg');
  const value=await copy(p,0);assert.match(value,/^#post\/point-dg\/s1-[0-9a-f]{16}$/);assert.deepEqual(await p.evaluate(()=>citeWrites),[value]);assert.match(await status(p).innerText(),/请接在公开站点地址后/);
 });
};
