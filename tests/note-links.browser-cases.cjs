// #39: only generated notes, isolated profiles and a loopback static server.
'use strict';
const {observe,kind,monitor}=require('./note-link-traffic.cjs');
const fs=require('node:fs'),{writeRaw,waitQueue}=require('./draft-idb-probe.cjs');
module.exports=({test,assert,isolated:openIsolated,go,note,read,selectBackup})=>{
 async function isolated(t){
  const env=await openIsolated(t),errors=[];
  const watch=p=>p.on('pageerror',e=>errors.push(e.message));
  watch(env.page);env.context.on('page',watch);t.after(()=>assert.deepEqual(errors,[],'no uncaught site errors'));
  return env;
 }
 const k='zx-drafts',A='a'.repeat(32),B='b'.repeat(32),C='c'.repeat(32);
 const src={...note('n-39-A','合成关系 私人甲'),tags:['私人关联限定39'],body:Array.from({length:68},(_,i)=>'段落 '+i+' · 记录句。').join('\n\n')};
 const dst=note('n-39-B','同题合成笔记'),twin=note('n-39-C',dst.title);
 const m=(key,to=[])=>({v:1,key,to}),srcM={...src,noteLinks:m(A,[{id:dst.id,key:B}])},dstM={...dst,noteLinks:m(B)};
 const rows=async p=>JSON.parse(await read(p));
 const title=(p,s)=>p.locator('.article-title').filter({hasText:s}).waitFor({timeout:5000});
 const msg=(p,s)=>p.locator('#noteLinkStatus').filter({hasText:s}).waitFor({timeout:5000});
 const out=p=>p.locator('[data-note-jump=out]'),back=p=>p.locator('[data-note-jump=in]');
 const seedRows=async(p,list)=>{await writeRaw(p,k,JSON.stringify(list))};
 const origin=async(p,n)=>{await go(p,'#post/'+encodeURIComponent(n.id));if(n.title)await title(p,n.title);else await p.locator('#articleBody').waitFor()};
 async function pick(p,n){
  const d=p.locator('#noteLinkPicker');
  if(!await d.evaluate(e=>e.open))await d.locator('summary').click();
  await p.locator('#noteLinkQuery').fill(n.id);
  const option=p.locator('#noteLinkTarget option').filter({hasText:n.id});assert.equal(await option.count(),1);
  await p.locator('#noteLinkTarget').selectOption(await option.getAttribute('value'));
 }
 const establish=async(p,n)=>{await pick(p,n);await p.locator('#noteLinkAdd').click();await msg(p,'已建立关联')};
 const upload=(p,ns)=>selectBackup(p,Buffer.from(JSON.stringify(ns)),true);
 async function readFile(p,selector){
  const wait=p.waitForEvent('download');await p.locator(selector).click();const d=await wait;return fs.readFileSync(await d.path(),'utf8');
 }
 async function startAudit(context,p){
  // Keep the unrelated 30s carousel out of this static download fixture.
  await p.evaluate(()=>localStorage.setItem('zx-wall-state',JSON.stringify({id:'manga',auto:false})));
  const audit=await monitor(context,p);
  // routeWebSocket must be in place BEFORE the audited document is created.
  // No private fixture has been seeded in any document before this reload.
  await p.reload();return audit;
 }
 require('./note-graph.browser-cases.cjs')({test,assert,isolated,go,note,read,origin,title,seedRows,upload,readFile,startAudit});
 require('./note-repair.browser-cases.cjs')({test,assert,isolated,go,note,read,origin,title,seedRows,upload,readFile,startAudit});
 for(const width of [320,1280])test('note links: choose duplicate titles, cycle, individual history positions/focus at '+width+'px',async t=>{
  const {page:p}=await isolated(t);await p.setViewportSize({width,height:680});await seedRows(p,[src,dst,twin]);await origin(p,src);
  const raw=await read(p);await pick(p,dst);assert.equal(await read(p),raw);
  await p.locator('#noteLinkAdd').focus();await p.keyboard.press('Enter');await msg(p,'已建立关联');assert.equal(await out(p).count(),1);
  const created=await rows(p);assert.equal(created[2].noteLinks,undefined);assert.equal(created[0].noteLinks.to[0].id,dst.id);
  await out(p).focus();const y0=await p.evaluate(()=>scrollY);assert.ok(y0>100);await p.keyboard.press('Enter');await title(p,dst.title);
  assert.equal(new URL(p.url()).hash,'#notelink');assert.equal(await back(p).count(),1);
  await establish(p,src);await back(p).focus();const y1=await p.evaluate(()=>scrollY);await p.keyboard.press('Enter');await title(p,src.title);
  assert.equal(await back(p).count(),1);assert.equal(await out(p).count(),1);
  const st=await p.evaluate(()=>history.state);assert.deepEqual(Object.keys(st),['zxVisit']);assert.ok(!JSON.stringify(st).includes('n-39'));
  await p.locator('[data-link-return]').first().focus();await p.keyboard.press('Enter');await title(p,dst.title);
  assert.ok(Math.abs(await p.evaluate(()=>scrollY)-y1)<=2);assert.equal(await p.evaluate(()=>document.activeElement.dataset.noteJump),'in');
  await p.locator('[data-link-return]').first().focus();await p.keyboard.press('Enter');await title(p,src.title);
  assert.ok(Math.abs(await p.evaluate(()=>scrollY)-y0)<=2);assert.equal(await p.evaluate(()=>document.activeElement.dataset.noteJump),'out');
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.goForward();await title(p,dst.title);await p.reload();await p.getByRole('heading',{name:'关联的私人笔记无法打开'}).waitFor();
 });
 test('note links: rename, delete, then same name AND reused ID cannot retarget an open visit or a dangling edge',async t=>{
  const {context,page:p}=await isolated(t),q=await context.newPage();await seedRows(p,[srcM,dstM,twin]);await origin(p,src);await out(p).click();await title(p,dst.title);
  await go(q,'#write/'+dst.id);await q.locator('#title').fill('合成改名');await q.locator('#editor button[type=submit]').click();await title(q,'合成改名');await title(p,'合成改名');
  await go(q,'#write');q.once('dialog',d=>d.accept());await q.locator('[data-delete="'+dst.id+'"]').click();
  await p.getByRole('heading',{name:'关联的私人笔记无法打开'}).waitFor();
  await upload(q,[{...dst,noteLinks:m(C)}]);assert.equal(await p.locator('.article-title').count(),0);
  await p.locator('[data-link-return]').click();await title(p,src.title);await p.getByText(/编号相同，但笔记身份不同/).waitFor();assert.equal(await out(p).count(),0);
  await origin(p,dst);assert.equal(await back(p).count(),0);
 });
 test('note links: forward-parked dirty edit cannot be truncated; stale source retains form after other tab links',async t=>{
  const {context,page:p}=await isolated(t),q=await context.newPage();await seedRows(p,[srcM,dstM,twin]);await origin(p,src);
  await p.getByRole('link',{name:'编辑笔记'}).click();await p.locator('#body').fill('仅本页有的合成输入');await p.goBack();await title(p,src.title);
  await out(p).click();await msg(p,'未保存的编辑');assert.equal(new URL(p.url()).hash,'#post/'+src.id);
  await origin(q,src);await establish(q,twin);
  await p.goForward();assert.equal(await p.locator('#body').inputValue(),'仅本页有的合成输入');
  await p.locator('#editor button[type=submit]').click();await p.getByRole('alert').filter({hasText:'已在其他页面'}).waitFor();
  assert.equal(await p.locator('#body').inputValue(),'仅本页有的合成输入');assert.equal((await rows(p))[0].body,src.body);
 });
 test('note links: export, empty-profile restore, divergent same-identity destination quarantined; explicit reselection only',async t=>{
  const {page:p}=await isolated(t);await seedRows(p,[src,dst,twin]);await origin(p,src);await establish(p,dst);await go(p,'#write');
  const file=JSON.parse(await readFile(p,'#export'));assert.deepEqual(file,await rows(p));
  const {page:q}=await isolated(t);await go(q,'#write');await upload(q,file);await origin(q,src);await out(q).click();await title(q,dst.title);assert.equal(await back(q).count(),1);
  const {page:r}=await isolated(t),other={...file[1],body:'本机权威不可覆盖'};await seedRows(r,[other]);await go(r,'#write');
  const prompt=await upload(r,file);assert.match(prompt,/冲突 1 篇/);assert.match(prompt,/1 条关联/);
  await origin(r,src);assert.equal(await out(r).count(),0);await r.getByText(/备份目标有冲突/).waitFor();
  assert.deepEqual((await rows(r)).find(n=>n.id===other.id),other);await establish(r,other);await out(r).click();assert.equal(await r.locator('#articleBody').innerText(),other.body);
 });
 test('note links: cancellation writes nothing, unlink removes only selected direction, paged backlinks keyboard focus survives',async t=>{
  const {page:p}=await isolated(t),inbound=Array.from({length:43},(_,i)=>({...note('incoming-'+i),noteLinks:m((100+i).toString(16).padStart(32,'0'),[{id:src.id,key:A}])}));
  const b={...dstM,noteLinks:m(B,[{id:src.id,key:A}])};await seedRows(p,[srcM,b,...inbound]);await origin(p,src);await title(p,src.title);
  assert.equal(await back(p).count(),40);await p.getByRole('button',{name:'下一组来源'}).click();assert.equal(await back(p).count(),4);
  await back(p).last().focus();await p.keyboard.press('Enter');await title(p,'incoming-42');await p.locator('[data-link-return]').first().click();await title(p,src.title);
  assert.ok((await p.evaluate(()=>document.activeElement.textContent)).includes('incoming-42'));
  const before=await read(p),drop=p.getByRole('button',{name:/^解除关联：/});p.once('dialog',d=>d.dismiss());await drop.click();assert.equal(await read(p),before);
  p.once('dialog',d=>d.accept());await drop.click();await msg(p,'已解除关联');assert.equal(await out(p).count(),0);
  const after=await rows(p);assert.equal(after[0].body,src.body);assert.deepEqual(after.slice(1),[b,...inbound]);await origin(p,b);assert.equal(await out(p).count(),1);assert.equal(await back(p).count(),0);
 });
 test('note links: aborted transaction is all-or-nothing, unknown extension not rewritten',async t=>{
  const {page:p}=await isolated(t),bad={...twin,noteLinks:{v:6,opaque:['不解释']}};await seedRows(p,[src,dst,bad]);const raw=await read(p);await origin(p,src);await pick(p,dst);
  // A tiny existing IDB row may fit already reserved space even under a quota override.
  // Abort its real readwrite transaction immediately after the native put is queued.
  await p.evaluate(()=>{const put=IDBObjectStore.prototype.put;window.abort39=0;
   IDBObjectStore.prototype.put=function(...args){const req=put.apply(this,args);
    if(this.transaction.db.name==='zx-drafts-tx-v1'&&!window.abort39++){this.transaction.abort();IDBObjectStore.prototype.put=put}return req};
  });
  await p.locator('#noteLinkAdd').click();await msg(p,'未保存');assert.equal(await p.evaluate(()=>abort39),1);assert.equal(await read(p),raw);
  await establish(p,dst);const n=(await rows(p)).find(n=>n.id===bad.id);assert.deepEqual(n,bad);await origin(p,bad);await msg(p,'无法识别');
 });
 test('note links: public reader/search/print/Markdown and article JSON exclude private endpoints; no outbound writes',async t=>{
  const {context,page:p}=await isolated(t);
  const audit=await startAudit(context,p);
  await seedRows(p,[srcM,dstM]);
  await origin(p,src);await out(p).click();await title(p,dst.title);await p.evaluate(()=>window.dispatchEvent(new Event('beforeprint')));await p.emulateMedia({media:'print'});
  assert.equal(await p.locator('#content').isVisible(),false);assert.equal(await p.locator('#articlePrintSheet').count(),0);await p.emulateMedia({media:'screen'});
  await p.locator('[data-nav=articles]').click();await p.locator('#tagFilter').waitFor();assert.ok(!(await p.locator('#tagFilter').textContent()).includes(src.tags[0]));await p.locator('#search').fill(src.title);assert.equal(await p.locator('#posts .post').count(),0);
  await origin(p,{id:'point-dg'});await p.locator('#articleBody').waitFor();assert.equal(await p.locator('#noteLinks').count(),0);
  await p.evaluate(()=>{window.print=()=>{window.dispatchEvent(new Event('beforeprint'))}});await p.locator('[data-article-print]').click();
  const printed=await p.locator('#articlePrintSheet').textContent();assert.match(printed,/三维点云域泛化/);assert.ok(!printed.includes(src.id)&&!printed.includes(src.title));
  await p.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
  await go(p,'#compose');await p.locator('#articleTitle').fill('合成公开草稿');await p.locator('#articleSource').fill('PUBLIC39正文');
  assert.equal(await readFile(p,'#articleMarkdown'),'PUBLIC39正文');
  await p.locator('#articleSave').click();await p.waitForURL('**/#compose/pub-*');await go(p,'#studio');
  const file=await readFile(p,'#articleExport');assert.ok(!file.includes(src.id)&&!file.includes(src.title)&&!file.includes('noteLinks'));
  const {unexpected,browserUI}=await audit.check();
  assert.deepEqual(unexpected,[],'unexpected traffic (redacted source and request shape)');
  t.diagnostic('Attributed browser UI events (not site requests): '+JSON.stringify(browserUI));
 });
 // Real Request objects, including same-origin exfiltration by query or path.
 // Fulfill locally before any of these synthetic probes can reach a server.
 test('note link traffic: site page, child frame and separate page requests cannot escape the context guard',async t=>{
  const {context,page:p}=await isolated(t),origin=new URL(p.url()).origin;
  await context.route('**/*',r=>r.fulfill({status:200,contentType:'text/plain',body:'fixture'}));
  const q=await context.newPage();await q.goto(origin+'/');
  await p.evaluate(()=>{const f=document.createElement('iframe');f.id='traffic-child';document.body.append(f)});
  const child=p.frames().find(f=>f.parentFrame()),foreign='http://127.0.0.1:'+(new URL(origin).port==='43111'?'43112':'43111');
  for(const [from,url,options] of [[p,origin+'/app.js?synthetic',{}],[child,origin+'/invented-path',{}],
    [q,foreign+'/app.js',{}],[p,origin+'/app.js',{method:'POST',body:'synthetic'}]]){
   const request=context.waitForEvent('request',r=>r.url()===url);
   await from.evaluate(([url,init])=>fetch(url,init).then(()=>{},()=>{}),[url,options]);
   assert.equal(await kind(observe(await request,p),origin),'unexpected');
  }
 });
 test('note link traffic: an attempted loopback WebSocket is caught even without an HTTP request event',async t=>{
  const {context,page:p}=await isolated(t),audit=await startAudit(context,p);
  const url=p.url().replace(/^http/,'ws')+'synthetic-test';
  await p.evaluate(url=>new Promise(done=>{
   window.addEventListener('beforeprint',()=>{const ws=new WebSocket(url);ws.onclose=done},{once:true});
   window.dispatchEvent(new Event('beforeprint'));
  }),url);
  const report=await audit.check();assert.deepEqual(report.unexpected,['unexpected WebSocket']);
  assert.equal(report.sockets.routed,1,'beforeprint socket intercepted without connecting to server');
 });
 test('note links: missing checker stops import without touching authority or exact export',async t=>{
  const {page:p}=await isolated(t);await seedRows(p,[srcM,dstM]);const raw=await read(p);
  await p.route('**/note-links.js',r=>r.abort());await p.reload();await go(p,'#write');
  await p.locator('#draftImport').setInputFiles({name:'private.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([twin]))});
  await p.locator('#draftImportStatus').filter({hasText:'导入已暂停'}).waitFor();assert.equal(await read(p),raw);assert.equal(await readFile(p,'#export'),raw);
  await origin(p,src);await title(p,src.title);await p.locator('#noteLinks').filter({hasText:'未加载'}).waitFor();assert.equal(await out(p).count(),0);
 });
 test('note links: commit re-checks conflict appearing only after backup preview/confirmation under real Web Lock',async t=>{
  const {context,page:p}=await isolated(t),q=await context.newPage();await q.goto(p.url());await seedRows(p,[dstM]);await go(p,'#write');
  await q.evaluate(k=>new Promise(held=>{navigator.locks.request(k,()=>new Promise(r=>{window.release39=r;held()}))}),k);
  const uploaded=upload(p,[srcM,dstM]);
  try{
   await waitQueue(p,k,1);await writeRaw(q,k,JSON.stringify([{...dstM,body:'预览之后的不同版本'}]));
  }finally{await q.evaluate(()=>release39())}
  assert.match(await uploaded,/重复 1 篇/);
  await p.locator('#draftImportStatus').filter({hasText:'1 条关联'}).waitFor();
  await origin(p,src);await p.getByText(/备份目标有冲突/).waitFor();assert.equal(await out(p).count(),0);assert.equal((await rows(p))[1].body,'预览之后的不同版本');
 });
 if(process.env.LEGACY_DIST)test('note links: actual pinned pre-transaction editor preserves opaque links during save/export and upgraded migration',async t=>{
  const {page:p,context}=await isolated(t),legacy=await context.newPage();
  await require('./legacy-dist.cjs').installLegacy(legacy,process.env.LEGACY_DIST);await go(legacy,'#write');await upload(legacy,[srcM,dstM]);
  await go(legacy,'#write/'+dst.id);await legacy.locator('#title').fill('旧客户端修改的合成标题');await legacy.locator('#editor button[type=submit]').click();await title(legacy,'旧客户端修改的合成标题');
  await go(legacy,'#write');const file=JSON.parse(await readFile(legacy,'#export'));assert.deepEqual(file.find(n=>n.id===src.id).noteLinks,srcM.noteLinks);assert.deepEqual(file.find(n=>n.id===dst.id).noteLinks,dstM.noteLinks);
  await legacy.close();await origin(p,src);await out(p).click();await title(p,'旧客户端修改的合成标题');assert.equal(await back(p).count(),1);
  await establish(p,src);assert.equal(await p.evaluate(k=>localStorage.getItem(k),k),null);assert.deepEqual((await rows(p)).find(n=>n.id===src.id).noteLinks,srcM.noteLinks);
 });

};
