// #19: only generated fixtures, loopback and a fresh browser profile. No public
// catalogue fixture hook, renderer invocation or note indexing service is needed.
module.exports=({test,assert,isolated,go,note,seed,read})=>{
 const formula='\\sum_{k=0}^{2} a[k]', code='x[i++] !== "$&"', tag='<b data-fixture="星">字面示例</b>';
 const card=p=>p.locator('#posts .post'),snippet=p=>card(p).locator('p');
 const docs=side=>{
  const p={...note(side+'-19',side==='public'?'午后星图':'私人样例'),summary:'不包含关键词的摘要。',tags:['仅标签','边界末词']};
  p.body='起首段。'+'空白对照。'.repeat(80)+'前一句记录：'+(side==='public'?'公开轨迹':'只在本机的轨迹')+
   '，留作明日对照。\n\n公式：'+formula+'；代码：'+code+'；片段：'+tag+'。\n\nOrbit+MAP[2] 和尾声。';
  if(side==='public')delete p.local;
  return p;
 };
 for(const width of [320,1280])test('search context: scoped literal excerpts, replacement, return and clear at '+width+'px',async t=>{
  const {context,page}=await isolated(t); await page.setViewportSize({width,height:720});
  const pub=docs('public'),priv=docs('local'),privateRaw=JSON.stringify([priv]);
  await page.route('**/app.js',async route=>{
   const response=await route.fetch();await route.fulfill({response,body:(await response.text()).replace('const categories=',()=>
    'initial.unshift('+JSON.stringify(pub)+');\nconst categories=')});
  });
  const errors=[],external=[],requests=[],visited=[],origin=new URL(page.url()).origin;
  page.on('pageerror',e=>errors.push(e.message));
  await context.route(url=>url.origin!==origin,async route=>{external.push(route.request().url());await route.abort()});
  page.on('framenavigated',f=>{if(f===page.mainFrame())visited.push(f.url())});
  await seed(page,privateRaw);await go(page,'#articles');await page.getByRole('searchbox',{name:'搜索文章'}).waitFor();
  // Start after initial static assets. Search, render and history must not
  // transmit anything (including same-origin requests), even while typing.
  page.on('request',r=>requests.push([r.url(),r.postData()]));
  await page.evaluate(()=>{window.searchWrites=[];for(const name of ['setItem','removeItem','clear']){
   const original=Storage.prototype[name];Storage.prototype[name]=function(...args){window.searchWrites.push(name);return original.apply(this,args)};
  }});
  for(const [hash,doc,term,other,searchName] of [
   ['articles',pub,'公开轨迹','只在本机的轨迹','搜索文章'],['notebook',priv,'只在本机的轨迹','公开轨迹','搜索私人笔记']]){
   if(new URL(page.url()).hash!=='#'+hash)await go(page,'#'+hash);const box=page.getByRole('searchbox',{name:searchName});await box.waitFor();
   const category=page.getByRole('button',{name:'生活日常',exact:true});await category.click();
   await box.fill(other);assert.equal(await card(page).count(),0);
   await box.fill(term);assert.equal(await card(page).count(),1);assert.equal(await card(page).locator('mark').textContent(),term);
   assert.match(await snippet(page).innerText(),/前一句记录/);assert.match(await snippet(page).innerText(),/留作明日对照/);
   assert.ok(!(await snippet(page).innerText()).includes(doc.summary));
   for(const [q,actual] of [['oRBit+Map[2]','Orbit+MAP[2]'],[formula,formula],[code,code],[tag,tag]]){
    await box.fill(q);assert.deepEqual(await card(page).locator('mark').allTextContents(),[actual]);
    assert.equal(await snippet(page).locator('b,script,img,math,pre,a').count(),0,'source is literal, not DOM or rendered Markdown');
    assert.deepEqual(await snippet(page).evaluate(e=>[...e.children].map(c=>c.tagName)),['SPAN','MARK']);
    assert.ok(await box.evaluate(e=>e===document.activeElement));
   }
   for(const q of [doc.title,'不包含关键词','仅标签','边界末词 起首段。']){
    await box.fill(q);assert.equal(await card(page).count(),1);
    assert.equal(await snippet(page).textContent(),doc.summary,'metadata and joint-only hits keep the summary');
    assert.equal(await card(page).locator('mark').count(),0);
   }
   await box.fill(' oRbIt+Map[2] ');assert.equal(await card(page).count(),0,'meaningful literal spaces were not trimmed');
   await box.fill(term);await card(page).focus();await page.keyboard.press('Enter');
   await page.waitForURL('**/#post/'+doc.id);await page.waitForFunction(()=>document.activeElement?.matches('.article-title'));
   const back=page.locator('a[data-return]').first();assert.equal(await back.getAttribute('href'),'#'+hash);
   if(width===320)await back.click();else await page.goBack();
   await page.waitForFunction(id=>document.activeElement?.getAttribute('href')==='#post/'+id,doc.id);
   assert.equal(await box.inputValue(),term);assert.equal(await category.getAttribute('aria-pressed'),'true');
   assert.equal(await card(page).locator('mark').textContent(),term);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   assert.ok(await snippet(page).evaluate(p=>p.scrollWidth<=p.clientWidth&&getComputedStyle(p).overflowWrap==='anywhere'));
   assert.deepEqual(Object.keys(await page.evaluate(()=>history.state)),['zxVisit']);
   // Use the native Escape search clear, not just a synthetic value reset.
   await box.focus();await box.press('Escape');await page.waitForFunction(()=>document.getElementById('search').value==='');
   assert.equal(await card(page).locator('mark').count(),0);
   assert.equal(await card(page).filter({has:page.getByRole('heading',{name:doc.title})}).locator('p').textContent(),doc.summary);
   if(hash==='notebook')await box.fill(term); // leave a private filter active when switching scopes
  }
  for(const route of ['home','articles','archive']){
   await go(page,'#'+route);await page.locator(route==='archive'?'.page .post':'#posts .post').first().waitFor();
   assert.ok(!(await page.locator('#content').innerText()).includes('私人样例'));assert.ok(!(await page.locator('#content').innerText()).includes('只在本机的轨迹'));
   if(route!=='archive'){assert.equal(await page.locator('#search').inputValue(),'');await page.locator('#search').fill('只在本机的轨迹');assert.equal(await card(page).count(),0);await page.locator('#search').fill('')}
  }
  assert.deepEqual(external,[]);assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
  assert.ok(visited.every(v=>!new URL(v).search&&!decodeURIComponent(v).includes('轨迹')&&!decodeURIComponent(v).includes('私人样例')));
  assert.equal(await read(page),privateRaw);assert.deepEqual(await page.evaluate(()=>window.searchWrites),[]);
 });
 test('search context: Unicode offsets, exact lowercase semantics and bounded large-source/long-query DOM',async t=>{
  const {page}=await isolated(t);await page.setViewportSize({width:320,height:720});
  const body='İ'.repeat(24)+'正文：联邦学习。ΟΣ。ΟΣΑ。👩‍🔬 e\u0301。'+'字'.repeat(1024*1024)+'尾部轨迹。'+'A'.repeat(8192)+'👩‍🔬'+'\n'.repeat(40)+'换行观测'+'\n'.repeat(54)+'结尾';
  const n={...note('local-large19','合成长文'),body};await seed(page,JSON.stringify([n]));await go(page,'#notebook');
  const q=page.getByRole('searchbox',{name:'搜索私人笔记'});await q.waitFor();const mark=card(page).locator('mark');
  for(const [query,expected] of [['联邦','联邦'],['i\u0307','İ'],['\u0307','İ'],['ος','ΟΣ'],['οσ','ΟΣ'],['🔬','👩‍🔬'],['e\u0301','e\u0301'],['尾部轨迹','尾部轨迹'],['a'.repeat(4096),'A'.repeat(64)],['换行观测','换行观测']]){
   await q.fill(query);assert.equal(await mark.textContent(),expected);
   const text=await snippet(page).textContent();assert.ok(text.isWellFormed()&&text.length<=160);
   if(query==='οσ')assert.equal(await mark.evaluate(m=>m.nextSibling.textContent[0]),'Α','medial sigma matches the second word');
   if(query==='换行观测')assert.ok(await snippet(page).evaluate(e=>e.getBoundingClientRect().height<100),'blank line runs should not push the hit offscreen');
   if(query.length>4000){assert.ok(text.includes('仅显示关键词开头'));assert.ok(text.endsWith('…'));assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth))}
  }
  await q.fill('a'.repeat(4096)+'!');assert.equal(await card(page).count(),0,'clipping the display never clips the filter');
  const measurement=await page.evaluate(sourceUnits=>{
   const q=document.getElementById('search'),start=performance.now();
   for(let i=0;i<40;i++){q.value=i%2?'尾部轨迹':'联邦';q.dispatchEvent(new Event('input',{bubbles:true}))}
   const p=document.querySelector('#posts p');return {changes:40,sourceUnits,ms:+(performance.now()-start).toFixed(1),displayUnits:p.textContent.length,elements:p.childElementCount};
  },body.length);assert.equal(measurement.elements,2);assert.ok(measurement.displayUnits<=160);t.diagnostic(JSON.stringify(measurement));
 });
};
