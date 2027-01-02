// Optional browser-level regression: install Playwright with Chromium first,
// then run CHROMIUM_PATH=/path/to/chromium node --test tests/app.test.browser.cjs.
// No browser dependency is needed to use the static site or run app.test.cjs.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const {staticServer}=require('./reader-http.cjs');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const {readRaw,writeRaw,setQuota,waitQueue}=require('./draft-idb-probe.cjs');
const root = path.resolve(__dirname, '../dist');
const key = 'zx-drafts';
let server, origin, browser;
before(async () => {
  server = staticServer(root);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  origin = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, headless: true });
});
after(async () => {
  await browser?.close();
  if (server) await new Promise(resolve => server.close(resolve));
});
function note(id, title = id) {
  return { id, title, body: '正文', category: '生活日常', summary: '摘要', tags: ['生活'], date: '2026-12-18', local: true };
}
async function isolated(t) {
  const context = await browser.newContext();
  t.after(() => context.close());
  const page = await context.newPage();
  await page.goto(origin);
  return { context, page };
}
async function seed(page, raw) {
  // This helper seeds an unmigrated v1 fixture, never a second live copy of
  // an existing authority. Use writeRaw for a concurrent canonical replacement.
  await page.evaluate(async ([key, raw]) => {
    if((await indexedDB.databases()).some(db=>db.name===key+'-tx-v1'))throw Error('legacy seed after migration');
    localStorage.setItem(key,raw);
  }, [key, raw]);
  await page.reload();
}
const read = page => readRaw(page,key);
const go = (page, hash) => page.goto(origin + '/' + hash);
async function edit(page, title) {
  await page.locator('#title').fill(title);
  await page.locator('#body').fill('正文 ' + title);
}
const submit = page => page.locator('#editor button[type=submit]').click();
const saved = page => page.waitForURL('**/#post/*');
const notice = (page, text) => page.getByRole('alert').filter({ hasText: text }).waitFor({ timeout: 3000 });

test('independent concurrent and stale-tab saves preserve both notes', async t => {
  const { context, page: a } = await isolated(t);
  const b = await context.newPage();
  await Promise.all([go(a, '#write'), go(b, '#write')]);
  await Promise.all([edit(a, 'A'), edit(b, 'B')]);
  await submit(a);
  await saved(a);
  await submit(b);
  await saved(b);
  assert.deepEqual(JSON.parse(await read(a)).map(n => n.title).sort(), ['A', 'B']);
  await Promise.all([go(a, '#write'), go(b, '#write')]);
  await Promise.all([edit(a, 'C'), edit(b, 'D')]);
  assert.equal(await a.evaluate(() => Boolean(navigator.locks?.request)), true);
  await Promise.all([submit(a), submit(b)]);
  await Promise.all([saved(a), saved(b)]);
  assert.deepEqual(JSON.parse(await read(a)).map(n => n.title).sort(), ['A', 'B', 'C', 'D']);
});

test('same-note edit conflicts keep the unsaved form and prior version', async t => {
  const { context, page: a } = await isolated(t);
  await seed(a, JSON.stringify([note('local-1', '初稿')]));
  const b = await context.newPage();
  await Promise.all([go(a, '#write/local-1'), go(b, '#write/local-1')]);
  await Promise.all([edit(a, '版本 A'), edit(b, '版本 B')]);
  await submit(a);
  await saved(a);
  await notice(b, '已在其他页面修改');
  await submit(b);
  await b.locator('#editor button[type=submit]:not([disabled])').waitFor();
  assert.equal(JSON.parse(await read(a))[0].title, '版本 A');
  assert.equal(await b.locator('#title').inputValue(), '版本 B');
  assert.equal(await b.locator('#body').inputValue(), '正文 版本 B');
});

test('malformed storage is untouched and original bytes are downloadable', async t => {
  const { page } = await isolated(t);
  const raw = '{broken';
  await seed(page, raw);
  await notice(page, '无法读取本地笔记');
  await page.locator('#posts .post').first().waitFor();
  await go(page, '#write');
  await edit(page, '不允许覆盖');
  await submit(page);
  await page.locator('#editor button[type=submit]:not([disabled])').waitFor();
  assert.equal(await read(page), raw);
  assert.equal(await page.locator('#title').inputValue(), '不允许覆盖');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '下载原始笔记数据' }).click();
  assert.equal(fs.readFileSync(await (await download).path(), 'utf8'), raw);
});

test('bad record shapes never break the sample site', async t => {
  const { page } = await isolated(t);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  for (const raw of ['null', '{}', '[null]', '[{"id":"local-x"}]', JSON.stringify([note('local-dup'), note('local-dup')])]) {
    await seed(page, raw);
    await notice(page, '无法读取本地笔记');
    await page.locator('#posts .post').first().waitFor();
    assert.equal(await read(page), raw);
  }
  assert.deepEqual(errors, []);
});

test('write failure retains editor text and previous data', async t => {
  const { page } = await isolated(t);
  const raw = JSON.stringify([note('local-1')]);
  await seed(page, raw);
  await go(page, '#write');
  const restoreQuota = await setQuota(page,1);
  await edit(page, '未保存的新笔记');
  await submit(page);
  await notice(page, '笔记未保存');
  assert.equal(await read(page), raw);
  assert.equal(await page.locator('#title').inputValue(), '未保存的新笔记');
  await restoreQuota();
});

test('invalid hash routes fall back without a page error', async t => {
  const { page } = await isolated(t);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  for (const hash of ['#%', '#constructor', '#__proto__', '#post/%E0%A4%A']) {
    await go(page, hash);
    await page.locator('.hero').waitFor({ timeout: 1500 });
    assert.match(await page.locator('#crumb').textContent(), /首页/);
  }
  await go(page, '#articles');
  await page.locator('#posts .post').first().waitFor();
  assert.deepEqual(errors, []);
});

test('delete in note management preserves another open editor', async t => {
  const { page } = await isolated(t);
  await seed(page, JSON.stringify([note('local-1'), note('local-2')]));
  await go(page, '#write/local-1');
  await edit(page, '尚未保存的编辑');
  page.once('dialog', d => d.accept());
  await page.locator('[data-delete="local-2"]').click();
  await page.locator('[data-delete="local-2"]').waitFor({ state: 'detached' });
  assert.equal(await page.locator('#title').inputValue(), '尚未保存的编辑');
  assert.equal(await page.locator('#body').inputValue(), '正文 尚未保存的编辑');
  assert.deepEqual(JSON.parse(await read(page)).map(n => n.id), ['local-1']);
});

test('existing notes can be read, edited, refreshed, searched and exported', async t => {
  const { page } = await isolated(t);
  const original = note('local-legacy', '旧笔记');
  await seed(page, JSON.stringify([original]));
  await go(page, '#post/local-legacy');
  assert.equal(await page.locator('.article-title').textContent(), '旧笔记');
  await page.getByRole('link', { name: '编辑笔记' }).click();
  await edit(page, '新笔记');
  await submit(page);
  await saved(page);
  await page.reload();
  assert.equal(await page.locator('.article-title').textContent(), '新笔记');
  const stored = JSON.parse(await read(page))[0];
  assert.deepEqual(Object.keys(stored).sort(), Object.keys(original).sort());
  assert.equal(stored.id, original.id);
  await go(page, '#notebook'); // search now lives in the private notebook
  await page.locator('#search').fill('新笔记');
  assert.equal(await page.locator('#posts .post').count(), 1);
  await go(page, '#write');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出全部笔记' }).click();
  assert.deepEqual(JSON.parse(fs.readFileSync(await (await download).path(), 'utf8')), [stored]);
});

