const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../dist/app.js'), 'utf8');
const key = 'zx-drafts';
function note(id, title = id) {
  return { id, title, body: '正文', category: '生活日常', summary: '摘要', tags: ['生活'], date: '2026-12-18', local: true };
}
// Isolated app-layer unit port for the zero-dependency DOM harness. Keep the
// legacy bytes separate from the new committed record. This is not an IDB
// implementation; transaction/abort/lock/propagation guarantees are tested
// against native browser databases in app.test.browser.cjs.
function memoryStorage(raw) {
  let record;

  const map = new Map(raw === undefined ? [] : [[key, raw]]);
  return {
    failWrite: false, failRead: false, writes: 0,
    getItem(name) {
      if (this.failRead && name === key) throw Error('read blocked');
      return map.has(name) ? map.get(name) : null;
    },
    setItem(name, value) { map.set(name, value); },
    raw() { return record===undefined ? this.getItem(key) : record; },
    writeRecord(value) {
      if(this.failWrite)throw Error('test port write failure');
      record=value; this.writes++;
    },
    authority() {
      const observation = () => {
        try {
          const current=this.raw(), canonical=record!==undefined;
          return {authority:canonical?"canonical":"pre-migration",current,legacy:canonical?this.getItem(key):null,legacyUnavailable:false};
        } catch { return {authority:"unavailable",current:null,legacy:null,legacyUnavailable:true}; }
      };
      return { read: async()=>this.raw(), inspect:async()=>observation(), subscribe() {},
        change: async (update,{oncommit,inspect}={})=>{
          const old=this.raw(), next=update(old);
          if(next===undefined)return inspect?observation():old;
          const migrated=record===undefined;
          this.writeRecord(next);
          if(migrated && this.getItem(key)===old)map.delete(key);
          oncommit?.();return inspect?observation():next;
        }
      };
    },
  };
}
// Execute the real application script and its DOM event handlers. This small
// DOM double implements only APIs used by app.js; it is not a browser/layout test.
async function session(storage, initialHash = '', locks) {
  const elements = [];
  const listeners = {};
  const downloads = [], prompts = [];
  let onConfirm = () => true;
  let hash = initialHash;
  function make(tag = 'div', attrs = {}, parent = null) {
    const value = {
      tag, id: attrs.id, dataset: {}, parent, value: attrs.value || '',
      textContent: '', hidden: false, disabled: false, attrs: {},
      classList: { toggle() {} },
      setAttribute(name, val) { this.attrs[name] = String(val); },
      addEventListener(name, fn) { this['on' + name] = fn; },
      append(...children) { for (const c of children) if (typeof c === 'object') c.parent = this; },
      before() {},
      querySelector(selector) { return selector === 'button[type=submit]' ? elements.find(x => x.parent && x.tag === 'button' && x.attrs.type === 'submit') : null; },
      click() { if (this.tag === 'a' && this.download) downloads.push(downloads.blobs.get(this.href)); return this.onclick?.(); },
    };
    for (const [name, val] of Object.entries(attrs)) {
      if (name.startsWith('data-')) value.dataset[name.slice(5)] = val;
      value.attrs[name] = val;
    }
    Object.defineProperty(value, 'innerHTML', {
      get() { return this.html || ''; },
      set(html) {
        this.html = html;
        const owned = el => el.parent === this || (el.parent && owned(el.parent));
        for (let i = elements.length - 1; i >= 0; i--) if (owned(elements[i])) elements.splice(i, 1);
        for (const match of html.matchAll(/<([a-z]+)([^>]*)>/g)) {
          const attrs = Object.fromEntries([...match[2].matchAll(/([\w-]+)="([^"]*)"/g)].map(m => [m[1], m[2]]));
          if (attrs.id || attrs['data-delete'] || attrs['data-cat'] || attrs.type === 'submit') make(match[1], attrs, this);
        }
      }
    });
    elements.push(value);
    return value;
  }
  for (const id of ['content', 'crumb', 'theme']) make('div', { id });
  const doc = {
    documentElement: { dataset: {} },
    createElement: tag => make(tag),
    getElementById: id => elements.find(e => e.id === id) || null,
    querySelectorAll: selector => selector === '[data-delete]' ? elements.filter(e => e.dataset.delete)
      : selector === '.chip' ? elements.filter(e => e.attrs.class === 'chip') : [],
  };
  let nextUrl = 0;
  downloads.blobs = new Map();
  const location = {};
  Object.defineProperty(location, 'hash', { get: () => hash, set: v => { hash = v.startsWith('#') ? v : '#' + v; } });
  const context = vm.createContext({
    document: doc, ZXNoteLinks:{...require('../dist/note-links.js'),mount:()=>({})}, ZXDraftStore:{create(name){assert.equal(name,key);return storage.authority()}}, localStorage: storage, location, navigator: { locks }, crypto: globalThis.crypto,
    window: { scrollTo() {}, removeEventListener(name, fn) { if (listeners[name] === fn) delete listeners[name]; }, addEventListener(name, fn) { listeners[name] = fn; } },
    alert: () => {}, confirm: message => { prompts.push(message); return onConfirm(message); },
    Blob, TextDecoder, URL: { createObjectURL(blob) { const id = 'blob:' + ++nextUrl; downloads.blobs.set(id, blob); return id; }, revokeObjectURL() {} },
    setTimeout: fn => fn(),
  });
  await vm.runInContext(source, context);
  const dom = id => doc.getElementById(id);
  return {
    go(value) { location.hash = value; return listeners.hashchange(); },
    field(id) { return dom(id).value; },
    edit(title) {
      dom('title').value = title;
      dom('category').value = '生活日常';
      dom('body').value = '正文 ' + title;
    },
    async submit() { await dom('editor').onsubmit({ preventDefault() {} }); },
    async remove(id) { await doc.querySelectorAll('[data-delete]').find(el => el.dataset.delete === id).onclick(); },
    // The marked notice can have its text split across span/button children.
    notice(substring) { return elements.some(e => !e.hidden && typeof e.textContent === 'string' && e.textContent.includes(substring)); },
    button(text) { return elements.find(e => e.tag === 'button' && e.textContent === text); },
    async storageChanged() { listeners.storage?.({ key }); await new Promise(setImmediate); },
    confirmWith(fn) { onConfirm = fn; },
    async importFile(file) {
      const input = dom('draftImport');
      input.files = [file];
      await input.onchange();
    },
    importStatus() { return dom('draftImportStatus').textContent; },
    importDisabled() { return dom('draftImport').disabled; },
    exportNotes() { return dom('export').click(); },
    prompts,
    content() { return dom('content').innerHTML; },
    crumb() { return dom('crumb').textContent; },
    hash() { return location.hash; },
    downloads,
  };
}
const stored = storage => JSON.parse(storage.raw());

test('independent notes added from already-open tabs both survive', async () => {
  const storage = memoryStorage();
  const a = await session(storage, '#write'), b = await session(storage, '#write');
  a.edit('A'); b.edit('B');
  await a.submit();
  await b.submit();
  assert.deepEqual(stored(storage).map(n => n.title).sort(), ['A', 'B']);
});

test('simultaneous note writes use a shared Web Lock when supported', async () => {
  const storage = memoryStorage();
  let pending = Promise.resolve();
  const requested = [];
  const locks = { request(name, cb) {
    requested.push(name);
    const next = pending.then(cb);
    pending = next.catch(() => {});
    return next;
  } };
  const a = await session(storage, '#write', locks), b = await session(storage, '#write', locks);
  a.edit('A'); b.edit('B');
  await Promise.all([a.submit(), b.submit()]);
  assert.deepEqual(stored(storage).map(n => n.title).sort(), ['A', 'B']);
  assert.equal(requested.length, 2);
  assert.equal(requested[0], requested[1]);
});

test('stale edit is rejected without discarding the editor text', async () => {
  const storage = memoryStorage(JSON.stringify([note('local-1', '初稿')]));
  const a = await session(storage, '#write/local-1'), b = await session(storage, '#write/local-1');
  a.edit('版本 A'); b.edit('版本 B');
  await a.submit();
  await b.storageChanged();
  await b.submit();
  assert.equal(stored(storage)[0].title, '版本 A');
  assert.equal(b.field('title'), '版本 B');
  assert.equal(b.field('body'), '正文 版本 B');
  assert.match(b.hash(), /^#write/);
  assert.ok(b.notice('已在其他页面修改'));
});

test('malformed storage is never silently replaced and offers raw recovery', async () => {
  const raw = '{broken', storage = memoryStorage(raw);
  const tab = await session(storage, '#write');
  tab.edit('不允许覆盖');
  await tab.submit();
  assert.equal(storage.raw(), raw);
  assert.ok(tab.notice('无法读取本地笔记'));
  assert.equal(tab.field('title'), '不允许覆盖');
  tab.button('下载原始笔记数据').click();
  assert.equal(await tab.downloads[0].text(), raw);
});

test('invalid shapes, records and duplicate ids fail closed without crashing', async () => {
  for (const raw of ['null', '{}', '[null]', '[{"id":"local-x"}]', JSON.stringify([note('local-dup'), note('local-dup')])]) {
    const storage = memoryStorage(raw), tab = await session(storage);
    assert.ok(tab.notice('无法读取本地笔记'), raw);
    assert.match(tab.crumb(), /首页/);
    assert.equal(storage.raw(), raw);
  }
});

test('authority write failure keeps editor and previous data unchanged', async () => {
  const raw = JSON.stringify([note('local-1')]), storage = memoryStorage(raw);
  const tab = await session(storage, '#write');
  storage.failWrite = true;
  tab.edit('未保存的新笔记');
  await tab.submit();
  assert.ok(tab.notice('笔记未保存'));
  assert.equal(storage.raw(), raw);
  assert.equal(tab.field('title'), '未保存的新笔记');
  storage.failWrite = false;
  await tab.submit();
  assert.equal(stored(storage).length, 2);
});

test('read-blocked storage still leaves the sample site usable and warns the user', async () => {
  const storage = memoryStorage();
  storage.failRead = true;
  const tab = await session(storage);
  assert.match(tab.crumb(), /首页/);
  assert.ok(tab.notice('无法读取本地笔记'));
});

test('malformed or inherited route names fall back to usable home', async () => {
  const tab = await session(memoryStorage());
  for (const route of ['#%', '#constructor', '#__proto__', '#post/%E0%A4%A']) {
    await tab.go(route);
    assert.match(tab.crumb(), /首页/);
    assert.match(tab.content(), /class="hero"/);
  }
  await tab.go('#articles');
  assert.match(tab.crumb(), /文章/);
});

test('deleting another note does not redraw the open editor', async () => {
  const storage = memoryStorage(JSON.stringify([note('local-1'), note('local-2')]));
  const tab = await session(storage, '#write/local-1');
  tab.edit('尚未保存的编辑');
  await tab.remove('local-2');
  assert.equal(tab.field('title'), '尚未保存的编辑');
  assert.equal(tab.field('body'), '正文 尚未保存的编辑');
  assert.deepEqual(stored(storage).map(n => n.id), ['local-1']);
});

test('a stale deletion cannot remove another tab’s newly edited note', async () => {
  const storage = memoryStorage(JSON.stringify([note('local-1')]));
  const a = await session(storage, '#write/local-1'), b = await session(storage, '#write');
  a.edit('修改后');
  await a.submit();
  await b.remove('local-1');
  assert.equal(stored(storage)[0].title, '修改后');
  assert.ok(b.notice('已在其他页面修改'));
});

test('legacy note remains readable and editable with the same ID and fields', async () => {
  const original = note('local-legacy','旧笔记'), storage = memoryStorage(JSON.stringify([original]));
  const tab = await session(storage, '#post/local-legacy');
  assert.match(tab.content(), /旧笔记/);
  await tab.go('#write/local-legacy');
  tab.edit('新笔记');
  await tab.submit();
  const result = stored(storage)[0];
  assert.deepEqual(Object.keys(result).sort(), Object.keys(original).sort());
  assert.equal(result.id, original.id);
  assert.equal(storage.getItem(key),null,'migrated legacy copy retired');
  assert.match((await session(storage, '#post/local-legacy')).content(), /新笔记/);
});

test('an editor cannot resurrect a note deleted in another tab', async () => {
  const storage = memoryStorage(JSON.stringify([note('local-1')]));
  const a = await session(storage, '#write/local-1'), b = await session(storage, '#write');
  a.edit('未保存的内容');
  await b.remove('local-1');
  await a.submit();
  assert.deepEqual(stored(storage), []);
  assert.equal(a.field('title'), '未保存的内容');
  assert.ok(a.notice('已在其他页面修改或删除'));
});

test('archive headings escape stored dates and note links encode their IDs', async () => {
  const p = { ...note('local/含%义'), date: '<b>2026-12' };
  const storage = memoryStorage(JSON.stringify([p]));
  const publicArchive = await session(storage, '#archive');
  assert.doesNotMatch(publicArchive.content(), /local%2F/);
  const tab = await session(storage, '#notearchive');
  assert.match(tab.content(), /&lt;b&gt;2026/);
  assert.doesNotMatch(tab.content(), /<h3><b>/);
  assert.match(tab.content(), /#post\/local%2F/);
  await tab.go('#post/' + encodeURIComponent(p.id));
  assert.match(tab.content(), /local\/含%义/);
});

const backup = notes => new Blob([JSON.stringify(notes)], { type: 'application/json' });

test('legacy JSON export restores into empty storage without losing active edits', async () => {
  const saved = [note('local-old', '旧备份'), note('local-life', '生活笔记')];
  const storage = memoryStorage(), tab = await session(storage, '#write');
  tab.edit('正在编辑');
  await tab.importFile(backup(saved));
  assert.deepEqual(stored(storage), saved);
  assert.match(tab.prompts[0], /新增 2 篇，重复 0 篇，冲突 0 篇/);
  assert.match(tab.prompts[0], /不含壁纸，也不会上传/);
  assert.match(tab.importStatus(), /本页已提交导入：新增 2 篇/);
  assert.equal(tab.field('title'), '正在编辑');
  assert.equal(tab.field('body'), '正文 正在编辑');
  assert.equal(tab.hash(), '#write');
});

test('import skips duplicates and same-ID conflicts without changing existing notes', async () => {
  const original = [note('local-a'), note('local-b', '保留此版本')];
  const storage = memoryStorage(JSON.stringify(original, null, 2));
  const tab = await session(storage, '#write/local-b');
  tab.edit('尚未保存');
  const reordered = Object.fromEntries(Object.entries(original[0]).reverse());
  const file = backup([reordered, note('local-b', '其他版本'), note('local-c')]);
  await tab.importFile(file);
  assert.match(tab.prompts[0], /新增 1 篇，重复 1 篇，冲突 1 篇/);
  assert.match(tab.importStatus(), /新增 1 篇，重复 1 篇，冲突 1 篇/);
  assert.deepEqual(stored(storage), [note('local-c'), ...original]);
  const raw = storage.raw(), writes = storage.writes;
  await tab.importFile(file);
  assert.match(tab.importStatus(), /新增 0 篇，重复 2 篇，冲突 1 篇/);
  assert.equal(storage.raw(), raw);
  assert.equal(storage.writes, writes, 'no-op imports must not rewrite storage');
  assert.equal(tab.field('title'), '尚未保存');
});

test('invalid backup or oversized file rejects the entire import before confirmation', async () => {
  const raw = JSON.stringify([note('local-a')]), storage = memoryStorage(raw);
  const tab = await session(storage, '#write');
  let oversizedRead = false;
  const malformedUtf8 = Buffer.from(JSON.stringify([note('local-b','INVALID')]));
  malformedUtf8[malformedUtf8.indexOf('INVALID')] = 0xff;
  for (const file of [
    new Blob(['{broken']), backup({notes: []}), backup([note('local-b'), null]),
    backup([note('local-b'), note('local-b')]), backup([note('point-dg')]),
    backup([{...note('local-b'), tags:[3]}]), new Blob([malformedUtf8]), new Blob([]),
    { size: 32*1024*1024+1, arrayBuffer() { oversizedRead = true; throw Error('oversized'); } },
  ]) {
    await tab.importFile(file);
    assert.match(tab.importStatus(), /导入失败/);
    assert.equal(storage.raw(), raw);
    assert.equal(tab.importDisabled(), false);
  }
  assert.equal(tab.prompts.length, 0);
  assert.equal(oversizedRead, false);
  assert.equal(storage.writes, 0);
});

test('a valid empty backup and cancelled confirmation never write', async () => {
  const raw = JSON.stringify([note('local-a')], null, 2), storage = memoryStorage(raw);
  const tab = await session(storage, '#write');
  await tab.importFile(backup([]));
  assert.match(tab.importStatus(), /新增 0 篇，重复 0 篇，冲突 0 篇/);
  tab.confirmWith(() => false);
  tab.edit('未提交');
  await tab.importFile(backup([note('local-b')]));
  assert.match(tab.importStatus(), /已取消导入/);
  assert.equal(storage.raw(), raw);
  assert.equal(storage.writes, 0);
  assert.equal(tab.field('title'), '未提交');
});

test('both damaged current storage and damage after preview prevent import', async () => {
  const damaged = '{broken';
  let storage = memoryStorage(damaged), tab = await session(storage, '#write');
  await tab.importFile(backup([note('local-new')]));
  assert.match(tab.importStatus(), /无法安全读取现有笔记/);
  assert.equal(tab.prompts.length, 0);
  assert.equal(storage.raw(), damaged);
  assert.ok(tab.notice('无法读取本地笔记'));
  tab.button('下载原始笔记数据').click();
  assert.equal(await tab.downloads[0].text(), damaged);
  storage = memoryStorage(JSON.stringify([note('local-a')]));
  tab = await session(storage, '#write');
  tab.confirmWith(() => { storage.writeRecord(damaged); return true; });
  await tab.importFile(backup([note('local-new')]));
  assert.match(tab.importStatus(), /导入失败/);
  assert.equal(storage.raw(), damaged);
  assert.ok(tab.notice('无法读取本地笔记'));
});

test('post-confirmation import rechecks latest records under the same write lock', async () => {
  const existing = note('local-a'), changed = note('local-b', '另一页刚保存');
  const storage = memoryStorage(JSON.stringify([existing]));
  const locks = { request(name, fn) { assert.equal(name, key); return Promise.resolve().then(fn); } };
  const tab = await session(storage, '#write', locks);
  tab.edit('当前编辑未保存');
  tab.confirmWith(() => {
    storage.writeRecord(JSON.stringify([changed, note('local-external'), existing]));
    return true;
  });
  await tab.importFile(backup([note('local-b', '旧备份'), note('local-c')]));
  assert.match(tab.prompts[0], /新增 2 篇，重复 0 篇，冲突 0 篇/);
  assert.match(tab.importStatus(), /新增 1 篇，重复 0 篇，冲突 1 篇/);
  assert.match(tab.importStatus(), /已按最新数据重新统计/);
  assert.deepEqual(stored(storage), [note('local-c'), changed, note('local-external'), existing]);
  assert.equal(tab.field('title'), '当前编辑未保存');
});

test('storage write failure during import retains old data and editor, and allows retry', async () => {
  const raw = JSON.stringify([note('local-a')]), storage = memoryStorage(raw);
  const tab = await session(storage, '#write');
  tab.edit('当前未保存');
  storage.failWrite = true;
  const file = backup([note('local-new')]);
  await tab.importFile(file);
  assert.match(tab.importStatus(), /导入失败/);
  assert.ok(tab.notice('笔记未保存'));
  assert.equal(storage.raw(), raw);
  assert.equal(tab.field('title'), '当前未保存');
  assert.equal(tab.importDisabled(), false);
  storage.failWrite = false;
  await tab.importFile(file);
  assert.deepEqual(stored(storage), [note('local-new'), note('local-a')]);
});

test('leaving the page while a file is being read cancels unconfirmed import', async () => {
  const storage = memoryStorage(), tab = await session(storage, '#write');
  let resolveFile;
  const waitingFile = { size: 10, arrayBuffer: () => new Promise(resolve => { resolveFile = resolve; }) };
  const pending = tab.importFile(waitingFile);
  await tab.go('#articles');
  resolveFile(await backup([note('local-new')]).arrayBuffer());
  await pending;
  assert.equal(tab.prompts.length, 0);
  assert.equal(storage.raw(), null);
});

test('previewed existing IDs cannot be resurrected by a concurrent deletion', async () => {
  const existing = [note('local-repeat'), note('local-conflict','最新内容')];
  const storage = memoryStorage(JSON.stringify(existing));
  const tab = await session(storage, '#write');
  tab.confirmWith(() => { storage.writeRecord('[]'); return true; });
  await tab.importFile(backup([existing[0], note('local-conflict','旧内容')]));
  assert.match(tab.prompts[0], /新增 0 篇，重复 1 篇，冲突 1 篇/);
  assert.match(tab.importStatus(), /新增 0 篇，重复 0 篇，冲突 0 篇，因并发删除跳过 2 篇/);
  assert.match(tab.importStatus(), /重新选择备份确认/);
  assert.equal(storage.raw(), '[]');
  assert.equal(storage.writes, 1, 'only the simulated concurrent deletion wrote data');
});


test('export guard preserves raw data when a nonstandard source exceeds the import ceiling or cannot be serialized', async () => {
  // The in-memory store deliberately has no browser quota; these are exceptional recovery paths.
  const deep='{"v":'.repeat(9000)+'null'+'}'.repeat(9000);
  const canonical=JSON.stringify([note('local-recovery')]);
  for(const extra of ['"'+ '测'.repeat(Math.ceil(32*1024*1024/3))+'"',deep]){
    const raw=canonical.slice(0,-2)+', "extension": '+extra+'} ]';
    const storage=memoryStorage(raw),tab=await session(storage,'#write');
    await tab.exportNotes();
    assert.equal(tab.downloads.length,0,'no partial or unreadable ordinary backup');
    assert.equal(storage.writes,0);assert.equal(storage.raw(),raw);
    assert.ok(tab.notice('原笔记未改动'));
    tab.button('下载原始笔记数据').click();
    assert.equal(await tab.downloads[0].text(),raw,'original raw backup rather than normalized content');
  }
});

test('compact export of a valid legacy extension remains a complete portable array even when indentation would exceed the cap', async () => {
  let field=Array(50000).fill(null);
  for(let i=0;i<350;i++)field=[field];
  // Even the indent before these 50,000 leaf values alone exceeds 32 MiB in the old pretty format.
  assert.ok(50000*350*2>32*1024*1024);
  const raw=JSON.stringify([{...note('local-indent'),field}]),tab=await session(memoryStorage(raw),'#write');
  await tab.exportNotes();
  assert.equal(tab.downloads.length,1);assert.equal(tab.downloads[0].size,Buffer.byteLength(raw));
  const restored=memoryStorage();await (await session(restored,'#write')).importFile(tab.downloads[0]);
  assert.equal(restored.raw(),raw);
});

test('without locks: same-note edit replaced before explicit confirmation is not overwritten',async()=>{
  // This unit case supplies the current authoritative value during confirmation;
  // the real two-renderer/queued writer checks run in the Chromium suite.
  const original=note('local-a'),changed={...original,body:'另一页保存的正文'};
  const raw=JSON.stringify([original]),next=JSON.stringify([changed]),db=memoryStorage(raw);
  const a=await session(db,'#write/local-a');a.edit('保留输入');
  a.confirmWith(()=>{db.writeRecord(next);return true});await a.submit();
  assert.equal(db.raw(),next);assert.equal(db.writes,1,'only the modeled external replacement wrote');
  assert.ok(a.notice('已在其他页面修改或删除'));assert.equal(a.field('body'),'正文 保留输入');assert.equal(a.hash(),'#write/local-a');
});

test('without locks: a missing write lock after rendering does not silently bypass consent',async()=>{
  const lock={request(_name,op){return op();}},db=memoryStorage();
  const a=await session(db,'#write',lock);a.edit('请勿静默降级');delete lock.request;await a.submit();
  assert.equal(db.raw(),null);assert.equal(db.writes,0);assert.equal(a.prompts.length,0);
  assert.ok(a.notice('当前无法取得写锁'));assert.equal(a.field('body'),'正文 请勿静默降级');
});
