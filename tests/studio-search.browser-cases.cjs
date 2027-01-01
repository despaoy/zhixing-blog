const {readRaw,writeRaw} = require('./draft-idb-probe.cjs');
// Issues #8–9: only synthetic manuscripts, loopback origin and an isolated profile.
const fs = require('node:fs');
module.exports = ({test,assert,isolated,go,note}) => {
  const key='zx-article-drafts-v1';
  const query=p=>p.getByRole('searchbox',{name:'关键词'});
  const category=p=>p.getByRole('combobox',{name:'草稿分类'});
  const reset=p=>p.getByRole('button',{name:'清空筛选'});
  const rows=p=>p.locator('#articleDraftList .studio-row');
  const ids=p=>rows(p).evaluateAll(nodes=>nodes.map(n=>n.hash.slice('#compose/'.length)));
  const setup=async t=>{
    const {context,page}=await isolated(t);
    const docs=Array.from({length:36},(_,i)=>({id:'pub-fixture-'+i,revision:1,updated:'2026-12-01',
      title:i%2?'每周观察':'每周观察 · 续',category:['科研','技术','生活'][i%3],summary:'合成摘要 '+i,body:'合成正文 '+i}));
    for(const i of [3,4,6]) Object.assign(docs[i],{title:'同名复盘',summary:i===6?'另一期':'相同摘要',body:i===6?'河岸':'水獭日志 Pinion '+i});
    for(const [i,c] of ['', '全部','未分类',' <自定义&分类> '].entries()) docs[32+i].category=c;
    docs[30].category='全部分类（不限）';docs[31].category='未分类（空分类）';
    const raw=JSON.stringify({version:1,articles:docs},null,2);
    const privateRaw=JSON.stringify([note('local-synthetic','仅私人分界Eight')]);
    await page.evaluate(([key,raw,priv])=>{localStorage.setItem(key,raw);localStorage.setItem('zx-drafts',priv);},[key,raw,privateRaw]);
    await go(page,'#studio');await rows(page).first().waitFor();
    return {context,page,docs,raw,privateRaw};
  };
  test('studio search: local title/category/summary/body, exact IDs and full backup despite filters',async t=>{
    const {page,docs,raw,privateRaw}=await setup(t);
    const requests=[];page.on('request',r=>requests.push(r.url()));
    // Detect identical-byte rewrites too; comparing final storage alone would miss them.
    await page.evaluate(()=>{window.filterWrites=[];for(const name of ['setItem','removeItem','clear']){const old=Storage.prototype[name];Storage.prototype[name]=function(...args){window.filterWrites.push(name);return old.apply(this,args);};}const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){window.filterWrites.push('put');return put.apply(this,args)};});
    const initial=await ids(page);assert.deepEqual(initial,docs.map(a=>a.id));
    for(const [q,expected] of [['同名复盘',[3,4,6]],['另一期',[6]],['水獭',[3,4]],['  pInIoN ',[3,4]],['仅私人分界Eight',[]],['三维点云域泛化：从问题出发',[]]]){
      await query(page).fill(q);assert.deepEqual(await ids(page),expected.map(i=>docs[i].id));
    }
    await page.getByText('没有符合当前条件的文章草稿。',{exact:false}).waitFor();
    await query(page).fill('科研');assert.deepEqual(await ids(page),docs.filter(d=>d.category==='科研').map(d=>d.id));
    await query(page).fill('pINion');await category(page).selectOption(':技术');
    assert.deepEqual(await ids(page),[docs[4].id]);assert.match(await rows(page).innerText(),/技术/);
    assert.deepEqual(requests,[],'filtering should issue no requests');
    const pending=page.waitForEvent('download');await page.locator('#articleExport').click();
    const got=JSON.parse(fs.readFileSync(await (await pending).path(),'utf8'));
    assert.equal(got.format,'zhixing.article-drafts');assert.deepEqual(got.articles,docs);
    await reset(page).click();assert.deepEqual(await ids(page),initial);
    await query(page).fill('pINION 4');assert.deepEqual(await ids(page),[docs[4].id]);await reset(page).click();
    assert.deepEqual(await page.evaluate(key=>[localStorage.getItem(key),localStorage.getItem('zx-drafts'),window.filterWrites],key),[raw,privateRaw,[]]);
    assert.equal(new URL(page.url()).hash,'#studio');assert.ok(!JSON.stringify(await page.evaluate(()=>history.state)).includes('pINion'));
  });
  test('studio search: distinct literal, blank and custom categories; reset after no matches',async t=>{
    const {page,docs}=await setup(t);
    for(const i of [30,31,32,33,34,35]){
      await category(page).selectOption(':'+docs[i].category);assert.deepEqual(await ids(page),[docs[i].id]);
      assert.ok((await rows(page).innerText()).includes(docs[i].category.trim()||'空分类'));
    }
    const options=await category(page).locator('option').allTextContents();assert.equal(new Set(options).size,options.length);
    await query(page).fill('no-such-eight');assert.deepEqual(await ids(page),[]);
    await reset(page).click();assert.equal(await query(page).inputValue(),'');assert.equal(await category(page).inputValue(),'');
    assert.equal(await rows(page).count(),36);assert.equal(await query(page).evaluate(e=>e===document.activeElement),true);
  });
  test('studio search: edit the matching duplicate by ID; explicit return, Back and a fresh list',async t=>{
    const {page,docs}=await setup(t);const target=docs[4];
    await query(page).fill('pINion');await category(page).selectOption(':技术');
    await rows(page).click();await page.waitForURL('**/#compose/'+target.id);
    assert.equal(await page.locator('#articleSource').inputValue(),target.body);
    await page.locator('#articleSummary').fill('仅目标稿更新');await page.locator('#articleSave').click();
    await page.waitForFunction(()=>document.querySelector('#studioStatus')?.textContent.includes('已保存到当前入口'));
    await page.getByRole('link',{name:'返回文章草稿箱'}).click();await rows(page).first().waitFor();
    assert.equal(await query(page).inputValue(),'pINion');assert.equal(await category(page).inputValue(),':技术');
    assert.deepEqual(await ids(page),[target.id]);assert.match(await rows(page).innerText(),/仅目标稿更新/);
    const edited=JSON.parse(await readRaw(page,key)).articles;
    for(const d of docs.filter(d=>d.id!==target.id))assert.deepEqual(edited.find(a=>a.id===d.id),d);
    await rows(page).click();await page.locator('#articleTitle').waitFor();await page.goBack();
    await rows(page).first().waitFor();assert.deepEqual(await ids(page),[target.id]);
    assert.equal(await rows(page).evaluate(n=>n===document.activeElement),true);
    await page.locator('a[href="#compose"]').click();await page.locator('#articleTitle').fill('新建不匹配稿');
    await page.locator('#articleSource').fill('未匹配的合成正文');await page.locator('#articleSave').click();
    await page.waitForURL(/#compose\/pub-/);await page.getByRole('link',{name:'返回文章草稿箱'}).click();
    await rows(page).first().waitFor();assert.equal(await query(page).inputValue(),'pINion');
    assert.equal(await category(page).inputValue(),':技术');assert.deepEqual(await ids(page),[target.id]);
    await go(page,'#home');await page.locator('.hero').waitFor();await go(page,'#studio');await rows(page).first().waitFor();
    assert.equal(await query(page).inputValue(),'');assert.equal(await rows(page).count(),37);
  });
  test('studio search: live cross-tab category removal, addition, stable focus and corrupt-store recovery',async t=>{
    const {context,page,docs}=await setup(t), other=await context.newPage();const d=docs[35];
    await query(page).fill('合成正文');await category(page).selectOption(':'+d.category);await query(page).focus();
    const editor=other.locator('#articleCategory');await go(other,'#compose/'+d.id);await editor.fill('新专题');
    const save=async()=>{await other.locator('#articleSave').click();await other.waitForFunction(()=>document.querySelector('#studioStatus')?.textContent.includes('已保存到当前入口'));};
    await save();await page.getByText('没有符合当前条件的文章草稿。',{exact:false}).waitFor();
    assert.equal(await category(page).inputValue(),':'+d.category);assert.equal(await query(page).inputValue(),'合成正文');
    assert.equal(await query(page).evaluate(e=>e===document.activeElement),true);
    assert.ok((await category(page).locator('option').allTextContents()).includes('分类：新专题'));
    await editor.fill(d.category);await save();await rows(page).first().waitFor();assert.deepEqual(await ids(page),[d.id]);
    const good=await readRaw(other,key);await writeRaw(other,key,'{broken');
    await page.locator('#articleDraftList[role=alert]').waitFor();assert.equal(await rows(page).count(),0);
    await query(page).fill('合成');assert.match(await page.locator('#articleDraftList').innerText(),/异常/);
    await writeRaw(other,key,good);await rows(page).first().waitFor();
    assert.deepEqual(await ids(page),[d.id]);assert.equal(await query(page).inputValue(),'合成');
  });
  test('studio search: separate fields, Unicode folding, and refreshed contents with unchanged ID/revision',async t=>{
    const {context,page,docs}=await setup(t), other=await context.newPage();
    await go(other,'#studio');
    const row={...docs[0],summary:'分界词',body:'第二字段 İZMIR 旧尾词'};
    const replace=async records=>other.evaluate(([k,records])=>{
      localStorage.setItem(k,JSON.stringify({version:1,articles:records}));
    },[key,records]);
    await replace([row]);await page.waitForFunction(()=>document.querySelector('#studioCount').textContent==='显示 1 / 1 篇本机文章草稿');
    for(const [value,want] of [['分界词第二字段',[]],['分界词 第二字段',[]],['I\u0307z',[row.id]],['旧尾词',[row.id]]]){
      await query(page).fill(value);assert.deepEqual(await ids(page),want);
    }
    // Backup/manual storage notifications need not advance a record's revision.
    await replace([{...row,body:'第二字段 新尾词'}]);
    await page.waitForFunction(()=>document.querySelector('#studioCount').textContent==='显示 0 / 1 篇本机文章草稿');
    assert.equal(await query(page).inputValue(),'旧尾词');assert.deepEqual(await ids(page),[]);
    await query(page).fill('新尾词');assert.deepEqual(await ids(page),[row.id]);
  });
  test('studio search: 320px keyboard-only filter, open and reset with import preview intact',async t=>{
    const {page,docs,raw}=await setup(t);await page.setViewportSize({width:320,height:740});
    const incoming={...docs[0],id:'pub-incoming-eight'};
    await page.locator('#articleImport').setInputFiles({name:'synthetic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'zhixing.article-drafts',version:1,articles:[incoming]}))});
    await page.locator('#articleImportControls').waitFor();const preview=await page.locator('#articleBackupStatus').textContent();
    await page.getByRole('link',{name:'查看私人笔记'}).focus();await page.keyboard.press('Tab');
    assert.equal(await query(page).evaluate(e=>e===document.activeElement),true);
    await page.keyboard.type('PINION');await page.keyboard.press('Tab');
    assert.equal(await category(page).evaluate(e=>e===document.activeElement),true);
    // Native select: all → 科研 → 技术 (in order of first appearance in the fixture).
    await page.keyboard.press('Home');await page.keyboard.press('ArrowDown');await page.keyboard.press('ArrowDown');
    assert.equal(await category(page).inputValue(),':技术');assert.deepEqual(await ids(page),[docs[4].id]);
    await page.keyboard.press('Tab');assert.equal(await reset(page).evaluate(e=>e===document.activeElement),true);
    assert.equal(await page.locator('#articleBackupStatus').textContent(),preview);assert.equal(await page.locator('#articleImportControls').isVisible(),true);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    for(const ctrl of [query(page),category(page),reset(page)]){const b=await ctrl.boundingBox();assert.ok(b&&b.x>=0&&b.x+b.width<=320);}
    await page.keyboard.press('Tab');assert.equal(await rows(page).evaluate(e=>e===document.activeElement),true);
    await page.keyboard.press('Enter');await page.waitForURL('**/#compose/'+docs[4].id);assert.equal(await page.locator('#articleSource').inputValue(),docs[4].body);
    await page.locator('#articleCancel').focus();await page.keyboard.press('Enter');await rows(page).first().waitFor();
    assert.deepEqual(await ids(page),[docs[4].id]);await reset(page).focus();await page.keyboard.press('Enter');
    assert.deepEqual(await ids(page),docs.map(d=>d.id));assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),raw);
  });
};
