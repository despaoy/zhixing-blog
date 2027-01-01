// #21: isolated synthetic articles/notes/drafts; no application fixture API.
// Record every request from before page creation. Each *real* load has its own
// warm-up window; never permit a second request in an interaction window.
const path=require('node:path'),{pathToFileURL}=require('node:url');
module.exports=({test,assert,getBrowser,getOrigin,note})=>{
 const key='zx-read-later-v1',notes='zx-drafts',studio='zx-article-drafts-v1',same='两份同名札记';
 const tag='合成专题',search='纸上地图',wall=JSON.stringify({id:'manga',auto:false});
 const pub=['a','b'].map((id,i)=>({id:'z21-'+id,title:same,body:search+'-'+id,summary:'公开摘要 '+id,tags:[tag],category:'技术学习',date:'2026-01-02'}));
 const privateRaw=JSON.stringify([{...note('hidden21',same),body:'PRIVATE_BODY_21',tags:['PRIVATE_TAG_21']}]);
 const draftRaw=JSON.stringify({version:1,articles:[{id:'pub-hidden21',revision:1,title:same,body:'UNPUBLISHED_21',
  category:'技术学习',summary:'草稿',updated:'2026-01-02T00:00:00.000Z'}]});
 const stored=p=>p.evaluate(k=>localStorage.getItem(k),key);
 const button=(p,id)=>p.locator('button[data-later="'+id+'"]');
 const link=(p,id)=>p.locator('a.post[href="#post/'+id+'"]');
 async function press(p,control,key){await control.focus();await p.keyboard.press(key)}
 const focused=(p,sel)=>p.waitForFunction(s=>document.activeElement?.matches(s),sel);
 const state=(p,id,pressed)=>p.waitForFunction(([s,v])=>document.querySelector('button[data-later="'+s+'"]')?.getAttribute('aria-pressed')===String(v),[id,pressed]);
 async function fixture(t,{width=1280,file=false,saved,publicRows=pub}={}){
  const origin=getOrigin(),start=file?pathToFileURL(path.resolve(__dirname,'../dist/index.html')).href:origin+'/';
  const entries=[[notes,privateRaw],[studio,draftRaw],['zx-wall-state',wall],...(saved!==undefined?[[key,saved]]:[])];
  const ctx=await getBrowser().newContext({viewport:{width,height:720},storageState:file?undefined:{cookies:[],origins:[{origin,localStorage:entries.map(([name,value])=>({name,value}))}]}});
  ctx.setDefaultTimeout(8000);t.after(()=>ctx.close());
  const journal=[],errors=[],fileWrites=[];
  ctx.on('request',r=>journal.push(r));ctx.on('page',p=>{
   p.on('pageerror',e=>errors.push(e.message));
   if(file)p.on('console',msg=>{
    const prefix='ZX21_FILE_STORAGE_WRITE:';
    if(msg.text().startsWith(prefix))fileWrites.push(JSON.parse(msg.text().slice(prefix.length)));
   });
  });
  await ctx.route(u=>u.origin!==origin&&u.protocol!=='file:',r=>r.abort());
  if(!file)await ctx.route(origin+'/app.js',async r=>{
   const res=await r.fetch();await r.fulfill({response:res,body:(await res.text()).replace('const categories=',()=> 'initial.unshift(...'+JSON.stringify(publicRows)+');\nconst categories=')});
  });
  await ctx.addInitScript(({entries,file})=>{
   if(file&&location.protocol==='file:'){
    // Capture all previous app keys before ANY fixture writes. file reload
    // may enter an empty browser-defined storage area, not lose only a
    // bookmark. Never silently reseed the previous notes/drafts on reload.
    const keys=['zx-drafts','zx-article-drafts-v1','zx-wall-state','zx-read-later-v1','zx-theme'];
    window.laterFileBeforeBoot=Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)]));
    if(location.hash==='#home')for(const [k,v]of entries){if(localStorage.getItem(k)===null)localStorage.setItem(k,v)}
    // Wallpaper is test-only startup setup; fix auto:false for a newly
    // empty scope as well, but never inject an older library.
    if(localStorage.getItem('zx-wall-state')===null)localStorage.setItem('zx-wall-state','{"id":"manga","auto":false}');
   }
   window.laterTestWrites=[];
   for(const method of ['setItem','removeItem','clear']){
    const orig=Storage.prototype[method];Storage.prototype[method]=function(...a){
     if(file&&location.protocol==='file:'&&(method==='clear'||['zx-drafts','zx-article-drafts-v1','zx-read-later-v1'].includes(a[0])))
      console.debug('ZX21_FILE_STORAGE_WRITE:'+JSON.stringify([method,...a]));
     laterTestWrites.push([method,...a]);return orig.apply(this,a);
    };
   }
  },{entries,file});
  let cursor=0;
  function quiet(){assert.deepEqual(errors,[]);assert.deepEqual(journal.slice(cursor).map(r=>[r.method(),r.url(),r.postData()]),[])}
  async function load(p,fn){
   quiet();const from=journal.length;await fn();await p.waitForLoadState('load');
   const wallURL=new URL('wallpapers/manga.webp',start).href;
   await p.waitForFunction(url=>document.getElementById('wallStatus')?.textContent==='当前壁纸：漫画手账'&&
    document.documentElement.style.getPropertyValue('--wall')==='url("wallpapers/manga.webp")'&&
    getComputedStyle(document.body).backgroundImage.includes('url("'+url+'")')&&
    (location.protocol==='file:'||performance.getEntriesByName(url,'resource').some(e=>e.responseEnd>0&&e.decodedBodySize>0)),wallURL);
   await p.evaluate(()=>new Promise(d=>requestAnimationFrame(()=>requestAnimationFrame(d))));
   const allow=new Map([[start,'document'],[wallURL,'image']]);
   for(const css of ['manga','note-render'])allow.set(new URL(css+'.css',start).href,'stylesheet');
   for(const js of ['vendor/markdown-it.min','vendor/katex.min','vendor/prism-notes.min','note-render','reading-chapters','article-backup','article-markdown-import','article-studio','app','wall'])
    allow.set(new URL(js+'.js',start).href,'script');
   const requests=journal.slice(from);
   for(const r of requests){
    assert.equal(allow.get(r.url()),r.resourceType(),'unknown startup request: '+r.url());assert.equal(r.method(),'GET');assert.equal(r.postData(),null);
    const res=await r.response();assert.ok(res?.ok(),r.url());assert.equal(await res.finished(),null);
   }
   assert.ok(requests.some(r=>r.url()===wallURL),'observed actual wallpaper response');
   // Baseline theme initialization predates #21; no other initial writes.
   assert.deepEqual(await p.evaluate(()=>laterTestWrites.splice(0)),[['setItem','zx-theme','light']]);
   cursor=journal.length;
  }
  async function open(hash){const p=await ctx.newPage();await load(p,()=>p.goto(start+'#'+hash));return p}
  async function sameStores(p){assert.deepEqual(await p.evaluate(([n,s])=>[localStorage.getItem(n),localStorage.getItem(s)],[notes,studio]),[privateRaw,draftRaw])}
  const writes=p=>p.evaluate(()=>laterTestWrites);
  return {open,load,quiet,sameStores,writes,fileWrites};
 }
 for(const width of [320,1280])test('read later: real keyboard, identical titles, scoped context and unsave/return at '+width+'px',async t=>{
  const f=await fixture(t,{width}),p=await f.open('articles'),a=pub[0].id,b=pub[1].id;
  const nav=id=>p.locator('[data-nav="'+id+'"]');
  await press(p,p.getByRole('button',{name:'技术学习',exact:true}),'Space');await p.locator('#tagFilter').selectOption(tag);
  await p.locator('#search').fill(search);assert.deepEqual(await p.locator('#posts h3').allTextContents(),[same,same]);
  assert.equal(await p.locator('a button,button a').count(),0);
  await press(p,link(p,a),'Enter');await focused(p,'.article-title');
  const back=p.locator('[data-return]').first();await press(p,back,'Enter');await focused(p,'a.post[href="#post/z21-a"]');
  assert.deepEqual(await f.writes(p),[],'pure browsing never saves');assert.equal(await stored(p),null);
  // Native tab order: the link opens the article; the next control only saves.
  await p.keyboard.press('Tab');await focused(p,'button[data-later="z21-a"]');await p.keyboard.press('Space');
  await state(p,a,true);await state(p,b,false);assert.equal(await stored(p),JSON.stringify([a]));
  assert.equal(new URL(p.url()).hash,'#articles');await focused(p,'button[data-later="z21-a"]');
  await press(p,nav('later'),'Enter');await focused(p,'#laterHeading');assert.equal(await p.locator('#laterCount').innerText(),'1 篇文章');
  assert.deepEqual(await p.locator('#laterEntries h3').allTextContents(),[same]);assert.ok(!(await p.locator('#content').innerHTML()).includes('hidden21'));
  await press(p,link(p,a),'Enter');await focused(p,'.article-title');await press(p,button(p,a),'Enter');await state(p,a,false);
  assert.equal(await back.getAttribute('href'),'#later');
  if(width===320)await press(p,back,'Enter');else await p.goBack();await focused(p,'#laterHeading');
  assert.equal(await p.locator('#laterCount').innerText(),'0 篇文章');assert.equal(await stored(p),null);
  await p.goBack();await p.locator('#posts mark').first().waitFor();assert.equal(await p.locator('#search').inputValue(),search);
  assert.equal(await p.locator('#tagFilter').inputValue(),tag);assert.equal(await p.getByRole('button',{name:'技术学习',exact:true}).getAttribute('aria-pressed'),'true');
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await press(p,link(p,b),'Enter');await focused(p,'.article-title');await press(p,button(p,b),'Space');await state(p,b,true);
  await press(p,back,'Enter');await focused(p,'a.post[href="#post/z21-b"]');
  await press(p,nav('notebook'),'Enter');await link(p,'hidden21').waitFor();assert.equal(await p.locator('button[data-later]').count(),0);
  await press(p,link(p,'hidden21'),'Enter');await focused(p,'.article-title');assert.equal(await p.locator('button[data-later]').count(),0);
  await press(p,nav('studio'),'Enter');const draft=p.locator('#articleDraftList a[href="#compose/pub-hidden21"]');
  await draft.waitFor();assert.equal(await draft.locator('h3').innerText(),same);assert.equal(await p.locator('button[data-later]').count(),0);
  await press(p,draft,'Enter');await p.locator('#articleTitle').waitFor();assert.equal(await p.locator('#articleTitle').inputValue(),same);
  assert.equal(await p.locator('button[data-later]').count(),0);
  await press(p,nav('later'),'Enter');await link(p,b).waitFor();assert.equal(await p.locator('a.post').count(),1);
  assert.deepEqual(await p.evaluate(()=>Object.keys(history.state)),['zxVisit']);
  await f.sameStores(p);f.quiet();assert.deepEqual(await f.writes(p),[['setItem',key,JSON.stringify([a])],['removeItem',key],['setItem',key,JSON.stringify([b])]]);
  await f.load(p,()=>p.reload());await link(p,b).waitFor();assert.deepEqual(await f.writes(p),[]);f.quiet();
 });
 for(const width of [320,1280])test('read later: after removing last of 30 deep entries, neighboring link has visible keyboard focus at '+width+'px',async t=>{
  const rows=Array.from({length:30},(_,i)=>({...pub[0],id:'deep21-'+i,title:'合成深层书架 '+i})),id=rows.at(-1).id;
  const f=await fixture(t,{width,publicRows:rows,saved:JSON.stringify(rows.map(r=>r.id))}),p=await f.open('later');
  const last=link(p,id);await last.focus();assert.ok(await p.evaluate(()=>scrollY>600));
  await p.keyboard.press('Enter');await focused(p,'.article-title');await press(p,button(p,id),'Space');await state(p,id,false);
  await press(p,p.locator('a[data-return]').first(),'Enter');await focused(p,'#laterEntries a.post[href="#post/deep21-28"]');
  assert.ok(await p.evaluate(()=>{const r=document.activeElement.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight}));
  assert.equal(await p.locator('#laterCount').innerText(),'29 篇文章');f.quiet();
 });
 test('read later: stale removed/public-private collision IDs are never resolved and cleanup is explicit',async t=>{
  const a=pub[0].id,saved=JSON.stringify([a,'gone21','hidden21','pub-hidden21']),f=await fixture(t,{saved}),p=await f.open('later');
  assert.equal(await p.locator('a.post').count(),1);assert.match(await p.locator('#laterEntries').innerText(),/3 条收藏不在/);
  assert.doesNotMatch(await p.locator('#laterEntries').innerHTML(),/hidden21|gone21|PRIVATE|UNPUBLISHED/);
  await f.load(p,()=>p.reload());assert.equal(await stored(p),saved);assert.deepEqual(await f.writes(p),[]);
  await press(p,p.locator('#clearMissingLater'),'Enter');await p.locator('#clearMissingLater').waitFor({state:'detached'});
  assert.deepEqual(JSON.parse(await stored(p)),[a]);await f.sameStores(p);f.quiet();
 });
 test('read later: real two-tab queued adds merge; same-ID intent is idempotent; shelf sync keeps focus',async t=>{
  const f=await fixture(t),p=await f.open('articles'),q=await f.open('articles'),a=pub[0].id,b=pub[1].id;
  // A background tab's DOM can change without another animation frame.
  // Match the same ID/aria value, not visibility/paint, on the 8s fixture deadline.
  const state=(page,id,pressed)=>page.locator('button[data-later="'+id+'"][aria-pressed="'+pressed+'"]').waitFor({state:'attached'});
  const pages=[p,q],queue=[];
  await Promise.all(pages.map(page=>page.evaluate(([k,x,y])=>{
   window.laterSyncEvents=[];
   // Registered after app boot. Observe real events and post-listener DOM;
   // the raw read can already be newer than a particular event's newValue.
   addEventListener('storage',e=>{if(e.key===k)laterSyncEvents.push({
    old:e.oldValue,value:e.newValue,trusted:e.isTrusted,local:e.storageArea===localStorage,source:e.url,
    raw:localStorage.getItem(k),visible:document.visibilityState,pressed:[x,y].map(id=>document.querySelector('button[data-later="'+id+'"]')?.getAttribute('aria-pressed'))
   })});
  },[key,a,b])));
  const snapshots=()=>Promise.all(pages.map(page=>page.evaluate(([k,x,y])=>({
   raw:localStorage.getItem(k),visible:document.visibilityState,focused:document.hasFocus(),
   pressed:[x,y].map(id=>document.querySelector('button[data-later="'+id+'"]')?.getAttribute('aria-pressed')),
   writes:laterTestWrites.slice(),events:laterSyncEvents.slice()
  }),[key,a,b])));
  // Check BOTH raw stores and all four buttons, plus exact successful writes
  // and their trusted peer events. Neither a late self-refresh nor a correct
  // final raw value alone can substitute for cross-document notification.
  async function checkStage(before,wanted,writeCount){
   const fresh=await t.waitFor(async()=>{
    const now=await snapshots(),delta=now.map((v,i)=>v.writes.slice(before[i].writes.length));
    const ev=now.map((v,i)=>v.events.slice(before[i].events.length));
    for(const v of now){
     assert.deepEqual(JSON.parse(v.raw).sort(),wanted);
     assert.deepEqual(v.pressed,[a,b].map(id=>String(wanted.includes(id))));
    }
    assert.equal(delta.flat().length,writeCount,'one real write per changed intent, no writes for a no-op');
    for(let i=0;i<2;i++){
     assert.deepEqual(ev[i].map(e=>[e.trusted,e.local,e.source,e.value]),delta[1-i].map(w=>[true,true,pages[1-i].url(),w[2]??null]));
     for(const w of delta[i])assert.deepEqual(w.slice(0,2),['setItem',key]);
    }
    // In a two-add transaction, event.oldValue is null for the first
    // write and the first writer's exact bytes for the second (either order).
    const transitions=ev.flat().map(e=>[e.old,e.value]);
    let raw=before[0].raw;assert.equal(raw,before[1].raw);
    for(let i=0;i<writeCount;i++){const n=transitions.findIndex(v=>v[0]===raw);assert.notEqual(n,-1);raw=transitions.splice(n,1)[0][1]}
    assert.deepEqual(transitions,[]);assert.equal(raw,now[0].raw);assert.equal(raw,now[1].raw);
    return now;
   },{timeout:8000,interval:40});
   return fresh;
  }
  async function gate(){
   await p.evaluate(k=>new Promise(held=>{navigator.locks.request(k,()=>new Promise(done=>{window.unlockLater=done;held()}))}),key);
  }
  async function queued(x,y){
   await gate();
   try{
    await Promise.all([button(p,x).click(),button(q,y).click()]);
    // Await the *resolved* lock snapshot in Node. A Promise object, even
    // one resolving false, is not proof of two genuine queued user intents.
    const ix=queue.push(null)-1;
    await t.waitFor(async()=>{
     const s=await p.evaluate(async k=>{
      const {held,pending}=await navigator.locks.query();
      return [held,pending].map(rows=>rows.filter(l=>l.name===k).map(l=>({client:l.clientId,mode:l.mode})));
     },key);
     queue[ix]=s; // keep the last unresolved snapshot in the failure report
     assert.equal(s[0].length,1);assert.equal(s[1].length,2);
     assert.ok(s.flat().every(l=>l.mode==='exclusive'&&l.client));
     assert.equal(new Set(s[1].map(l=>l.client)).size,2);
     assert.ok(s[1].some(l=>l.client===s[0][0].client));
    },{timeout:8000,interval:40});
   }finally{await p.evaluate(()=>window.unlockLater())}
  }
  try{
   const empty=await snapshots();
   await queued(a,b);await state(p,b,true);await state(q,a,true);
   assert.deepEqual(JSON.parse(await stored(p)).sort(),[a,b]);
   const both=await checkStage(empty,[a,b],2);
   await queued(a,a);await state(q,a,false);await state(p,a,false);
   assert.deepEqual(JSON.parse(await stored(q)),[b]);
   const one=await checkStage(both,[b],1);
   await queued(a,a);const restored=await checkStage(one,[a,b],1); // same-ID add
   await queued(a,a);await checkStage(restored,[b],1); // back to original shelf fixture
   await press(q,q.locator('[data-nav=later]'),'Enter');await focused(q,'#laterHeading');await link(q,b).focus();await focused(q,'#laterEntries a.post[href="#post/z21-b"]');
   await button(p,a).click();await link(q,a).waitFor();await focused(q,'a.post[href="#post/z21-b"]');
   await button(p,b).click();await link(q,b).waitFor({state:'detached'});
   assert.ok(await q.evaluate(()=>!!document.activeElement.closest('#laterEntries,#laterHeading')));
   await f.sameStores(p);await f.sameStores(q);f.quiet();
  }catch(error){
   t.diagnostic(JSON.stringify({queue,locks:await p.evaluate(()=>navigator.locks.query()),pages:await snapshots()}));throw error;
  }
 });
 for(const mode of ['malformed','wrong shape','read blocked','quota','no lock'])test('read later: '+mode+' protects stored bytes; public article remains readable',async t=>{
  const a=pub[0].id,b=pub[1].id,saved=mode==='malformed'?'[bad':mode==='wrong shape'?'{"unexpected":true}':JSON.stringify([b]);
  const f=await fixture(t,{saved}),p=await f.open('articles');
  if(mode==='read blocked'||mode==='quota')await p.evaluate(([k,m])=>{
   const method=m==='read blocked'?'getItem':'setItem',orig=Storage.prototype[method];
   Storage.prototype[method]=function(...a){if(a[0]===k)throw Error('synthetic storage fault');return orig.apply(this,a)};
   window.restoreLater=()=>{Storage.prototype[method]=orig};
  },[key,mode]);
  if(mode==='no lock')await p.evaluate(()=>Object.defineProperty(navigator,'locks',{value:undefined}));
  if(mode!=='malformed'&&mode!=='wrong shape')await button(p,a).click();
  await p.locator('#laterStatus').filter({hasText:mode==='no lock'?'Web Locks':mode==='quota'?'未更改':'无法读取'}).waitFor();
  if(mode==='malformed'||mode==='wrong shape'||mode==='read blocked')assert.equal(await button(p,a).isDisabled(),true);
  else await state(p,a,false);
  if(mode==='read blocked'||mode==='quota')await p.evaluate(()=>window.restoreLater());
  assert.equal(await stored(p),saved);await link(p,a).click();await p.locator('.article-title').waitFor();await f.sameStores(p);f.quiet();
 });
 test('read later: local file keyboard save, return, remove and measured reload scope at 320px',async t=>{
  const f=await fixture(t,{file:true,width:320}),p=await f.open('home'),id='rwkv-key';
  const add=async()=>{
   await press(p,button(p,id),'Space');await state(p,id,true);assert.equal(await stored(p),JSON.stringify([id]));
   await press(p,p.locator('[data-nav=later]'),'Enter');
   // The old home card has the same href. Wait for the actual target route
   // and its focused heading before activating the genuinely shelved link.
   await focused(p,'#laterHeading');
   assert.equal(new URL(p.url()).hash,'#later');
   await p.locator('#laterEntries a.post[href="#post/'+id+'"]').waitFor();
  };
  assert.ok(Object.values(await p.evaluate(()=>laterFileBeforeBoot)).every(v=>v===null),'actual first file document starts empty before fixtures');
  // Actual file same-document save/read/remove/Back are unconditional,
  // regardless of how this browser handles a document-level reload.
  await add();await press(p,link(p,id),'Enter');await focused(p,'.article-title');
  await press(p,button(p,id),'Enter');await state(p,id,false);assert.equal(await stored(p),null);
  const fileBack=p.locator('a[data-return]').first();assert.equal(await fileBack.getAttribute('href'),'#later');
  await press(p,fileBack,'Enter');await focused(p,'#laterHeading');
  assert.equal(await p.locator('#laterCount').innerText(),'0 篇文章');
  await press(p,p.locator('[data-nav=home]'),'Enter');await button(p,id).waitFor();
  await add();await f.sameStores(p);
  const expected={[notes]:privateRaw,[studio]:draftRaw,'zx-wall-state':wall,[key]:JSON.stringify([id]),'zx-theme':'light'};
  assert.deepEqual(await p.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)])),Object.keys(expected)),expected);
  const initialWrites=[['setItem',key,JSON.stringify([id])],['removeItem',key],['setItem',key,JSON.stringify([id])]];
  assert.deepEqual(f.fileWrites,initialWrites);
  await f.load(p,()=>p.reload());
  const observed=await p.evaluate(()=>laterFileBeforeBoot);
  if(Object.values(observed).every(v=>v===null)){
   // The whole prior store, including private/draft/theme/wall keys, is not
   // visible before any application script. This is not bookmark-only loss.
   // No phantom shelf item or disguised re-seed; the inaccessible store's
   // persistence elsewhere cannot be inferred from this empty document.
   assert.equal(await p.locator('a.post').count(),0);
   assert.equal(await p.locator('#laterCount').innerText(),'0 篇文章');
   assert.deepEqual(await p.evaluate(([n,s,k])=>[localStorage.getItem(n),localStorage.getItem(s),localStorage.getItem(k)],[notes,studio,key]),[null,null,null]);
   assert.deepEqual(f.fileWrites,initialWrites,'the app did not clear or overwrite old app keys during reload');
   t.diagnostic(JSON.stringify({entry:'file',reloadScope:'all-prior-app-keys-unavailable-before-boot',sameDocumentSaveReadRemove:true,
    originalNotesOrDraftsSeededOnReload:false,verifiedNoPhantomShelf:true}));
  }else{
   // Any partially present store still must preserve ALL previous bytes,
   // including the actual saved ID. Do not excuse a bookmark-only loss.
   assert.deepEqual(observed,expected);
   await link(p,id).waitFor();await state(p,id,true);
   await press(p,button(p,id),'Space');await link(p,id).waitFor({state:'detached'});assert.equal(await stored(p),null);
   assert.deepEqual(f.fileWrites,[...initialWrites,['removeItem',key]]);await f.sameStores(p);
   t.diagnostic(JSON.stringify({entry:'file',reloadScope:'retained-all-app-keys',restoredActualBookmark:true,sameDocumentSaveReadRemove:true}));
  }
  assert.equal(new URL(p.url()).protocol,'file:');f.quiet();
 });
};
