'use strict';
// All notes and wallpaper choices are synthetic in a fresh profile. The shipped
// router, renderer, shelf, wallpaper manager, fonts and assets are not mocked.
const fs=require('node:fs/promises'),path=require('node:path');
const {readRaw}=require('./draft-idb-probe.cjs');
module.exports=({test,assert,getBrowser,getOrigin,note})=>{
 const id='paper-demo',title='采样笔记：用一段曲线核对读数',anchor='逐点比较前，先对齐采样时刻。观察同一条曲线，可以把采样误差和读数变化区分开来。';
 const prose='记录每个采样时刻和相邻的读数，再对照原始曲线，而不是只保留最后一个均值。';
 const code='samples = [2, 4, 6, 8]\nmean = sum(samples) / len(samples)\nprint(mean)  # 5.0\n';
 const make=(name,n)=>'## '+name+'\n\n'+Array.from({length:n},(_,i)=>'观察 '+(i+1)+'：'+prose).join('\n\n');
 const text=[make('记录与假设',10),make('先固定采样条件',10),'## 对照同一组读数\n\n'+anchor+'\n\n$$\n\\bar{x} = \\frac{1}{n}\\sum_{i=1}^{n} x_i\n$$\n\n~~~python\n'+code+'~~~\n\n核对均值后，再返回单个观测值，备注偏差从哪一次测量开始。',make('重复测量',10),make('复核记录',8)].join('\n\n');
 const paint=p=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
 async function session(t,width,dark=false,source=text){
  const origin=getOrigin(),wall=dark?'night':'sakura',priv=JSON.stringify([note('not-public','合成的未公开样本')]);
  const ctx=await getBrowser().newContext({viewport:{width,height:760},reducedMotion:dark?'reduce':'no-preference',storageState:{cookies:[],origins:[{origin,localStorage:[
   {name:'zx-theme',value:dark?'dark':'light'},{name:'zx-wall-state',value:JSON.stringify({id:wall,auto:false,interval:10,excluded:['summer']})},{name:'zx-drafts',value:priv},
   {name:'zx-article-drafts-v1',value:'[]'}
  ]}]}});t.after(()=>ctx.close());
  const journal=[],unexpected=[],errors=[],allowed=new Set(['/',...['manga','note-render','article-print'].map(f=>'/'+f+'.css'),...['vendor/markdown-it.min','vendor/katex.min','vendor/prism-notes.min','article-bibliography','note-render','article-print','reading-chapters','draft-store','article-backup','article-markdown-import','article-reference-check','article-compare','article-versions','article-studio','excerpt-export','note-links','app','wall'].map(f=>'/'+f+'.js'),'/wallpapers/manga.webp','/wallpapers/'+wall+'.webp']);
  ctx.on('request',r=>journal.push(r));
  await ctx.route('**/*',async r=>{
   const u=new URL(r.request().url());
   if(u.origin!==origin||!allowed.has(u.pathname)||u.search||r.request().method()!=='GET'||r.request().postData()!==null){unexpected.push(r.request().method()+' '+u.pathname);return r.abort()}
   if(u.pathname!=='/app.js')return r.continue();
   const response=await r.fetch(),pub={...note(id,title),body:source};delete pub.local;
   await r.fulfill({response,body:(await response.text()).replace('const categories=',()=>'initial.unshift('+JSON.stringify(pub)+');\nconst categories=')});
  });
  await ctx.addInitScript(()=>{
   window.appearWrites=[];window.clipWrites=[];
   for(const [obj,method,record] of [[Storage.prototype,'setItem',()=>true],[Storage.prototype,'removeItem',()=>true],[Storage.prototype,'clear',()=>true],[IDBDatabase.prototype,'transaction',args=>['readwrite','versionchange'].includes(args[1])]]){
    const orig=obj[method];obj[method]=function(...args){if(record(args))appearWrites.push(method);return orig.apply(this,args)};
   }
   Object.defineProperty(navigator,'clipboard',{value:{writeText:s=>{clipWrites.push(s);return Promise.resolve()}}});
  });
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(origin+'/#articles');await p.locator('#search').fill(title);await p.locator('#posts .post').click();await p.locator('.reader-toggle').waitFor();
  const wallPath='/wallpapers/'+wall+'.webp';
  await p.waitForFunction(({wallPath,origin})=>document.documentElement.style.getPropertyValue('--wall')==='url("'+wallPath.slice(1)+'")'&&
   performance.getEntriesByName(origin+wallPath).some(e=>e.responseEnd>0&&e.decodedBodySize>0),{wallPath,origin});
  await paint(p);
  for(const r of journal.slice()){const response=await r.response();assert.ok(response?.ok());assert.equal(await response.finished(),null)}
  t.after(()=>{assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[])});
  return {p,ctx,origin,journal};
 }
 const state=p=>p.evaluate(()=>[location.href,history.length,history.state,JSON.stringify({...localStorage}),document.documentElement.style.getPropertyValue('--wall'),appearWrites.length]);
 async function stores(p){return Promise.all(['zx-drafts','zx-article-drafts-v1'].map(k=>readRaw(p,k)))}
 const screenshotDir=process.env.READING_APPEARANCE_SCREENSHOTS;
 async function shot(p,name){if(screenshotDir){await fs.mkdir(screenshotDir,{recursive:true});await p.screenshot({path:path.join(screenshotDir,name+'.png')})}}
 for(const width of [320,1280])for(const dark of [false,true])test('reading appearance: same visible paragraph, clipboard, keyboard and list at '+width+' '+(dark?'dark':'light'),async t=>{
  const {p,origin,journal}=await session(t,width,dark),theme=dark?'dark':'light',bar=p.locator('.chapter-nav'),toggle=p.locator('.reader-toggle'),summary=bar.locator('summary'),para=p.getByText(anchor,{exact:true});
  const records=await stores(p),snapshot=await state(p),n=journal.length;
  await summary.focus();await p.keyboard.press('Tab');assert.equal(await toggle.evaluate(e=>e===document.activeElement),true);
  await summary.press('Enter');await bar.getByRole('button',{name:/^第 3 节/}).press('Enter');
  const xy=()=>para.evaluate(e=>{
   const r=e.getBoundingClientRect(),b=document.querySelector('.reader-toggle').getBoundingClientRect(),bar=document.querySelector('.chapter-nav').getBoundingClientRect(),h=document.elementFromPoint(r.x+r.width/2,r.y+Math.min(12,r.height/2));
   return {y:scrollY,x:r.x,top:r.top,width:r.width,height:r.height,bar:bar.bottom,present:e===h||e.contains(h),fits:r.top>=bar.bottom&&r.bottom<innerHeight&&b.top>=0&&b.right<=innerWidth&&document.documentElement.scrollWidth===innerWidth};
  });
  await toggle.focus();await paint(p);const before=await xy();assert.ok(before.present&&before.fits,JSON.stringify(before));
  const base=await p.locator('body').evaluate(e=>getComputedStyle(e).backgroundImage);
  await shot(p,theme+'-'+width+'-standard');await p.keyboard.press('Enter');await paint(p);
  assert.equal(await toggle.innerText(),'恢复外观');assert.ok(await toggle.evaluate(e=>e===document.activeElement));
  const quiet=await xy();assert.deepEqual(quiet,before);await shot(p,theme+'-'+width+'-quiet');
  const styles=await p.evaluate(()=>[getComputedStyle(document.body).backgroundImage,getComputedStyle(document.querySelector('.reading-head')).animationName,getComputedStyle(document.querySelector('.reading-sheet')).backgroundImage]);
  assert.notEqual(styles[0],base);assert.equal(styles[1],'none');assert.equal(styles[2],'none');
  await p.keyboard.press('Space');await paint(p);const restored=await xy();assert.deepEqual(restored,before);
  assert.equal(await toggle.innerText(),'专注阅读');assert.equal(await p.locator('body').evaluate(e=>getComputedStyle(e).backgroundImage),base);
  if(dark)assert.equal(await p.locator('.reading-head').evaluate(e=>getComputedStyle(e).animationName),'none');
  assert.deepEqual(await state(p),snapshot);assert.deepEqual(await stores(p),records);assert.equal(journal.length,n,'no new request starts across both transitions');
  await p.keyboard.press('Enter');await p.locator('.code-copy').press('Space');await p.getByRole('status').filter({hasText:'已复制代码'}).waitFor();
  await summary.press('Enter');await bar.locator('.chapter-copy').nth(2).press('Enter');
  const url=await bar.locator('.chapter-share input').inputValue();assert.ok(url.startsWith(origin+'/#post/'+id+'/s1-'));
  assert.deepEqual(await p.evaluate(()=>clipWrites),[code,url]);
  await p.keyboard.press('Escape');await summary.press('Enter');await bar.getByRole('button',{name:/^第 4 节/}).press('Enter');
  assert.equal(await p.evaluate(()=>document.activeElement.textContent),'重复测量');
  await bar.locator('.chapter-back').press('Enter');assert.ok(await p.locator('html[data-quiet-reader]').count());
  await p.locator('.reading-end a.back').press('Enter');await p.locator('#search').waitFor();assert.equal(await p.locator('html[data-quiet-reader],.reader-toggle').count(),0);
  assert.equal(await p.locator('#search').inputValue(),title);assert.deepEqual(await stores(p),records);
  t.diagnostic(JSON.stringify({width,theme,before,quiet,restored,newRequests:0,storageWrites:0}));
 });
 for(const [kind,source] of [['headingless','第一段\n\n第二段'],['source fallback','测'.repeat(131073)]])test('reading appearance: '+kind+' and route teardown',async t=>{
  const {p,origin}=await session(t,320,false,source);
  assert.equal(await p.locator('.chapter-nav').count(),0);assert.equal(await p.locator('#articleBody').innerText(),source);
  await p.locator('.reader-toggle').press('Enter');assert.equal(await p.locator('#articleBody').innerText(),source);
  await p.goto(origin+'/#post/missing');await p.getByRole('heading',{name:'文章不存在'}).waitFor();
  assert.equal(await p.locator('html[data-quiet-reader],.reader-toggle').count(),0);
 });
 require('./reading-type.browser-cases.cjs')({test,assert,session,stores,state,paint,shot});
 require('./reading-excerpts.browser-cases.cjs')({test,assert,session,stores,paint});
};
