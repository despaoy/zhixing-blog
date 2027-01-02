// #21: isolated synthetic articles/notes/drafts; no application fixture API.
// Record every request from before page creation. Each *real* load has its own
// warm-up window; never permit a second request in an interaction window.
const path=require('node:path'),{pathToFileURL}=require('node:url');
const {readRaw}=require('./draft-idb-probe.cjs');
module.exports=({test,assert,getBrowser,getOrigin,note})=>{
 const key='zx-read-later-v1',notes='zx-drafts',studio='zx-article-drafts-v1',same='两份同名札记';
 const tag='合成专题',search='纸上地图',wall=JSON.stringify({id:'manga',auto:false});
 const pub=['a','b'].map((id,i)=>({id:'z21-'+id,title:same,body:search+'-'+id,summary:'公开摘要 '+id,tags:[tag],category:'技术学习',date:'2026-01-02'}));
 const privateRaw=JSON.stringify([{...note('hidden21',same),body:'PRIVATE_BODY_21',tags:['PRIVATE_TAG_21']}]);
 const draftRaw=JSON.stringify({version:1,articles:[{id:'pub-hidden21',revision:1,title:same,body:'UNPUBLISHED_21',
  category:'技术学习',summary:'草稿',updated:'2026-01-02T00:00:00.000Z'}]});
 // Independent browser API reader: do not call the production shelf reader
 // or create a record/schema while inspecting an untouched legacy store.
 function inspectShelf(){
  return new Promise((resolve,reject)=>{
   const req=indexedDB.open('zx-read-later-v2',1);let absent=false;
   req.onblocked=()=>reject(Error('probe blocked'));
   req.onupgradeneeded=()=>{absent=true;req.transaction.abort()};
   req.onerror=()=>absent&&req.error?.name==='AbortError'?resolve({exists:false,ids:null}):reject(req.error);
   req.onsuccess=()=>{const db=req.result,tx=db.transaction('shelf','readonly'),read=tx.objectStore('shelf').get('ids');
    tx.oncomplete=()=>{db.close();resolve({exists:true,ids:read.result??null})};
    tx.onabort=()=>{db.close();reject(tx.error)};
   };
  })
 }
 const inspect=p=>p.evaluate(inspectShelf);
 const legacy=p=>p.evaluate(k=>localStorage.getItem(k),key);
 const stored=async p=>{const v=await inspect(p);return v.ids===null?legacy(p):JSON.stringify(v.ids)};
 const commits=p=>p.evaluate(()=>laterTxWrites.map(x=>x));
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
  const journal=[],errors=[],fileWrites=[],fileCommits=[];
  ctx.on('request',r=>journal.push(r));ctx.on('page',p=>{
   p.on('pageerror',e=>errors.push(e.message));
   if(file)p.on('console',msg=>{
    const prefix='ZX21_FILE_STORAGE_WRITE:';
    if(msg.text().startsWith(prefix))fileWrites.push(JSON.parse(msg.text().slice(prefix.length)));
    const commitPrefix='ZX22_FILE_SHELF_COMMIT:';
    if(msg.text().startsWith(commitPrefix))fileCommits.push(JSON.parse(msg.text().slice(commitPrefix.length)));
   });
  });
  await ctx.route(u=>u.origin!==origin&&u.protocol!=='file:',r=>r.abort());
  if(!file)await ctx.route(origin+'/app.js',async r=>{
   const res=await r.fetch();await r.fulfill({response:res,body:(await res.text()).replace('const categories=',()=> 'initial.unshift(...'+JSON.stringify(publicRows)+');\nconst categories=')});
  });
  await ctx.addInitScript(({entries,file,probeSource})=>{
   if(file&&location.protocol==='file:'){
    // Capture all previous app keys before ANY fixture writes. file reload
    // may enter an empty browser-defined storage area, not lose only a
    // bookmark. Never silently reseed the previous notes/drafts on reload.
    const keys=['zx-drafts','zx-article-drafts-v1','zx-wall-state','zx-read-later-v1','zx-theme'];
    window.laterFileBeforeBoot=Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)]));
    window.laterFileDBBeforeBoot=(0,eval)('('+probeSource+')')();
    if(location.hash==='#home')for(const [k,v]of entries){if(localStorage.getItem(k)===null)localStorage.setItem(k,v)}
    // Wallpaper is test-only startup setup; fix auto:false for a newly
    // empty scope as well, but never inject an older library.
    if(localStorage.getItem('zx-wall-state')===null)localStorage.setItem('zx-wall-state','{"id":"manga","auto":false}');
   }
   window.laterTxWrites=[];window.laterTxAttempts=[];window.laterTxReads=[];window.laterUnexpectedWrites=[];
   const pendingPuts=new WeakMap(),transaction=IDBDatabase.prototype.transaction;
   IDBDatabase.prototype.transaction=function(...args){
    const tx=transaction.apply(this,args);
    if(this.name==='zx-read-later-v2'&&tx.mode==='readwrite'){
     const puts=[];pendingPuts.set(tx,puts);
     // Register before application handlers, so a receipt or notification
     // emitted by the app's completion callback can be checked against it.
     tx.addEventListener('complete',()=>{for(const entry of puts){
      laterTxWrites.push(entry);
      if(file)console.debug('ZX22_FILE_SHELF_COMMIT:'+JSON.stringify(entry));
     }});
    }
    return tx;
   };
   const get=IDBObjectStore.prototype.get;
   IDBObjectStore.prototype.get=function(k){
    const req=get.call(this,k);
    if(pendingPuts.has(this.transaction))req.addEventListener('success',()=>laterTxReads.push({key:k,previous:req.result??null}));
    return req;
   };
   const put=IDBObjectStore.prototype.put;
   IDBObjectStore.prototype.put=function(value,k){
    const puts=pendingPuts.get(this.transaction);
    if(puts){const entry=[this.name,k,structuredClone(value)];laterTxAttempts.push(entry);puts.push(entry)}
    return put.call(this,value,k);
   };
   for(const method of ['add','delete','clear']){
    const orig=IDBObjectStore.prototype[method];
    IDBObjectStore.prototype[method]=function(...args){if(this.transaction.db.name==='zx-read-later-v2')laterUnexpectedWrites.push([method,...args]);return orig.apply(this,args)};
   }
   window.laterTestWrites=[];
   for(const method of ['setItem','removeItem','clear']){
    const orig=Storage.prototype[method];Storage.prototype[method]=function(...a){
     if(file&&location.protocol==='file:'&&(method==='clear'||['zx-drafts','zx-article-drafts-v1','zx-read-later-v1'].includes(a[0])))
      console.debug('ZX21_FILE_STORAGE_WRITE:'+JSON.stringify([method,...a]));
     laterTestWrites.push([method,...a]);return orig.apply(this,a);
    };
   }
  },{entries,file,probeSource:inspectShelf.toString()});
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
   for(const css of ['manga','note-render','article-print'])allow.set(new URL(css+'.css',start).href,'stylesheet');
   for(const js of ['vendor/markdown-it.min','vendor/katex.min','vendor/prism-notes.min','article-bibliography','note-render','article-print','reading-chapters','draft-store','article-backup','article-markdown-import','article-reference-check','article-compare','article-versions','article-studio','excerpt-export','note-links','app','wall'])
    allow.set(new URL(js+'.js',start).href,'script');
   const requests=journal.slice(from);
   for(const r of requests){
    assert.equal(allow.get(r.url()),r.resourceType(),'unknown startup request: '+r.url());assert.equal(r.method(),'GET');assert.equal(r.postData(),null);
    const res=await r.response();assert.ok(res?.ok(),r.url());assert.equal(await res.finished(),null);
   }
   assert.ok(requests.some(r=>r.url()===wallURL),'observed actual wallpaper response');
   // Baseline theme initialization predates #21; no other initial writes.
   assert.deepEqual(await p.evaluate(()=>laterTestWrites.splice(0)),[['setItem','zx-theme','light']]);
   assert.deepEqual(await commits(p),[],'reading the initial page never puts a shelf record');
   assert.deepEqual(await p.evaluate(()=>laterUnexpectedWrites),[]);
   if(await p.locator('#laterStatus').count())await p.waitForFunction(()=>{
    const status=document.querySelector('#laterStatus');return status&&!status.textContent.includes('正在核对')&&
      ![...document.querySelectorAll('button[data-later]')].some(b=>b.textContent==='正在核对收藏')
   },null,{polling:30});
   cursor=journal.length;
  }
  async function open(hash){const p=await ctx.newPage();await load(p,()=>p.goto(start+'#'+hash));return p}
  async function sameStores(p){assert.deepEqual(await Promise.all([notes,studio].map(k=>readRaw(p,k))),[privateRaw,draftRaw]);assert.deepEqual(await p.evaluate(([n,s])=>[localStorage.getItem(n),localStorage.getItem(s)],[notes,studio]),[privateRaw,draftRaw])}
  const writes=p=>p.evaluate(()=>laterTestWrites);
  return {open,load,quiet,sameStores,writes,fileWrites,fileCommits};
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
  assert.deepEqual(await inspect(p),{exists:false,ids:null});assert.deepEqual(await commits(p),[]);
  // Native tab order: the link opens the article; the next control only saves.
  await p.keyboard.press('Tab');await focused(p,'button[data-later="z21-a"]');await p.keyboard.press('Space');
  await state(p,a,true);await state(p,b,false);assert.equal(await stored(p),JSON.stringify([a]));
  assert.equal(new URL(p.url()).hash,'#articles');await focused(p,'button[data-later="z21-a"]');
  await press(p,nav('later'),'Enter');await focused(p,'#laterHeading');assert.equal(await p.locator('#laterCount').innerText(),'1 篇文章');
  assert.deepEqual(await p.locator('#laterEntries h3').allTextContents(),[same]);assert.ok(!(await p.locator('#content').innerHTML()).includes('hidden21'));
  await press(p,link(p,a),'Enter');await focused(p,'.article-title');await press(p,button(p,a),'Enter');await state(p,a,false);
  assert.equal(await back.getAttribute('href'),'#later');
  if(width===320)await press(p,back,'Enter');else await p.goBack();await focused(p,'#laterHeading');
  assert.equal(await p.locator('#laterCount').innerText(),'0 篇文章');assert.equal(await stored(p),'[]');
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
  await f.sameStores(p);f.quiet();assert.deepEqual(await f.writes(p),[],'no localStorage writes for new shelf');
  assert.deepEqual(await commits(p),[['shelf','ids',[a]],['shelf','ids',[]],['shelf','ids',[b]]]);
  assert.equal(await legacy(p),null);
  await f.load(p,()=>p.reload());await link(p,b).waitFor();assert.deepEqual(await f.writes(p),[]);assert.deepEqual(await commits(p),[]);f.quiet();
 });
 for(const width of [320,1280])test('read later: after removing last of 30 deep entries, neighboring link has visible keyboard focus at '+width+'px',async t=>{
  const rows=Array.from({length:30},(_,i)=>({...pub[0],id:'deep21-'+i,title:'合成深层书架 '+i})),id=rows.at(-1).id;
  const f=await fixture(t,{width,publicRows:rows,saved:JSON.stringify(rows.map(r=>r.id))}),p=await f.open('later');
  const last=link(p,id);await last.focus();assert.ok(await p.evaluate(()=>scrollY>600));
  await p.keyboard.press('Enter');await focused(p,'.article-title');await press(p,button(p,id),'Space');await state(p,id,false);
  await press(p,p.locator('a[data-return]').first(),'Enter');await focused(p,'#laterEntries a.post[href="#post/deep21-28"]');
  assert.ok(await p.evaluate(()=>{const r=document.activeElement.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight}));
  assert.equal(await p.locator('#laterCount').innerText(),'29 篇文章');assert.deepEqual((await inspect(p)).ids,rows.slice(0,-1).map(r=>r.id));
  assert.deepEqual(await commits(p),[['shelf','ids',rows.slice(0,-1).map(r=>r.id)]]);assert.equal(await legacy(p),null);f.quiet();
 });
 test('read later: stale removed/public-private collision IDs are never resolved and cleanup is explicit',async t=>{
  const a=pub[0].id,saved=JSON.stringify([a,'gone21','hidden21','pub-hidden21']),f=await fixture(t,{saved}),p=await f.open('later');
  assert.equal(await p.locator('a.post').count(),1);assert.match(await p.locator('#laterEntries').innerText(),/3 条收藏不在/);
  assert.doesNotMatch(await p.locator('#laterEntries').innerHTML(),/hidden21|gone21|PRIVATE|UNPUBLISHED/);
  await f.load(p,()=>p.reload());assert.equal(await stored(p),saved);assert.deepEqual(await f.writes(p),[]);assert.deepEqual(await inspect(p),{exists:false,ids:null});
  await press(p,p.locator('#clearMissingLater'),'Enter');await p.locator('#clearMissingLater').waitFor({state:'detached'});
  assert.deepEqual(JSON.parse(await stored(p)),[a]);assert.deepEqual(await commits(p),[['shelf','ids',[a]]]);assert.equal(await legacy(p),null);await f.sameStores(p);f.quiet();
 });
 for(const first of ['natural','p','q'])test('read later: real two-tab queued adds merge; same-ID intent is idempotent; shelf sync keeps focus'+(first==='natural'?'':'; '+first+' first with stale localStorage cache model'),async t=>{
  const f=await fixture(t),p=await f.open('articles'),q=await f.open('articles'),a=pub[0].id,b=pub[1].id;
  // A background tab's DOM can change without another animation frame.
  // Match the same ID/aria value, not visibility/paint, on the 8s fixture deadline.
  const state=(page,id,pressed)=>page.locator('button[data-later="'+id+'"][aria-pressed="'+pressed+'"]').waitFor({state:'attached'});
  const pages=[p,q],queue=[];
  // Deliberately model a renderer retaining its *previous* localStorage
  // view until its own lock callback returns. This is not a claim to emulate
  // Edge internals. Keep native IDB and browser Web Locks entirely intact.
  if(first!=='natural')await Promise.all(pages.map(page=>page.evaluate(k=>{
   const get=Storage.prototype.getItem,request=navigator.locks.request.bind(navigator.locks);
   let active=false;window.laterStaleReads=[];window.laterStaleValue=null;
   Storage.prototype.getItem=function(name){if(active&&name===k){laterStaleReads.push(laterStaleValue);return laterStaleValue}return get.call(this,name)};
   navigator.locks.request=function(name,...args){
    if(name!==k)return request(name,...args);
    const callback=args.pop();
    // The harness's gate callback is identified separately from real clicks.
    if(window.laterFixtureGate)return request(name,...args,callback);
    return request(name,...args,async lock=>{active=true;try{return await callback(lock)}finally{active=false}});
   };
  },key)));

  await Promise.all(pages.map(page=>page.evaluate(()=>{
   // A native channel message is only an invalidation signal. Observe it
   // using a second real channel, not the app's handler or a fake event.
   window.laterSyncEvents=[];
   window.laterObserver=new BroadcastChannel('zx-read-later-v2');
   // The separate observer also sees this tab's own production channel; mark
   // outgoing messages independently to distinguish exact peer notifications.
   laterObserver.onmessage=e=>laterSyncEvents.push({trusted:e.isTrusted,origin:e.origin,data:e.data,visible:document.visibilityState});
   window.laterSent=[];const send=BroadcastChannel.prototype.postMessage;
   BroadcastChannel.prototype.postMessage=function(msg){if(this.name==='zx-read-later-v2')laterSent.push([msg,laterTxWrites.length]);return send.call(this,msg)};
  })));
  const snapshots=()=>Promise.all(pages.map(async page=>({
   raw:await stored(page),db:await inspect(page),...await page.evaluate(([x,y])=>({
    visible:document.visibilityState,focused:document.hasFocus(),pressed:[x,y].map(id=>document.querySelector('button[data-later="'+id+'"]')?.getAttribute('aria-pressed')),
    writes:laterTxWrites.slice(),attempts:laterTxAttempts.slice(),reads:laterTxReads.slice(),unexpected:laterUnexpectedWrites.slice(),events:laterSyncEvents.slice(),sent:laterSent.slice(),legacyWrites:laterTestWrites.slice()
   }),[a,b])
  })));
  // Check fresh independent transactional reads and committed put payloads.
  // Each successful change has one native notification; the idempotent
  // duplicate has neither a put attempt nor a notification.
  async function checkStage(before,wanted,writeCount){
   return t.waitFor(async()=>{
    const locks=await p.evaluate(async k=>{const x=await navigator.locks.query();return [...x.held,...x.pending].filter(l=>l.name===k)},key);
    assert.deepEqual(locks,[],'both queued intents settled before checking the stage');
    const now=await snapshots(),delta=now.map((v,i)=>v.writes.slice(before[i].writes.length));
    const ev=now.map((v,i)=>v.events.slice(before[i].events.length)),sent=now.map((v,i)=>v.sent.slice(before[i].sent.length));
    for(const v of now){
     assert.ok(v.db.exists);assert.deepEqual([...v.db.ids].sort(),wanted);
     assert.deepEqual(JSON.parse(v.raw).sort(),wanted);
     assert.deepEqual(v.pressed,[a,b].map(id=>String(wanted.includes(id))));
     assert.deepEqual(v.legacyWrites,[]);
     assert.deepEqual(v.attempts,v.writes,'no aborted/extra put attempt');assert.deepEqual(v.unexpected,[]);
    }
    assert.equal(delta.flat().length,writeCount,'one committed put per changed intent');
    for(let i=0;i<2;i++){
     assert.deepEqual(sent[i],delta[i].map((_,j)=>['changed',before[i].writes.length+j+1]));
     assert.deepEqual(ev[i].map(e=>[e.trusted,e.origin,e.data]),Array.from({length:writeCount},()=>[true,getOrigin(),'changed']));
     assert.ok(ev[i].every(e=>['visible','hidden'].includes(e.visible)));
    }
    const reads=now.map((v,i)=>v.reads.slice(before[i].reads.length));assert.deepEqual(reads.map(r=>r.length),[1,1]);
    const starting=before[0].db.ids;
    assert.equal(reads.flat().filter(r=>JSON.stringify(r.previous)===JSON.stringify(starting)).length,1,'first transaction reads previous committed state');
    const payloads=delta.flat().map(w=>{assert.deepEqual(w.slice(0,2),['shelf','ids']);return w[2]});
    if(writeCount===2){assert.equal(payloads.filter(ids=>ids.length===1).length,1);assert.equal(payloads.filter(ids=>ids.length===2).length,1)}
    else assert.deepEqual([...payloads[0]].sort(),wanted);
    assert.deepEqual([...payloads.find(ids=>ids.length===wanted.length)].sort(),wanted);
    assert.equal(reads.flat().filter(r=>JSON.stringify(r.previous)===JSON.stringify(payloads.find(ids=>ids.length===(writeCount===2?1:wanted.length)))).length,1,'second transaction reads first commit');
    return now;
   },{timeout:8000,interval:40});
  }
  async function gate(){
   await p.evaluate(k=>new Promise(held=>{
    window.laterFixtureGate=true;
    try{navigator.locks.request(k,()=>new Promise(done=>{window.unlockLater=done;held()}))}
    finally{window.laterFixtureGate=false}
   }),key);
  }
  async function queued(x,y){
   if(first!=='natural'){
    const stale=await stored(p);await Promise.all(pages.map(page=>page.evaluate(v=>window.laterStaleValue=v,stale)));
   }
   await gate();
   try{
    if(first==='natural')await Promise.all([button(p,x).click(),button(q,y).click()]);
    else{
     const [firstControl,secondControl]=first==='p'?[button(p,x),button(q,y)]:[button(q,y),button(p,x)];
     await firstControl.click();
     await t.waitFor(async()=>assert.equal(await p.evaluate(async k=>(await navigator.locks.query()).pending.filter(l=>l.name===k).length,key),1),{timeout:8000,interval:40});
     await secondControl.click();
    }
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
   if(first!=='natural'){
    const writer=first==='p'?0:1;
    assert.deepEqual(both[writer].writes,[['shelf','ids',[writer===0?a:b]]]);
    assert.deepEqual(both[1-writer].writes,[['shelf','ids',writer===0?[a,b]:[b,a]]]);
    const staleReads=await Promise.all(pages.map(page=>page.evaluate(()=>laterStaleReads)));
    assert.ok(staleReads[writer].length>=1&&staleReads[writer].every(v=>v===null));
    t.diagnostic(JSON.stringify({first,firstStageStaleLegacyReads:staleReads,transactionReads:both.map(v=>v.reads),commits:both.map(v=>v.writes)}));
   }
   await queued(a,a);await state(q,a,false);await state(p,a,false);
   assert.deepEqual(JSON.parse(await stored(q)),[b]);
   const one=await checkStage(both,[b],1);
   await queued(a,a);const restored=await checkStage(one,[a,b],1); // same-ID add
   await queued(a,a);await checkStage(restored,[b],1); // back to original shelf fixture
   await press(q,q.locator('[data-nav=later]'),'Enter');await focused(q,'#laterHeading');await link(q,b).focus();await focused(q,'#laterEntries a.post[href="#post/z21-b"]');
   await button(p,a).click();await link(q,a).waitFor();await focused(q,'a.post[href="#post/z21-b"]');
   await button(p,b).click();await link(q,b).waitFor({state:'detached'});
   assert.ok(await q.evaluate(()=>!!document.activeElement.closest('#laterEntries,#laterHeading')));
   await t.waitFor(async()=>{for(const v of await snapshots())assert.deepEqual(v.db.ids,[a])},{timeout:8000,interval:40});
   await f.sameStores(p);await f.sameStores(q);f.quiet();
  }catch(error){
   t.diagnostic(JSON.stringify({queue,locks:await p.evaluate(()=>navigator.locks.query()),pages:await snapshots()}));throw error;
  }
 });
 for(const mode of ['malformed','wrong shape','read blocked','quota','no lock'])test('read later: '+mode+' protects stored bytes; public article remains readable',async t=>{
  const a=pub[0].id,b=pub[1].id,saved=mode==='malformed'?'[bad':mode==='wrong shape'?'{"unexpected":true}':JSON.stringify([b]);
  const f=await fixture(t,{saved}),p=await f.open('articles');
  if(mode==='read blocked'||mode==='quota')await p.evaluate(([k,m])=>{
   if(m==='read blocked'){
    const orig=Storage.prototype.getItem;
    Storage.prototype.getItem=function(...a){if(a[0]===k)throw Error('synthetic legacy read fault');return orig.apply(this,a)};
    window.restoreLater=()=>{Storage.prototype.getItem=orig};
   }else{
    const orig=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...a){if(this.transaction.db.name==='zx-read-later-v2')throw new DOMException('synthetic quota','QuotaExceededError');return orig.apply(this,a)};
    window.restoreLater=()=>{IDBObjectStore.prototype.put=orig};
   }
  },[key,mode]);
  if(mode==='no lock')await p.evaluate(()=>Object.defineProperty(navigator,'locks',{value:undefined}));
  if(mode!=='malformed'&&mode!=='wrong shape')await button(p,a).click();
  await p.locator('#laterStatus').filter({hasText:mode==='no lock'?'Web Locks':mode==='quota'?'未更改':'无法读取'}).waitFor();
  if(mode==='malformed'||mode==='wrong shape'||mode==='read blocked')assert.equal(await button(p,a).isDisabled(),true);
  else await state(p,a,false);
  if(mode==='read blocked'||mode==='quota')await p.evaluate(()=>window.restoreLater());
  assert.equal(await stored(p),saved);assert.equal(await legacy(p),saved);assert.equal((await inspect(p)).ids,null);
  assert.deepEqual(await commits(p),[]);await link(p,a).click();await p.locator('.article-title').waitFor();await f.sameStores(p);f.quiet();
 });
 test('read later: migration commit-or-abort; retained legacy bytes never resurrect after empty shelf',async t=>{
  const a=pub[0].id,b=pub[1].id,saved=JSON.stringify([b]),f=await fixture(t,{saved}),p=await f.open('articles');
  assert.equal(await legacy(p),saved);assert.deepEqual(await inspect(p),{exists:false,ids:null});
  await p.evaluate(()=>{
   // The request genuinely succeeds, then the actual native transaction is
   // aborted. It must not retire legacy bytes or emit a committed receipt.
   const put=IDBObjectStore.prototype.put;
   IDBObjectStore.prototype.put=function(...args){
    const r=put.apply(this,args),tx=this.transaction;
    if(tx.db.name==='zx-read-later-v2')r.addEventListener('success',()=>tx.abort());
    return r;
   };
   window.undoAbort=()=>IDBObjectStore.prototype.put=put;
  });
  await button(p,a).click();await p.locator('#laterStatus').filter({hasText:'未更改'}).waitFor();
  await state(p,a,false);await state(p,b,true);assert.equal(await legacy(p),saved);
  assert.deepEqual(await inspect(p),{exists:true,ids:null});assert.deepEqual(await commits(p),[]);
  assert.deepEqual(await p.evaluate(()=>laterTxAttempts),[['shelf','ids',[b,a]]]);
  await p.evaluate(()=>{
   undoAbort();const remove=Storage.prototype.removeItem;
   Storage.prototype.removeItem=function(k){if(k==='zx-read-later-v1')throw new DOMException('test cleanup denied','SecurityError');return remove.call(this,k)};
  });
  await button(p,a).click();await state(p,a,true);await p.locator('#laterStatus').filter({hasText:'尚未清理'}).waitFor();
  assert.deepEqual(await inspect(p),{exists:true,ids:[b,a]});assert.equal(await legacy(p),saved);
  await button(p,b).click();await state(p,b,false);await button(p,a).click();await state(p,a,false);
  assert.deepEqual(await inspect(p),{exists:true,ids:[]});assert.equal(await legacy(p),saved);
  assert.deepEqual(await commits(p),[['shelf','ids',[b,a]],['shelf','ids',[a]],['shelf','ids',[]]]);
  await f.load(p,()=>p.reload());await state(p,a,false);await state(p,b,false);
  const q=await f.open('later');assert.equal(await q.locator('#laterCount').innerText(),'0 篇文章');
  assert.equal(await legacy(q),saved);assert.deepEqual(await inspect(q),{exists:true,ids:[]});assert.deepEqual(await commits(q),[]);
  await f.sameStores(p);await f.sameStores(q);f.quiet();
 });
 test('read later: authoritative IDB inaccessible never writes fallback, including recovery of return focus',async t=>{
  const a=pub[0].id,b=pub[1].id,f=await fixture(t,{saved:JSON.stringify([b])}),p=await f.open('articles');
  await button(p,a).click();await state(p,a,true);assert.deepEqual(await inspect(p),{exists:true,ids:[b,a]});
  await press(p,p.locator('[data-nav=later]'),'Enter');await focused(p,'#laterHeading');await link(p,a).waitFor();
  await press(p,link(p,a),'Enter');await focused(p,'.article-title');
  await p.evaluate(()=>{
   const open=IDBFactory.prototype.open;
   IDBFactory.prototype.open=function(name,...args){if(name==='zx-read-later-v2')throw new DOMException('unavailable','SecurityError');return open.call(this,name,...args)};
   window.restoreIDB=()=>IDBFactory.prototype.open=open;
  });
  // A new real reader route triggers the blocked read; no writes are allowed.
  await p.goto(getOrigin()+'/#post/'+b);await p.locator('#laterStatus').filter({hasText:'无法读取'}).waitFor();
  assert.ok(await button(p,b).isDisabled());assert.equal(await legacy(p),null);
  assert.deepEqual(await commits(p),[['shelf','ids',[b,a]]]);
  // Return first to A and then its actual shelf visit after restoring access.
  await p.goBack();await p.locator('#laterStatus').filter({hasText:'无法读取'}).waitFor();
  await p.evaluate(()=>restoreIDB());await p.goBack();await focused(p,'#laterEntries a.post[href="#post/z21-a"]');
  assert.deepEqual(await inspect(p),{exists:true,ids:[b,a]});await f.sameStores(p);f.quiet();
 });
 test('read later: future/invalid IDB bytes are read-only rather than importing a valid old shelf',async t=>{
  const a=pub[0].id,b=pub[1].id,saved=JSON.stringify([b]),f=await fixture(t,{saved}),p=await f.open('articles');
  await p.evaluate(()=>new Promise((resolve,reject)=>{
   const req=indexedDB.open('zx-read-later-v2',1);req.onupgradeneeded=()=>req.result.createObjectStore('shelf');
   req.onerror=()=>reject(req.error);req.onsuccess=()=>{
    const db=req.result,tx=db.transaction('shelf','readwrite');tx.objectStore('shelf').put({future:2,ids:['z21-a']},'ids');
    tx.oncomplete=()=>{db.close();resolve()};
   };
  }));
  await press(p,p.locator('[data-nav=later]'),'Enter');await p.locator('#laterStatus').filter({hasText:'无法读取'}).waitFor();
  assert.equal(await p.locator('#laterEntries a.post').count(),0);assert.equal(await legacy(p),saved);
  assert.deepEqual(await inspect(p),{exists:true,ids:{future:2,ids:[a]}});
  await press(p,p.locator('[data-nav=articles]'),'Enter');await p.locator('#posts h3').first().waitFor();assert.ok(await button(p,a).isDisabled());
  await press(p,link(p,a),'Enter');await focused(p,'.article-title');assert.ok(await button(p,a).isDisabled());
  assert.deepEqual(await commits(p),[['shelf','ids',{future:2,ids:[a]}]],'only the test-injected invalid record was written');
  await f.sameStores(p);f.quiet();
 });
 test('read later: missed live notification rechecks on real navigation without rewriting any shelf bytes',async t=>{
  const a=pub[0].id,b=pub[1].id,f=await fixture(t),p=await f.open('articles'),q=await f.open('articles');
  await p.evaluate(()=>{
   const send=BroadcastChannel.prototype.postMessage;
   BroadcastChannel.prototype.postMessage=function(data){if(this.name==='zx-read-later-v2')return;return send.call(this,data)};
  });
  await button(p,a).click();await state(p,a,true);
  assert.deepEqual(await inspect(q),{exists:true,ids:[a]});
  // Recovery is not dependent on fake storage events or an extra write.
  await press(q,q.locator('[data-nav=later]'),'Enter');
  // The catalogue still contains the same href during the route handoff.
  // Scope the original link assertion to the mounted shelf, whose count is
  // updated by the same authoritative render. Do not accept the old list.
  await q.locator('#laterHeading').waitFor();
  await q.locator('#laterEntries a.post[href="#post/'+a+'"]').waitFor();
  assert.equal(await q.locator('#laterCount').innerText(),'1 篇文章');
  assert.deepEqual(await commits(q),[]);assert.deepEqual(await commits(p),[['shelf','ids',[a]]]);
  await f.sameStores(p);await f.sameStores(q);f.quiet();
 });
 test('read later: a silently restored saved article regains its return focus after the authoritative read',async t=>{
  const a=pub[0].id,b=pub[1].id,f=await fixture(t),p=await f.open('articles'),q=await f.open('articles');
  await button(p,a).click();await state(p,a,true);await button(p,b).click();await state(p,b,true);
  await press(q,q.locator('[data-nav=later]'),'Enter');await focused(q,'#laterHeading');await link(q,a).waitFor();await link(q,b).waitFor();
  await press(q,link(q,a),'Enter');await focused(q,'.article-title');
  await button(p,a).click();await state(p,a,false);await state(q,a,false);
  await p.evaluate(()=>{
   const send=BroadcastChannel.prototype.postMessage;
   BroadcastChannel.prototype.postMessage=function(msg){if(this.name==='zx-read-later-v2')return;return send.call(this,msg)};
  });
  await button(p,a).click();await state(p,a,true);assert.deepEqual((await inspect(q)).ids,[b,a]);
  assert.equal(await button(q,a).getAttribute('aria-pressed'),'false','reader deliberately missed the native signal');
  await q.goBack();await focused(q,'#laterEntries a.post[href="#post/z21-a"]');
  assert.deepEqual((await inspect(q)).ids,[b,a]);assert.deepEqual(await commits(q),[]);
  await f.sameStores(p);await f.sameStores(q);f.quiet();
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
  await press(p,button(p,id),'Enter');await state(p,id,false);assert.equal(await stored(p),'[]');
  const fileBack=p.locator('a[data-return]').first();assert.equal(await fileBack.getAttribute('href'),'#later');
  await press(p,fileBack,'Enter');await focused(p,'#laterHeading');
  assert.equal(await p.locator('#laterCount').innerText(),'0 篇文章');
  await press(p,p.locator('[data-nav=home]'),'Enter');await button(p,id).waitFor();
  await add();await f.sameStores(p);
  const expected={[notes]:privateRaw,[studio]:draftRaw,'zx-wall-state':wall,[key]:null,'zx-theme':'light'};
  assert.deepEqual(await p.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)])),Object.keys(expected)),expected);
  const initialWrites=[['shelf','ids',[id]],['shelf','ids',[]],['shelf','ids',[id]]];
  assert.deepEqual(f.fileCommits,initialWrites);assert.deepEqual(f.fileWrites,[]);
  assert.deepEqual(await inspect(p),{exists:true,ids:[id]});
  await f.load(p,()=>p.reload());
  const observed=await p.evaluate(()=>laterFileBeforeBoot),db=await p.evaluate(()=>laterFileDBBeforeBoot);
  const isolated=Object.values(observed).every(v=>v===null);
  if(isolated){
   assert.deepEqual(await p.evaluate(([n,s,k])=>[localStorage.getItem(n),localStorage.getItem(s),localStorage.getItem(k)],[notes,studio,key]),[null,null,null]);
  }else assert.deepEqual(observed,expected);
  if(!db.exists){
   assert.ok(isolated,'do not excuse bookmark-only loss while the prior local app store is still visible');
   // A browser-scoped missing database is not an in-database missing record.
   // Verify the whole DB was absent from an independent pre-app probe.
   assert.deepEqual(db,{exists:false,ids:null});
   assert.deepEqual(await inspect(p),db);
   assert.equal(await p.locator('a.post').count(),0);assert.equal(await p.locator('#laterCount').innerText(),'0 篇文章');
   assert.deepEqual(f.fileCommits,initialWrites);
  }else{
   assert.deepEqual(db,{exists:true,ids:[id]});await link(p,id).waitFor();await state(p,id,true);
   await press(p,button(p,id),'Space');await link(p,id).waitFor({state:'detached'});assert.equal(await stored(p),'[]');
   assert.deepEqual(f.fileCommits,[...initialWrites,['shelf','ids',[]]]);
  }
  assert.deepEqual(f.fileWrites,[],'no legacy write or clear during file navigation/reload');
  if(!isolated)await f.sameStores(p);
  t.diagnostic(JSON.stringify({entry:'file',localStorageScope:isolated?'all-prior-keys-unavailable':'retained',indexedDBScope:db.exists?'restored-record':'whole-database-unavailable-before-boot',sameDocumentSaveReadRemove:true}));
  assert.equal(new URL(p.url()).protocol,'file:');f.quiet();
 });
};
