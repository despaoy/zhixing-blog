// Native document reload/close, not dispatchEvent("beforeunload"). Only local,
// synthetic records. A second real page owns the lock and inspects both stores.
'use strict';
const fs = require('node:fs');
module.exports = ({test,assert,isolated,go,note}) => {
 const keys=['zx-drafts','zx-article-drafts-v1'];
 const n={...note('local-exit','原笔记'),body:'笔记原文\r\n结尾'};
 const a={id:'pub-exit',title:'原文章',category:'分类',summary:'摘要',body:'文章原文\r\n结尾',revision:2,updated:'2026-12-31'};
 const initial=[JSON.stringify([n]),JSON.stringify({version:1,articles:[a]})];
 const stores=page=>page.evaluate(ks=>ks.map(k=>localStorage.getItem(k)),keys);
 async function setup(t,article,existing,noLock=false){
  const {context,page:observer}=await isolated(t);
  if(noLock)await context.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined}));
  await observer.evaluate(([ks,vs])=>ks.forEach((k,i)=>localStorage.setItem(k,vs[i])),[keys,initial]);
  const p=await context.newPage(), base=article?a:n,route='#'+(article?'compose':'write')+(existing?'/'+base.id:'');
  await go(p,route);
  const title=article?'#articleTitle':'#title',body=article?'#articleSource':'#body',submit=article?'#articleSave':'#editor button[type=submit]';
  const original=existing?base.body.replace(/\r\n/g,'\n'):'';
  await p.locator(title).click(); // genuine sticky user activation, even for clean tests
  assert.ok(await p.evaluate(()=>navigator.userActivation.hasBeenActive));
  return {p,observer,context,base,title,body,submit,route,original};
 }
 const dirty=async f=>{await f.p.locator(f.title).fill('未提交的标题');await f.p.locator(f.body).fill('未提交的正文');};
 async function block(f,article){const k=keys[+article];
  await f.observer.evaluate(k=>{navigator.locks.request(k,()=>new Promise(r=>window.releaseTestLock=r)).then(()=>window.testLockReleased=true);},k);
  await f.observer.waitForFunction(()=>typeof window.releaseTestLock==='function');
  await enqueue(f,article);
 }
 async function enqueue(f,article){
  await f.p.locator(f.submit).click();
  await f.observer.waitForFunction(async k=>(await navigator.locks.query()).pending.some(l=>l.name===k),keys[+article]);
 }
 async function unlock(f){
  await f.observer.evaluate(()=>window.releaseTestLock());
  await f.observer.waitForFunction(()=>window.testLockReleased===true,null,{timeout:5000});
 }
 async function barrier(f,article){
  // Barrier behind earlier queued requests. Do not merely sleep before reading.
  await f.observer.evaluate(k=>navigator.locks.request(k,()=>{}),keys[+article]);
 }
 async function attempt(p,op,stay,whileDialog){
  const cdp=op==='reload'?await p.context().newCDPSession(p):null;
  const reply=p.waitForEvent('dialog',{timeout:5000}).then(async d=>{
   try{assert.equal(d.type(),'beforeunload');if(whileDialog)await whileDialog();}
   finally{await (stay?d.dismiss():d.accept());}
  });
  const end=stay?null:p.waitForEvent(op==='close'?'close':'domcontentloaded',{timeout:7000});
  try{await Promise.all([reply,end,cdp?cdp.send('Page.reload'):p.close({runBeforeUnload:true})]);}
  finally{if(cdp)await cdp.detach();}
 }
 async function noPrompt(p,op){
  // Accept unexpected dialogs so a regression fails an assertion, not by hanging.
  await p.locator('#crumb').click(); // no-dialog control must not pass just because activation was absent
  assert.ok(await p.evaluate(()=>navigator.userActivation.hasBeenActive));
  const seen=[], record=d=>{seen.push(d.type());return d.accept();};
  p.on('dialog',record);
  try{if(op==='reload')await p.reload();else await Promise.all([p.waitForEvent('close'),p.close({runBeforeUnload:true})]);}
  finally{p.off('dialog',record);}
  assert.deepEqual(seen,[]);
 }
 for(const article of [false,true])for(const existing of [false,true])for(const queued of [false,true])for(const op of ['reload','close']){
  test('editor exit: '+[article?'article':'note',existing?'edit':'new',queued?'queued':'dirty',op].join(' '),async t=>{
   const f=await setup(t,article,existing);
   await dirty(f);if(queued)await block(f,article);
   const node=await f.p.locator(f.body).elementHandle();
   await attempt(f.p,op,true);
   assert.ok(await node.evaluate(el=>el.isConnected));assert.equal(await f.p.locator(f.body).inputValue(),'未提交的正文');
   if(queued){
    assert.ok(await f.p.locator(f.submit).isEnabled());
    await f.p.getByRole('status').filter({hasText:'请再次点击保存'}).waitFor();
    await f.p.locator(f.body).fill('已撤回后继续编辑');
    await enqueue(f,article); // an explicit, distinct second save

   }else{
    await f.p.locator(f.body).press('End');await f.p.keyboard.insertText('继续写');
    assert.equal(await f.p.locator(f.body).inputValue(),'未提交的正文继续写');
   }
   assert.deepEqual(await stores(f.observer),initial);
   await attempt(f.p,op,false,queued?()=>unlock(f):null);
   if(queued)await barrier(f,article);
   let reopened=f.p;if(op==='close'){reopened=await f.context.newPage();await go(reopened,f.route);}
   assert.equal(await reopened.locator(f.body).inputValue(),f.original);
   assert.equal(await reopened.locator(f.title).inputValue(),existing?f.base.title:'');
   assert.deepEqual(await stores(f.observer),initial);
  });
 }
 for(const article of [false,true])for(const op of ['reload','close']){
  test('editor exit: unchanged pending '+[article?'article':'note',op].join(' '),async t=>{
   const f=await setup(t,article,true);
   await block(f,article); // a genuine queued submit with NO changed field
   await noPrompt(f.p,op);
   await unlock(f);await barrier(f,article); // release only after departure
   assert.deepEqual(await stores(f.observer),initial); // no revision/date/write
   if(op==='reload')assert.equal(await f.p.locator(f.body).inputValue(),f.original);
  });
 }
 // A different document is not a hash route. A true Back may restore form
 // control state independently of JS storage or this app's history snapshot.
 for(const article of [false,true])for(const existing of [false,true])for(const queued of [false,true]){
  test('editor exit: native document Back after explicit leave '+[article?'article':'note',existing?'edit':'new',queued?'queued':'dirty'].join(' '),async t=>{
   const f=await setup(t,article,existing);await dirty(f);
   if(queued)await block(f,article);
   const reply=f.p.waitForEvent('dialog',{timeout:5000}).then(async d=>{
    try{assert.equal(d.type(),'beforeunload');if(queued)await unlock(f);}finally{await d.accept();}
   });
   const away=new URL('/index.html?outside-editor',f.p.url()).href;
   await Promise.all([reply,f.p.goto(away)]);assert.equal(f.p.url(),away);
   if(queued)await barrier(f,article);
   await f.p.goBack();await f.p.locator(f.body).waitFor();
   assert.equal(await f.p.locator(f.title).inputValue(),existing?f.base.title:'');
   assert.equal(await f.p.locator(f.body).inputValue(),f.original);
   assert.deepEqual(await stores(f.observer),initial);await noPrompt(f.p,'reload');
  });
 }
 for(const article of [false,true]){
  test('editor exit: queued '+(article?'article':'note')+' unlock during stay, explicit retry only',async t=>{
   const f=await setup(t,article,true);await dirty(f);await block(f,article);
   await attempt(f.p,'reload',true,()=>unlock(f));await barrier(f,article);
   assert.deepEqual(await stores(f.observer),initial);
   await f.p.getByRole('status').filter({hasText:'请再次点击保存'}).waitFor();
   assert.ok(await f.p.locator(f.body).isEditable());await f.p.locator(f.submit).click();
   if(article)await f.p.locator('#studioStatus').filter({hasText:'已保存到当前入口'}).waitFor();
   else await f.p.waitForURL('**/#post/'+n.id);
   const saved=await stores(f.observer);
   assert.equal(saved[+!article],initial[+!article]);const changed=JSON.parse(saved[+article]);
   const row=(article?changed.articles:changed)[0];assert.equal(row.body,'未提交的正文');assert.equal(row.title,'未提交的标题');
   await noPrompt(f.p,'reload');await go(f.p,f.route);assert.equal(await f.p.locator(f.body).inputValue(),row.body);
   await f.p.locator(f.body).fill('可继续修改');await attempt(f.p,'close',false);
   assert.deepEqual(await stores(f.observer),saved);
  });
  for(const existing of [false,true]){
   test('editor exit: clean, reverted, explicitly cancelled and saved '+[article?'article':'note',existing?'edit':'new'].join(' '),async t=>{
    const f=await setup(t,article,existing);await noPrompt(f.p,'reload');
    // Metadata-only edits count, including a category change. Returning to the
    // ORIGINAL UI value (including normalized CRLF) should disarm the guard.
    const metadata=f.p.locator(article?'#articleCategory':'#category'),was=await metadata.inputValue();
    if(article)await metadata.fill(was+'新');else await metadata.selectOption({label:was==='日常思考'?'科研笔记':'日常思考'});
    await attempt(f.p,'reload',true);
    if(article)await metadata.fill(was);else await metadata.selectOption(was);
    await noPrompt(f.p,'reload');
    await dirty(f);await f.p.locator(article?'#articleCancel':'#cancelEdit').click();await f.p.waitForURL(article?'**/#studio':'**/#articles');
    await f.p.goBack();assert.equal(await f.p.locator(f.body).inputValue(),f.original);await noPrompt(f.p,'reload');
    assert.deepEqual(await stores(f.observer),initial);
    await dirty(f);await f.p.locator(f.submit).click();
    if(article&&existing)await f.p.locator('#studioStatus').filter({hasText:'已保存到当前入口'}).waitFor();
    else await f.p.waitForURL(article?'**/#compose/*':'**/#post/*');
    const saved=await stores(f.observer);const rows=JSON.parse(saved[+article]);
    assert.equal((article?rows.articles:rows)[0].body,'未提交的正文');
    assert.equal(saved[+!article],initial[+!article]);await noPrompt(f.p,'close');
   });
  }
 }
 test('editor exit: no-lock article failure remains protected; accepted close did not save',async t=>{
  const f=await setup(t,true,true,true);await dirty(f);await f.p.locator(f.submit).click();
  await f.p.locator('#studioError').filter({hasText:'缺少 Web Locks'}).waitFor();
  await attempt(f.p,'close',true);assert.ok(await f.p.locator(f.body).isEditable());
  await attempt(f.p,'close',false);assert.deepEqual(await stores(f.observer),initial);
 });
 test('editor exit: single-page note, clean submission and last local copy after observed overwrite',async t=>{
  const f=await setup(t,false,true,true);await dirty(f);
  f.p.once('dialog',d=>d.accept());await f.p.locator(f.submit).click();
  await f.p.locator('#saveStatus').filter({hasText:'本页已提交保存'}).waitFor();
  const saved=await stores(f.observer);assert.equal(JSON.parse(saved[0])[0].body,'未提交的正文');
  // Reload of a submitted local copy alone must not warn. Re-submit so the
  // new mount holds the actual version written by this tab.
  await noPrompt(f.p,'reload');await f.p.locator(f.body).fill('本页最后一份');
  f.p.once('dialog',d=>d.accept());await f.p.locator(f.submit).click();
  await f.p.locator('#saveStatus').filter({hasText:'本页已提交保存'}).waitFor();
  await f.observer.evaluate(([k,v])=>localStorage.setItem(k,v),[keys[0],initial[0]]);
  await f.p.getByRole('alert').filter({hasText:'已在其他页面修改或删除'}).waitFor();
  await attempt(f.p,'reload',true);
  const dl=f.p.waitForEvent('download');await f.p.locator('#keepNoteInput').click();
  assert.ok(fs.readFileSync(await(await dl).path(),'utf8').endsWith('本页最后一份'));
  await attempt(f.p,'reload',false);assert.equal(await f.p.locator(f.body).inputValue(),f.original);assert.deepEqual(await stores(f.observer),initial);
 });
 require('./parked-editor.browser-cases.cjs')({test,assert,go,setup,dirty,attempt,noPrompt,stores,initial});
};
