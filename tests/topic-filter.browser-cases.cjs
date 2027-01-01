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
 async function setup(t,entry,width){
  const origin=getOrigin();
  const file=pathToFileURL(path.resolve(__dirname,'../dist/index.html')).href;
  const local=entry==='file',wall=JSON.stringify({id:'manga',auto:false});
  const ctx=await getBrowser().newContext({viewport:{width,height:720},
   storageState:local?undefined:{cookies:[],origins:[{origin,localStorage:[{name:'zx-drafts',value:raw},{name:'zx-wall-state',value:wall}]}]}});
  t.after(()=>ctx.close());
  const requests=[],visited=[],errors=[];
  ctx.on('request',r=>requests.push(r));
  await ctx.route(url=>url.protocol!=='file:'&&url.origin!==origin,r=>r.abort());
  if(!local)await ctx.route(origin+'/app.js',async r=>{
   const app=await r.fetch();
   await r.fulfill({response:app,body:(await app.text()).replace('const categories=',()=>
    'initial.unshift(...'+JSON.stringify(publicRows)+');\nconst categories=')});
  });
  const page=await ctx.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  page.on('framenavigated',f=>{if(f===page.mainFrame())visited.push(f.url())});
  if(local)await ctx.addInitScript(({raw,wall})=>{
   if(localStorage.getItem('zx-drafts')===null)localStorage.setItem('zx-drafts',raw);
   if(localStorage.getItem('zx-wall-state')===null)localStorage.setItem('zx-wall-state',wall);
  },{raw,wall});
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
   for(const r of requests){
    assert.equal(r.method(),'GET');assert.equal(r.postData(),null);
    assert.equal(assets.get(r.url()),r.resourceType(),'unknown startup request: '+r.url());
    const res=await r.response();assert.ok(res?.ok(),'startup response: '+r.url());assert.equal(await res.finished(),null);
   }
   assert.ok(requests.some(r=>r.url()===wallURL&&r.resourceType()==='image'));
   cut=requests.length;
  }
  await page.goto(start+(local?'#notebook':'#articles'));await ready(page);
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
    assert.ok(['#articles','#notebook','#home','#archive','#post/pub-20a','#post/priv-20a'].includes(url.hash),url.hash);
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
 test('topic filter: actual file entry and another tab changing the private vocabulary',async t=>{
  const {ctx,page:p,quiet,ready,start}=await setup(t,'file',320);
  const other=await ctx.newPage();await other.goto(start+'#notebook');await ready(other);await p.bringToFront();
  const select=p.locator('#tagFilter');await select.selectOption(privateOnly);await select.focus();
  const changed=JSON.stringify(privateRows.slice(1));await other.evaluate(value=>localStorage.setItem('zx-drafts',value),changed);
  await p.locator('.empty').waitFor();assert.equal(await select.inputValue(),privateOnly);
  assert.ok((await select.locator('option:checked').textContent()).includes('已无记录'));await checkFocus(p,'#tagFilter');
  await p.locator('#clearFilters').click();assert.ok(!(await select.locator('option').allTextContents()).includes('#'+privateOnly));
  await p.locator('[data-nav=articles]').click();await p.getByRole('heading',{name:'全部文章',exact:true}).waitFor();
  assert.deepEqual(await p.locator('#count').allTextContents(),['6 篇文章']);
  assert.ok(!(await p.locator('#content').innerHTML()).includes(privateOnly));
  assert.equal(await p.evaluate(()=>localStorage.getItem('zx-drafts')),changed);
  assert.equal(new URL(p.url()).protocol,'file:');quiet();
 });
};