test('pending cross-tab lock temporarily disables editor inputs, then saves', async t => {
  const { page } = await isolated(t);
  await go(page, '#write');
  await edit(page, '等待锁的笔记');
  await page.evaluate(() => new Promise(ready => {
    navigator.locks.request('zx-drafts', () => new Promise(release => {
      window.releaseTestLock = release;
      ready();
    }));
  }));
  await submit(page);
  await page.locator('#title[disabled]').waitFor({ timeout: 3000 });
  assert.equal(await read(page), null);
  await page.evaluate(() => window.releaseTestLock());
  await saved(page);
  assert.equal(JSON.parse(await read(page))[0].title, '等待锁的笔记');
});

const importInput = page => page.locator('#draftImport');
const importStatus = page => page.locator('#draftImportStatus');
function jsonBackup(notes) {
  return Buffer.from(JSON.stringify(notes), 'utf8');
}
async function selectBackup(page, buffer, acceptDialog) {
  let prompt;
  const handle = dialog => {
    prompt = dialog.message();
    return acceptDialog ? dialog.accept() : dialog.dismiss();
  };
  page.once('dialog', handle);
  try {
    await importInput(page).setInputFiles(typeof buffer === 'string' ? buffer : { name: '知行札记-本地笔记.json', mimeType: 'application/json', buffer });
    await page.locator('#draftImport:not([disabled])').waitFor({ timeout: 5000 });
    return prompt;
  } finally {
    page.off('dialog', handle);
  }
}

test('actual export JSON round-trips to a fresh browser and preserves an open form', async t => {
  const { page: sourcePage } = await isolated(t);
  const legacy = [note('local-old', '旧版本笔记'), note('local-other', '日常')];
  await seed(sourcePage, JSON.stringify(legacy));
  await go(sourcePage, '#write');
  const exportEvent = sourcePage.waitForEvent('download');
  await sourcePage.getByRole('button', { name: '导出全部笔记' }).click();
  const exported = fs.readFileSync(await (await exportEvent).path());

  const { page } = await isolated(t);
  await go(page, '#write');
  await edit(page, '当前未保存');
  const prompt = await selectBackup(page, exported, true);
  assert.match(prompt, /新增 2 篇，重复 0 篇，冲突 0 篇/);
  assert.match(prompt, /不含壁纸，也不会上传/);
  assert.match(await importStatus(page).textContent(), /导入完成：新增 2 篇/);
  assert.deepEqual(JSON.parse(await read(page)), legacy);
  assert.equal(await page.locator('#title').inputValue(), '当前未保存');
  assert.equal(await page.locator('#body').inputValue(), '正文 当前未保存');
  await go(page, '#post/local-old');
  assert.equal(await page.locator('.article-title').textContent(), '旧版本笔记');
});

test('real import preview and result distinguish new, duplicate and conflict', async t => {
  const { page } = await isolated(t);
  const original = [note('local-a'), note('local-b','本地版本')];
  await seed(page, JSON.stringify(original, null, 2));
  await go(page, '#write/local-b');
  await edit(page, '未提交编辑');
  const file = jsonBackup([Object.fromEntries(Object.entries(original[0]).reverse()), note('local-b','备份版本'), note('local-c')]);
  const prompt = await selectBackup(page, file, true);
  assert.match(prompt, /新增 1 篇，重复 1 篇，冲突 1 篇/);
  assert.match(await importStatus(page).textContent(), /新增 1 篇，重复 1 篇，冲突 1 篇/);
  assert.deepEqual(JSON.parse(await read(page)), [note('local-c'), ...original]);
  const raw = await read(page);
  assert.match(await selectBackup(page, file, true), /新增 0 篇，重复 2 篇，冲突 1 篇/);
  assert.equal(await read(page), raw);
  assert.equal(await page.locator('#title').inputValue(), '未提交编辑');
});

test('invalid files, corrupt storage and cancellation never overwrite data', async t => {
  const { page } = await isolated(t);
  const raw = JSON.stringify([note('local-a')], null, 2);
  await seed(page, raw);
  await go(page, '#write');
  await edit(page, '保留编辑框');
  for (const buffer of [
    Buffer.from('{broken'), jsonBackup([note('local-new'), null]), jsonBackup([note('local-dup'), note('local-dup')]),
    jsonBackup([note('point-dg')]), Buffer.from([0xff]),
  ]) {
    assert.equal(await selectBackup(page, buffer, false), undefined);
    assert.match(await importStatus(page).textContent(), /导入失败/);
    assert.equal(await read(page), raw);
  }
  assert.match(await selectBackup(page, jsonBackup([note('local-new')]), false), /新增 1 篇/);
  assert.match(await importStatus(page).textContent(), /已取消导入/);
  assert.equal(await read(page), raw);
  assert.equal(await page.locator('#title').inputValue(), '保留编辑框');

  const damage = '{broken';
  await seed(page, damage);
  assert.equal(await selectBackup(page, jsonBackup([note('local-new')]), true), undefined);
  assert.match(await importStatus(page).textContent(), /无法安全读取现有笔记/);
  await page.getByRole('button', { name: '下载原始笔记数据' }).waitFor();
  assert.equal(await read(page), damage);
});

test('real quota failure during import preserves storage and draft, then allows retry', async t => {
  const { page } = await isolated(t);
  const raw = JSON.stringify([note('local-prev')]);
  await seed(page, raw);
  await go(page, '#write');
  await edit(page, '未保存的内容');
  const restoreQuota = await setQuota(page,1);
  const file = jsonBackup([note('local-new')]);
  await selectBackup(page, file, true);
  assert.match(await importStatus(page).textContent(), /导入失败/);
  await notice(page, '笔记未保存');
  assert.equal(await read(page), raw);
  assert.equal(await page.locator('#title').inputValue(), '未保存的内容');
  await restoreQuota();
  await selectBackup(page, file, true);
  assert.deepEqual(JSON.parse(await read(page)).map(n => n.id), ['local-new','local-prev']);
});

test('after actual cross-tab lock wait, import recomputes conflicts and preserves latest data', async t => {
  const { page: a, context } = await isolated(t);
  const existing = note('local-existing');
  await seed(a, JSON.stringify([existing]));
  const b = await context.newPage();
  await Promise.all([go(a, '#write'), go(b, '#write')]);
  await edit(a, '导入时正在编辑的内容');
  await b.evaluate(() => new Promise(ready => {
    navigator.locks.request('zx-drafts', () => new Promise(release => {
      window.releaseImportLock = release;
      ready();
    }));
  }));
  const confirm=a.waitForEvent('dialog').then(async dialog=>{const text=dialog.message();await dialog.accept();return text});
  await importInput(a).setInputFiles({
    name:'backup.json',mimeType:'application/json',
    buffer:jsonBackup([note('local-concurrent','旧版备份'),note('local-new')]),
  });
  await a.locator('#draftImport[disabled]').waitFor();
  assert.match(await confirm, /新增 2 篇，重复 0 篇，冲突 0 篇/);
  await waitQueue(b,key,1);
  const latest = note('local-concurrent','另一页刚保存');
  await writeRaw(b,key,JSON.stringify([latest,note('local-unrelated'),existing]));
  await b.evaluate(() => window.releaseImportLock());
  await a.locator('#draftImport:not([disabled])').waitFor();
  assert.match(await importStatus(a).textContent(), /新增 1 篇，重复 0 篇，冲突 1 篇/);
  assert.match(await importStatus(a).textContent(), /已按最新数据重新统计/);
  assert.deepEqual(JSON.parse(await read(a)), [note('local-new'), latest, note('local-unrelated'), existing]);
  assert.equal(await a.locator('#title').inputValue(), '导入时正在编辑的内容');
});

