// #20: real route/controls + synthetic local records only. Capture request
// starts before first navigation, including failures, instead of sampling fetch.
const path=require('node:path');
const {pathToFileURL}=require('node:url');
module.exports=({test,assert,getBrowser,getOrigin,note})=>{
 const common='交叉研究',privateOnly='ZX_PRIVATE_TOPIC_20',privateBody='ZX_PRIVATE_BODY_20';
 const literal='<b data-fixture="20">字面标签</b>',long='专题'.repeat(90);
 const study=(id,category,tags,body)=>({...note(id),category,tags,body,extra:{unchanged:true}});
 const privateRows=[
  study('priv-20a','科研笔记',[common,privateOnly,common,literal,long,'全部标签','','   '],privateBody+' 合成关键词'),
  study('priv-20b','技术学习',[common,'二级主题'],'合成关键词'),
  study('priv-20c','科研笔记',[common],'其他正文'),
  study('priv-20d','科研笔记',[common+'延伸'],'合成关键词')
 ];
 const publicRows=[
  study('pub-20a','科研笔记',[common,'公开专属'],'公开正文 合成关键词'),
  study('pub-20b','技术学习',[common],'其他正文'),
  study('pub-20c','科研笔记',[common+'延伸'],'合成关键词')
 ].map(({local,...record})=>record);
 const raw=JSON.stringify(privateRows);
 const titles=p=>p.locator('#posts h3').allTextContents();
 const checkFocus=(p,css)=>p.waitForFunction(sel=>document.activeElement?.matches(sel),css);
 async function setup(t,entry,width,firstPage){
  const origin=getOrigin();
  const file=pathToFileURL(path.resolve(__dirname,'../dist/index.html')).href;
  const local=entry==='file',wall=JSON.stringify({id:'manga',auto:false});
  const ctx=await getBrowser().newContext({viewport:{width,height:720},
   storageState:local?undefined:{cookies:[],origins:[{origin,localStorage:[{name:'zx-drafts',value:raw},{name:'zx-wall-state',value:wall}]}]}});
  t.after(()=>ctx.close());
  const requests=[],visited=[],errors=[];
  ctx.on('request',r=>requests.push(r));
  ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
  // The observer is installed before either document starts. It records the
  // actual browser event, never dispatches an event or reloads the app.
  await ctx.addInitScript(()=>{
   window.topicStorageEvents=[];window.topicStorageBefore=[];
   window.addEventListener('storage',event=>{
    if(event.key==='zx-drafts'){
     topicStorageBefore.push(document.querySelector('#tagFilter')?.value);
     topicStorageEvents.push({trusted:event.isTrusted,shared:event.storageArea===localStorage,url:event.url,
      old:event.oldValue,next:event.newValue});
    }
   });
  });
  await ctx.route(url=>url.protocol!=='file:'&&url.origin!==origin,r=>r.abort());
  if(!local)await ctx.route(origin+'/app.js',async r=>{
   const app=await r.fetch();
   await r.fulfill({response:app,body:(await app.text()).replace('const categories=',()=>
    'initial.unshift(...'+JSON.stringify(publicRows)+');\nconst categories=')});
  });
  const page=await ctx.newPage();
  page.on('framenavigated',f=>{if(f===page.mainFrame())visited.push(f.url())});
  // Seed only the first real file document, not a new independently opened
  // tab or an about:blank document (which may not share a file storage area).
  if(local){
   // All actual file entries use a fixed wallpaper, even if this browser
   // gives the second independent document a separate storage area.
   await ctx.addInitScript(wall=>{
    if(location.protocol==='file:'&&localStorage.getItem('zx-wall-state')===null)localStorage.setItem('zx-wall-state',wall);
   },wall);
   await page.addInitScript(raw=>{
    if(location.protocol==='file:'&&localStorage.getItem('zx-drafts')===null)localStorage.setItem('zx-drafts',raw);
   },raw);
  }
  const start=local?file:origin+'/',wallURL=new URL('wallpapers/manga.webp',start).href;
  let cut;
  async function ready(doc){
   await doc.waitForLoadState('load');
   await doc.waitForFunction(url=>document.querySelector('#wallStatus')?.textContent==='当前壁纸：漫画手账'&&
    document.documentElement.style.getPropertyValue('--wall')==='url("wallpapers/manga.webp")'&&
    getComputedStyle(document.body).backgroundImage.includes('url("'+url+'")')&&
    (location.protocol==='file:'||performance.getEntriesByName(url,'resource').some(e=>e.responseEnd>0&&e.decodedBodySize>0)),wallURL);
   await doc.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
   // Same startup barrier as #19: original loopback/file responses, not an
   // idle timeout or an exemption for future requests to the wallpaper path.
   const assets=new Map([[start,'document'],[wallURL,'image']]);
   for(const name of ['manga.css','note-render.css'])assets.set(new URL(name,start).href,'stylesheet');
   for(const name of ['vendor/markdown-it.min','vendor/katex.min','vendor/prism-notes.min','note-render','reading-chapters',
    'article-backup','article-markdown-import','article-studio','app','wall'])assets.set(new URL(name+'.js',start).href,'script');
   const boot=requests.slice(cut??0);
   for(const r of boot){
    assert.equal(r.method(),'GET');assert.equal(r.postData(),null);
    assert.equal(assets.get(r.url()),r.resourceType(),'unknown startup request: '+r.url());
    const res=await r.response();assert.ok(res?.ok(),'startup response: '+r.url());assert.equal(await res.finished(),null);
   }
   assert.ok(boot.some(r=>r.url()===wallURL&&r.resourceType()==='image'));
   cut=requests.length;
  }
  await page.goto(start+'#'+(firstPage??(local?'notebook':'articles')));await ready(page);
  function quiet(){
   assert.deepEqual(errors,[]);
   assert.deepEqual(requests.slice(cut).map(r=>r.url()),[],'no requests from filter or in-document navigation');
   for(const r of requests){
    const u=new URL(r.url());assert.ok(local?u.protocol==='file:':u.origin===origin);
    assert.equal(r.method(),'GET');assert.equal(r.postData(),null);assert.equal(u.search,'');
    assert.ok(!decodeURIComponent(r.url()).includes(privateOnly)&&!decodeURIComponent(r.url()).includes(privateBody));
   }
   for(const visit of visited){
    const url=new URL(visit);assert.equal(url.search,'');
    assert.ok(['#articles','#notebook','#home','#archive','#post/pub-20a','#post/priv-20a','#write'].includes(url.hash),url.hash);
   }
  }
  return {ctx,page,quiet,ready,start};
 }
 for(const width of [320,1280])test('topic filter: scoped exact tags, keyboard conjunction/clear and distinct history visits at '+width+'px',async t=>{
  const {page:p,quiet}=await setup(t,'http',width);
  const select=p.getByRole('combobox',{name:'标签',exact:true}),search=p.getByRole('searchbox');
  const studyCat=p.getByRole('button',{name:'科研笔记',exact:true}),all=p.getByRole('button',{name:'全部',exact:true});
  const clear=p.getByRole('button',{name:'清空筛选',exact:true});
  for(const pub of [true,false]){
   const matches=pub?['pub-20a','pub-20b']:['priv-20a','priv-20b','priv-20c'];
   const peer=matches[0],origin=pub?'articles':'notebook',count=(n)=>n+(pub?' 篇文章':' 篇笔记');
   if(!pub){await p.locator('[data-nav=notebook]').click();await p.getByRole('heading',{name:'我的私人笔记',exact:true}).waitFor()}
   await select.waitFor();
   const options=await select.locator('option').evaluateAll(els=>els.map(e=>e.value));
   assert.equal(options.filter(x=>x===common).length,1);
   assert.equal(options.includes(privateOnly),!pub);assert.equal(options.includes('公开专属'),pub);
   if(pub)assert.ok(!(await p.locator('#content').innerHTML()).includes(privateBody));
   else {assert.equal(options.filter(x=>!x.trim()).length,1,'only the all-tags sentinel is blank');assert.ok(options.includes(literal));assert.equal(await select.getByRole('option',{name:'#全部标签',exact:true}).count(),1);assert.equal(await select.getByRole('option',{name:'全部标签',exact:true}).count(),1)}
   await select.focus();await select.press('Home');await select.press('ArrowDown');
   assert.equal(await select.inputValue(),common);assert.deepEqual(await titles(p),matches);
   assert.equal(await p.locator('#count').textContent(),count(matches.length));
   await studyCat.focus();await studyCat.press('Space');await search.fill('合成关键词');
   assert.deepEqual(await titles(p),[peer]);assert.equal(await p.locator('#posts mark').textContent(),'合成关键词');
   await checkFocus(p,'#search');await search.fill('无交集样例');
   assert.equal(await p.locator('#count').textContent(),count(0));assert.ok((await p.locator('.empty').textContent()).includes('清空筛选'));
   await search.fill('合成关键词');
   const card=p.locator('#posts a.post').first();await card.focus();await card.press('Enter');
   await checkFocus(p,'.article-title');
   const jump=p.getByRole('button',{name:'#'+common,exact:true});
   assert.equal(await jump.count(),1,'repeated labels create only one keyboard stop');
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   if(!pub){
    assert.equal(await p.getByRole('button',{name:'#'+literal,exact:true}).count(),1);
    assert.equal(await p.locator('#readingTopics [data-fixture]').count(),0);
   }
   await jump.focus();await jump.press('Enter');await checkFocus(p,'#tagFilter');
   assert.equal(new URL(p.url()).hash,'#'+origin);
   assert.deepEqual(await titles(p),matches);assert.equal(await search.inputValue(),'');
   assert.ok(await select.evaluate(e=>{const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight}));
   assert.equal(await all.getAttribute('aria-pressed'),'true');
   assert.deepEqual(await p.evaluate(()=>Object.keys(history.state)),['zxVisit']);
   assert.equal(await p.locator('#count').textContent(),count(matches.length));
   await p.goBack();await checkFocus(p,'.topic-button');
   assert.equal(await jump.evaluate(b=>b===document.activeElement),true);
   await p.locator('[data-return]').first().click();await checkFocus(p,'a.post');
   assert.deepEqual(await titles(p),[peer]);assert.equal(await select.inputValue(),common);
   assert.equal(await search.inputValue(),'合成关键词');assert.equal(await studyCat.getAttribute('aria-pressed'),'true');
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   // Removing just the tag preserves the other two criteria, unlike clear-all.
   await select.selectOption('');assert.deepEqual(await titles(p),pub?['pub-20a','pub-20c']:['priv-20a','priv-20d']);
   await clear.focus();await clear.press('Enter');await checkFocus(p,'#search');
   assert.equal(await select.inputValue(),'');assert.equal(await search.inputValue(),'');assert.equal(await all.getAttribute('aria-pressed'),'true');
   if(!pub){await select.selectOption({value:'全部标签'});assert.deepEqual(await titles(p),['priv-20a']);await select.selectOption(privateOnly);assert.deepEqual(await titles(p),['priv-20a'])}
  }
  for(const route of ['home','articles','archive']){
   await p.locator('[data-nav='+route+']').click();
   await p.getByRole('heading',{name:{home:'最近文章',articles:'全部文章',archive:'文章归档'}[route],exact:true}).waitFor();
   await p.locator('#content .post').first().waitFor();
   const html=await p.locator('#content').innerHTML();for(const marker of [privateOnly,privateBody,'priv-20a'])assert.ok(!html.includes(marker));
   assert.equal(await p.locator('#content .post').count(),9,'only six built-in and three synthetic public entries');
  }
  assert.equal(await p.evaluate(()=>localStorage.getItem('zx-drafts')),raw);
  quiet();t.diagnostic(JSON.stringify({width,publicTagHits:2,privateTagHits:3,tagCategoryBodyHits:1,zeroHits:0,postStartupRequests:0}));
 });
 const changed=JSON.stringify(privateRows.slice(1));
 const storage=p=>p.evaluate(()=>localStorage.getItem('zx-drafts'));
 const events=p=>p.evaluate(()=>topicStorageEvents);
 const selectOnly=async p=>{
  const select=p.locator('#tagFilter');await select.selectOption(privateOnly);await select.focus();
  assert.deepEqual(await titles(p),['priv-20a']);await checkFocus(p,'#tagFilter');
  return select;
 };
 async function checkMissing(p,select,retainedFocus){
  await p.locator('.empty').waitFor();assert.equal(await select.inputValue(),privateOnly);
  assert.ok((await select.locator('option:checked').textContent()).includes('已无记录'));
  if(retainedFocus)await checkFocus(p,'#tagFilter');
  assert.equal(await p.locator('#count').textContent(),'0 篇笔记');
 }
 async function clearAndPublic(p,select,entry){
  const clear=p.locator('#clearFilters');await clear.focus();await p.keyboard.press('Enter');
  assert.equal(await select.inputValue(),'');assert.ok(!(await select.locator('option').allTextContents()).includes('#'+privateOnly));
  assert.deepEqual(await titles(p),privateRows.slice(1).map(r=>r.title));await checkFocus(p,'#search');
  await p.locator('[data-nav=articles]').click();await p.getByRole('heading',{name:'全部文章',exact:true}).waitFor();
  assert.deepEqual(await p.locator('#count').allTextContents(),[entry==='file'?'6 篇文章':'9 篇文章']);
  assert.ok(!(await p.locator('#content').innerHTML()).includes(privateOnly));assert.ok(!(await p.locator('#content').innerHTML()).includes(privateBody));
  assert.equal(await storage(p),changed);assert.equal(new URL(p.url()).protocol,entry+':');
 }
 async function removeHere(p){
  await p.getByRole('link',{name:'写私人笔记',exact:true}).click();
  const remove=p.locator('#draftManager [data-delete="priv-20a"]');
  p.once('dialog',d=>d.accept());await remove.click();await remove.waitFor({state:'detached'});
  assert.equal(await storage(p),changed);
  await p.goBack();await p.getByRole('heading',{name:'我的私人笔记',exact:true}).waitFor();
 }
 // File entry independently proves list filtering and actual UI mutation
 // even on engines that place independent file documents in separate stores.
 test('topic filter: actual file entry, private deletion and retained history criteria',async t=>{
  const {page:p,quiet}=await setup(t,'file',320,'notebook');
  const select=await selectOnly(p);
  await removeHere(p);await checkMissing(p,select,false);
  assert.deepEqual(await events(p),[],'own writes do not fire a cross-document storage event');
  await clearAndPublic(p,select,'file');quiet();
  t.diagnostic(JSON.stringify({entry:'file',mutation:'real same-page delete',privateHitsBefore:1,privateHitsAfter:0,postStartupRequests:0}));
 });
 // File URL localStorage scopes are browser-defined (even with an opener).
 // Never retry for a shared scope or populate the second page with the first
 // page's notes. An actual shared-area event MUST drive the original UI
 // assertions; a genuinely isolated file area MUST preserve both stores.
 // Standard HTTP same-origin independent tabs unconditionally exercise the
 // full shared-area path, not a capability branch.
 for(const entry of ['file','http'])test('topic filter: '+(entry==='file'?'actual file entry and another tab (measured storage scope)':'same HTTP origin and independent tab')+' changing the private vocabulary',async t=>{
  const {ctx,page:p,quiet,ready,start}=await setup(t,entry,320,'notebook');
  quiet();
  const other=await ctx.newPage();await other.goto(start+'#notebook');await ready(other);
  assert.equal(other.url(),start+'#notebook');assert.equal(await storage(p),raw);
  assert.equal(await other.evaluate(()=>localStorage.getItem('zx-wall-state')),JSON.stringify({id:'manga',auto:false}));
  assert.deepEqual(await events(p),[],'second page startup did not write private notes');
  const otherBefore=await storage(other);
  // Only the first page received the synthetic notes. Matching bytes in
  // this new document are evidence of sharing; null means no such store.
  if(entry==='http')assert.equal(otherBefore,raw,'standard same-origin pages must share the original store');
  else assert.ok(otherBefore===raw||otherBefore===null,'unexpected bytes in unseeded second file page');
  await p.bringToFront();
  const select=await selectOnly(p);
  // Capture the app's UI after its already-registered storage handler, so
  // even a late real event on the original focused list cannot hide a redraw
  // failure behind our later navigation.
  await p.evaluate(()=>{
   window.topicRenderedEvents=[];
   window.addEventListener('storage',event=>{
    if(event.key==='zx-drafts'&&location.hash==='#notebook')topicRenderedEvents.push({
     before:topicStorageBefore.at(-1),selection:document.querySelector('#tagFilter')?.value,
     count:document.querySelector('#count')?.textContent,
     missing:!!document.querySelector('#posts .empty'),
     focus:document.activeElement?.id
    });
   });
  });
  const originalRendered={before:privateOnly,selection:privateOnly,count:'0 篇笔记',missing:true,focus:'tagFilter'};
  if(otherBefore===raw){
   assert.deepEqual(await titles(other),privateRows.map(r=>r.title));
   await other.evaluate(value=>localStorage.setItem('zx-drafts',value),changed);
   if(entry==='http')await p.waitForFunction(()=>topicStorageEvents.length>0);
   else{
    // For file URLs only, this bounded predicate observes a browser
    // capability; it is not the old UI wait and does not manufacture an event
    // or assert anything about events after the observation window.
    try{await p.waitForFunction(()=>topicStorageEvents.length>0,null,{timeout:1500})}
    catch(error){if(error.name!=='TimeoutError')throw error}
   }
   const seen=await p.evaluate(()=>({events:topicStorageEvents,stored:localStorage.getItem('zx-drafts')}));
   if(seen.events.length){
    assert.deepEqual(seen.events,[{trusted:true,shared:true,url:other.url(),old:raw,next:changed}]);
    t.diagnostic('Native shared-area event observed before checking the rendered list ('+entry+').');
    await checkMissing(p,select,true);
    assert.deepEqual(await p.evaluate(()=>topicRenderedEvents),[originalRendered]);
    assert.equal(await storage(other),changed);
    await clearAndPublic(p,select,entry);quiet();
    t.diagnostic(JSON.stringify({entry,scope:'shared-event',nativeEvents:1,privateHitsBefore:1,privateHitsAfter:0,postStartupRequests:0}));
    return;
   }
   assert.equal(entry,'file','HTTP must deliver a native event');
   if(seen.stored===changed){
    // Shared bytes are observable, but no event was observed in the focused
    // window. Verify explicit route read/Back; do NOT claim cross-tab redraw.
    await p.locator('[data-nav=articles]').click();await p.getByRole('heading',{name:'全部文章',exact:true}).waitFor();
    await p.goBack();await p.getByRole('heading',{name:'我的私人笔记',exact:true}).waitFor();
    await checkMissing(p,select,false);assert.equal(await storage(other),changed);
    await clearAndPublic(p,select,'file');
    // Late native events while the original focused list was open must have
    // rendered correctly as well; capture separately from route reload.
    for(const observed of (await p.evaluate(()=>topicRenderedEvents)).filter(o=>o.before===privateOnly)){
     assert.equal(observed.selection,privateOnly);assert.equal(observed.count,'0 篇笔记');assert.equal(observed.missing,true);
    }
    quiet();
    t.diagnostic(JSON.stringify({entry,scope:'shared-bytes-event-not-observed-in-window',observationMs:1500,
     lateNativeEvents:(await events(p)).length,verifiedExplicitReturn:true,postStartupRequests:0}));
    return;
   }
   assert.equal(seen.stored,raw,'unshared file writer must not overwrite reader bytes');
   assert.equal(await storage(other),changed);
  }else{
   assert.equal(entry,'file');assert.deepEqual(await titles(other),[]);
   assert.equal(await other.locator('#count').textContent(),'0 篇笔记');
  }
  {
   assert.equal(entry,'file');
   const isolated=JSON.stringify([{...privateRows[1],id:'isolated-20',title:'隔离区合成样本',tags:['隔离标签']}]);
   // Write a DIFFERENT synthetic record in the genuinely empty other area,
   // not a copy of the first page's fixture; both directions stay separate.
   await other.evaluate(value=>localStorage.setItem('zx-drafts',value),isolated);
   await other.locator('[data-nav=home]').click();await other.getByRole('heading',{name:'最近文章',exact:true}).waitFor();
   await other.locator('[data-nav=notebook]').click();await other.getByRole('heading',{name:'我的私人笔记',exact:true}).waitFor();
   assert.deepEqual(await titles(other),['隔离区合成样本']);assert.equal(await storage(other),isolated);
   await p.bringToFront();
   assert.deepEqual(await titles(p),['priv-20a']);assert.equal(await select.inputValue(),privateOnly);
   await checkFocus(p,'#tagFilter');assert.equal(await storage(p),raw);assert.deepEqual(await events(p),[]);
   // Also actually delete from the original file page, proving a separate
   // area is not incorrectly treated as the receiver of a remote delete.
   await removeHere(p);await checkMissing(p,select,false);await clearAndPublic(p,select,'file');
   assert.equal(await storage(other),isolated);assert.deepEqual(await titles(other),['隔离区合成样本']);
   assert.deepEqual(await events(p),[]);assert.deepEqual(await events(other),[]);quiet();
   t.diagnostic(JSON.stringify({entry,scope:'isolated',nativeEvents:0,writerPrivateCount:1,readerRetainedBeforeOwnDelete:true,bidirectionalNoMix:true,postStartupRequests:0}));
  }
 });
};
