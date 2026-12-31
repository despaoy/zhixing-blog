'use strict';
const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs');
const {chromium}=require('playwright');
const exe=process.env.CHROMIUM_PATH||undefined;
if(!process.argv[2]) throw Error('Pass the static dist directory as the first argument');
const root=path.resolve(process.argv[2]), mode=process.argv[3]||'base';
const cases=[],delay=ms=>new Promise(r=>setTimeout(r,ms));
const note='zx-drafts',art='zx-article-drafts-v1';
const noteRec={id:'local-old',title:'基线 N',category:'生活日常',summary:'S',body:'老笔记',tags:['旧'],date:'2026-12-18',local:true};
const artRec={id:'pub-old',title:'基线 A',category:'生活日常',summary:'S',body:'老文章',updated:'2026-12-18T00:00:00.000Z',revision:1};
const storage0=[JSON.stringify([noteRec]),JSON.stringify({version:1,articles:[artRec]})];
let server,browser,origin;
async function storage(tab){return await tab.evaluate(([n,a])=>[localStorage.getItem(n),localStorage.getItem(a)],[note,art]);}
const row=(kind,old)=>{const a=kind==='article';return{k:a?art:note,url:a?'#compose'+(old?'/pub-old':''):'#write'+(old?'/local-old':''),title:a?'#articleTitle':'#title',body:a?'#articleSource':'#body',save:a?'#articleSave':'#editor [type=submit]',cancel:a?'#articleCancel':'#cancelEdit',orig:old?(a?artRec.body:noteRec.body):''};};
async function setup(kind,old){
 const c=await browser.newContext(), w=await c.newPage(), p=await c.newPage(), d=row(kind,old);
 await w.goto(origin+'/#articles');await w.evaluate(([n,a,n0,a0])=>{localStorage.setItem(n,n0);localStorage.setItem(a,a0)},[note,art,...storage0]);
 await p.goto(origin+'/'+d.url);await p.locator(d.body).waitFor();await p.locator(d.body).click();
 return{p,w,c,d,kind,old};
}
async function dirty({p,d}){
 await p.locator(d.title).fill('未存 r12');await p.locator(d.body).click();await p.keyboard.press('ControlOrMeta+End');await p.keyboard.type(' UNSAVED-12');
 assert.equal(await p.evaluate(()=>navigator.userActivation.hasBeenActive),true);
}
async function hold({w,d}){
 await w.evaluate(k=>{navigator.locks.request(k,()=>new Promise(r=>{window.__release=r}));},d.k);
 await w.waitForFunction(()=>typeof window.__release==='function');
}
async function pending(x){await hold(x);await x.p.locator(x.d.save).click();await x.w.waitForFunction(k=>navigator.locks.query().then(q=>q.pending.some(e=>e.name===k)),x.d.k);}
async function unlock({w}){await w.evaluate(()=>{window.__release?.();delete window.__release;});}
async function native(x,what,choice,hook){
 const {p}=x;
 let phase='started',seen=[],doneDialog,res,err,closed=false,changed=false;
 const oldDoc=await p.evaluate(()=>window.__doc=Math.random());
 p.once('close',()=>closed=true);
 const on=async dialog=>{try{
  seen.push(dialog.type());if(hook)await hook(dialog);
  if(choice==='stay')await dialog.dismiss();else await dialog.accept();
 }catch(e){doneDialog=String(e)}};
 p.on('dialog',on);
 let op=(what==='reload'?p.reload({timeout:1350,waitUntil:'load'}):p.close({runBeforeUnload:true})).then(r=>{res=true},e=>{err=String(e)});
 if(what==='reload')await op;else{await op; const until=Date.now()+1800;while(!closed&&!seen.length&&Date.now()<until)await delay(15); if(seen.length&&choice==='go')await p.waitForEvent('close',{timeout:1600}).catch(()=>{});else if(seen.length)await delay(75);}
 p.off('dialog',on);
 if(!p.isClosed())changed=await p.evaluate(()=>window.__doc!==undefined?window.__doc:null).then(id=>id!==oldDoc).catch(()=>false);
 return{seen,closed:p.isClosed()||closed,changed:changed||closed,err,doneDialog};
}
async function expectStoreUnchanged(x) {assert.deepEqual(await storage(x.w),storage0);}
async function stored(x){
 const {p,w,kind}=x;
 await w.waitForFunction(([k,a])=>{let s=JSON.parse(localStorage[k]);return (a?s.articles:s).some(n=>n.title==='未存 r12')},[x.d.k,kind==='article'],{timeout:3000});
 const arr=await storage(w);const rows=JSON.parse(arr[kind==='article'?1:0]);
 const target=(kind==='article'?rows.articles:rows).find(n=>n.title==='未存 r12');
 assert.equal(target.body,x.d.orig+' UNSAVED-12');if(kind==='article')assert.equal(target.revision,x.old?2:1);assert.equal(arr[kind==='article'?0:1],storage0[kind==='article'?0:1]);
 await w.locator('#search').fill('未存 r12');assert.equal(await w.locator('#posts .post').count(),0);
}
async function test(name,kind,old,fn){
 if(process.env.PICK && !new RegExp(process.env.PICK).test(name))return; let x;try{x=await setup(kind,old);await fn(x);cases.push({name,ok:true});console.log('PASS',name);}catch(e){cases.push({name,ok:false,err:String(e)});console.log('FAIL',name,e.message);}finally{await x?.c.close();}
}
(async()=>{
 server=http.createServer((req,res)=>{if(req.url==='/separate.html'){res.setHeader('content-type','text/html; charset=UTF-8');res.end('<!doctype html><title>other document</title>other');return;}const f=path.join(root,new URL(req.url,'http://x').pathname.replace(/^\/$/,'index.html'));const ext=path.extname(f);res.setHeader('content-type',({'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css'})[ext]||'application/octet-stream');if(!fs.existsSync(f)){res.writeHead(404);res.end();return;}fs.createReadStream(f).pipe(res);});await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:exe,headless:true,...(mode==='bfcache'?{ignoreDefaultArgs:['--disable-back-forward-cache']}:{})});console.log('browser',await browser.version(),root);
 if(mode==='unchangedExit'){
 for(const kind of ['note','article'])for(const what of ['reload','close'])
  await test([kind,'same values queued, zero writes',what].join('/'),kind,true,async x=>{
   await pending(x);assert.equal(await x.p.evaluate(()=>navigator.userActivation.hasBeenActive),true);
   const r=await native(x,what,'go');console.log('unchanged',kind,what,r);assert.deepEqual(r.seen,[]);assert(r.changed);
   await unlock(x);await x.w.waitForFunction(()=>navigator.locks.query().then(q=>!q.held.length&&!q.pending.length));await expectStoreUnchanged(x);
   if(r.closed){x.p=await x.c.newPage();await x.p.goto(origin+'/'+x.d.url);}assert.equal(await x.p.locator(x.d.body).inputValue(),x.d.orig);
  });
 }else if(mode==='bfcache'){
 for(const kind of ['note','article'])for(const old of [false,true])for(const how of ['dirty','pending'])
  await test([kind,old?'edit':'new',how,'native cross-doc back'].join('/'),kind,old,async x=>{
     await dirty(x); if(how==='pending')await pending(x);let ev=[];
     await x.p.evaluate(()=>{window.__liveRef='original';window.addEventListener('pageshow',ev=>window.__restored=ev.persisted);});
     x.p.on('dialog',async d=>{ev.push(d.type());await d.accept()});
     await x.p.goto(origin+'/separate.html');assert.deepEqual(ev,['beforeunload']);
     if(how==='pending')await unlock(x);
     await x.p.goBack();await x.p.locator(x.d.body).waitFor();
     const details=await x.p.evaluate(()=>({sameDoc:window.__liveRef, persisted:window.__restored, reasons:performance.getEntriesByType('navigation')[0].notRestoredReasons}));console.log('backcache',kind,how,JSON.stringify(details));
     assert.equal(await x.p.locator(x.d.body).inputValue(),x.d.orig);await expectStoreUnchanged(x);
 });
 }else if(mode==='basepending'){
 for(const kind of ['note','article'])for(const old of [false,true])for(const what of ['reload','close'])
  await test([kind,old?'edit':'new','pending',what].join('/'),kind,old,async x=>{await dirty(x);await pending(x);
   const r=await native(x,what,'go');assert.deepEqual(r.seen,[]);assert(r.changed);await unlock(x);await x.w.waitForFunction(()=>navigator.locks.query().then(q=>!q.held.length&&!q.pending.length));await expectStoreUnchanged(x);});
 }else if(mode==='race'||mode==='calibraterace'){
 for(const kind of ['note','article'])for(const what of ['reload','close'])for(const choice of ['go','stay'])
  await test([kind,'pending-released-during-native-dialog',what,choice].join('/'),kind,true,async x=>{
   await dirty(x);await pending(x);
   if(mode==='calibraterace')await x.p.evaluate(()=>window.addEventListener('beforeunload',e=>{e.preventDefault();e.returnValue=true}));
   let lockState,bytesBeforeAnswer;
   const r=await native(x,what,choice,async()=>{
     await unlock(x);await delay(180);
     lockState=await x.w.evaluate(()=>navigator.locks.query());bytesBeforeAnswer=await storage(x.w);
   });
   console.log('race',kind,what,choice,'held while shown',lockState,'store changed before answer',JSON.stringify(bytesBeforeAnswer)!==JSON.stringify(storage0),r);
   assert.deepEqual(r.seen,['beforeunload']);assert.equal(r.changed,choice==='go');assert.deepEqual(bytesBeforeAnswer,storage0);
   if(choice==='go'){await x.w.waitForFunction(()=>navigator.locks.query().then(q=>!q.held.length&&!q.pending.length));await expectStoreUnchanged(x);}
   else {
    await x.w.waitForFunction(()=>navigator.locks.query().then(q=>!q.held.length&&!q.pending.length));
    await expectStoreUnchanged(x);assert.equal(await x.p.locator(x.d.save).isEnabled(),true);
    await x.p.locator(x.d.save).click();await stored(x);
   }
  });
 }else if(mode==='base'){
  for(const kind of ['note','article'])for(const old of [false,true])for(const what of ['reload','close'])
   await test([kind,old?'edit':'new','dirty',what].join('/'),kind,old,async x=>{await dirty(x);const r=await native(x,what,'stay');assert.equal(r.seen.length,0);assert(r.changed);await expectStoreUnchanged(x);if(!r.closed)assert.equal(await x.p.locator(x.d.body).inputValue(),x.d.orig);});
 } else if(mode==='matrix'){
 for(const kind of ['note','article'])for(const old of [false,true]){
  for(const what of ['reload','close'])for(const how of ['dirty','pending']){
   const id=[kind,old?'edit':'new',how,what];
   await test([...id,'leave'].join('/'),kind,old,async x=>{await dirty(x);if(how==='pending')await pending(x);await expectStoreUnchanged(x);const r=await native(x,what,'go');assert.deepEqual(r.seen,['beforeunload']);assert(r.changed,JSON.stringify(r));if(how==='pending')await unlock(x);if(r.closed){x.p=await x.c.newPage();await x.p.goto(origin+'/'+x.d.url);}
    assert.equal(await x.p.locator(x.d.body).inputValue(),x.d.orig);await expectStoreUnchanged(x);});
   await test([...id,'stay'].join('/'),kind,old,async x=>{await dirty(x);if(how==='pending')await pending(x);const r=await native(x,what,'stay');assert.deepEqual(r.seen,['beforeunload']);assert.equal(r.changed,false,JSON.stringify(r));assert.equal(await x.p.locator(x.d.body).inputValue(),x.d.orig+' UNSAVED-12');await expectStoreUnchanged(x);
    if(how==='pending'){
      assert.equal(await x.p.locator(x.d.save).isEnabled(),true);assert.equal(await x.p.locator(x.d.body).isEditable(),true);
      await x.p.locator(x.d.save).click();await x.w.waitForFunction(k=>navigator.locks.query().then(q=>q.pending.some(e=>e.name===k)),x.d.k);
      await unlock(x);
    }else await x.p.locator(x.d.save).click();await stored(x);
    await x.p.waitForFunction(()=>location.hash.startsWith('#post/')||location.hash.startsWith('#compose/')&&!document.querySelector('#articleSave')?.disabled);
    const clean=await native(x,what,'go');assert.deepEqual(clean.seen,[]);assert(clean.changed);});
  }
  for(const state of ['pristine','reverted','discarded','back-after-discard','offroute']){
   await test([kind,old?'edit':'new',state].join('/'),kind,old,async x=>{if(state==='pristine'){}
    else if(state==='reverted'){await x.p.keyboard.type('temporary');await x.p.locator(x.d.body).fill(x.d.orig);}
    else{await dirty(x);await x.p.locator(state==='offroute'?'a[href="#about"]':x.d.cancel).first().click();await x.p.locator(x.d.body).waitFor({state:'detached'});
     if(state==='back-after-discard'){await x.p.goBack();assert.equal(await x.p.locator(x.d.body).inputValue(),x.d.orig);}}
    const r=await native(x,'reload','go');assert.deepEqual(r.seen,[]);assert(r.changed);await expectStoreUnchanged(x);});
  }
 }}else throw Error('unknown probe mode: '+mode);
 console.log(JSON.stringify({total:cases.length,fail:cases.filter(x=>!x.ok)},null,2));process.exitCode=cases.some(x=>!x.ok)?1:0;
})().catch(e=>{console.error(e);process.exitCode=2;}).finally(async()=>{await browser?.close();server?.close();});
