'use strict';
const fs=require('node:fs');

// Two real Chromium pages share an isolated origin. Only feature exposure is
// changed. The deterministic last-read/last-write schedule is a separate unit
// regression; concurrent click() calls here do not prove any particular order.
module.exports=({test,assert,isolated,go,note,read,seed,selectBackup})=>{
 const submit=p=>p.locator('#editor button[type=submit]').click();
 const texts=p=>p.locator('#body').inputValue();
 const uiLockOff=async t=>{
  const {context,page:a}=await isolated(t);
  await context.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined}));
  await a.reload();
  const b=await context.newPage();await go(b,'#write');
  return {context,a,b};
 };
 const prompt=async(p,action,yes)=>{
  const dialog=p.waitForEvent('dialog');
  const done=action(),d=await dialog,text=d.message();await (yes?d.accept():d.dismiss());await done;
  assert.match(text,/缺少 Web Locks/);assert.match(text,/只有本页写入/);return text;
 };
 async function fill(p,title,body=title){await p.locator('#title').fill(title);await p.locator('#body').fill(body);}
 async function download(p,sel){
  const pending=p.waitForEvent('download');await p.locator(sel).click();
  return fs.readFileSync(await (await pending).path(),'utf8');
 }
 const status=async(p,sel,pattern)=>{
  await p.waitForFunction(([sel,source])=>new RegExp(source).test(document.querySelector(sel)?.textContent||''),[sel,pattern.source]);
 };
 test('private notes without locks: single-page opt-in, cancellation, TXT rescue and stored JSON export',async t=>{
  const {a,b}=await uiLockOff(t);
  const base={...note('old'),extra:{unknown:'kept'}},raw=JSON.stringify([base],null,2);
  await seed(a,raw);await go(a,'#write');
  await a.locator('#singlePageWarning').waitFor();
  assert.equal(await a.locator('#singlePageWarning').isVisible(),true);
  assert.equal(await a.locator('#checkNote').isVisible(),false);
  await fill(a,'未提交','  # 原始\n源文 🌱  ');await a.locator('#tags').fill('A，B');await a.locator('#summary').fill('合成摘要');
  await prompt(a,()=>submit(a),false);
  await status(a,'#saveStatus',/已取消保存/);assert.equal(await read(a),raw);
  assert.equal(await texts(a),'  # 原始\n源文 🌱  ');
  const txt=await download(a,'#keepNoteInput');
  for(const part of ['未提交','合成摘要','A，B','  # 原始\n源文 🌱  '])assert.ok(txt.includes(part));
  assert.deepEqual(JSON.parse(await download(a,'#export')),[base]);
  await prompt(a,()=>a.locator('[data-delete="old"]').click(),false);
  assert.match(await selectBackup(a,Buffer.from(JSON.stringify([note('new-import')])),false),/缺少 Web Locks/);
  assert.equal(await read(a),raw);assert.equal(await texts(a),'  # 原始\n源文 🌱  ');
  await prompt(a,()=>submit(a),true);await status(a,'#saveStatus',/本页已提交保存/);
  assert.equal(await a.locator('#body').isEditable(),true);
  const id=JSON.parse(await read(a))[0].id;assert.equal(new URL(a.url()).hash,'#write/'+id);
  await a.locator('#body').fill('第二版');await prompt(a,()=>submit(a),true);
  await status(a,'#saveStatus',/^本页已提交保存/);assert.equal(JSON.parse(await read(a)).find(n=>n.id===id)?.body,'第二版');
  await a.locator('#body').fill('  # 原始\n源文 🌱  ');await prompt(a,()=>submit(a),true);
  await status(a,'#saveStatus',/^本页已提交保存/);assert.equal(JSON.parse(await read(a)).find(n=>n.id===id)?.body,'  # 原始\n源文 🌱  ');
  await b.reload();const saved=JSON.parse(await read(b));
  assert.equal(saved.length,2);assert.equal(saved[0].id,id);assert.equal(saved[0].body,'  # 原始\n源文 🌱  ');assert.deepEqual(saved[1],base);
  await prompt(a,()=>a.locator('[data-delete="old"]').click(),true);
  await status(a,'#saveStatus',/本页已提交删除/);assert.deepEqual(JSON.parse(await download(a,'#export')).map(n=>n.id),[id]);
 });
 test('private notes without locks: simultaneous distinct submissions and stale same-note form recovery',async t=>{
  const {context,a,b}=await uiLockOff(t);await go(a,'#write');
  async function submitFresh(p,terminal,title,body=title){
   // Each editor here is submitted only once per load. No old outcome may
   // satisfy this wait; accepting the modal does not finish the async save.
   assert.equal(await p.locator('#saveStatus').textContent(),'');
   await prompt(p,()=>submit(p),true);await status(p,'#saveStatus',terminal);
   assert.equal(await p.locator('#title').inputValue(),title);assert.equal(await texts(p),body);
   assert.equal(await p.locator('#body').isEditable(),true);
   assert.equal(await p.locator('#editor :disabled').count(),0);
  }
  await Promise.all([fill(a,'A'),fill(b,'B')]);
  const either=/^(?:本页已提交保存|未保存)/;
  await Promise.all([submitFresh(a,either,'A'),submitFresh(b,either,'B')]);
  const submitted=new Map([
   [await a.locator('#checkNote').getAttribute('href'),'A'],
   [await b.locator('#checkNote').getAttribute('href'),'B']
  ]);
  const observer=await context.newPage();await go(observer,'#notebook');
  const snapshot=JSON.parse(await read(observer));assert.ok(snapshot.length>=1&&snapshot.length<=2);
  assert.equal(new Set(snapshot.map(n=>n.id)).size,snapshot.length);
  for(const n of snapshot){
   const source=submitted.get('#post/'+n.id);assert.ok(source,'stored ID belongs to a submitted editor');
   assert.deepEqual([n.title,n.body],[source,source]);
  }
  const item=snapshot[0],hash='#write/'+item.id;
  // Reload before starting the next case: both editors must open the same base.
  await Promise.all([go(a,hash),go(b,hash)]);await Promise.all([a.reload(),b.reload()]);
  await Promise.all([fill(a,'first','已提交版本'),fill(b,'second','请保留未提交版本')]);
  await submitFresh(a,/^本页已提交保存/,'first','已提交版本');
  assert.equal(JSON.parse(await read(b)).find(n=>n.id===item.id)?.body,'已提交版本');
  await submitFresh(b,/^未保存/,'second','请保留未提交版本');
  assert.equal(await b.getByRole('alert').filter({hasText:'已在其他页面修改或删除'}).isVisible(),true);
  assert.ok((await download(b,'#keepNoteInput')).endsWith('请保留未提交版本'));
  assert.equal(JSON.parse(await download(b,'#export')).find(n=>n.id===item.id).body,'已提交版本');
 });
 test('private notes without locks: large backup preview overlaps edit, preserves file, form and restored data',async t=>{
  const {a,b}=await uiLockOff(t);const original=note('editable');await seed(a,JSON.stringify([original]));
  await go(a,'#write');await go(b,'#write/editable');await fill(a,'本页未保存','本页仍可复制');
  const incoming={...note('large'),body:'测'.repeat(1_800_000)+'\r\n🪴'},file=Buffer.from(JSON.stringify([incoming]));
  assert.ok(file.length>5*1024*1024);
  const dialog=a.waitForEvent('dialog'),fileSelected=a.locator('#draftImport').setInputFiles({name:'synth.json',mimeType:'application/json',buffer:file});
  const d=await dialog;assert.match(d.message(),/缺少 Web Locks/);
  // Real modal stays open in one tab while the second editor saves. This
  // verifies the preview/commit re-read, not simultaneous storage operations.
  await fill(b,'改过的笔记','恢复预览期间的更改');await prompt(b,()=>submit(b),true);await status(b,'#saveStatus',/本页已提交保存/);
  assert.equal(JSON.parse(await read(b)).find(n=>n.id==='editable').body,'恢复预览期间的更改');
  await d.accept();await fileSelected;await status(a,'#draftImportStatus',/本页已提交导入/);
  assert.match(await a.locator('#draftImportStatus').textContent(),/请保留原备份/);
  assert.equal(await texts(a),'本页仍可复制');
  const exported=JSON.parse(await download(a,'#export'));
  await b.reload();const restored=JSON.parse(await read(b));assert.deepEqual(restored,exported);
  assert.deepEqual(restored.find(n=>n.id==='large'),incoming);assert.equal(restored.find(n=>n.id==='editable').body,'恢复预览期间的更改');
 });
};
