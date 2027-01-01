// Real native reload/close after leaving an editor via site navigation. Reuse
// the same real dialog/activation/storage probes as the direct-exit cases.
'use strict';
const {readRaw,writeRaw}=require('./draft-idb-probe.cjs');
module.exports=({test,assert,go,setup,dirty,attempt,noPrompt,stores,initial})=>{
 const nav=(p,name)=>p.locator('[data-nav="'+name+'"]').click();
 const notice=p=>p.locator('#returnNotice');
 const token=p=>p.evaluate(()=>history.state?.zxVisit);
 const kind=a=>a?'文章草稿':'私人笔记',list=a=>a?'studio':'notebook';
 async function parked(p,a){
  await notice(p).waitFor();
  assert.match(await notice(p).innerText(),new RegExp(kind(a)+'.*未保存.*刷新或关闭'));
  assert.ok(await notice(p).evaluate(n=>n===document.activeElement));
  return notice(p).getByRole('button',{name:'返回编辑'});
 }
 for(const a of [false,true])for(const existing of [false,true])for(const op of ['reload','close']){
  test('parked editor: '+[a?'article':'note',existing?'existing':'new',op].join(' '),async t=>{
   const f=await setup(t,a,existing),{p,observer}=f;
   const editor=await token(p);
   await dirty(f);await nav(p,list(a));await parked(p,a);
   // The public/private list, URL and history/session data must not reveal input.
   const exposed=await p.evaluate(()=>[document.querySelector('main').innerText,location.href,history.state,JSON.stringify(sessionStorage)]);
   assert.ok(!JSON.stringify(exposed).includes('未提交的'));
   assert.deepEqual(await stores(observer),initial);
   await p.goBack();assert.equal(await p.locator(f.body).inputValue(),'未提交的正文');assert.equal(await token(p),editor);
   await p.goForward();await parked(p,a);
   await attempt(p,op,true);const resume=await parked(p,a);
   await resume.focus();await p.keyboard.press('Enter');await p.locator(f.body).waitFor();
   assert.equal(await token(p),editor);assert.equal(await p.locator(f.title).inputValue(),'未提交的标题');
   assert.equal(await p.locator(f.body).inputValue(),'未提交的正文');
   await p.locator(f.body).fill('留页后继续写');await nav(p,list(a));await parked(p,a);
   await attempt(p,op,false);
   let again=p;
   if(op==='reload'){assert.equal(await notice(p).count(),0);await p.goBack()}
   else{again=await f.context.newPage();await go(again,f.route)}
   assert.equal(await again.locator(f.body).inputValue(),f.original);
   assert.deepEqual(await stores(observer),initial);
  });
 }
 for(const a of [false,true]){
  test('parked editor: no false warning after revert, cancel or save '+kind(a),async t=>{
   const f=await setup(t,a,true),{p}=f,menu=list(a);
   await p.locator(f.body).fill('改回');await p.locator(f.body).fill(f.original);
   await nav(p,menu);assert.equal(await notice(p).count(),0);await noPrompt(p,'reload');
   await go(p,f.route);await dirty(f);await p.locator(a?'#articleCancel':'#cancelEdit').click();
   await p.locator(a?'#articleDraftList':'#posts').waitFor();
   assert.equal(await notice(p).count(),0);await noPrompt(p,'reload');
   assert.deepEqual(await stores(f.observer),initial);
   await go(p,f.route);await dirty(f);await p.locator(f.submit).click();
   if(a)await p.locator('#studioStatus').filter({hasText:'已保存到当前入口'}).waitFor();else await p.waitForURL('**/#post/*');
   await nav(p,menu);assert.equal(await notice(p).count(),0);await noPrompt(p,'close');
   const saved=await stores(f.observer);assert.equal(saved[+!a],initial[+!a]);
   const rows=JSON.parse(saved[+a]);assert.equal((a?rows.articles:rows)[0].body,'未提交的正文');
  });
  test('parked editor: two new visits with identical hashes and rapid traversal '+kind(a),async t=>{
   const f=await setup(t,a,false),{p}=f;
   const identify=()=>token(p);
   const first=await identify();await p.locator(f.body).fill('第一个访问');
   await nav(p,list(a));await parked(p,a);const l1=await identify();
   const newDraft=p.locator(a?'#content a[href="#compose"]':'a.primary[href="#write"]').first();
   await newDraft.click();await p.locator(f.body).fill('将被替换的前进记录');
   const pruned=await p.evaluate(()=>navigation.currentEntry.key);
   await p.goBack();await parked(p,a);
   await newDraft.click();await p.locator(f.body).waitFor();
   assert.equal(await p.evaluate(k=>navigation.entries().some(e=>e.key===k),pruned),false);
   await p.locator(f.body).waitFor();const second=await identify();assert.notEqual(first,second);
   // A clean side trip must not erase #1's receipt from its own list entry.
   await p.goBack();await parked(p,a);assert.equal(await identify(),l1);
   await p.goForward();assert.equal(await p.locator(f.body).inputValue(),'');assert.equal(await identify(),second);
   await p.locator(f.body).fill('第二个访问');
   // This same list now has a dirty editor on either side. Its most recent
   // source is in FORWARD history, not Back and not a fresh same-hash editor.
   await p.goBack();const forwardResume=await parked(p,a);assert.equal(await identify(),l1);
   await forwardResume.click();assert.equal(await p.locator(f.body).inputValue(),'第二个访问');assert.equal(await identify(),second);
   await nav(p,list(a));await parked(p,a);
   // Deliberately reverse at popstate, before a hashchange need render the
   // intermediate editor. The final receipt must still point at editor #2.
   const l2=await identify();assert.notEqual(l2,l1);
   await p.evaluate(()=>{window.addEventListener('popstate',()=>{window.parkedTurned=true;history.forward()},{once:true});history.back()});
   await p.waitForFunction(k=>window.parkedTurned&&history.state?.zxVisit===k&&document.querySelector('#returnEdit'),l2);
   await p.locator('#returnEdit').click();assert.equal(await p.locator(f.body).inputValue(),'第二个访问');assert.equal(await identify(),second);
   // Cancel #2, then go directly to the ORIGINAL list for #1; no text mixing.
   await p.locator(a?'#articleCancel':'#cancelEdit').click();await p.locator(a?'#articleDraftList':'#posts').waitFor();
   assert.equal(await notice(p).count(),0);
   await p.evaluate(()=>history.go(-2));await p.waitForFunction(k=>history.state?.zxVisit===k&&document.querySelector('#returnEdit'),l1);
   await p.locator('#returnEdit').click();assert.equal(await p.locator(f.body).inputValue(),'第一个访问');assert.equal(await identify(),first);
   assert.deepEqual(await stores(f.observer),initial);
  });
 }
 test('parked editor: unrelated page and fresh list have no reminder or exit dialog',async t=>{
  const f=await setup(t,false,true),{p}=f;await dirty(f);await nav(p,'articles');await parked(p,false);
  await nav(p,'about');await p.getByRole('heading',{name:'关于知行札记'}).waitFor();assert.equal(await notice(p).count(),0);
  await nav(p,'studio');await p.locator('#articleDraftList').waitFor();assert.equal(await notice(p).count(),0);
  await noPrompt(p,'reload');await p.goBack();await p.goBack();await p.goBack();
  assert.equal(await p.locator(f.body).inputValue(),f.original);assert.deepEqual(await stores(f.observer),initial);
 });
 for(const left of [false,true])test('parked editor: legacy archive storage redraw after forward branch replacement, left='+left,async t=>{
  const f=await setup(t,false,false),{p}=f;
  await p.addInitScript(()=>Object.defineProperty(window,'navigation',{value:undefined}));await p.reload();
  if(left)await p.locator(f.body).fill('左侧原访问');
  await nav(p,'archive');await p.getByRole('heading',{name:'文章归档'}).waitFor();const listToken=await token(p);
  const fresh=()=>p.locator('a.primary[href="#write"]').first().click();
  const redraw=async text=>{
   const key='zx-drafts',rows=JSON.parse(await readRaw(f.observer,key));
   rows[0].summary=text;
   const raw=JSON.stringify(rows);
   // The public archive output is intentionally unchanged. Join the native
   // readonly transaction BACK IN THE READER that loaded the expected bytes;
   // a sender receipt (or a JS message alone) is not a completed refresh.
   await p.evaluate(({key,raw})=>{
    const original=IDBObjectStore.prototype.get;
    window.parkedStorage=new Promise(resolve=>{
     IDBObjectStore.prototype.get=function(...args){
      const tx=this.transaction,req=original.apply(this,args);
      if(tx.db.name===key+'-tx-v1'&&tx.mode==='readonly'&&args[0]==='raw'){
       req.addEventListener('success',()=>{
        if(req.result===raw)tx.addEventListener('complete',()=>{
         IDBObjectStore.prototype.get=original;setTimeout(()=>resolve(true),0);
        });
       });
      }
      return req;
     };
    });
   },{key,raw});
   await writeRaw(f.observer,key,raw);
   assert.equal(await p.evaluate(()=>window.parkedStorage),true);

  };
  await fresh();await p.locator(f.body).fill('右侧旧分支');await p.goBack();await notice(p).waitFor();
  // The forward source is real but cannot support a verified one-click return.
  await redraw('第一次刷新');assert.equal(await notice(p).count(),1);
  await fresh();assert.equal(await p.locator(f.body).inputValue(),'');await p.goBack();await p.getByRole('heading',{name:'文章归档'}).waitFor();
  assert.equal(await token(p),listToken);assert.equal(await notice(p).count(),+left);
  await redraw('第二次刷新');assert.equal(await notice(p).count(),+left);assert.equal(await p.locator('#returnEdit').count(),+left);
  if(left){await p.locator('#returnEdit').click();assert.equal(await p.locator(f.body).inputValue(),'左侧原访问')}
  else await noPrompt(p,'reload');
 });
 for(const legacy of [false,true])test('parked editor: a burst of real anchor clicks must not guess Back, legacy='+legacy,async t=>{
  const f=await setup(t,false,false),{p}=f;
  if(legacy){await p.addInitScript(()=>Object.defineProperty(window,'navigation',{value:undefined}));await p.reload()}
  await dirty(f);const editor=await token(p);
  // Default link navigations all occur before the first hashchange handler.
  // The last click starts on #about although the old form is still mounted.
  await p.evaluate(()=>{for(const n of ['notebook','about','notebook'])document.querySelector('[data-nav="'+n+'"]').click()});
  await p.locator('#posts').waitFor();assert.equal(await p.locator('#returnEdit').count(),0);
  await p.evaluate(()=>history.go(-3));await p.locator(f.body).waitFor();assert.equal(await token(p),editor);
  assert.equal(await p.locator(f.body).inputValue(),'未提交的正文');
 });
 test('parked editor: verified direct-list Back without Navigation API',async t=>{
  const f=await setup(t,true,false),{p}=f;
  await p.addInitScript(()=>Object.defineProperty(window,'navigation',{value:undefined}));await p.reload();
  const editor=await token(p);await dirty(f);await nav(p,'studio');const resume=await parked(p,true);await resume.click();
  assert.equal(await p.locator(f.body).inputValue(),'未提交的正文');assert.equal(await token(p),editor);
  assert.deepEqual(await stores(f.observer),initial);
 });
};
