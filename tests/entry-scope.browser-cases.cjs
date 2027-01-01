// Issue #7: run both documented entry points in ONE isolated Chromium profile
// per direction so changing the URL, not switching profiles, explains isolation.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const {readRaw}=require('./draft-idb-probe.cjs');
module.exports = ({ test, assert, isolated }) => {
  const diskURL = pathToFileURL(path.resolve(__dirname, '../dist/index.html')).href;
  const key = 'zx-article-drafts-v1', notes = 'zx-drafts';
  const stored = readRaw;
  const notice = (p, selector, words) => p.locator(selector).filter({ hasText: words }).waitFor();
  const visit = (p, entry, hash) => p.goto(entry + '#' + hash);
  const readArticle = async p => JSON.parse(await stored(p, key)).articles[0];
  async function writeNote(p, entry, title) {
    await visit(p, entry, 'write');
    await p.locator('#title').fill(title);
    await p.locator('#body').fill('仅限私人笔记 ' + title);
    await p.locator('#editor button[type=submit]').click();
    await p.waitForURL(/#post\/local-/);
    return stored(p, notes);
  }
  async function writeDraft(p, entry, title) {
    await visit(p, entry, 'compose');
    await p.locator('#articleTitle').fill(title);
    await p.locator('#articleCategory').fill('实验手记');
    await p.locator('#articleSummary').fill('导出前的合成摘要');
    await p.locator('#articleSource').fill('# 合成稿\n\n原样保存 $x$。');
    await p.locator('#articleSave').click();
    await p.waitForURL(/#compose\/pub-/);
    await p.reload();
    assert.equal(await p.locator('#articleTitle').inputValue(), title);
    return readArticle(p);
  }
  async function backup(t, p) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zx-entry-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const event = p.waitForEvent('download');
    await p.locator('#articleExport').click();
    const d = await event;
    assert.equal(d.suggestedFilename(), '知行札记-文章草稿-v1.json');
    const filename = path.join(dir, d.suggestedFilename());
    await d.saveAs(filename);
    return filename;
  }
  async function expectScopeHelp(p, entry) {
    const label = await p.locator('#articleScope').allTextContents();
    const expected = entry === diskURL ? '本地文件（file://' : new URL(entry).origin;
    assert.ok(label.some(s => s.includes(expected)), 'identify the current storage entry: ' + expected);
    const help = p.locator('#articleScopeHelp');
    await help.locator('summary').click();
    const text = await help.innerText();
    for (const part of ['不代表', '原浏览器资料', '原文件或原网址', '导出文章草稿', '确认仅新增'])
      assert.ok(text.includes(part), 'manual recovery guidance: ' + part);
  }
  function expectLockHelp(message) {
    for (const part of ['Web Locks','复制','导出','http://127.0.0.1:8000'])
      assert.ok(message.includes(part), 'actionable lock failure: ' + part);
  }
  for (const start of ['file', 'http']) {
    test('entry scope: native ' + start + ' save, reload, download and manual restore at other entry', async t => {
      const { context, page: src } = await isolated(t);
      const httpURL = src.url(), dst = await context.newPage();
      const [from, to] = start === 'file' ? [diskURL, httpURL] : [httpURL, diskURL];
      const privateBefore = await writeNote(src, from, '不应搬迁的源笔记-' + start);
      const article = await writeDraft(src, from, '合成稿-' + start);
      const before = await stored(src, key);
      await visit(dst, to, 'studio');
      assert.equal(await stored(dst, key), null);
      assert.equal(await stored(dst, notes), null);
      await dst.locator('#articleDraftList').waitFor();
      assert.equal(await dst.locator('#articleDraftList a').count(), 0);
      await dst.locator('#articleExport').click();
      await notice(dst, '#articleBackupError', '可导出');
      assert.match(await dst.locator('#articleBackupError').innerText(), /当前入口/);
      await expectScopeHelp(dst, to);
      await visit(dst, to, 'compose/' + article.id);
      await dst.getByRole('heading', { name:'无法打开这篇文章草稿' }).waitFor();
      await expectScopeHelp(dst, to);
      assert.equal(await stored(dst, key), null);
      const localNote = await writeNote(dst, to, '不应被替换的目标笔记-' + start);
      const file = await backup(t, src);
      assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), {format:'zhixing.article-drafts', version:1, articles:[article]});
      await visit(dst, to, 'studio');
      await dst.locator('#articleImport').setInputFiles(file);
      await notice(dst, '#articleBackupStatus', '预计新增 1 篇');
      assert.equal(await stored(dst, key), null);
      await dst.locator('#articleImportApply').click();
      await notice(dst, '#articleBackupStatus', '导入完成');
      await dst.locator('#articleDraftList a').click();
      await dst.reload();
      assert.equal(await dst.locator('#articleSource').inputValue(), article.body);
      assert.deepEqual(await readArticle(dst), article);
      assert.equal(await stored(dst, notes), localNote);
      await dst.locator('#articleSummary').fill('只改目标入口');
      await dst.locator('#articleSave').click();
      await notice(dst, '#studioStatus', '已保存到');
      assert.equal((await readArticle(dst)).revision, 2);
      await src.reload();
      assert.equal(await stored(src, key), before);
      assert.equal(await stored(src, notes), privateBefore);
      assert.equal(await src.locator('#articleSummary').inputValue(), article.summary);
    });

    test('entry scope: ' + start + ' without Web Locks refuses save and restore, saved drafts still export', async t => {
      const { page } = await isolated(t), entry = start === 'file' ? diskURL : page.url();
      const n = await writeNote(page, entry, '无锁前的合成笔记');
      const original = await writeDraft(page, entry, '无锁前的合成草稿');
      const before = await stored(page, key);
      await page.evaluate(() => Object.defineProperty(navigator, 'locks', {value:undefined}));
      const file = await backup(t, page);
      assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')).articles,[original]);
      await page.locator('#articleSource').fill('失败后仍要保留的输入');
      await page.locator('#articleSave').click();
      await notice(page, '#studioError', 'Web Locks');
      expectLockHelp(await page.locator('#studioError').innerText());
      const incoming = {format:'zhixing.article-drafts', version:1, articles:[{...original, id:'pub-new-entry'}]};
      await page.locator('#articleImport').setInputFiles({name:'new.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(incoming))});
      await notice(page, '#articleBackupStatus', '预计新增 1 篇');
      await page.locator('#articleImportApply').click();
      await notice(page, '#articleBackupError', 'Web Locks');
      expectLockHelp(await page.locator('#articleBackupError').innerText());
      assert.equal(await stored(page, key), before);
      assert.equal(await stored(page, notes), n);
      assert.equal(await page.locator('#articleSource').inputValue(), '失败后仍要保留的输入');
    });
  }
};