test('concurrent deletion cannot expand the preview-approved import set', async t => {
  const { page: a, context } = await isolated(t);
  const existing = [note('local-repeat'), note('local-conflict','本地版本')];
  await seed(a, JSON.stringify(existing));
  const b = await context.newPage();
  await Promise.all([go(a, '#write'),go(b, '#write')]);
  await b.evaluate(() => new Promise(ready => {
    navigator.locks.request('zx-drafts', () => new Promise(release => {
      window.releaseDeletionLock = release;
      ready();
    }));
  }));
  const confirm=a.waitForEvent('dialog').then(async dialog=>{const text=dialog.message();await dialog.accept();return text});
  await importInput(a).setInputFiles({
    name:'backup.json', mimeType:'application/json',
    buffer:jsonBackup([existing[0], note('local-conflict','备份版本'),note('local-new')]),
  });
  await a.locator('#draftImport[disabled]').waitFor();
  assert.match(await confirm, /新增 1 篇，重复 1 篇，冲突 1 篇/);
  await waitQueue(b,key,1);
  await writeRaw(b,key,'[]');
  await b.evaluate(() => window.releaseDeletionLock());
  await a.locator('#draftImport:not([disabled])').waitFor();
  assert.match(await importStatus(a).textContent(), /新增 1 篇，重复 0 篇，冲突 0 篇，因并发删除跳过 2 篇/);
  assert.deepEqual(JSON.parse(await read(a)), [note('local-new')]);
});

async function exportFromManager(page) {
  await go(page, '#write');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出全部笔记' }).click();
  return JSON.parse(fs.readFileSync(await (await download).path(), 'utf8'));
}

for (const [scenario, importedCategory, changeTo, cancel] of [
  ['custom body-only', '读书摘录', null, false],
  ['preset body-only', '生活日常', null, false],
  ['explicit change', '读书摘录', '技术学习', false],
  ['cancel after changing both fields', '读书摘录', '动漫游戏', true],
  ['literal text and surrounding whitespace', '  绘本 <摘录> & "短评"\r\n ', null, false],
  ['empty category', '', null, false],
]) {
  test('imported category round-trip: ' + scenario, async t => {
    const { page: source } = await isolated(t);
    await go(source, '#write');
    assert.equal(await source.locator('#category').inputValue(), '科研笔记');
    await edit(source, '合成测试笔记');
    await submit(source);
    await saved(source);
    const [exported] = await exportFromManager(source);
    const incoming = { ...exported, id: 'local-round2', category: importedCategory };
    assert.notEqual(incoming.id, exported.id);

    const { page } = await isolated(t);
    await go(page, '#write');
    assert.equal(await read(page), null);
    assert.match(await selectBackup(page, jsonBackup([incoming]), true), /新增 1 篇/);
    await page.getByRole('link', { name: incoming.title }).click();
    await page.getByRole('link', { name: '编辑笔记' }).click();
    const category = page.getByLabel('分类', { exact: true });
    const initialSelection = await category.inputValue();
    if (changeTo !== null) await category.selectOption({ value: changeTo });
    const newBody = '合成测试：已修改正文';
    await page.getByLabel('正文', { exact: true }).fill(newBody);
    if (cancel) {
      await page.getByRole('link', { name: '取消' }).click();
      await page.waitForURL('**/#articles');
    } else {
      await submit(page);
      await saved(page);
    }
    await page.reload();
    const result = await exportFromManager(page);
    // Check the actual download first: a broken editor must reach save and export.
    assert.deepEqual(result.map(({ id, category, body }) => ({ id, category, body })), [{
      id: incoming.id, category: cancel ? importedCategory : (changeTo ?? importedCategory),
      body: cancel ? incoming.body : newBody,
    }]);
    if (cancel) assert.deepEqual(result, [incoming]);
    assert.equal(initialSelection, importedCategory);
  });
}

const researchBody = [
  '', '# 两次测量的误差', '', '- 第一组：样本均值 $\\bar{x}$。', '- 第二组：标记为 `$raw$`。',
  '', '$$', 'L = \\frac{1}{n}\\sum_{i=1}^n(x_i-\\bar{x})^2', '$$', '',
  '```python', 'def label(x):', '    return "$x$ = " + str(x)  # $5', '```', '',
  '减免 $2.50，$n$ 个样本。', '$$', 'L = a', '+ b', '- c', '$$', '',
  '未完成 $a，后面是$b$。', '', '损坏的命令 $\\unknownTestMacro{a}$；未写完 $x_{i', '',
].join('\n');

test('same synthetic Chinese Markdown, MathML and highlighted Python survive a real edit, export and import', async t => {
  const { page } = await isolated(t);
  await go(page,'#write');
  await page.getByLabel('标题',{exact:true}).fill('合成实验记录');
  await page.getByLabel('正文',{exact:true}).fill(researchBody);
  const preview = page.locator('#bodyPreview');
  await preview.locator('.math-block math mfrac').waitFor();
  assert.equal(await preview.locator('h1').textContent(), '两次测量的误差');
  assert.equal(await preview.locator('li').count(),2);
  assert.equal(await preview.locator('math').count(),5);
  assert.equal(await preview.locator('math annotation').last().textContent(),'b');
  assert.ok((await preview.innerText()).includes('未完成 $a，后面是'));
  assert.equal(await preview.locator('math annotation').nth(2).textContent(),'n');
  assert.equal(await preview.locator('.math-block math annotation').last().textContent(),'L = a\n+ b\n- c');
  assert.ok((await preview.innerText()).includes('减免 $2.50，'));
  assert.equal(await preview.locator('li code').textContent(),'$raw$');
  assert.equal(await preview.locator('pre code').textContent(),'def label(x):\n    return "$x$ = " + str(x)  # $5\n');
  assert.equal(await preview.locator('pre .token.keyword').first().textContent(),'def');
  assert.match(await preview.innerText(),/\$\\unknownTestMacro\{a\}\$；未写完 \$x_\{i/);
  const html = await preview.innerHTML();
  await submit(page); await saved(page);
  assert.equal(await page.locator('#articleBody').innerHTML(),html);
  const [exported] = await exportFromManager(page);
  assert.equal(exported.body,researchBody);
  const { page: restored } = await isolated(t);
  await go(restored,'#write');
  const incoming = {...exported, category:'读书讨论', body:researchBody.replaceAll('\n','\r\n')};
  await selectBackup(restored,jsonBackup([incoming]),true);
  await restored.getByRole('link',{name:incoming.title}).click();
  assert.equal(await restored.locator('#articleBody').innerHTML(),html);
  await restored.getByRole('link',{name:'编辑笔记'}).click();
  assert.equal(await restored.getByLabel('正文',{exact:true}).inputValue(),researchBody);
  await restored.getByLabel('摘要',{exact:true}).fill('只更新摘要');
  await submit(restored); await saved(restored);
  const [roundTrip] = await exportFromManager(restored);
  assert.equal(roundTrip.body,incoming.body);
  assert.equal(roundTrip.category,incoming.category);
});

test('imported note renders inert markup and makes no media or third-party requests', async t => {
  const { page, context } = await isolated(t);
  const external = [];
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    external.push(url.href);
    return route.abort();
  });
  const sample = { ...note('inert','合成导入'), body:[
    '<script>/* 只应是文字 */</script> <button onclick="void 0">按钮示例</button>',
    '![未加载](https://media.example.invalid/p.png) [不可执行](javascript:void(0))',
    '$\\includegraphics{https://media.example.invalid/math.png}$',
    '[普通网页](https://docs.example.invalid/paper)',
  ].join('\n\n') };
  await go(page,'#write');
  await selectBackup(page,jsonBackup([sample]),true);
  await page.getByRole('link',{name:sample.title}).click();
  for (const which of ['#articleBody','#bodyPreview']) {
    if (which === '#bodyPreview') await page.getByRole('link',{name:'编辑笔记'}).click();
    const body = page.locator(which);
    assert.ok((await body.innerText()).includes('<button onclick="void 0">'));
    assert.equal(await body.locator('script, [onclick], img, mglyph, button, iframe').count(),0);
    assert.deepEqual(await body.locator('a').evaluateAll(all=>all.map(a=>a.href)),['https://docs.example.invalid/paper']);
    assert.ok((await body.innerText()).includes('\\includegraphics{https://media.example.invalid/math.png}'));
  }
  assert.deepEqual(external,[]);
});

