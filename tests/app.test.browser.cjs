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
