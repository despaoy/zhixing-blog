'use strict';
const fs=require('node:fs/promises');
const {readRaw}=require('./draft-idb-probe.cjs');
module.exports=({test,assert,getBrowser,getOrigin,note,selectBackup})=>{
 const key='zx-drafts',a='source-a',b='source-b',same='同名的采样记录',secret='PRIVATE-R31',savedTitle='以前的采样记录';
 const collection=[a,b].map((id,i)=>({...note(id,same),local:false,body:'## 观测\n\n'+(i?'乙':'甲')+'：第一条采样记录。\n\n第二条采样记录。'}));
 const n=(id,source,title,quote,thought='')=>({...note(id,'笔记 '+id),body:thought,excerpt:{v:1,articleId:source,title,text:quote}});
 const fixtures=[n('local-one',a,savedTitle,secret+'<img src=https://test.invalid/f>','**想法甲**'),note('local-ordinary',same),n('local-two',b,same,secret+'乙'),n('local-three',a,same,secret+'甲二','第二次想法'),n('local-lost','no-longer-here',same,secret+'已下架'),n('local-fake','https://test.invalid/no',same,secret+'伪链接'),n('local-missing1','',same,secret+'缺来源甲'),n('local-missing2','',same,secret+'缺来源乙'),{...n('local-next',a,same,secret+'未来版本'),excerpt:{v:2,articleId:a,title:same,text:secret+'未来版本'}}];
 // A hashchange is dispatched asynchronously. Both lists have #search and
 // #count, so neither URL alone nor a generic h2 proves the requested list
 // owns the DOM yet. Wait for the destination's unique visible heading.
 const headings={'#notebook':'我的私人笔记','#articles':'全部文章','#home':'最近文章','#archive':'文章归档','#later':'稍后阅读','#studio':'文章草稿箱','#write':'写一篇笔记'};
 async function atPage(p,hash,heading=headings[hash]){
  await p.waitForURL(url=>url.hash===hash);
  await p.locator('#content').getByRole('heading',{name:heading,exact:true,level:2}).waitFor();
 }
 async function session(t,width,rows=fixtures,first='#notebook'){
  const origin=getOrigin(),raw=JSON.stringify(rows),ctx=await getBrowser().newContext({viewport:{width,height:800},storageState:{cookies:[],origins:[{origin,localStorage:[{name:key,value:raw},{name:'zx-wall-state',value:JSON.stringify({id:'manga',auto:false})}]}]}});
  t.after(()=>ctx.close());
  const requests=[],errors=[];ctx.on('request',r=>requests.push([r.method(),r.url(),r.postData()]));
  await ctx.route('**/*',async r=>{
   if(new URL(r.request().url()).origin!==origin)return r.abort();
   if(new URL(r.request().url()).pathname!=='/app.js')return r.continue();
   const response=await r.fetch();
   await r.fulfill({response,body:(await response.text()).replace('const categories=',()=> 'initial.unshift(...'+JSON.stringify(collection)+');\nconst categories=')});
  });
  await ctx.addInitScript(()=>{
   window.mutations=[];
   for(const [proto,name,log] of [[Storage.prototype,'setItem',()=>true],[Storage.prototype,'removeItem',()=>true],[Storage.prototype,'clear',()=>true],[IDBObjectStore.prototype,'put',()=>true],[IDBObjectStore.prototype,'delete',()=>true],[IDBObjectStore.prototype,'clear',()=>true],[IDBDatabase.prototype,'transaction',a=>a[1]==='readwrite']]){
    const original=proto[name];proto[name]=function(...args){if(log(args))mutations.push(name);return original.apply(this,args)};
   }
  });
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(origin+'/'+first);await atPage(p,first,first.startsWith('#post/')?same:headings[first]);
  await p.waitForFunction(()=>document.querySelector('#wallStatus')?.textContent==='当前壁纸：漫画手账');
  await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  t.after(()=>assert.deepEqual(errors,[]));return {ctx,p,requests,raw};
 }
 const picker=p=>p.getByRole('combobox',{name:'来源文章',exact:true}),row=p=>p.locator('#excerptReviewRows .excerpt-review-row');
 async function open(p){
  const summary=p.locator('#excerptReview summary');await summary.waitFor();await summary.focus();await summary.press('Enter');
  await picker(p).locator('option').first().waitFor({state:'attached'});await p.keyboard.press('Tab');assert.ok(await picker(p).evaluate(e=>e===document.activeElement));
 }
 async function choose(p,label){
  const op=picker(p).locator('option').filter({hasText:label});assert.equal(await op.count(),1,label);
  await picker(p).selectOption(await op.getAttribute('value'));
 }
 const snap=p=>p.evaluate(()=>({w:mutations.length,h:history.length,url:location.href,s:history.state,l:{...localStorage}}));
 for(const width of [320,1280])test('excerpt review: exact same-title sources, old titles, mixed notes, literal thought and keyboard Back '+width,async t=>{
  const {p,requests,raw}=await session(t,width),old=await snap(p),requestCount=requests.length;
  assert.equal(await p.locator('#posts .post').count(),fixtures.length);
  await p.locator('#search').fill('does-not-match');assert.equal(await p.locator('#posts .post').count(),0);
  await open(p);await picker(p).press('Home');await picker(p).press('ArrowDown');
  assert.match(await picker(p).locator('option:checked').textContent(),new RegExp(same+'.*'+a));
  assert.deepEqual(await row(p).locator('blockquote').allTextContents(),[fixtures[0].excerpt.text,fixtures[3].excerpt.text]);
  assert.deepEqual(await row(p).locator('.excerpt-thought').allTextContents(),['**想法甲**','第二次想法']);
  assert.ok((await row(p).first().textContent()).includes(savedTitle));assert.equal(await row(p).locator('blockquote *, .excerpt-thought *').count(),0);
  assert.deepEqual(await snap(p),old);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
  const hrefs=await p.locator('#excerptReview a').evaluateAll(as=>as.map(a=>a.getAttribute('href')));assert.deepEqual(hrefs,['#post/'+a]);
  await p.keyboard.press('Tab');assert.equal(await p.evaluate(()=>document.activeElement.id),'excerptOriginal');
  await p.keyboard.press('Enter');await p.getByRole('heading',{name:same,exact:true}).waitFor();
  assert.equal(new URL(p.url()).hash,'#post/'+a);assert.equal(await p.locator('#excerptReview,#excerptGroupStatus,.excerpt-review-row').count(),0);
  assert.doesNotMatch(await p.locator('main').innerText(),/PRIVATE-R31|共 2 条摘录|想法甲/);
  await p.locator('[data-return]').first().press('Enter');await picker(p).waitFor();
  assert.equal(await row(p).count(),2);assert.equal(await p.evaluate(()=>document.activeElement.id),'excerptOriginal');
  assert.equal(await p.locator('#search').inputValue(),'does-not-match');
  await choose(p,b);assert.deepEqual(await row(p).locator('blockquote').allTextContents(),[fixtures[2].excerpt.text]);assert.equal(await row(p).locator('.excerpt-thought').innerText(),'尚未填写想法。');
  assert.equal(await p.locator('#excerptOriginal').getAttribute('href'),'#post/'+b);
  const changes=await snap(p);assert.equal(changes.w,old.w);assert.deepEqual(changes.l,old.l);assert.deepEqual(changes.s,old.s);
  await p.locator('[data-nav="articles"]').click();await atPage(p,'#articles');
  const search=p.getByRole('searchbox',{name:'搜索文章',exact:true});
  assert.equal(await search.inputValue(),'','private filter must not carry into public search');
  assert.equal(await p.locator('#count').textContent(),(collection.length+6)+' 篇文章');
  await search.fill(secret);assert.equal(await search.inputValue(),secret);
  assert.equal(await p.locator('#count').textContent(),'0 篇文章');
  assert.equal(await p.locator('#posts a.post').count(),0);
  assert.equal(await p.locator('#excerptReview,.excerpt-review-row').count(),0);
  assert.doesNotMatch(await p.locator('#content').innerHTML(),/PRIVATE-R31|想法甲|local-one|共 2 条摘录/);
  for(const route of ['home','archive','later','studio']){
   await p.locator('[data-nav='+route+']').click();await atPage(p,'#'+route);
   assert.equal(await p.locator('#excerptReview,.excerpt-review-row').count(),0);
   assert.doesNotMatch(await p.locator('#content').innerHTML(),/PRIVATE-R31|想法甲|local-one|共 2 条摘录/);
  }
  assert.doesNotMatch(await p.evaluate(()=>JSON.stringify(navigation.entries().map(e=>[e.url,e.getState()]))),/local-one|PRIVATE-R31|旧标题|想法甲|does-not-match/);
  assert.equal(await readRaw(p,key),raw);assert.equal(requests.length,requestCount);
  t.diagnostic(JSON.stringify({width,notebookCount:fixtures.length,sourceCounts:[2,1],ordinary:1,requests:0,mutations:0,overflow:0,backFocus:'excerptOriginal'}));
 });
 test('excerpt review: unavailable, forged, incomplete, future versions retain literal quotes without a target',async t=>{
  const {p,raw}=await session(t,320);await open(p);
  const orphan=picker(p).locator('option').filter({hasText:'来源不完整'});
  assert.equal(await orphan.count(),3);const vals=await orphan.evaluateAll(els=>els.map(e=>e.value));
  for(const [i,l] of ['no-longer-here','https://test.invalid/no',...vals].entries()){
   if(i<2)await choose(p,l);else await picker(p).selectOption(l);
   assert.equal(await row(p).count(),1);assert.equal(await row(p).locator('blockquote').textContent(),fixtures[i+4].excerpt.text);
   assert.equal(await p.locator('#excerptReview a').count(),0);assert.match(await p.locator('#excerptSourceInfo').innerText(),/来源无法核对/);
  }
  assert.equal(await readRaw(p,key),raw);
 });
 test('excerpt review: two real selection saves, JSON export, fresh-profile import and reload',async t=>{
  const {p}=await session(t,320,[fixtures[1]],'#post/'+a);
  for(const [i,thought] of ['初读的想法','重读的想法'].entries()){
   const para=p.locator('#articleBody p').nth(i);
   const text=await para.evaluate(e=>{const r=new Range();r.selectNodeContents(e);const s=getSelection();s.removeAllRanges();s.addRange(r);return s.toString()});
   await p.keyboard.press('Alt+Shift+N');await p.locator('.note-excerpt').waitFor();
   assert.equal(await p.locator('.note-excerpt blockquote').textContent(),text);
   await p.locator('#body').fill(thought);await p.locator('#editor button[type=submit]').click();
   await p.locator('.reader-excerpt').waitFor();
  }
  await p.locator('.actions a[href="#write"]').click();await p.locator('#export').waitFor();
  const dl=p.waitForEvent('download');await p.locator('#export').click();
  const json=await fs.readFile(await (await dl).path()),original=JSON.parse(json.toString());
  assert.equal(original.filter(n=>n.excerpt?.articleId===a).length,2);
  const dest=await session(t,320,[],'#write'),q=dest.p;
  const prompt=await selectBackup(q,json,true);assert.match(prompt,/新增 3/);
  await q.locator('[data-nav=notebook]').click();await atPage(q,'#notebook');await open(q);await choose(q,a);
  assert.deepEqual(await row(q).locator('.excerpt-thought').allTextContents(),['重读的想法','初读的想法']);
  await q.reload();await atPage(q,'#notebook');await open(q);await choose(q,a);assert.equal(await row(q).count(),2);
  assert.deepEqual(await row(q).locator('blockquote').allTextContents(),original.filter(r=>r.excerpt).map(r=>r.excerpt.text));
  assert.deepEqual(JSON.parse(await readRaw(q,key)),original);
 });
 test('excerpt review: large group pages and long texts are available in full on deliberate expansion',async t=>{
  const group=Array.from({length:14},(_,i)=>n('local-l'+i,a,same,secret+i,'想法'+i));
  group[13].excerpt.text='汉'.repeat(65536)+'摘录末尾';group[13].body='思'.repeat(32768)+'想法末尾';
  const {p,ctx,raw}=await session(t,320,group),old=await snap(p);await open(p);assert.equal(await row(p).count(),0);
  await choose(p,a);assert.equal(await row(p).count(),12);const page=p.getByRole('combobox',{name:'摘录分页'});
  await page.focus();await page.press('End');assert.equal(await row(p).count(),2);assert.equal(await row(p).last().locator('blockquote').count(),0);
  const toggle=row(p).last().locator('summary');await toggle.press('Enter');await row(p).last().locator('blockquote').waitFor();
  assert.equal(await row(p).last().locator('blockquote').textContent(),group[13].excerpt.text);
  assert.equal(await row(p).last().locator('.excerpt-thought').textContent(),group[13].body);
  assert.deepEqual(await snap(p),old);assert.equal(await readRaw(p,key),raw);
  const other=await ctx.newPage();await other.goto(getOrigin()+'/#write');
  await other.locator('#title').fill('外页普通笔记');await other.locator('#body').fill('无关更新');
  await other.locator('#editor button[type=submit]').click();
  await other.waitForURL(url=>url.hash.startsWith('#post/'));
  await other.locator('.article-title').filter({hasText:'外页普通笔记'}).waitFor();
  await p.locator('#posts .post').filter({hasText:'外页普通笔记'}).waitFor();
  assert.ok(await toggle.evaluate(e=>e===document.activeElement&&e.parentElement.open));
  assert.equal(await row(p).last().locator('.excerpt-thought').textContent(),group[13].body);
  // A deleted focused row must not transfer its open state to another note.
  await other.locator('.actions a[href="#write"]').click();other.once('dialog',d=>d.accept());
  await other.locator('[data-delete="local-l13"]').click();
  await p.waitForFunction(()=>document.querySelectorAll('#excerptReviewRows .excerpt-review-row').length===1);
  assert.equal(await row(p).first().locator('blockquote').textContent(),group[12].excerpt.text);
  assert.equal(await p.evaluate(()=>document.activeElement.id),'excerptSource');
 });
 test('excerpt review: live authority changes group membership without broadening to a namesake',async t=>{
  const {p,ctx}=await session(t,320);
  const other=await ctx.newPage();await other.goto(getOrigin()+'/#write');await other.locator('#draftManager').waitFor();
  await open(p);await choose(p,a);await picker(p).focus();
  for(const id of ['local-one','local-three']){
   other.once('dialog',d=>d.accept());await other.locator('[data-delete="'+id+'"]').click();
   await other.locator('[data-delete="'+id+'"]').waitFor({state:'detached'});
   await p.waitForFunction(n=>document.querySelectorAll('#excerptReviewRows .excerpt-review-row').length===n,id==='local-one'?1:0);
  }
  assert.equal(await p.locator('#excerptOriginal').count(),0);assert.match(await p.locator('#excerptGroupStatus').innerText(),/已无/);
  assert.equal(await picker(p).inputValue(),'missing');assert.equal(await p.evaluate(()=>document.activeElement.id),'excerptSource');
  await choose(p,b);assert.equal(await row(p).count(),1);
 });
};
