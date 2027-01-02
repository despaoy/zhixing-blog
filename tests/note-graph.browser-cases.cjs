// #40. Exercise the private reader entry points, no external data or services.
'use strict';
module.exports=({test,assert,isolated,go,note,read,origin,title,seedRows,upload,readFile,startAudit})=>{
 const key=n=>n.toString(16).padStart(32,'0'),ref=(id,i,blocked)=>({id,key:key(i),...(blocked?{blocked:true}:{})});
 const make=(id,i,title,to=[],body='合成正文')=>({...note(id,title),body,noteLinks:{v:1,key:key(i),to}});
 const S='graph40-origin',D='graph40-dest',T='graph40-twin',C='graph40-cycle';
 const src=make(S,1,'合成起点',[ref(D,2),ref(T,3),ref('旧编号40',18),ref('冲突编号40',19,true)],
  Array.from({length:74},(_,i)=>'合成阅读段 '+i+'。').join('\n\n'));
 const dest=make(D,2,'重名笔记',[ref(S,1),ref(C,4)]),twin=make(T,3,'重名笔记'),cycle=make(C,4,'只在第二层',[ref(S,1)]);
 const inbound=make('graph40-only-in',5,'仅入向',[ref(S,1)]),rows=[src,dest,twin,cycle,inbound];
 const graph=p=>p.locator('#noteGraph'),center=p=>graph(p).locator('.graph-center'),jump=(p,id)=>graph(p).getByRole('button',{name:new RegExp('切换中心：.*编号：'+id+'；')});
 const enter=async(p,b)=>{await b.focus();await p.keyboard.press('Enter')};
 const focusId=p=>p.evaluate(()=>document.activeElement.id);
 const tpos=p=>p.evaluate(()=>({y:scrollY,len:history.length,hash:location.hash,state:JSON.stringify(history.state)}));
 const open=async p=>{await enter(p,p.locator('#noteGraphTop'));await graph(p).waitFor()};
 for(const width of [320,1280])test('note neighborhood: reduced-motion keyboard directions, namesakes, cycle and exact position at '+width+'px',async t=>{
  const {page:p}=await isolated(t);await p.setViewportSize({width,height:650});await p.emulateMedia({reducedMotion:'reduce'});await seedRows(p,rows);await origin(p,src);
  const raw=await read(p);await p.locator('#noteGraphLaunch').focus();const at=await tpos(p);assert.ok(at.y>1000);
  await p.keyboard.press('Enter');await graph(p).waitFor();
  assert.ok(await p.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches));
  assert.equal(await graph(p).evaluate(e=>e.getAnimations({subtree:true}).length),0);
  assert.match(await center(p).innerText(),/合成起点/);assert.equal(await jump(p,D).count(),1);assert.equal(await jump(p,T).count(),1);
  assert.equal(await graph(p).locator('.graph-spokes li').count(),6);assert.match(await jump(p,D).getAttribute('aria-label'),/双向关联/);
  assert.match(await jump(p,T).getAttribute('aria-label'),/中心引用它/);assert.match(await jump(p,inbound.id).getAttribute('aria-label'),/它引用中心/);
  assert.equal(await graph(p).locator('li.graph-broken button').count(),0);assert.equal(await graph(p).locator('li.graph-broken').count(),2);
  assert.equal(await graph(p).evaluate(el=>el.scrollWidth<=el.clientWidth),true);
  if(process.env.NOTE_GRAPH_EVIDENCE_DIR){
   const path=require('node:path'),fs=require('node:fs');
   fs.mkdirSync(process.env.NOTE_GRAPH_EVIDENCE_DIR,{recursive:true});
   await graph(p).screenshot({path:path.join(process.env.NOTE_GRAPH_EVIDENCE_DIR,'synthetic-'+width+'.png')});
  }
  await p.keyboard.press('Tab');assert.equal(await jump(p,D).evaluate(e=>e===document.activeElement),true);
  await p.keyboard.press('Enter');assert.match(await center(p).innerText(),new RegExp(D));assert.equal(await jump(p,T).count(),0);
  await p.keyboard.press('Shift+Tab');assert.equal(await graph(p).getByRole('button',{name:'阅读中心笔记'}).evaluate(e=>e===document.activeElement),true);
  await enter(p,jump(p,C));await enter(p,jump(p,S));assert.equal(await graph(p).locator('.graph-spokes li').count(),6);
  // No new URL, browser entry, edge, or persisted graph state while exploring.
  const seen=await tpos(p);assert.deepEqual([seen.hash,seen.state,seen.len],[at.hash,at.state,at.len]);
  await p.keyboard.press('Escape');await graph(p).waitFor({state:'hidden'});assert.equal(await focusId(p),'noteGraphLaunch');
  const returned=(await tpos(p)).y;assert.ok(Math.abs(returned-at.y)<=2);assert.equal(await read(p),raw);
  t.diagnostic('6 one-hop leaves (2 broken); 3 recenter operations, history entries added 0; scrollY '+at.y+' → '+returned);
  await p.locator('#articleBody p').nth(35).evaluate(e=>e.scrollIntoView({block:'center'}));const mid=await tpos(p);
  const bounds=await p.locator('#noteGraphTop').boundingBox();assert.ok(bounds.y>=0 && bounds.y+bounds.height<650,'launcher stays next to the reading position');
  await open(p);await enter(p,jump(p,T));await p.keyboard.press('Escape');assert.equal(await focusId(p),'noteGraphTop');assert.ok(Math.abs((await tpos(p)).y-mid.y)<=2);
  assert.equal(await p.locator('[data-note-jump=out]').count(),2);assert.equal(await p.locator('[data-note-jump=in]').count(),3);
 });
 test('note neighborhood: high-degree is bounded and searchable; isolate and unsupported dialog retain text path',async t=>{
  const {page:p}=await isolated(t),originNote=make(S,1,'高连接合成起点'),peers=Array.from({length:123},(_,i)=>make('neighbor-'+i,100+i,'合成节点 '+i,[ref(S,1)]));
  const alone=note('isolated40','孤立样本');await p.setViewportSize({width:320,height:650});await seedRows(p,[originNote,...peers,alone]);await origin(p,originNote);await open(p);
  assert.match(await p.locator('#noteGraphCount').innerText(),/123.*1 \/ 21/);assert.equal(await graph(p).locator('[data-graph-neighbor]').count(),6);
  for(let i=0;i<20;i++)await enter(p,graph(p).getByRole('button',{name:'下一页节点'}));
  assert.equal(await graph(p).locator('[data-graph-neighbor]').count(),3);assert.match(await p.locator('#noteGraphCount').innerText(),/21 \/ 21/);
  await p.locator('#noteGraphQuery').fill('neighbor-122');assert.equal(await graph(p).locator('[data-graph-neighbor]').count(),1);await enter(p,jump(p,'neighbor-122'));
  assert.match(await center(p).innerText(),/合成节点 122/);await enter(p,graph(p).getByRole('button',{name:'回到起点笔记'}));
  assert.match(await p.locator('#noteGraphCount').innerText(),/123.*1 \/ 21/);
  await enter(p,graph(p).getByRole('button',{name:'返回阅读位置'}));assert.equal(await focusId(p),'noteGraphTop');
  await origin(p,alone);await open(p);assert.match(await graph(p).innerText(),/没有其他直接相邻/);assert.equal(await graph(p).locator('[data-graph-neighbor]').count(),0);
  await p.keyboard.press('Escape');
  await p.addInitScript(()=>{HTMLDialogElement.prototype.showModal=undefined});await p.reload();await title(p,alone.title);
  assert.equal(await p.locator('#noteGraphTop').isVisible(),false);assert.equal(await p.locator('#noteGraphLaunch').count(),0);
  assert.ok(await p.getByText('还没有主动关联。').isVisible());
 });
 test('note neighborhood: live rename, deletion and same-ID/reused title never rebind; keep graph focus and finish at source',async t=>{
  const {context,page:p}=await isolated(t),q=await context.newPage();await seedRows(p,rows);await origin(p,src);
  await p.locator('#noteGraphTop').focus();await go(q,'#write/'+S);await q.locator('#title').fill('起点已刷新');await q.locator('#editor button[type=submit]').click();await title(q,'起点已刷新');await title(p,'起点已刷新');
  assert.equal(await focusId(p),'noteGraphTop');await p.keyboard.press('Enter');await graph(p).waitFor();await enter(p,jump(p,D));
  await go(q,'#write/'+D);await q.locator('#title').fill('新题40');await q.locator('#editor button[type=submit]').click();await title(q,'新题40');
  await center(p).filter({hasText:'新题40'}).waitFor();assert.equal(await center(p).evaluate(e=>document.activeElement===e),true);
  await go(q,'#write');q.once('dialog',d=>d.accept());await q.locator('[data-delete="'+D+'"]').click();
  await graph(p).getByText(/刚才查看的中心已删除/).waitFor();assert.equal(await graph(p).getByRole('button',{name:'阅读中心笔记'}).count(),0);
  await upload(q,[make(D,999,'重名笔记')]);await graph(p).getByText(/刚才查看的中心已删除/).waitFor();
  await enter(p,graph(p).getByRole('button',{name:'回到起点笔记'}));await graph(p).locator('li.graph-broken').filter({hasText:D}).waitFor();
  assert.equal(await jump(p,D).count(),0);assert.equal(await jump(p,T).count(),1);
  await p.keyboard.press('Escape');assert.equal(await focusId(p),'noteGraphTop');
 });
 test('note neighborhood: original reader deleted, ID reused and exact restore do not revive its graph; unkeyed isolate requires recheck',async t=>{
  const {context,page:p}=await isolated(t),q=await context.newPage(),alone=note('isolate40-legacy','无身份旧笔记');
  await seedRows(p,[...rows,alone]);await origin(p,src);await open(p);await enter(p,jump(p,D));
  async function removeOrigin(){await go(q,'#write');q.once('dialog',d=>d.accept());await q.locator('[data-delete="'+S+'"]').click()}
  await removeOrigin();await p.getByRole('heading',{name:'关联的私人笔记无法打开'}).waitFor();assert.equal(await graph(p).count(),0);
  await upload(q,[make(S,777,src.title)]);await p.getByRole('heading',{name:'关联的私人笔记无法打开'}).waitFor();
  assert.equal(await p.locator('#noteGraphTop').count(),0);await removeOrigin();await upload(q,[src]);await title(p,src.title);
  assert.equal(await graph(p).isVisible(),false);await origin(p,alone);await open(p);
  await go(q,'#write/'+alone.id);await q.locator('#title').fill('核对后再打开');await q.locator('#editor button[type=submit]').click();await title(q,'核对后再打开');
  await graph(p).getByText(/起点身份无法核对/).waitFor();assert.equal(await center(p).count(),0);assert.equal(await graph(p).locator('[data-graph-neighbor]').count(),0);
  await p.keyboard.press('Escape');await title(p,'核对后再打开');await open(p);assert.match(await center(p).innerText(),/核对后再打开/);
 });
 test('note neighborhood: opening reader restores source position, parked unsaved forward editor never discarded',async t=>{
  const {page:p}=await isolated(t);await seedRows(p,rows);await origin(p,src);await p.locator('#noteGraphLaunch').focus();const at=await tpos(p);await p.keyboard.press('Enter');
  await enter(p,jump(p,D));await enter(p,graph(p).getByRole('button',{name:'阅读中心笔记'}));await title(p,dest.title);
  assert.equal(new URL(p.url()).hash,'#notelink');assert.deepEqual(Object.keys(await p.evaluate(()=>history.state)),['zxVisit']);
  await enter(p,p.locator('[data-link-return]').first());await title(p,src.title);assert.equal(await focusId(p),'noteGraphLaunch');assert.ok(Math.abs((await tpos(p)).y-at.y)<=2);
  await p.getByRole('link',{name:'编辑笔记'}).click();await p.locator('#body').fill('未保存输入40');await p.goBack();await title(p,src.title);
  await open(p);await enter(p,jump(p,D));await enter(p,graph(p).getByRole('button',{name:'阅读中心笔记'}));
  await p.locator('#noteLinkStatus').filter({hasText:'未保存的编辑'}).waitFor();assert.equal(new URL(p.url()).hash,'#post/'+S);
  await p.goForward();assert.equal(await p.locator('#body').inputValue(),'未保存输入40');assert.equal(JSON.parse(await read(p))[0].body,src.body);
 });
 test('note neighborhood: local-only viewing, private print suppressed even for open dialog, public search/print/export stay clean',async t=>{
  const {context,page:p}=await isolated(t),audit=await startAudit(context,p);await seedRows(p,rows);await origin(p,src);const raw=await read(p);
  await p.evaluate(()=>{
   window.graphWrites=0;
   for(const [obj,names] of [[Storage.prototype,['setItem','removeItem','clear']],[IDBObjectStore.prototype,['add','put','delete','clear']]]){
    for(const name of names){const old=obj[name];obj[name]=function(...args){window.graphWrites++;return old.apply(this,args)}}
   }
  });
  await open(p);await enter(p,jump(p,D));await p.evaluate(()=>window.dispatchEvent(new Event('beforeprint')));await p.emulateMedia({media:'print'});
  assert.equal(await graph(p).isVisible(),false);assert.equal(await p.locator('#articlePrintSheet').count(),0);await p.emulateMedia({media:'screen'});
  await p.keyboard.press('Escape');assert.equal(await read(p),raw);assert.equal(await p.evaluate(()=>graphWrites),0);await p.locator('[data-nav=articles]').click();await p.locator('#search').fill(src.title);
  assert.equal(await p.locator('#posts .post').count(),0);assert.equal(await graph(p).count(),0);await origin(p,{id:'point-dg'});
  assert.equal(await p.locator('#noteGraphTop, #noteLinks').count(),0);
  await p.evaluate(()=>{window.print=()=>window.dispatchEvent(new Event('beforeprint'))});await p.locator('[data-article-print]').click();
  const sheet=await p.locator('#articlePrintSheet').textContent();assert.match(sheet,/三维点云/);assert.ok(!sheet.includes(S)&&!sheet.includes(dest.title));await p.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
  await go(p,'#compose');await p.locator('#articleTitle').fill('公开合成40');await p.locator('#articleSource').fill('PUBLIC40-only');assert.equal(await readFile(p,'#articleMarkdown'),'PUBLIC40-only');
  await p.locator('#articleSave').click();await p.waitForURL('**/#compose/pub-*');await go(p,'#studio');const file=await readFile(p,'#articleExport');
  for(const marker of [S,D,src.title,dest.title,'noteLinks','graphTerm'])assert.ok(!file.includes(marker));
  assert.deepEqual((await audit.check()).unexpected,[]);
 });
};
