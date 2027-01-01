// Independent user-route QA. No production test hook; fixture server replaces only static example records.
// Usage: CHROMIUM_BIN=... node review-acceptance.cjs PATH/TO/dist baseline|candidate [group] [320|1280]
'use strict';
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),A=require('node:assert/strict'),{chromium}=require('playwright');
const root=fs.realpathSync(process.argv[2]),mode=process.argv[3]||'candidate',only=process.argv[4]||'all',widths=process.argv[5]?[+process.argv[5]]:[320,1280];
const fac=(id,title,category,tags,summary)=>({id,title,category,tags,summary,date:'2030-01-01',body:'正文_'+id+' 合成样本'});
const twin='同名公开合成甲乙',cat='科研笔记',topic='专题紫',q='查词Z',a='ra21-a',b='ra21-b',c='ra21-c',d='ra21-d',priv='local-r21',draft='pub-r21';
const rows=[fac(a,twin,cat,[topic],q+' 公开A'),fac(b,twin,cat,[topic],q+' 公开B'),fac(c,'公开橙',cat,['专题橙'],q+' 公开C'),fac(d,'公开蓝','技术学习',[topic],q+' 公开D')];
const privateRaw=JSON.stringify([{...fac(priv,'私人标记Z21',cat,['私人标签Z21'],'私人摘要Z21'),local:true,legacy:['must','retain']}],null,1);
const draftRaw=JSON.stringify({version:1,articles:[{id:draft,title:'草稿标记Z21',category:cat,summary:'草稿摘要Z21',body:'未发布内容Z21',revision:2,updated:'2030-01-02T13:00:00.000Z',extra:3}]},null,1);
const base={'zx-drafts':privateRaw,'zx-article-drafts-v1':draftRaw,'zx-theme':'dark','zx-wall-state':JSON.stringify({id:'manga',auto:false}),'unrelated-21':'opaque-state-21'};
const assets=new Map([['/','document'],['/wallpapers/manga.webp','image'],...['manga','note-render'].map(s=>['/'+s+'.css','stylesheet']),...['vendor/markdown-it.min','vendor/katex.min','vendor/prism-notes.min','note-render','reading-chapters','article-backup','article-markdown-import','article-studio','app','wall'].map(s=>['/'+s+'.js','script'])]);
let fixture=rows,server,origin,browser,fails=0,passes=0;
const frame=p=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
const active=(p)=>p.evaluate(()=>document.activeElement?.outerHTML.slice(0,320));
const currentStore=p=>p.evaluate(()=>Object.fromEntries(Object.entries(localStorage).sort()));
const assertOld=s=>{for(const [k,v] of Object.entries(base))A.equal(s[k],v,'legacy byte contents: '+k)};
const extras=s=>Object.fromEntries(Object.entries(s).filter(([k])=>!Object.hasOwn(base,k)));
const sorted=x=>[...x].sort();
const card=(p,id)=>p.locator('#content a[href="#post/'+id+'"]').first();
const ids=p=>p.locator('#content a[href^="#post/"]').evaluateAll(as=>[...new Set(as.map(a=>decodeURIComponent(a.hash.slice(6))))].sort());
async function keyTo(p,locator,start){
 if(start)await start.focus();A.equal(await locator.count(),1,'unique natural tab target: '+locator);
 for(let i=0;i<115;i++){if(await locator.evaluate(e=>e===document.activeElement)){A.ok(await locator.evaluate(e=>e.matches(':focus-visible')),'focus-visible at '+locator);return}await p.keyboard.press('Tab')}
 throw Error('Tab target unreachable: '+locator);
}
async function nav(p,n){const l=p.locator('a[data-nav="'+n+'"]');await l.click();await p.waitForFunction(n=>location.hash==='#'+n&&document.querySelector('a[data-nav="'+n+'"]')?.getAttribute('aria-current')==='page',n)}
async function open(p,id){const l=card(p,id);await l.click();await p.locator('.article-title').waitFor();await p.waitForURL('**/#post/'+id)}
async function noLeaks(p){
 const html=await p.locator('#content').innerHTML();for(const r of ['私人标记Z21','私人摘要Z21','私人标签Z21','未发布内容Z21','草稿标记Z21','草稿摘要Z21'])A.ok(!html.includes(r),'private/unpublished data in public area: '+r);
}
async function mk(width,extra={}){
 const ctx=await browser.newContext({viewport:{width,height:768},serviceWorkers:'block',storageState:{cookies:[],origins:[{origin,localStorage:Object.entries({...base,...extra}).map(([name,value])=>({name,value}))}]}});
 const req=[],errs=[];ctx.on('request',r=>req.push(r));ctx.on('page',p=>p.on('pageerror',e=>errs.push(e.message)));
 await ctx.route(u=>u.origin!==origin,r=>r.abort());
 await ctx.addInitScript(()=>{
  const prot=Storage.prototype,original=Object.fromEntries(['getItem','setItem','removeItem','clear','key'].map(k=>[k,prot[k]])),out=[];
  let fault={};
  Object.defineProperty(window,'__audit21',{value:{out,set(x){fault=x},nativeRead(k){return original.getItem.call(localStorage,k)}}});
  for(const method of Object.keys(original))prot[method]=function(...args){
   const [key,v]=args,isLocal=this===localStorage;
   if(isLocal&&['setItem','removeItem','clear'].includes(method))out.push({method,key,val:v,route:location.hash});
   const fail=fault[method];if(isLocal&&fail&&(fail==='*'||String(key).startsWith(fail)))throw new DOMException('synthetic storage failure',method==='setItem'?'QuotaExceededError':'SecurityError');
   return original[method].apply(this,args)
  };
 });
 let cut=0,boots=[];
 async function boot(p,route,reload=false){
  await frameIf(p);A.equal(req.length,cut,'interaction traffic before next cold document');
  if(reload)await p.reload({waitUntil:'load'});else await p.goto(origin+'/#'+route,{waitUntil:'load'});
  await p.waitForFunction(url=>document.querySelector('#wallStatus')?.textContent==='当前壁纸：漫画手账'&&document.documentElement.style.getPropertyValue('--wall')==='url("wallpapers/manga.webp")'&&getComputedStyle(document.body).backgroundImage.includes('url("'+url+'")')&&performance.getEntriesByName(url,'resource').some(e=>e.responseEnd>0&&e.decodedBodySize>0),origin+'/wallpapers/manga.webp');
  await frame(p);
  const segment=req.slice(cut),seen=new Set();
  for(const r of segment){
   const u=new URL(r.url());A.equal(u.origin,origin);A.equal(u.search,'');A.equal(r.method(),'GET');A.equal(r.postData(),null);A.equal(assets.get(u.pathname),r.resourceType(),'unapproved startup request '+u.pathname);
   const resp=await r.response();A.ok(resp?.ok(),'startup response '+u.pathname);A.equal(await resp.finished(),null);seen.add(u.pathname);
  }
  A.deepEqual(sorted(seen),sorted(assets.keys()),'complete static startup set (wall + document + CSS + scripts)');boots.push(segment.length);cut=req.length;
 }
 async function check(p){await frame(p);A.deepEqual(req.slice(cut).map(r=>r.url()),[],'unexpected interaction request(s)');A.deepEqual(errs,[]);assertOld(await currentStore(p));}
 async function page(route='articles'){const p=await ctx.newPage();p.setDefaultTimeout(2800);await boot(p,route);return p}
 return {ctx,boot,check,boots,page,req};
}
async function frameIf(p){if(p.url()!=='about:blank')await frame(p)}
function ops(p){return p.evaluate(()=>__audit21.out.filter(e=>!['zx-theme','zx-wall-state'].includes(e.key)))}
async function untouched(p){A.deepEqual(extras(await currentStore(p)),{});A.deepEqual(await ops(p),[],'no writes on passive reading/list/private browsing');A.deepEqual(await p.evaluate(()=>__audit21.out.map(x=>[x.method,x.key,x.val])),[['setItem','zx-theme','dark']],'old single same-value theme init only, no wallpaper or reading writes');}
const saveText=/稍后阅读|稍后读|收藏|待读/;
async function legacy(m,p){
 A.deepEqual(await ids(p),sorted([a,b,c,d]));const no=async()=>A.equal(await p.locator('#content button').filter({hasText:saveText}).count(),0);
 await no();await open(p,b);A.equal(await p.locator('.article-title').innerText(),twin);await no();
 await nav(p,'notebook');await open(p,priv);await no();
 await nav(p,'studio');A.ok(await p.locator('#content').getByText('草稿标记Z21',{exact:true}).count());
 await nav(p,'articles');await noLeaks(p);await untouched(p);await m.check(p);
 return {twoPublicCardsSameTitle:true,saveActions:0,passiveNewKeys:0,startup:m.boots,interactionRequests:0,preexistingThemeInit:await p.evaluate(()=>__audit21.out.filter(o=>o.key==='zx-theme').length)};
}
const KEY='zx-read-later-v1',bk=(p,id)=>p.locator('button[data-later='+id+']');
const checkRaw=async(p,list)=>{const s=await currentStore(p);assertOld(s);const other=Object.keys(extras(s));A.deepEqual(other.length?other:[KEY],[KEY]);const stored=JSON.parse(s[KEY]||'[]');A.deepEqual(sorted(stored),sorted(list),'only expected unique public IDs');return stored};
const state=async(p,id,v)=>{try{await p.waitForFunction(({id,v})=>document.querySelector('button[data-later="'+id+'"]')?.getAttribute('aria-pressed')===String(v),{id,v},{timeout:2500})}catch(err){throw Error('expected pressed state '+id+'='+v+'; DOM='+await bk(p,id).first().getAttribute('aria-pressed')+'; stored='+JSON.stringify(extras(await currentStore(p))))}};
async function fit(p){
 const sizes=await p.evaluate(()=>({doc:document.documentElement.scrollWidth,w:innerWidth,buttons:[...document.querySelectorAll('#content [data-later]')].map(e=>{const r=e.getBoundingClientRect();return [r.left,r.right,e.scrollWidth,e.clientWidth,e.offsetHeight]})}));
 A.ok(sizes.doc<=sizes.w,'body overflows '+JSON.stringify(sizes));for(const [l,r,s,c,h] of sizes.buttons){A.ok(l>=0&&r<=sizes.w+1&&s<=c+1&&h>0,'offscreen/overflow control: '+JSON.stringify(sizes))}
 A.equal(await p.locator('#content a button,#content button a,#content button button,#content a a').count(),0,'nested interactive element');
}
async function shelf(p,kb=false){
 const link=p.locator('a[href="#later"]').first();if(kb){await keyTo(p,link);await p.keyboard.press('Enter')}else await link.click();
 await p.waitForURL('**/#later');await p.locator('#content h2').waitFor();await p.waitForFunction(()=>location.hash==='#later'&&document.querySelector('#content h2')?.textContent.includes('稍后'));
}
async function passive(m,p){
 A.deepEqual(await ids(p),sorted([a,b,c,d]));await state(p,a,false);await noLeaks(p);
 await shelf(p);A.deepEqual(await ids(p),[]);await noLeaks(p);await nav(p,'home');await open(p,a);await state(p,a,false);
 await nav(p,'notebook');A.deepEqual(await ids(p),[priv]);A.equal(await p.locator('[data-later]').count(),0);
 await open(p,priv);A.equal(await p.locator('[data-later]').count(),0);await nav(p,'studio');A.ok(await p.locator('#content').getByText('草稿标记Z21',{exact:true}).count());A.equal(await p.locator('[data-later]').count(),0);
 await p.locator('#content a[href="#compose/'+draft+'"]').click();await p.locator('textarea').first().waitFor();A.equal(await p.locator('[data-later]').count(),0);
 await nav(p,'articles');await noLeaks(p);await untouched(p);await m.check(p);return {privateReaderAndDraftEditorNoActions:true,saveOperations:0,startup:m.boots,interactionRequests:0};
}
async function flow(m,p){
 await p.getByRole('button',{name:cat,exact:true}).click();await p.locator('#tagFilter').selectOption(topic);await p.locator('#search').fill(q);A.deepEqual(await ids(p),[a,b]);A.deepEqual(await p.locator('#content .post h3').allTextContents(),[twin,twin]);await fit(p);
 await keyTo(p,bk(p,b),p.locator('#search'));await p.keyboard.press('Space');await state(p,b,true);await state(p,a,false);A.equal(new URL(p.url()).hash,'#articles');await checkRaw(p,[b]);
 await keyTo(p,card(p,b),p.locator('#search'));await p.keyboard.press('Enter');await p.locator('.article-title').waitFor();await state(p,b,true);await fit(p);
 await keyTo(p,bk(p,b));await p.keyboard.press('Enter');await state(p,b,false);await checkRaw(p,[]);await bk(p,b).press('Space');await state(p,b,true);
 await p.locator('[data-return]').first().click();await p.locator('#search').waitFor();await state(p,b,true);
 A.equal(await p.locator('#search').inputValue(),q);A.equal(await p.locator('#tagFilter').inputValue(),topic);A.equal(await p.getByRole('button',{name:cat,exact:true}).getAttribute('aria-pressed'),'true');
 A.ok(await card(p,b).evaluate(e=>e===document.activeElement),'return to exact second twin link');
 await shelf(p,true);A.deepEqual(await ids(p),[b]);await noLeaks(p);await keyTo(p,card(p,b));await p.keyboard.press('Enter');await p.locator('.article-title').waitFor();await state(p,b,true);
 const r=p.locator('[data-return]').first();A.equal(await r.getAttribute('href'),'#later','explicit return to exact originating shelf');
 await keyTo(p,bk(p,b));await p.keyboard.press('Space');await state(p,b,false);await r.press('Enter');await p.waitForURL('**/#later');await p.waitForFunction(()=>document.querySelector('#content h2')?.textContent.includes('稍后')&&!document.querySelector('#content a[href^="#post/"]'));
 A.ok(await p.locator('#content :focus').count(),'removed row needs useful focus on return: '+await active(p));A.deepEqual(await ids(p),[]);await fit(p);
 await p.goBack();await p.locator('#search').waitFor();A.equal(await p.locator('#search').inputValue(),q);A.equal(await p.locator('#tagFilter').inputValue(),topic);A.equal(await p.getByRole('button',{name:cat,exact:true}).getAttribute('aria-pressed'),'true');
 await bk(p,a).click();await state(p,a,true);await m.check(p);await m.boot(p,'',true);await state(p,a,true);await state(p,b,false);await shelf(p);A.deepEqual(await ids(p),[a]);await checkRaw(p,[a]);await m.check(p);
 return {twins:[a,b],keyboard:['Tab','Enter','Space'],restored:'category+tag+query, twin B link; removed shelf item → visible content focus',reload:[a],startup:m.boots,interactionRequests:0};
}
async function hold(p){
 await p.evaluate(key=>{let signal;const ok=new Promise(x=>signal=x);navigator.locks.request(key,()=>new Promise(done=>{window.__release21=done;signal()}));return ok},KEY);
}
async function twinTabs(m,p){
 const other=await m.page();await Promise.all([state(p,a,false),state(other,b,false)]);
 // A third task holds the origin lock while both trusted clicks enter the queue; release after both.
 await hold(p);await Promise.all([bk(p,a).click(),bk(other,b).click()]);await p.evaluate(()=>__release21());
 await Promise.all([state(p,a,true),state(p,b,true),state(other,a,true),state(other,b,true)]);await checkRaw(p,[a,b]);
 await other.locator('#search').fill(q);await other.locator('#tagFilter').selectOption(topic);await other.getByRole('button',{name:cat,exact:true}).click();await other.locator('#search').focus();
 await bk(p,b).click();await state(other,b,false);A.ok(await other.locator('#search').evaluate(e=>e===document.activeElement),'cross-tab change stole filter focus');A.equal(await other.locator('#search').inputValue(),q);
 await hold(p);await Promise.all([bk(p,a).click(),bk(other,b).click()]);await p.evaluate(()=>__release21());await Promise.all([state(p,a,false),state(p,b,true),state(other,a,false),state(other,b,true)]);await checkRaw(other,[b]);
 // Both displayed buttons express the same end-state; serializing two requests is not permission to toggle twice.
 await hold(p);await Promise.all([bk(p,a).click(),bk(other,a).click()]);await p.evaluate(()=>__release21());await Promise.all([state(p,a,true),state(other,a,true)]);await checkRaw(p,[a,b]);
 await hold(p);await Promise.all([bk(p,a).click(),bk(other,a).click()]);await p.evaluate(()=>__release21());await Promise.all([state(p,a,false),state(other,a,false)]);await checkRaw(p,[b]);
 await shelf(p);await shelf(other);await other.locator('#content a[href="#post/'+b+'"]').focus();await bk(p,b).click();await other.waitForFunction(()=>!document.querySelector('#content a[href^="#post/"]'));A.deepEqual(await ids(other),[]);await checkRaw(other,[]);await m.check(p);await m.check(other);
 return {twoTabs:true,overlaps:['add A+add B','remove A+add B','both add A','both remove A'],remoteFilterFocus:true,removedInPeer:true,startup:m.boots,interactionRequests:0};
}
async function orphan(m,p){
 // A synthetic publication is retired between two local page loads. Reuse its catalog ID in neither notebook nor studio lookup.
 await bk(p,b).click();await state(p,b,true);await bk(p,a).click();await state(p,a,true);fixture=rows.filter(r=>r.id!==b);await m.boot(p,'',true);await shelf(p);A.deepEqual(await ids(p),[a]);A.equal(await bk(p,b).count(),0);await checkRaw(p,[a,b]);await noLeaks(p);
 const cleanup=p.locator('#content button').filter({hasText:/清理|清除.*失效|移除.*失效/});A.equal(await cleanup.count(),1,'offer explicit orphan cleanup');
 await cleanup.click();await p.waitForFunction(k=>!JSON.parse(localStorage.getItem(k)||'[]').includes('ra21-b'),KEY);await checkRaw(p,[a]);A.deepEqual(await ids(p),[a]);await m.check(p);fixture=rows;
 return {savedBeforeRetire:[b,a],afterReloadVisible:[a],orphanKeptUntilExplicitCleanup:true,startup:m.boots,interactionRequests:0};
}
async function orphanPrivacy(m,p){
 await shelf(p);await noLeaks(p);A.deepEqual(await ids(p),[a]);const html=await p.locator('#content').innerHTML();
 for(const forbidden of [priv,draft,'never-was-r21'])A.ok(!html.includes(forbidden),'orphan ID visible/leaked: '+forbidden);
 A.equal(await p.locator('#content a[href="#compose/'+draft+'"]').count(),0);
 const pre=JSON.stringify([a,priv,draft,'never-was-r21']);A.equal((await currentStore(p))[KEY],pre,'opening shelf must not auto-clean legacy input');A.deepEqual(await ops(p),[]);
 await m.check(p);return {invalidPrivateID:'not resolved/disclosed',unpublishedID:'not resolved/disclosed',passiveWriteCount:0,startup:m.boots,interactionRequests:0};
}
async function failed(m,p){
 const orig=(await currentStore(p))[KEY];await state(p,a,true);
 await p.evaluate(key=>__audit21.set({setItem:key,removeItem:key}),KEY);
 await bk(p,b).click();await p.waitForFunction(()=>/失败|无法|未能|未写入|未更改|不足|不可写/.test(document.querySelector('#laterStatus')?.innerText||''));await state(p,b,false);A.equal((await currentStore(p))[KEY],orig,'setItem failure preserves exact prior bytes');
 await bk(p,a).click();await p.waitForFunction(()=>__audit21.out.some(o=>o.method==='removeItem'&&o.key==='zx-read-later-v1'));
 await state(p,a,true);A.equal((await currentStore(p))[KEY],orig,'write failure preserves exact prior bytes');
 await p.evaluate(key=>__audit21.set({getItem:key}),KEY);await bk(p,b).click();
 await p.waitForFunction(()=>/不能|无法|不可|读取失败|未能读取|暂停/.test(document.querySelector('#content')?.innerText||''));
 A.equal(await p.evaluate(key=>__audit21.nativeRead(key),KEY),orig,'failed read then attempted save must not replace prior bytes');
 await shelf(p);A.ok(!await p.locator('#content a[href="#post/'+a+'"]').count()||await p.locator('#content').innerText().then(s=>/读取|上次|缓存/.test(s)));
 await p.evaluate(()=>__audit21.set({}));await m.boot(p,'',true);await shelfCurrent(p);A.deepEqual(await ids(p),[a]);await m.check(p);return {writeAndReadFailures:true,oldBytesPreserved:true,reloadRecovered:[a],startup:m.boots,interactionRequests:0};
}
async function shelfCurrent(p){await p.waitForFunction(()=>document.querySelector('#content h2')?.textContent.includes('稍后'))}
async function malformed(m,p){
 await shelf(p);await noLeaks(p);A.equal((await currentStore(p))[KEY],'{corrupt:');A.deepEqual(await ops(p),[]);A.ok(/不可|异常|损坏|无法|未能/.test(await p.locator('#content').innerText()),'malformed stored value visibly explained');await nav(p,'articles');
 const t=bk(p,b);if(await t.isEnabled())await t.click();await frame(p);A.equal((await currentStore(p))[KEY],'{corrupt:');await m.check(p);return {rawPreserved:true,noSilentRepair:true,startup:m.boots,interactionRequests:0};
}
const longRows=Array.from({length:30},(_,i)=>fac('long21-'+(i+1),'合成公开标题 '+(i+1),cat,[topic],q+' 目录对照'));
async function longReturn(m,p){
 await shelf(p);const last=longRows.at(-1).id;const target=card(p,last);await keyTo(p,target,p.locator('#laterHeading'));await p.keyboard.press('Enter');await p.locator('.article-title').waitFor();
 await keyTo(p,bk(p,last));await p.keyboard.press('Space');await state(p,last,false);await p.locator('a[data-return]').first().press('Enter');await p.waitForURL('**/#later');await p.locator('#laterHeading').waitFor();await frame(p);
 const rect=await p.evaluate(()=>{const a=document.activeElement,r=a.getBoundingClientRect();return {focused:a.tagName+':'+(a.id||a.getAttribute('href')),top:r.top,bottom:r.bottom,height:innerHeight,scrollY}});A.ok(rect.bottom>0&&rect.top<rect.height,'focus off-screen after returning from removed deep shelf item: '+JSON.stringify(rect));A.equal(rect.focused,'A:#post/long21-29','focused adjacent existing article');A.equal((await ids(p)).length,longRows.length-1);await m.check(p);return {rect,remaining:longRows.length-1,startup:m.boots,interactionRequests:0}
}
async function unavailable(m,p){
 const pre=await currentStore(p);await p.evaluate(()=>{const desc=Object.getOwnPropertyDescriptor(window,'localStorage');Object.defineProperty(window,'localStorage',{configurable:true,get(){throw new DOMException('synthetic denial','SecurityError')}});window.__restoreAPI21=()=>Object.defineProperty(window,'localStorage',desc)});
 await shelf(p);await p.waitForFunction(()=>/读取/.test(document.querySelector('#laterStatus')?.innerText||''));A.deepEqual(await ids(p),[]);await nav(p,'articles');A.deepEqual(await ids(p),sorted([a,b,c,d]));A.ok(await bk(p,a).isDisabled());await open(p,a);A.ok(await bk(p,a).isDisabled());await p.evaluate(()=>__restoreAPI21());A.deepEqual(await currentStore(p),pre);await shelf(p);A.deepEqual(await ids(p),[a]);await m.check(p);return {entireStorageGetterDeniedAfterStartup:true,publicReadingStillWorks:true,storedBytesPreserved:true,startup:m.boots,interactionRequests:0};
}
async function noLocks(m,p){
 await p.evaluate(()=>Object.defineProperty(navigator,'locks',{value:undefined,configurable:true}));
 const pre=(await currentStore(p))[KEY];await bk(p,b).click();await p.waitForFunction(()=>document.querySelector('#laterStatus')?.textContent.includes('Web Locks'));A.equal((await currentStore(p))[KEY],pre);
 await shelf(p);A.deepEqual(await ids(p),[a]);await open(p,a);await state(p,a,true);await m.check(p);return {readOnlyButReadable:true,startup:m.boots,interactionRequests:0};
}
const cases=[['storage-disabled',unavailable,{[KEY]:'[ "ra21-a" ]'}],['long-return',longReturn,{[KEY]:JSON.stringify(longRows.map(r=>r.id))}],['no-locks',noLocks,{[KEY]:'[ "ra21-a" ]'}],['passive',passive],['flow',flow],['tabs',twinTabs],['orphan',orphan],['scope',orphanPrivacy,{[KEY]:JSON.stringify([a,priv,draft,'never-was-r21'])}],['failure',failed,{[KEY]:'[ "ra21-a" ]'}],['malformed',malformed,{[KEY]:'{corrupt:'}]];
async function main(){
 server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname,relative=pathname==='/'?'index.html':decodeURIComponent(pathname.slice(1)),f=path.resolve(root,relative);
  if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);res.end();return}
  let body=fs.readFileSync(f);if(relative==='app.js'){let s=body.toString(),n=s.indexOf('const categories=');A.ok(s.startsWith('const initial=[')&&n>0,'fixture injection limited to bundled data declaration');body=Buffer.from('const initial='+JSON.stringify(fixture)+';\n'+s.slice(n))}
  res.writeHead(200,{'content-type':{'js':'application/javascript','css':'text/css','html':'text/html; charset=utf-8','webp':'image/webp'}[path.extname(relative).slice(1)]||'application/octet-stream','cache-control':'no-store'});res.end(body);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_BIN||process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
 console.log('versions '+JSON.stringify({browser:browser.version(),playwright:require('playwright/package.json').version,mode}));
 for(const width of widths)for(const [group,fn,extra] of mode==='baseline'?[['baseline',legacy]]:cases){
  if(only!=='all'&&only!==group)continue;fixture=group==='long-return'?longRows:rows;const m=await mk(width,extra);try{const p=await m.page();const detail=await fn(m,p);passes++;console.log(JSON.stringify({width,group,status:'PASS',detail}))}
  catch(e){fails++;console.log(JSON.stringify({width,group,status:'FAIL',error:e.message,at:e.stack.split('\n').slice(1,4)}))}finally{await m.ctx.close()}
 }
 console.log('summary '+JSON.stringify({passes,fails}));process.exitCode=fails?1:0;
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();server?.close()});