test('missing renderer and old plain text stay readable, editable and exportable', async t => {
  const { page, context } = await isolated(t);
  const old = {...note('legacy-source','旧纯文本'),body:'\n第一行\r\n第二行 <示例> & 记录\r\n末尾  '};
  await seed(page,JSON.stringify([old]));
  await go(page,'#post/legacy-source');
  assert.match(await page.locator('#articleBody').innerText(),/第一行\s*第二行 <示例> & 记录/);
  await context.route('**/note-render.js', route=>route.abort());
  await page.reload();
  assert.equal(await page.locator('#articleBody.source-only').textContent(),old.body);
  await page.getByRole('link',{name:'编辑笔记'}).click();
  assert.equal(await page.locator('#bodyPreview.source-only').textContent(),old.body);
  const edited='\n保留源文本  \n<未排版>\n';
  await page.getByLabel('正文',{exact:true}).fill(edited);
  await page.waitForFunction(text=>document.getElementById('bodyPreview').textContent===text,edited);
  await submit(page); await saved(page);
  assert.equal(await page.locator('#articleBody.source-only').textContent(),edited);
  assert.equal((await exportFromManager(page))[0].body,edited);
});

test('320px reading and live preview scroll long display formulas and code locally', async t => {
  const { page } = await isolated(t);
  await page.setViewportSize({width:320,height:700});
  await go(page,'#write');
  const wide = ['# 窄屏实验','', '$$'+Array.from({length:64},(_,i)=>'x_{'+i+'}').join('+')+'$$',
                '', '```python', 'print("'+ 'a'.repeat(260) +'")','```'].join('\n');
  await page.getByLabel('标题',{exact:true}).fill('窄屏预览');
  await page.getByLabel('正文',{exact:true}).fill(wide);
  for (const selector of ['#bodyPreview','#articleBody']) {
    if (selector === '#articleBody') { await submit(page); await saved(page); }
    const body=page.locator(selector);
    await body.locator('math').waitFor();
    for (const block of ['.math-block','pre']) {
      const sizes=await body.locator(block).evaluate(el=>{
        const before=el.scrollLeft; el.scrollLeft=el.scrollWidth;
        return [el.clientWidth,el.scrollWidth,before,el.scrollLeft,getComputedStyle(el).overflowX];
      });
      assert.ok(sizes[1]>sizes[0] && sizes[0]>0 && sizes[2]===0 && sizes[3]>0 && sizes[4]==='auto', block+': '+sizes);
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal page overflow');
  }
});

test('a long repeated mixed note remains complete and exportable when the render budget is exhausted', async t => {
  const {page, context} = await isolated(t);
  await go(page,'#write');
  const line = '实验用 `mean` 记录均值\n$$\nL=a+b\n$$\n';
  const source = line.repeat(480);
  await page.getByLabel('标题',{exact:true}).fill('长实验记录');
  const field = page.getByLabel('正文',{exact:true});
  // Paste as an author would; large CJK strings need not be synthesized as keystrokes.
  await context.grantPermissions(['clipboard-read','clipboard-write'],{origin});
  await field.click();
  await page.evaluate(text=>navigator.clipboard.writeText(text),source);
  await field.press('Control+v');
  await page.locator('#bodyPreview.source-only').waitFor();
  assert.equal(await page.locator('#bodyPreview').textContent(),source);
  assert.equal(await field.inputValue(),source);
  await submit(page); await saved(page);
  assert.equal(await page.locator('#articleBody.source-only').textContent(),source);
  assert.equal((await exportFromManager(page))[0].body,source);
  await page.getByLabel('正文',{exact:true}).fill(line);
  await page.locator('#bodyPreview math').waitFor();
  assert.equal(await page.locator('#bodyPreview.source-only').count(),0);
});

// Issue #4: actual hash navigation and browser history, not mocked scroll events.
const longEntry = i => ({ ...note('entry-' + i, '观测簿 ' + i), summary: '合成目录',
  body: '## 夜空\n\n' + ('相同的合成段落。\n\n').repeat(80) + '$$\n' +
    Array.from({ length: 85 }, (_, n) => 'x_{' + n + '}').join('+') +
    '\n$$\n\n```text\n' + 'observation_'.repeat(45) + '\n```' });
for (const width of [320, 1280]) {
  test('journal list, keyboard focus and article history at ' + width + 'px', async t => {
    const { page } = await isolated(t);
    await page.setViewportSize({ width, height: 700 });
    // Synthetic *public catalogue* for this layout/history regression. Do not
    // put fixtures in the private store or expose a production fixture hook.
    const publicEntries = Array.from({length: 18}, (_, i) => {
      const { local, ...article } = longEntry(i); return article;
    });
    await page.route('**/app.js', async route => {
      const app = await route.fetch();
      await route.fulfill({response: app, body: (await app.text()).replace('const categories=', () =>
        'initial.unshift(...' + JSON.stringify(publicEntries) + ');\nconst categories=')});
    });
    await page.reload();
    await page.locator('#search').fill('观测簿');
    const card = page.locator('#posts [href="#post/entry-12"]');
    await card.evaluate(a => { a.scrollIntoView({block:'center'}); a.focus({preventScroll:true}); });
    const originY = await page.evaluate(() => scrollY);
    assert.ok(originY > 300, 'test used a scrolled list');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.activeElement?.matches('.article-title'));
    assert.equal(await page.evaluate(() => scrollY), 0);
    assert.equal(await page.locator('.back').first().getAttribute('href'), '#home');
    assert.equal(await page.locator('.back').first().textContent(), '← 返回首页文章区');
    const sizes = await page.evaluate(() => ({
      doc: document.documentElement.scrollWidth, screen: innerWidth,
      blocks: [...document.querySelectorAll('#articleBody pre,#articleBody .math-block')].map(x => [x.scrollWidth,x.clientWidth])
    }));
    assert.ok(sizes.doc <= sizes.screen); assert.equal(sizes.blocks.length,2);
    assert.ok(sizes.blocks.every(([scroll, client]) => scroll > client), 'both long lines scroll inside their block');
    await page.evaluate(() => scrollTo(0, 640));
    const articleY=await page.evaluate(() => scrollY);
    await page.goBack();
    await page.waitForFunction(() => document.activeElement?.getAttribute('href') === '#post/entry-12');
    assert.equal(await page.evaluate(() => scrollY), originY);
    assert.equal(await page.locator('#search').inputValue(),'观测簿');
    await page.goForward();
    await page.waitForFunction(() => document.activeElement?.matches('.article-title'));
    assert.equal(await page.evaluate(() => scrollY),articleY);
    await page.locator('article .back').click(); // the visible, in-page return action
    await page.waitForFunction(() => document.activeElement?.getAttribute('href') === '#post/entry-12');
    assert.equal(await page.evaluate(() => scrollY),originY);
    // #21: the restored article link has one additional, independent
    // keyboard stop for its own bookmark before the next article link.
    await page.keyboard.press('Tab');
    assert.deepEqual(await page.evaluate(() => ({
      tag: document.activeElement.tagName,
      id: document.activeElement.getAttribute('data-later'),
      pressed: document.activeElement.getAttribute('aria-pressed'),
      sibling: document.activeElement.previousElementSibling?.getAttribute('href')
    })), {tag:'BUTTON',id:'entry-12',pressed:'false',sibling:'#post/entry-12'});
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('href')), '#post/entry-13');
  });
}

