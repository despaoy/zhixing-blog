// #19: only generated fixtures, loopback and a fresh browser profile. No public
// catalogue fixture hook, renderer invocation or note indexing service is needed.
module.exports=({test,assert,getBrowser,getOrigin,go,note,read})=>{
 const formula='\\sum_{k=0}^{2} a[k]', code='x[i++] !== "$&"', tag='<b data-fixture="星">字面示例</b>';
 const card=p=>p.locator('#posts .post'),snippet=p=>card(p).locator('p');
 const docs=side=>{
  const p={...note(side+'-19',side==='public'?'午后星图':'私人样例'),summary:'不包含关键词的摘要。',tags:['仅标签','边界末词']};
  p.body='起首段。'+'空白对照。'.repeat(80)+'前一句记录：'+(side==='public'?'公开轨迹':'只在本机的轨迹')+
   '，留作明日对照。\n\n公式：'+formula+'；代码：'+code+'；片段：'+tag+'。\n\nOrbit+MAP[2] 和尾声。';
  if(side==='public')delete p.local;
  return p;
 };
 // Capture from before the first page exists, not from an assumed network-idle
 // interval. Fixtures live in the new profile before the single cold navigation.
 async function session(t,width,privateRaw,{pub,wall='manga'}={}){
  const origin=getOrigin(),wallPath='/wallpapers/'+wall+'.webp',wallURL=origin+wallPath;
  const context=await getBrowser().newContext({viewport:{width,height:720},storageState:{cookies:[],origins:[{origin,localStorage:[
   {name:'zx-drafts',value:privateRaw},{name:'zx-wall-state',value:JSON.stringify({id:wall,auto:false})}
  ]}]}});
  t.after(()=>context.close());
  const journal=[],external=[],errors=[],visited=[];let searchStart=null;
  const cursor=()=>journal.length;
  context.on('request',r=>{
   journal.push(r); // One entry per actual request start; completion never creates another entry.
   if(new URL(r.url()).origin!==origin)external.push(r.url());
  });
  await context.route(url=>url.origin!==origin,route=>route.abort());
  if(pub)await context.route(origin+'/app.js',async route=>{
   const response=await route.fetch();await route.fulfill({response,body:(await response.text()).replace('const categories=',()=>
    'initial.unshift('+JSON.stringify(pub)+');\nconst categories=')});
  });
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  page.on('framenavigated',f=>{if(f===page.mainFrame())visited.push(f.url())});
  async function ready(){
   await page.waitForLoadState('load');
   await page.waitForFunction(({wallURL,wallPath,wall})=>
    document.querySelector('#wallStatus')?.textContent==='当前壁纸：'+(wall==='manga'?'漫画手账':'樱花物语') &&
    document.documentElement.style.getPropertyValue('--wall')==='url("'+wallPath.slice(1)+'")' &&
    getComputedStyle(document.body).backgroundImage.includes('url("'+wallURL+'")') &&
    performance.getEntriesByName(wallURL,'resource').some(e=>e.responseEnd>0 && e.decodedBodySize>0),
    {wallURL,wallPath,wall});
   // Give the applied CSS a paint, then join the actual observed HTTP bodies
   // (including any separate CSS/background request), not an arbitrary delay.
   await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
   const scripts=['vendor/markdown-it.min','vendor/katex.min','vendor/prism-notes.min','article-bibliography','note-render','article-print','reading-chapters',
    'draft-store','article-backup','article-markdown-import','article-reference-check','article-compare','article-versions','article-studio','excerpt-export','note-links','app','wall'];
   const assets=new Map([['/','document'],['/manga.css','stylesheet'],['/note-render.css','stylesheet'],['/article-print.css','stylesheet'],
    ...scripts.map(s=>['/'+s+'.js','script']),['/wallpapers/manga.webp','image'],[wallPath,'image']]);
   for(const r of journal){
    const u=new URL(r.url());
    assert.equal(u.origin,origin);assert.equal(u.search,'');assert.equal(r.postData(),null);assert.equal(r.method(),'GET');
    assert.equal(assets.get(u.pathname),r.resourceType(),'unexpected startup request: '+r.url());
    const res=await r.response();assert.ok(res?.ok(),'startup response: '+r.url());assert.equal(await res.finished(),null);
   }
   assert.ok(journal.some(r=>r.url()===wallURL && r.resourceType()==='image'),'real initial wallpaper was requested');
   searchStart=cursor(); // Do not clear any earlier evidence.
  }
  function assertQuiet(from=searchStart){
   assert.notEqual(from,null,'supply a pre-input cursor or await startup');
   assert.deepEqual(external,[]);assert.deepEqual(journal.slice(from).map(r=>[r.url(),r.postData()]),[]);assert.deepEqual(errors,[]);
  }
  return {context,page,origin,wallURL,ready,assertQuiet,cursor,visited};
 }
 for(const width of [320,1280])test('search context: scoped literal excerpts, replacement, return and clear at '+width+'px',async t=>{
  const pub=docs('public'),priv=docs('local'),privateRaw=JSON.stringify([priv]);
  const {page,origin,ready,assertQuiet,visited}=await session(t,width,privateRaw,{pub});
  await page.goto(origin+'/#articles');await page.getByRole('searchbox',{name:'搜索文章'}).waitFor();await ready();
  await page.evaluate(()=>{window.searchWrites=[];for(const name of ['setItem','removeItem','clear']){
   const original=Storage.prototype[name];Storage.prototype[name]=function(...args){window.searchWrites.push(name);return original.apply(this,args)};
  }
  for(const name of ['put','add','delete','clear']){
   const original=IDBObjectStore.prototype[name];IDBObjectStore.prototype[name]=function(...args){
    if(['zx-drafts-tx-v1','zx-article-drafts-v1-tx-v1'].includes(this.transaction.db.name))window.searchWrites.push('idb:'+name);
    return original.apply(this,args);
   };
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
  assert.ok(visited.every(v=>!new URL(v).search&&!decodeURIComponent(v).includes('轨迹')&&!decodeURIComponent(v).includes('私人样例')));
  assert.equal(await read(page),privateRaw);assert.deepEqual(await page.evaluate(()=>window.searchWrites),[]);assertQuiet();
 });
 test('search context: Unicode offsets, exact lowercase semantics and bounded large-source/long-query DOM',async t=>{
  const body='İ'.repeat(24)+'正文：联邦学习。ΟΣ。ΟΣΑ。👩‍🔬 e\u0301。'+'字'.repeat(1024*1024)+'尾部轨迹。'+'A'.repeat(8192)+'👩‍🔬'+'\n'.repeat(40)+'换行观测'+'\n'.repeat(54)+'结尾';
  const n={...note('local-large19','合成长文'),body};const {page,origin,ready,assertQuiet}=await session(t,320,JSON.stringify([n]));
  await page.goto(origin+'/#notebook');await ready();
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
  },body.length);assert.equal(measurement.elements,2);assert.ok(measurement.displayUnits<=160);t.diagnostic(JSON.stringify(measurement));assertQuiet();
 });

 // Bound the controls by browser/test events; no fixed sleep, idle window or
 // input-dependent exception. Delay only real loopback traffic; serve original bytes.
 async function hold(context,url){
  const gate=Promise.withResolvers();
  await context.route(url,async route=>{await gate.promise;await route.continue()});
  return gate.resolve;
 }
 test('search traffic guard: private search works without new requests while default wallpaper is still pending',async t=>{
  const priv=docs('local'),{context,page,origin,wallURL,ready,assertQuiet,cursor}=await session(t,320,JSON.stringify([priv]));
  const release=await hold(context,wallURL);
  try {
   await Promise.all([page.waitForRequest(wallURL),page.goto(origin+'/#notebook',{waitUntil:'domcontentloaded'})]);
   const box=page.getByRole('searchbox',{name:'搜索私人笔记'});await box.waitFor();
   assert.equal(await page.locator('#wallStatus').textContent(),'');
   assert.equal(await page.evaluate(()=>document.documentElement.style.getPropertyValue('--wall')),'');
   const before=cursor(); // The existing request stays held throughout both real inputs.
   await box.fill('无此合成词');assert.equal(await card(page).count(),0);
   await box.fill('只在本机的轨迹');assert.equal(await card(page).count(),1);
   assert.equal(await card(page).locator('mark').textContent(),'只在本机的轨迹');assertQuiet(before);
  } finally {release()}
  await ready();await page.locator('#search').fill('无此合成词');assert.equal(await card(page).count(),0);assertQuiet();
 });
 test('search traffic guard: real saved wallpaper request can START after visible searchbox without any input',async t=>{
  const {context,page,origin,wallURL,ready,assertQuiet}=await session(t,1280,'[]',{wall:'sakura'});
  const release=await hold(context,origin+'/wall.js'),late=[];let boxVisible=false;
  context.on('request',r=>{if(boxVisible)late.push([r.url(),r.method(),r.postData()])});
  try {
   await page.goto(origin+'/#articles',{waitUntil:'commit'});const box=page.getByRole('searchbox',{name:'搜索文章'});
   await box.waitFor();assert.equal(await box.inputValue(),'');boxVisible=true;
  } finally {release()}
  await ready();
  assert.ok(late.some(([url,method,body])=>url===wallURL && method==='GET' && body===null),'old observer would count the real restore');
  assertQuiet(); // Still no search input.
 });
 for(const pending of [false,true])test('search traffic guard: input-triggered same-path GET must fail strict guard with wallpaper '+(pending?'pending':'settled'),async t=>{
  const priv=docs('local'),{context,page,origin,wallURL,ready,assertQuiet,cursor}=await session(t,320,JSON.stringify([priv]));
  const release=pending?await hold(context,wallURL):null;let original,extra;
  try {
   if(pending)[original]=await Promise.all([page.waitForRequest(wallURL),page.goto(origin+'/#notebook',{waitUntil:'domcontentloaded'})]);
   else {await page.goto(origin+'/#notebook');await ready()}
   const box=page.getByRole('searchbox',{name:'搜索私人笔记'});await box.waitFor();
   const before=cursor();assertQuiet(before);
   await box.evaluate((el,url)=>el.addEventListener('input',()=>void fetch(url,{cache:'no-store'}),{once:true}),wallURL);
   [extra]=await Promise.all([page.waitForRequest(wallURL),box.fill('只在本机的轨迹')]);
   assert.equal(extra.method(),'GET');assert.equal(extra.postData(),null);assert.equal(await card(page).count(),1);
   if(pending){assert.notEqual(extra,original);assert.equal(await page.locator('#wallStatus').textContent(),'')}
   assert.throws(()=>assertQuiet(pending?before:undefined),e=>{
    assert.deepEqual(e.actual,[[wallURL,null]]);assert.deepEqual(e.expected,[]);return true;
   });
  } finally {release?.()}
  const res=await extra.response();assert.ok(res.ok());assert.equal(await res.finished(),null);
 });
};
