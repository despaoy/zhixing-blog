// Optional browser-level regression: install Playwright with Chromium first,
// then run CHROMIUM_PATH=/path/to/chromium node --test tests/app.test.browser.cjs.
// No browser dependency is needed to use the static site or run app.test.cjs.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '../dist');
const key = 'zx-drafts';
let server, origin, browser;
before(async () => {
  server = http.createServer((req, res) => {
    const file = path.resolve(root, '.' + new URL(req.url, 'http://localhost').pathname.replace(/^\/$/, '/index.html'));
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) return res.writeHead(404).end();
    const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webp': 'image/webp' };
    res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
    fs.createReadStream(file).pipe(res);
  });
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
  await page.evaluate(([key, raw]) => localStorage.setItem(key, raw), [key, raw]);
  await page.reload();
}
const read = page => page.evaluate(key => localStorage.getItem(key), key);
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
  await page.evaluate(key => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === key) throw new DOMException('test quota', 'QuotaExceededError');
      return original.call(this, name, value);
    };
  }, key);
  await edit(page, '未保存的新笔记');
  await submit(page);
  await notice(page, '笔记未保存');
  assert.equal(await read(page), raw);
  assert.equal(await page.locator('#title').inputValue(), '未保存的新笔记');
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
  await go(page, '#articles');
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
    await importInput(page).setInputFiles({ name: '知行札记-本地笔记.json', mimeType: 'application/json', buffer });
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
    jsonBackup([note('point-dg')]), Buffer.alloc(5*1024*1024+1, 32),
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
  await page.evaluate(key => {
    window.originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === key) throw new DOMException('test quota', 'QuotaExceededError');
      return window.originalSetItem.call(this, name, value);
    };
  }, key);
  const file = jsonBackup([note('local-new')]);
  await selectBackup(page, file, true);
  assert.match(await importStatus(page).textContent(), /导入失败/);
  await notice(page, '笔记未保存');
  assert.equal(await read(page), raw);
  assert.equal(await page.locator('#title').inputValue(), '未保存的内容');
  await page.evaluate(() => { Storage.prototype.setItem = window.originalSetItem; });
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
  let preview;
  a.once('dialog', dialog => { preview=dialog.message(); return dialog.accept(); });
  await importInput(a).setInputFiles({
    name:'backup.json',mimeType:'application/json',
    buffer:jsonBackup([note('local-concurrent','旧版备份'),note('local-new')]),
  });
  await a.locator('#draftImport[disabled]').waitFor();
  assert.match(preview, /新增 2 篇，重复 0 篇，冲突 0 篇/);
  const latest = note('local-concurrent','另一页刚保存');
  await b.evaluate(([key, data]) => {
    localStorage.setItem(key, JSON.stringify(data));
    window.releaseImportLock();
  }, [key, [latest, note('local-unrelated'), existing]]);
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
  let preview;
  a.once('dialog', dialog => { preview=dialog.message(); return dialog.accept(); });
  await importInput(a).setInputFiles({
    name:'backup.json', mimeType:'application/json',
    buffer:jsonBackup([existing[0], note('local-conflict','备份版本'),note('local-new')]),
  });
  await a.locator('#draftImport[disabled]').waitFor();
  assert.match(preview, /新增 1 篇，重复 1 篇，冲突 1 篇/);
  await b.evaluate(key => {
    localStorage.setItem(key,'[]');
    window.releaseDeletionLock();
  }, key);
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