test('reduced motion, rapid final route, same-editor DOM and explicit discard', async t => {
  const { page }=await isolated(t);
  await page.emulateMedia({reducedMotion:'reduce'});
  const animations=() => page.evaluate(() => document.getAnimations().filter(a => a.playState !== 'finished').length);
  await go(page,'#articles');
  assert.equal(await animations(),0);
  await page.locator('.post').first().click();
  await page.locator('article .article-title').waitFor();
  assert.equal(await animations(),0);
  await page.emulateMedia({reducedMotion:'no-preference'});
  assert.equal(await page.locator('.reading-head').evaluate(n=>getComputedStyle(n).animationName),'ink-in');
  await go(page,'#write');
  await edit(page,'暂未保存');
  await page.locator('#body').evaluate(n => { window.keptEditor=n; n.focus(); n.setSelectionRange(2,3); });
  await page.evaluate(() => {
    for(const hash of ['#home','#articles','#post/anime-sample','#write'])location.hash=hash;
  });
  await page.waitForTimeout(250); // longer than the decorative transition
  assert.deepEqual(await page.evaluate(() => [document.querySelector('#body')===window.keptEditor,
    document.activeElement===window.keptEditor,window.keptEditor.selectionStart,window.keptEditor.selectionEnd]),[true,true,2,3]);
  await page.locator('[data-nav=articles]').click(); // a real departure
  await page.goBack();
  await page.locator('#body').waitFor();
  assert.equal(await page.locator('#body').inputValue(),'正文 暂未保存');
  assert.equal(await read(page),null);
  await page.locator('#cancelEdit').click();
  await page.goBack();
  await page.locator('#body').waitFor();
  assert.equal(await page.locator('#body').inputValue(),'');
  assert.equal(await read(page),null);
});

test('returning to an old edit history entry does not revive a changed or deleted note', async t=>{
  const { page,context }=await isolated(t);
  const base=note('local-history','初始版本');
  await seed(page,JSON.stringify([base]));
  await go(page,'#write/local-history');
  await edit(page,'尚未提交');
  await page.locator('[data-nav=articles]').click();
  const other=await context.newPage(); await go(other,'#write/local-history');
  await edit(other,'另一标签保存'); await submit(other); await saved(other);
  await page.goBack(); await page.locator('#title').waitFor();
  assert.equal(await page.locator('#title').inputValue(),'尚未提交');
  await notice(page,'已在其他页面修改或删除');
  await submit(page);await page.locator('#editor button[type=submit]:not([disabled])').waitFor();
  assert.equal(JSON.parse(await read(page))[0].title,'另一标签保存');
  assert.equal(await page.locator('#body').inputValue(),'正文 尚未提交');
  await edit(page,'即将失效的输入');
  await page.locator('[data-nav=articles]').click();
  await go(other,'#write'); other.once('dialog', d=>d.accept());
  await other.locator('[data-delete="local-history"]').click();
  await other.locator('[data-delete="local-history"]').waitFor({state:'detached'});
  await page.goBack();await page.locator('#title').waitFor();
  assert.equal(await page.locator('#title').inputValue(),'即将失效的输入');
  await notice(page,'已在其他页面修改或删除');
  await submit(page);await page.locator('#editor button[type=submit]:not([disabled])').waitFor();
  assert.equal(await page.locator('#body').inputValue(),'正文 即将失效的输入');
  assert.deepEqual(JSON.parse(await read(page)),[]);
  const fresh=await context.newPage();await go(fresh,'#write/local-history');
  await fresh.getByText('本地笔记不存在或暂时无法读取').waitFor();
  assert.equal(await fresh.locator('#editor').count(),0);
  assert.deepEqual(JSON.parse(await read(fresh)),[]);
});

