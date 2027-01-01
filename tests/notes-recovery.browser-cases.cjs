// #24: recovering old localStorage separately from the IDB authority.
// Optional real historical UI uses an exact offline extracted LEGACY_DIST.
'use strict';
const fs=require('node:fs');
const {readRaw,writeRaw,setQuota}=require('./draft-idb-probe.cjs');
module.exports=({test,assert,isolated,go,note,selectBackup})=>{
 const key='zx-drafts',cur='#noteCurrentRaw',old='#noteLegacyRaw',summary='#noteLegacySummary';
 const text=(p,which)=>p.locator(summary).filter({hasText:which}).waitFor({timeout:4000});
 const v1=p=>p.evaluate(k=>localStorage.getItem(k),key);
 async function both(p,raw,legacy){
  await writeRaw(p,key,raw);
  await p.evaluate(([k,raw])=>localStorage.setItem(k,raw),[key,legacy]);
  await go(p,'#write');await p.locator('#draftManager').waitFor();
 }
 async function file(p,sel){
  const wait=p.waitForEvent('download');await p.locator(sel).click();const d=await wait;
  return {name:d.suggestedFilename(),bytes:fs.readFileSync(await d.path())};
 }
 const equal=async(p,a,b)=>{assert.equal(await readRaw(p,key),a);assert.equal(await v1(p),b)};
 if(process.env.LEGACY_DIST)test('legacy note recovery: forgotten real old editor writes after migration; compare and save a conflicting version as a distinct note',async t=>{
  const {context,page:newPage}=await isolated(t),oldPage=await context.newPage();
  await require('./legacy-dist.cjs').installLegacy(oldPage,process.env.LEGACY_DIST);
  const fill=async(p,title,body)=>{await p.locator('#title').fill(title);await p.locator('#body').fill(body)};
  const submit=async(p)=>{await p.locator('#editor button[type=submit]').click();await p.waitForURL('**/#post/*');await p.locator('#articleBody').waitFor()};
  await go(oldPage,'#write');await fill(oldPage,'同一笔记（旧）','旧稿合成 🪶\n没有覆盖');await submit(oldPage);
  const [shared]=JSON.parse(await v1(oldPage));await go(oldPage,'#write');
  const saved=await file(oldPage,'#export');await fill(oldPage,'旧页未保存','旧版单独的记录');
  await go(newPage,'#write/'+shared.id);await fill(newPage,'同一笔记（新）','新稿保持不变');await submit(newPage);
  const current=await readRaw(newPage,key);assert.equal(await v1(newPage),null);
  assert.equal(await oldPage.evaluate(()=>typeof ZXDraftStore),'undefined');
  await submit(oldPage);await go(oldPage,'#write');
  assert.match(await selectBackup(oldPage,saved.bytes,true),/新增 1 篇/);
  const legacy=await v1(oldPage);assert.equal(JSON.parse(legacy).length,2);
  const expected=JSON.parse(current);assert.equal(expected[0].id,shared.id);assert.notEqual(shared.body,expected[0].body);
  await go(newPage,'#write');await newPage.reload();await newPage.locator('#draftManager').waitFor();
  t.diagnostic('Native IDB records: 1; actual old-tab localStorage writes produced 2 records (one divergent shared ID).');
  await text(newPage,'旧版独有 1 篇，新版独有 0 篇，同 ID 内容不同 1 篇');
  assert.equal((await file(newPage,cur)).bytes.toString(),current);assert.equal((await file(newPage,old)).bytes.toString(),legacy);
  assert.equal(await newPage.locator('#noteLegacyBody').inputValue(),shared.body);
  await equal(newPage,current,legacy);
  // Deliberate manual rescue from the read-only preview, never a hidden auto-merge.
  const source=await newPage.locator('#noteLegacyBody').inputValue();
  await fill(newPage,'单独保留的旧稿',source);await submit(newPage);
  const after=JSON.parse(await readRaw(newPage,key));assert.equal(after.length,2);assert.deepEqual(after[1],expected[0]);
  assert.notEqual(after[0].id,shared.id);assert.equal(after[0].body,shared.body);assert.equal(await v1(newPage),legacy);
 });
 test('legacy note recovery: raw equality, formatting-only difference, unknown fields and late same-count changes',async t=>{
  const {context,page:p}=await isolated(t),other=await context.newPage();await other.goto(p.url());
  const r={...note('same'),x:{colour:'synthetic'},body:'正文\r\n🌱'},raw=JSON.stringify([r],null,2);await both(p,raw,raw);
  await text(p,'两份原文完全相同');await equal(p,raw,raw);
  await p.locator('#body').fill('不重绘的编辑框');await p.locator('#body').focus();
  async function update(next){await other.evaluate(([k,v])=>localStorage.setItem(k,v),[key,next]);}
  const format=JSON.stringify([r]);await update(format);await text(p,'两份原文不同');await text(p,'相同记录 1 篇');
  assert.equal((await file(p,old)).bytes.toString(),format);
  const changed={...r,body:'<img src=x onerror="throw 123">\n新旧分歧',x:{colour:'later'}};
  const diff=JSON.stringify([changed]);await update(diff);await text(p,'同 ID 内容不同 1 篇');
  assert.equal(await p.locator('#noteLegacyBody').inputValue(),changed.body);
  assert.equal(await p.locator('#noteLegacyBody').isEditable(),false);
  assert.equal(await p.locator('#noteConflictPreview img').count(),0);
  assert.equal(await p.locator('#body').inputValue(),'不重绘的编辑框');
  assert.equal((await file(p,cur)).bytes.toString(),raw);
  assert.equal((await file(p,old)).bytes.toString(),diff);await equal(p,raw,diff);
  await go(p,'#articles');await p.getByRole('heading',{name:'全部文章',exact:true}).waitFor();
  assert.equal(await p.locator('#noteLegacyRecovery,#noteLegacyBody,#noteLegacyRaw').count(),0);
 });
 test('legacy note recovery: malformed or empty v1 stays separate; unpaired raw code units download losslessly',async t=>{
  const {page:p}=await isolated(t),raw='[]'; // Empty canonical notebook is still authoritative.
  for(const bad of ['','{"notes":null}','bad'+String.fromCharCode(0xd800)]){
   await both(p,raw,bad);await p.reload();await text(p,'旧副本损坏');
   const rescue=await file(p,old),malformed=/\p{Surrogate}/u.test(bad);
   assert.match(rescue.name,malformed?/\.utf16le\.bin$/:/\.txt$/);
   assert.deepEqual(rescue.bytes,Buffer.from(bad,malformed?'utf16le':'utf8'));
   assert.equal((await file(p,cur)).bytes.toString(),'[]');
   assert.equal(await selectBackup(p,rescue.bytes,true),undefined);
   await p.locator('#draftImportStatus').filter({hasText:'导入失败'}).waitFor();
   await equal(p,raw,bad);
  }
 });
 test('legacy note recovery: exceptionally deep extension never hides either exact raw rescue',async t=>{
  const {page:p}=await isolated(t),base=JSON.stringify([note('deep')]);
  const deep='{"v":'.repeat(12000)+'null'+'}'.repeat(12000);
  const raw=base.slice(0,-2)+',"extension":'+deep+'}]',legacy=raw+' ';
  await both(p,raw,legacy);await text(p,'相同记录 1 篇');
  // Engines with iterative JSON.stringify can still emit a portable file;
  // engines that cannot serialize this depth must label it as raw text.
  const ext=await p.evaluate(raw=>{try{JSON.stringify(JSON.parse(raw));return '.json'}catch{return '.txt'}},raw);
  for(const [sel,expected] of [[cur,raw],[old,legacy]]){
   const out=await file(p,sel);assert.ok(out.name.endsWith(ext));assert.equal(out.bytes.toString(),expected);
  }
  await equal(p,raw,legacy);
 });
 test('legacy note recovery: inaccessible old storage and malformed current do not invent an empty or latest copy',async t=>{
  const {page:p}=await isolated(t),raw='bad'+String.fromCharCode(0xdfff),legacy=JSON.stringify([note('only-old')]);
  await both(p,raw,legacy);await text(p,'新版数据异常');
  assert.deepEqual((await file(p,cur)).bytes,Buffer.from(raw,'utf16le'));
  assert.equal((await file(p,old)).bytes.toString(),legacy);
  const oldBlob=Buffer.from(legacy);assert.equal(await selectBackup(p,oldBlob,true),undefined);
  await p.locator('#draftImportStatus').filter({hasText:'无法安全读取现有笔记'}).waitFor();await equal(p,raw,legacy);
  await p.addInitScript(k=>{const get=Storage.prototype.getItem;Storage.prototype.getItem=function(n){if(n===k)throw new Error('denied for synthetic test');return get.call(this,n)}},key);
  await p.reload();await text(p,'旧存储不可访问');assert.equal(await p.locator(old).isVisible(),false);
  assert.deepEqual((await file(p,cur)).bytes,Buffer.from(raw,'utf16le'));
 });
 test('legacy note recovery: actual target quota, cancel, retry and no-lock opt-in keep both versions intact',async t=>{
  // Establish a small limit BEFORE IDB is first created, so the browser
  // cannot reuse an earlier high reservation. Old localStorage is separate.
  const entropy=require('node:crypto').createHash('shake256',{outputLength:2350000}).update('synthetic-24-quota').digest('base64');
  const {context,page:p}=await isolated(t),r=note('canonical'),extra={...note('uniquely-old'),body:entropy,ext:[3,null,'🌱']};
  await context.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined}));await p.reload();
  const raw=JSON.stringify([r],null,2),legacy=JSON.stringify([extra,{...r,body:'同 ID 旧稿'}],null,2);
  const undo=await setQuota(p,256*1024);
  await both(p,raw,legacy);await p.reload();await text(p,'同 ID 内容不同 1 篇');
  const bytes=(await file(p,old)).bytes;assert.equal(bytes.toString(),legacy);
  await p.locator('#body').fill('正在编辑，不应丢失');assert.match(await selectBackup(p,bytes,false),/缺少 Web Locks/);
  await p.locator('#draftImportStatus').filter({hasText:'已取消导入'}).waitFor();await equal(p,raw,legacy);
  try{
   assert.match(await selectBackup(p,bytes,true),/新增 1 篇，重复 0 篇，冲突 1 篇/);
   assert.match(await p.locator('#draftImportStatus').textContent(),/导入失败/);
   await p.getByRole('alert').filter({hasText:'空间不足'}).waitFor();await equal(p,raw,legacy);
  }finally{await undo()}
  assert.equal(await p.locator('#body').inputValue(),'正在编辑，不应丢失');
  assert.match(await selectBackup(p,bytes,true),/新增 1 篇/);
  await p.locator('#draftImportStatus').filter({hasText:'本页已提交导入：新增 1 篇'}).waitFor();
  assert.deepEqual(JSON.parse(await readRaw(p,key)),[extra,r]);assert.equal(await v1(p),legacy);
  assert.equal(await p.locator('#body').inputValue(),'正在编辑，不应丢失');
 });
};
