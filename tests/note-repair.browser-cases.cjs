// #41. Synthetic private notes, isolated browser contexts and loopback only.
'use strict';
const {waitQueue,writeRaw}=require('./draft-idb-probe.cjs');
const fs=require('node:fs'),path=require('node:path');
module.exports=({test,assert,isolated,go,note,read,origin,title,seedRows,upload,readFile,startAudit})=>{
 const key='zx-drafts',k=i=>i.toString(16).padStart(32,'0'),e=(id,i,blocked)=>({id,key:k(i),...(blocked?{blocked:true}:{})});
 const n=(id,i,title,to=[])=>({...note(id,title),body:'PRIVATE41-'+id,extra:{preserve:['合成',id]},...(i?{noteLinks:{v:1,key:k(i),to}}:{})});
 const src=n('source41',1,'来源41',[e('gone41',2),e('reuse41',3),e('conflict41',4,true),e('live41',5),e('conflict41',99)]),
  reused=n('reuse41',30,'同名重建41'),blocked=n('conflict41',4,'备份不同41',[e(src.id,1)]),live=n('live41',5,'另一边41'),alt=n('alternative41',0,reused.title);
 const rows=[src,reused,blocked,live,alt],open=async p=>{
  await go(p,'#notebook');await p.getByRole('heading',{name:'我的私人笔记',exact:true}).waitFor();
  const summary=p.locator('#noteLinkReview summary');
  if(!await summary.evaluate(el=>el.parentNode.open))await summary.click();
  // The status paragraph exists even before the native details toggle has drawn
  // anything. All these fixtures contain broken links; wait for the actual list.
  await p.locator('#noteLinkReview[open] #repairRows li').first().waitFor();
 },row=(p,id,why)=>p.locator('#repairRows li').filter({hasText:id}).filter({hasText:why||''}),
 btn=(p,name)=>p.locator('#noteLinkReview').getByRole('button',{name,exact:true}),status=(p,s)=>p.locator('#repairStatus').filter({hasText:s}).waitFor({timeout:5000}),
 enter=async(p,el)=>{await el.focus();await p.keyboard.press('Enter')},start=async(p,id,why)=>{await enter(p,row(p,id,why).getByRole('button',{name:'处理这条关联'}));await p.locator('#repairQuery').waitFor()},
 pick=async(p,id)=>{await p.locator('#repairQuery').fill(id);await p.locator('#repairTarget').selectOption('0');await enter(p,btn(p,'预览更换目标'))},
 fix=async(p,id,why,dst)=>{await start(p,id,why);if(dst)await pick(p,dst);else await enter(p,btn(p,'预览解除关联'))};
 for(const width of [320,1280])test('link repair: typed causes, exact source return, atomic single-edge rewrite and graph/text parity at '+width+'px',async t=>{
  const {page:p}=await isolated(t);await p.setViewportSize({width,height:650});await seedRows(p,rows);await open(p);
  const all=p.locator('#repairRows li');assert.equal(await all.count(),4);
  assert.equal(await row(p,'gone41','不在本机').count(),1);assert.equal(await row(p,'reuse41','身份不同').count(),1);
  assert.equal(await row(p,'conflict41','备份目标有冲突').count(),1);assert.equal(await row(p,'conflict41','身份不同').count(),1);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  if(process.env.NOTE_REPAIR_EVIDENCE_DIR){
   fs.mkdirSync(process.env.NOTE_REPAIR_EVIDENCE_DIR,{recursive:true});
   await p.locator('#noteLinkReview').screenshot({path:path.join(process.env.NOTE_REPAIR_EVIDENCE_DIR,'synthetic-'+width+'.png')});
  }
  const from=row(p,'conflict41','备份目标有冲突').getByRole('button',{name:'查看来源'});
  await from.focus();const at=await p.evaluate(()=>scrollY);await p.keyboard.press('Enter');await title(p,src.title);
  assert.equal(new URL(p.url()).hash,'#notelink');assert.deepEqual(Object.keys(await p.evaluate(()=>history.state)),['zxVisit']);
  await enter(p,p.getByRole('button',{name:'返回断链核对清单'}).first());await all.first().waitFor();
  assert.equal(await from.evaluate(el=>el===document.activeElement),true);assert.ok(Math.abs(await p.evaluate(()=>scrollY)-at)<=2);
  const before=await read(p);await fix(p,'conflict41','备份目标有冲突','conflict41');await enter(p,btn(p,'取消'));assert.equal(await read(p),before);
  await fix(p,'conflict41','备份目标有冲突','conflict41');assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await enter(p,btn(p,'确认更换目标'));await status(p,'已更换这一条');
  const expected=structuredClone(rows);delete expected[0].noteLinks.to[2].blocked;assert.deepEqual(JSON.parse(await read(p)),expected);assert.equal(await all.count(),3);
  await enter(p,row(p,'conflict41','身份不同').getByRole('button',{name:'查看来源'}));await title(p,src.title);
  assert.equal(await p.locator('[data-note-jump=out]').count(),2);assert.equal(await p.locator('[data-note-jump=in]').count(),1);
  await p.locator('#noteGraphTop').click();await p.locator('#noteGraph[open]').waitFor();
  assert.ok((await p.locator('#noteGraph').getByRole('button',{name:/切换中心：.*conflict41/}).getAttribute('aria-label')).includes('双向关联'));
  assert.equal(await p.locator('#noteGraph li.graph-broken').count(),3);await p.keyboard.press('Escape');
  await enter(p,p.locator('[data-link-return]').first());await fix(p,'conflict41','身份不同');await enter(p,btn(p,'确认解除关联'));await status(p,'已解除这一条');
  expected[0].noteLinks.to.pop();assert.deepEqual(JSON.parse(await read(p)),expected);
 });
 test('link repair: no duplicate merge or implicit name rebinding, explicitly issue legacy target identity, export and real import reopen',async t=>{
  const {page:p}=await isolated(t);await seedRows(p,rows);await open(p);const baseline=await read(p);
  await start(p,'reuse41');assert.equal(await p.locator('#repairTarget').inputValue(),'');await pick(p,'live41');await status(p,'已有另一条关联');assert.equal(await read(p),baseline);
  await p.locator('#repairQuery').fill(reused.title);const options=p.locator('#repairTarget option');assert.equal(await options.count(),3);
  assert.equal(await p.locator('#repairTarget').inputValue(),'');await pick(p,'alternative41');await enter(p,btn(p,'确认更换目标'));await status(p,'已更换这一条');
  const saved=JSON.parse(await read(p)),expected=structuredClone(rows),key=saved.at(-1).noteLinks.key;assert.match(key,/^[0-9a-f]{32}$/);
  expected[0].noteLinks.to[1]={id:'alternative41',key};expected.at(-1).noteLinks={v:1,key,to:[]};assert.deepEqual(saved,expected);
  await go(p,'#write');const file=JSON.parse(await readFile(p,'#export'));assert.deepEqual(file,expected);
  const {page:q}=await isolated(t);await go(q,'#write');await upload(q,file);await q.reload();await open(q);
  assert.equal(await q.locator('#repairRows li').count(),3);assert.equal(await row(q,'conflict41','备份目标有冲突').count(),1);await origin(q,src);
  await q.locator('[data-note-jump=out]').filter({hasText:'alternative41'}).click();await title(q,alt.title);assert.equal(await q.locator('#articleBody').innerText(),alt.body);assert.equal(await q.locator('[data-note-jump=in]').count(),1);
  const {page:r}=await isolated(t),authority={...live,body:'与备份分歧的本机正文41'};await seedRows(r,[authority]);await go(r,'#write');await upload(r,file);await r.reload();await open(r);
  assert.equal(await row(r,'live41','备份目标有冲突').count(),1);const before=JSON.parse(await read(r));
  await fix(r,'live41','备份目标有冲突','live41');await enter(r,btn(r,'确认更换目标'));await status(r,'已更换这一条');
  delete before.find(n=>n.id===src.id).noteLinks.to.find(e=>e.id===live.id).blocked;assert.deepEqual(JSON.parse(await read(r)),before);assert.deepEqual(before.find(n=>n.id===live.id),authority);
 });
 // Activation changes .open immediately; the native 'toggle' event is queued.
 // Follow a real nav link in the very same task, then traverse to this exact visit.
 for(const opening of [true,false])test('link repair: same-task '+(opening?'open':'close')+' and departure preserve the disclosure on Back',async t=>{
  const {page:p}=await isolated(t);await seedRows(p,rows);
  if(opening){await go(p,'#notebook');await p.locator('#noteLinkReview summary').waitFor()}
  else await open(p);
  const moved=await p.evaluate(()=>{
   const d=document.querySelector('#noteLinkReview'),prior=d.open;
   d.querySelector('summary').click();
   const now=d.open;document.querySelector('[data-nav=about]').click();return [prior,now];
  });
  assert.deepEqual(moved,[!opening,opening]);
  await p.getByRole('heading',{name:'关于知行札记',exact:true}).waitFor();await p.goBack();
  const d=p.locator('#noteLinkReview');await d.locator('summary').waitFor();
  assert.equal(await d.evaluate(el=>el.open),opening);
  if(opening){await d.locator('#repairRows li').first().waitFor();assert.equal(await d.locator('#repairRows li').count(),4)}
  else assert.equal(await d.locator('#repairRows li').count(),0);
  assert.deepEqual(JSON.parse(await read(p)),rows);
 });
 test('link repair: queued write cancellation, failure and retry never discard parked input or another edge',async t=>{
  const {context,page:p}=await isolated(t),q=await context.newPage();await q.goto(p.url());await seedRows(p,rows);await open(p);
  await go(p,'#write/'+src.id);await p.locator('#body').fill('未保存的合成输入41');await p.goBack();await row(p,'gone41').waitFor();
  await enter(p,row(p,'gone41').getByRole('button',{name:'查看来源'}));await status(p,'未保存的编辑');
  assert.equal(new URL(p.url()).hash,'#notebook');const before=await read(p);await fix(p,'gone41');
  await q.evaluate(k=>new Promise(held=>{navigator.locks.request(k,()=>new Promise(r=>{window.release41=r;held()}))}),key);
  try{await enter(p,btn(p,'确认解除关联'));await waitQueue(p,key,1);await enter(p,btn(p,'取消'));await status(p,'已取消');await waitQueue(p,key,0)}
  finally{await q.evaluate(()=>release41())}
  assert.equal(await read(p),before);
  await fix(p,'gone41');await p.evaluate(()=>{const put=IDBObjectStore.prototype.put;window.aborts41=0;
   IDBObjectStore.prototype.put=function(...args){const req=put.apply(this,args);if(this.transaction.db.name==='zx-drafts-tx-v1'){window.aborts41++;this.transaction.abort();IDBObjectStore.prototype.put=put}return req};
  });
  await enter(p,btn(p,'确认解除关联'));await status(p,'未保存');assert.equal(await p.evaluate(()=>aborts41),1);assert.equal(await read(p),before);
  await fix(p,'gone41');await enter(p,btn(p,'确认解除关联'));await status(p,'已解除这一条');const expected=structuredClone(rows);expected[0].noteLinks.to.shift();assert.deepEqual(JSON.parse(await read(p)),expected);
  await p.goForward();assert.equal(await p.locator('#body').inputValue(),'未保存的合成输入41');
  await p.locator('#editor button[type=submit]').click();await p.getByRole('alert').filter({hasText:'其他页面'}).waitFor();assert.deepEqual(JSON.parse(await read(p)),expected);assert.equal(await p.locator('#body').inputValue(),'未保存的合成输入41');
 });
 test('link repair: cross-tab source change invalidates selection; unannounced target write while queued rejected at commit',async t=>{
  const {context,page:p}=await isolated(t),q=await context.newPage();await q.goto(p.url());await seedRows(p,rows);await open(p);
  await fix(p,'gone41',null,'alternative41');await go(q,'#write/'+src.id);await q.locator('#body').fill('其他标签页更新正文41');
  await q.locator('#editor button[type=submit]').click();await title(q,src.title);await status(p,'已变化');assert.equal(await btn(p,'确认更换目标').count(),0);
  await fix(p,'gone41',null,'alternative41');const current=JSON.parse(await read(p));current.at(-1).summary='待提交时才改变41';const other=JSON.stringify(current);
  await q.evaluate(k=>new Promise(held=>{navigator.locks.request(k,()=>new Promise(r=>{window.release41=r;held()}))}),key);
  // Simulate a writer without BroadcastChannel: render-time refresh alone cannot pass.
  try{await enter(p,btn(p,'确认更换目标'));await waitQueue(p,key,1);
   await q.evaluate(()=>{window.RealBC41=window.BroadcastChannel;window.BroadcastChannel=class{postMessage(){} close(){}}});
   await writeRaw(q,key,other);
  }finally{await q.evaluate(()=>{window.BroadcastChannel=window.RealBC41;release41()})}
  await status(p,'已变化');assert.equal(await read(p),other);
 });
 test('link repair: private notebook only; public search, print, article files and HTTP trace remain free of private artifacts',async t=>{
  const {context,page:p}=await isolated(t),audit=await startAudit(context,p);await seedRows(p,rows);await open(p);
  await fix(p,'gone41',null,'alternative41');await enter(p,btn(p,'取消'));
  await p.locator('[data-nav=articles]').click();await p.getByRole('heading',{name:'全部文章',exact:true}).waitFor();
  await p.locator('#posts [href="#post/point-dg"]').waitFor();
  const search=p.getByRole('searchbox',{name:'搜索文章',exact:true});await search.fill(src.title);
  await p.locator('#posts .empty').filter({hasText:'没有找到匹配的文章'}).waitFor();
  const noPrivate=async()=>{
   assert.equal(await p.locator('#noteLinkReview,#repairRows,#repairQuery,#repairTarget').count(),0);
   for(const mark of [src.title,src.id,src.body,alt.id])assert.ok(!(await p.locator('#content').textContent()).includes(mark));
  };
  assert.equal(await p.locator('#count').textContent(),'0 篇文章');assert.equal(await p.locator('#posts .post').count(),0);await noPrivate();
  for(const [hash,heading] of [['#home','最近文章'],['#archive','文章归档'],['#about','关于知行札记'],['#post/point-dg','三维点云域泛化：从问题出发']]){
   await go(p,hash);await p.getByRole('heading',{name:heading,exact:true}).waitFor();await noPrivate();
  }
  await p.evaluate(()=>{window.print=()=>window.dispatchEvent(new Event('beforeprint'))});await p.locator('[data-article-print]').click();const print=await p.locator('#articlePrintSheet').textContent();
  await p.evaluate(()=>window.dispatchEvent(new Event('afterprint')));await go(p,'#compose');await p.locator('#articleTitle').fill('公开41');await p.locator('#articleSource').fill('PUBLIC41-only');const md=await readFile(p,'#articleMarkdown');
  await p.locator('#articleSave').click();await p.waitForURL('**/#compose/pub-*');await go(p,'#studio');const backup=await readFile(p,'#articleExport');
  assert.equal(md,'PUBLIC41-only');for(const s of [print,md,backup])for(const mark of [src.title,src.body,src.id,alt.id,'noteLinks','原目标编号'])assert.ok(!s.includes(mark));
  assert.deepEqual((await audit.check()).unexpected,[]);
 });
};