test('an intermediate hash skipped during rapid browsing is not claimed as the return entry', async t=>{
  const {page}=await isolated(t);
  await page.evaluate(()=>{location.hash='about';location.hash='post/anime-sample'});
  await page.locator('.article-title').waitFor();
  const back=page.locator('.back').first();
  assert.equal(await back.getAttribute('href'),'#articles'); // the rendered home was not the previous history entry
  await back.click(); await page.locator('#posts').waitFor();
  assert.match(page.url(),/#articles$/);
});

async function directReader(page){
  await page.waitForURL('**/#post/point-dg');
  const heading=page.locator('.article-title');
  await heading.waitFor();
  assert.equal(await heading.textContent(),'三维点云域泛化：从问题出发');
}
async function fallbackAfterReload(page){
  await page.reload();await directReader(page);
  const back=page.locator('.back').first();
  assert.equal(await back.getAttribute('href'),'#articles');
  await back.click();
  await page.waitForURL('**/#articles');
  await page.getByRole('heading',{name:'全部文章',exact:true}).waitFor();
  assert.equal(await page.locator('#posts a.post').count(),6);
}
test('a directly opened article has a usable list fallback after a reload',async t=>{
  const {page}=await isolated(t);
  await go(page,'#post/point-dg');
  // goto(hash) alone is not evidence that the requested same-document
  // navigation committed. Verify the actual article/address before reloading,
  // and again after reload: never accidentally reload the previous home page.
  await directReader(page);await fallbackAfterReload(page);
});
test('a cold public deep link opens the requested article and survives reload',async t=>{
  const context=await browser.newContext();t.after(()=>context.close());
  const page=await context.newPage();
  await go(page,'#post/point-dg');await directReader(page);await fallbackAfterReload(page);
});

// Hold the real lock in a second tab, wait for a real pending writer, and
// use another lock request as a barrier; no sleep or substitute storage API.
async function holdDraftLock(holder){
  await holder.evaluate(key=>{
    window.journalLockHeld=false;
    void navigator.locks.request(key,()=>new Promise(resolve=>{
      window.releaseJournalLock=resolve;window.journalLockHeld=true;
    }));
  },key);
  await holder.waitForFunction(()=>window.journalLockHeld);
}
async function releaseAndDrain(holder){
  await holder.evaluate(async key=>{window.releaseJournalLock();await navigator.locks.request(key,()=>{});},key);
}
async function waitForQueued(page){
  await waitQueue(page,key,1);
}
test('real queued save is withdrawn by explicit cancel, leaving the exact stored bytes intact',async t=>{
  const {context,page}=await isolated(t);
  const raw=JSON.stringify([note('local-lock','保留的原文')],null,2);
  await seed(page,raw);
  const holder=await context.newPage(); await holder.goto(origin);
  await holdDraftLock(holder);
  await go(page,'#write/local-lock'); await edit(page,'已取消的版本'); await submit(page); await waitForQueued(page);
  await page.locator('#cancelEdit').click(); await page.locator('#posts').waitFor();
  await releaseAndDrain(holder);
  assert.equal(await read(page),raw);
  await page.goBack(); await page.locator('#title').waitFor();
  assert.equal(await page.locator('#title').inputValue(),'保留的原文');
});
test('leaving an enqueued new draft cancels the old writer but history retains the unsaved text for one retry',async t=>{
  const {context,page}=await isolated(t);
  const holder=await context.newPage(); await holder.goto(origin);
  await holdDraftLock(holder);
  await go(page,'#write'); await edit(page,'排队手记'); await submit(page); await waitForQueued(page);
  assert.match(await page.locator('#saveStatus').textContent(),/后退继续编辑/);
  await page.locator('[data-nav=articles]').click(); await page.locator('#posts').waitFor();
  // The original queued write would now fail. The departure revoked it, so
  // releasing the real lock must make zero attempts, not swallow a later failure.
  await page.evaluate(key=>{
    const put=IDBObjectStore.prototype.put;window.noteWrites=0;
    IDBObjectStore.prototype.put=function(...args){
      if(this.transaction.db.name===key+'-tx-v1')window.noteWrites++;
      return put.apply(this,args);
    };
  },key);
  const restoreQuota=await setQuota(page,1);
  await releaseAndDrain(holder);
  assert.equal(await page.evaluate(()=>window.noteWrites),0);
  await page.goBack(); await page.locator('#body').waitFor();
  assert.equal(await page.locator('#body').inputValue(),'正文 排队手记');
  assert.equal(await read(page),null);
  await submit(page); await notice(page,'空间不足');
  await page.locator('#editor button:not([disabled])').waitFor();
  await page.locator('[data-nav=articles]').click(); await page.locator('#posts').waitFor();
  await page.goBack(); await page.locator('#body').waitFor();
  assert.equal(await page.locator('#body').inputValue(),'正文 排队手记');
  assert.equal(await read(page),null);
  await restoreQuota();
  await submit(page); await saved(page);
  assert.deepEqual(JSON.parse(await read(page)).map(n=>n.title),['排队手记']);
});

test('rapid return to the same article URL creates a fresh entry, not a false link to its old origin',async t=>{
  const {page}=await isolated(t);
  await page.locator('.post[href="#post/lora"]').click();
  const back=page.locator('.back').first();
  assert.equal(await back.getAttribute('href'),'#home');
  await page.evaluate(()=>{location.hash='about';location.hash='post/lora'});
  await page.waitForFunction(()=>document.querySelector('.back')?.getAttribute('href')==='#articles');
  await back.click(); await page.locator('#posts').waitFor();
  assert.match(page.url(),/#articles$/);
  // Here even an obsolete early event's new URL matches the eventual URL.
  await go(page,'#home');await page.locator('.hero').waitFor();
  await page.evaluate(()=>{location.hash='post/lora';location.hash='about';location.hash='post/lora'});
  await page.waitForFunction(()=>document.querySelector('.back')?.getAttribute('href')==='#articles');
  await back.click();await page.locator('#posts').waitFor();
  assert.match(page.url(),/#articles$/);
});


test('immediate Back after explicit cancel remounts an existing note from storage', async t=>{
  const {page}=await isolated(t);
  const original=note('local-rapid-discard','已保存版本');
  await seed(page,JSON.stringify([original]));
  await go(page,'#write/local-rapid-discard');
  await edit(page,'不得复活的编辑');
  // Both actions execute in the same browser task, before the cancel departure
  // hashchange is necessarily processed. No wait on the destination DOM.
  await page.evaluate(()=>{
    window.discardedEditor=document.querySelector('#body');
    document.querySelector('#cancelEdit').click();
    history.back();
  });
  await page.waitForFunction(()=>location.hash==='#write/local-rapid-discard'&&
    document.querySelector('#body')&&document.querySelector('#body')!==window.discardedEditor);
  assert.equal(await page.locator('#title').inputValue(), original.title);
  assert.equal(await page.locator('#body').inputValue(), original.body);
  assert.equal(await read(page),JSON.stringify([original]));
});

test('delayed cancel departure delivered after Back cannot revive discarded input', async t=>{
  const {page}=await isolated(t);
  const original=note('local-delayed-discard','已保存版本');
  // Install before app.js on the next reload, then arm only at the explicit cancel.
  await page.addInitScript(()=>{
    let from,to,held,replaying=false;
    const capture=event=>{
      if(!from||replaying)return;
      if(!held&&new URL(event.oldURL).hash===from&&new URL(event.newURL).hash===to){
        // Gate only app delivery, not real navigation/history state. Replay the
        // obsolete departure when native Back's current URL is the editor.
        held={oldURL:event.oldURL,newURL:event.newURL};
        window.departureHeld=true;
        event.stopImmediatePropagation();
      }else if(held&&new URL(event.newURL).hash===from){
        replaying=true;
        window.dispatchEvent(new HashChangeEvent('hashchange',held));
        window.removeEventListener('hashchange',capture,true);
        setTimeout(()=>{window.returnSettled=true},0);
      }
    };
    window.addEventListener('hashchange',capture,true);
    window.armDelayedCancel=()=>{
      from=location.hash;
      window.discardedEditor=document.querySelector('#body');
      to=document.querySelector('#cancelEdit').getAttribute('href');
      document.querySelector('#cancelEdit').click();
    };
  });
  await seed(page,JSON.stringify([original]));
  await go(page,'#write/local-delayed-discard');
  await edit(page,'不应重新出现');
  await page.evaluate(()=>window.armDelayedCancel());
  await page.waitForFunction(()=>window.departureHeld===true);
  assert.equal(await page.evaluate(()=>document.querySelector('#body')===window.discardedEditor),true);
  await page.goBack(); // real browser traversal, not a mocked history state
  await page.waitForFunction(()=>window.returnSettled===true);
  assert.equal(await page.evaluate(()=>document.querySelector('#body')!==window.discardedEditor),true);
  assert.equal(await page.locator('#title').inputValue(),original.title);
  assert.equal(await page.locator('#body').inputValue(),original.body);
  assert.equal(await read(page),JSON.stringify([original]));
});

// Keep a REAL IDB write transaction alive. This never changes a record;
// the independent readonly transactions cannot complete until release.
async function holdNoteTransaction(holder,collection=key){
  await holder.evaluate(k=>new Promise((resolve,reject)=>{
      const req=indexedDB.open(k+'-tx-v1',1);req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{
        const db=req.result,tx=db.transaction('data','readwrite'),store=tx.objectStore('data');
        window.holdState={cycles:0,released:false,ended:false};
        tx.oncomplete=()=>{holdState.ended=true;db.close()};
        tx.onabort=()=>{db.close();reject(tx.error)};
        function keep(){const g=store.get('raw');g.onsuccess=()=>{
          holdState.cycles++;resolve();if(!holdState.released)keep();
        }}
        keep();
      };
    }),collection);

}
async function releaseNoteTransaction(holder){
  await holder.evaluate(()=>{holdState.released=true});
  await holder.waitForFunction(()=>holdState.ended);
}
test('public deep link, reload and list fallback work with a native private transaction still held',async t=>{
  const {context,page:holder}=await isolated(t);
  const secret='ZX_SYNTHETIC_PRIVATE_NOT_ARTICLE',raw=JSON.stringify([note('local-deep-link-secret',secret)]);
  await writeRaw(holder,key,raw);
  await holdNoteTransaction(holder);
  const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  // Observe real readonly completion events; the diagnostic must not replace
  // the reader or change its focus after the private writer releases.
  await page.addInitScript(k=>{
    const orig=IDBDatabase.prototype.transaction;
    window.noteReadProbe={issued:0,settled:0};
    IDBDatabase.prototype.transaction=function(...args){
      const tx=orig.apply(this,args);
      if(this.name===k+'-tx-v1'&&tx.mode==='readonly'&&location.hash==='#post/point-dg'){
        noteReadProbe.issued++;tx.addEventListener('complete',()=>noteReadProbe.settled++);
      }
      return tx;
    };
  },key);
  try {
    // Cold document, not a previous list's DOM. Catch the old architecture's
    // real pending readonly dependency on the private writer without faking
    // IDB or relying on a merely nonempty title.
    await go(page,'#post/point-dg');await directReader(page);
    await fallbackAfterReload(page);
    const held=await holder.evaluate(()=>({...holdState}));
    assert.ok(held.cycles>0&&!held.ended&&!held.released);
    assert.equal(await page.locator('#posts a.post').count(),6);
    assert.ok(!(await page.locator('main').innerText()).includes(secret));
    assert.equal(await page.locator('#editor,#articleForm,[href="#post/local-deep-link-secret"]').count(),0);
    // Begin normal public reader and keep its exact rendered DOM while the
    // unrelated asynchronous note diagnostic returns after release.
    await go(page,'#post/point-dg');await directReader(page);
    await page.waitForFunction(()=>noteReadProbe.issued>0);
    assert.equal(await page.evaluate(()=>noteReadProbe.settled),0);
    await page.evaluate(()=>{window.publicReader=document.querySelector('.article-title');window.publicReader.setAttribute('tabindex','-1');window.publicReader.focus()});
  } finally{await releaseNoteTransaction(holder)}
  await page.waitForFunction(()=>noteReadProbe.settled===noteReadProbe.issued&&noteReadProbe.settled>0);
  assert.equal(await page.evaluate(()=>document.querySelector('.article-title')===window.publicReader&&document.activeElement===window.publicReader),true);
  assert.ok(!(await page.locator('main').innerText()).includes(secret));
  assert.match(page.url(),/#post\/point-dg$/);assert.equal(await read(page),raw);
  assert.deepEqual(errors,[]);
});

for(const type of ['note','article']){
  test('private route waits for authority and survives same-hash native history entry change: '+type,async t=>{
    const {context,page:holder}=await isolated(t),p=await context.newPage();
    const notes=type==='note',collection=notes?key:'zx-article-drafts-v1',id=notes?'local-key-change':'pub-key-change';
    const row=notes?note(id,'合成私人正文'):{id,title:'合成草稿正文',body:'合成旧稿',summary:'',category:'科研笔记',revision:1,updated:'2026-12-18T00:00:00Z'};
    const raw=JSON.stringify(notes?[row]:{version:1,articles:[row]});
    const hash=(notes?'#write/':'#compose/')+id;
    await writeRaw(holder,collection,raw);await go(p,'#home');
    await holdNoteTransaction(holder,collection);
    try {
      await p.evaluate(k=>{
        const orig=IDBDatabase.prototype.transaction;
        window.pendingPrivateRead=false;
        IDBDatabase.prototype.transaction=function(...args){
          const tx=orig.apply(this,args);
          if(location.hash.startsWith('#write/')||location.hash.startsWith('#compose/')){
            if(this.name===k+'-tx-v1'&&tx.mode==='readonly')pendingPrivateRead=true;
          }
          return tx;
        };
      },collection);
      await go(p,hash);await p.waitForURL('**/'+hash);
      await p.waitForFunction(()=>pendingPrivateRead);
      const field=notes?'#body':'#articleSource';
      assert.equal(await p.locator(field).count(),0,'private editor must not use stale data');
      // A real same-URL pushState changes Navigation.currentEntry.key; it
      // does not dispatch a hashchange. No synthetic navigation API involved.
      const nav=await p.evaluate(()=>{
        const before=navigation.currentEntry.key;history.pushState(history.state,'',location.href);
        return [before,navigation.currentEntry.key];
      });
      assert.notEqual(nav[0],nav[1]);
    }finally{await releaseNoteTransaction(holder)}
    const source=p.locator(notes?'#body':'#articleSource');await source.waitFor();
    assert.equal(await source.inputValue(),row.body);assert.equal(await readRaw(p,collection),raw);
  });
}

// A real held IDB readwrite transaction keeps the new route's readonly
// transaction pending. Do not infer privacy from the DOM after it settles.
for(const area of ['note list','note editor','article editor']){
  test('scope change: '+area+' detached while public destination read is blocked',async t=>{
    const {context,page:p}=await isolated(t),holder=await context.newPage();await holder.goto(origin);
    const secret='ZX_PRIVATE_HOLD_23',base=note('local-hold23',secret);
    await writeRaw(holder,key,JSON.stringify([base]));
    const field=area==='note editor'?'#body':'#articleSource';
    if(area==='note list'){
      await go(p,'#notebook');await p.getByRole('heading',{name:secret,exact:true}).waitFor();
    }else{
      await go(p,area==='note editor'?'#write/local-hold23':'#compose');
      await p.locator(field).fill(secret);await p.locator(field).focus();
    }
    await holdNoteTransaction(holder);
    try{
      await p.evaluate(k=>{
        const original=IDBDatabase.prototype.transaction;window.routeGate={opened:false,finished:false};
        IDBDatabase.prototype.transaction=function(...args){
          const tx=original.apply(this,args);
          if(location.hash==='#articles'&&this.name===k+'-tx-v1'&&tx.mode==='readonly'){
            routeGate.opened=true;tx.addEventListener('complete',()=>{routeGate.finished=true});
          }
          return tx;
        };
      },key);
      await p.locator('[data-nav=articles]').click();await p.waitForURL('**/#articles');
      // A future public route that does not read private storage at all is
      // also safe if it has already completed the public render.
      await p.waitForFunction(()=>routeGate.opened||document.querySelector('#content h2')?.textContent==='全部文章');
      const observation=await p.evaluate(secret=>({
        privateVisible:document.querySelector('main').innerText.includes(secret)||
          [...document.querySelectorAll('main input,main textarea')].some(e=>e.value.includes(secret)),
        staleControls:document.querySelectorAll('#editor,#articleSave,a[href="#post/local-hold23"]').length,
        ...routeGate
      }),secret);
      assert.equal(observation.privateVisible,false);assert.equal(observation.staleControls,0);
      assert.equal(observation.finished,false,'held read must not have completed');
      const held=await holder.evaluate(()=>({...holdState}));assert.ok(held.cycles>0&&!held.ended&&!held.released);
    }finally{await holder.evaluate(()=>{holdState.released=true})}
    await p.getByRole('heading',{name:'全部文章',exact:true}).waitFor();
    assert.ok(!(await p.locator('main').innerText()).includes(secret));
    await p.goBack();
    if(area==='note list')await p.getByRole('heading',{name:secret,exact:true}).waitFor();
    else assert.equal(await p.locator(field).inputValue(),secret,'private form restored only on return');
    assert.equal(await read(p),JSON.stringify([base]));assert.equal(await readRaw(p,'zx-article-drafts-v1'),null);
  });
}

// The repair preview contains private identities even without an open editor.
test('link repair: pending article-store read detaches private repair controls before the new screen mounts',async t=>{
  const {context,page:p}=await isolated(t),holder=await context.newPage();await holder.goto(origin);
  const articleKey='zx-article-drafts-v1',source=note('source-pending41','合成来源待核41'),missing='absent-pending41';
  source.noteLinks={v:1,key:'a'.repeat(32),to:[{id:missing,key:'b'.repeat(32)}]};
  const raw=JSON.stringify([source]);await writeRaw(holder,key,raw);
  await writeRaw(holder,articleKey,JSON.stringify({version:1,articles:[]}));
  await go(p,'#notebook');await p.locator('#noteLinkReview summary').click();
  await p.getByRole('button',{name:'处理这条关联',exact:true}).click();
  await p.getByRole('button',{name:'预览解除关联',exact:true}).click();
  await p.getByRole('heading',{name:'确认解除这一条关联？',exact:true}).waitFor();
  const confirmation=await p.getByRole('button',{name:'确认解除关联',exact:true}).elementHandle();
  await holdNoteTransaction(holder,articleKey);
  try{
    await p.evaluate(k=>{
      const original=IDBDatabase.prototype.transaction;window.repairGate={issued:0,settled:0};
      IDBDatabase.prototype.transaction=function(...args){
        const tx=original.apply(this,args);
        if(this.name===k+'-tx-v1'&&tx.mode==='readonly'&&location.hash==='#studio'){
          repairGate.issued++;tx.addEventListener('complete',()=>repairGate.settled++);
        }
        return tx;
      };
    },articleKey);
    await p.locator('[data-nav=studio]').click();await p.waitForFunction(()=>repairGate.issued>0);
    assert.equal(await p.evaluate(()=>repairGate.settled),0);
    assert.equal(await p.locator('#content').innerText(),'正在打开…');
    assert.equal(await p.locator('#noteLinkReview,#repairRows,#repairStatus,#repairQuery,#repairTarget').count(),0);
    assert.equal(await confirmation.evaluate(el=>el.isConnected),false);
  }finally{await releaseNoteTransaction(holder)}
  await p.locator('#studioQuery').waitFor();assert.equal(await read(p),raw);
  await p.goBack();await p.locator('#noteLinkReview[open] #repairRows li').waitFor();
  assert.equal(await p.getByRole('button',{name:'确认解除关联',exact:true}).count(),0);
});

require('./studio.browser-cases.cjs')({ test, assert, isolated, go, note, read, seed });

require('./article-backup.browser-cases.cjs')({ test, assert, isolated, go, note, read, seed });

require('./entry-scope.browser-cases.cjs')({ test, assert, isolated });
require('./studio-search.browser-cases.cjs')({test,assert,isolated,go,note});

require('./note-backup-size.browser-cases.cjs')({test,assert,isolated,go,note,read,seed,selectBackup,importStatus});
require('./articles-transaction.browser-cases.cjs')({test,assert,isolated,go});
require('./notes-transaction.browser-cases.cjs')({test,assert,isolated,go,note});
require("./notes-recovery.browser-cases.cjs")({test,assert,isolated,go,note,selectBackup});
require('./note-fallback.browser-cases.cjs')({test,assert,isolated,go,note,read,seed,selectBackup});

require("./editor-exit.browser-cases.cjs")({test,assert,isolated,go,note});

require('./render-budget.browser-cases.cjs')({test,isolated,go,read,selectBackup});

require('./wall-sync.browser-cases.cjs')({test,assert,getBrowser:()=>browser,getOrigin:()=>origin});
require('./article-markdown.browser-cases.cjs')({test,assert,getBrowser:()=>browser,getOrigin:()=>origin,note});
require('./article-markdown-import.browser-cases.cjs')({test,assert,getBrowser:()=>browser,getOrigin:()=>origin,note});
require('./reading-chapters.browser-cases.cjs')({test,assert,isolated,go,note,read,seed});
require('./search-context.browser-cases.cjs')({test,assert,getBrowser:()=>browser,getOrigin:()=>origin,go,note,read});
require('./topic-filter.browser-cases.cjs')({test,assert,getBrowser:()=>browser,getOrigin:()=>origin,note});

require('./read-later.browser-cases.cjs')({test,assert,getBrowser:()=>browser,getOrigin:()=>origin,note});

require('./article-legacy.browser-cases.cjs')({test,assert,isolated,go,getOrigin:()=>origin});
require('./chapter-citations.browser-cases.cjs')({test,assert,getBrowser:()=>browser,getOrigin:()=>origin,note});
require('./code-copy.browser-cases.cjs')({test,assert,getBrowser:()=>browser,getOrigin:()=>origin,note});
require('./article-reference-check.browser-cases.cjs')({test,assert,getBrowser:()=>browser,getOrigin:()=>origin,note});
require('./reading-appearance.browser-cases.cjs')({test,assert,getBrowser:()=>browser,getOrigin:()=>origin,note});
require("./excerpt-review.browser-cases.cjs")({test,assert,getBrowser:()=>browser,getOrigin:()=>origin,note,selectBackup});
require("./excerpt-export.browser-cases.cjs")({test,assert,getBrowser:()=>browser,getOrigin:()=>origin,note});
require('./article-compare.browser-cases.cjs')({test,assert,getBrowser:()=>browser,getOrigin:()=>origin});
require('./article-fork.browser-cases.cjs')({test,assert,getBrowser:()=>browser,getOrigin:()=>origin});

require('./article-versions.browser-cases.cjs')({test,assert,getBrowser:()=>browser,getOrigin:()=>origin});
require('./article-version-backup.browser-cases.cjs')({test,assert,getBrowser:()=>browser,getOrigin:()=>origin});
require('./article-print.browser-cases.cjs')({test,assert,getBrowser:()=>browser,getOrigin:()=>origin,note});
require('./article-bibliography.browser-cases.cjs')({test,assert,getBrowser:()=>browser,getOrigin:()=>origin,note});
require('./note-links.browser-cases.cjs')({test,assert,isolated,go,note,read,selectBackup});
