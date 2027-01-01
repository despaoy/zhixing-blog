const {test} = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {execFileSync} = require("node:child_process");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const source = process.env.ZX_WALL_BASELINE === "1"
  ? execFileSync("git", ["show", "00d63842a51edd1f303cbbf1ab629d81f3cd919b:dist/wall.js"], {cwd: root, encoding: "utf8"})
  : readFileSync(path.join(root, "dist", "wall.js"), "utf8");
const KEY = "zx-wall-state";
const defaults = {id: "manga", auto: true, interval: 30, excluded: []};
const initial = overrides => JSON.stringify({...defaults, ...overrides});
const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

// The browser-independent contract fixture executes the entire classic script,
// including startup, event handlers, timer callbacks and IDB transaction events.
function fixture(options = {}) {
  const requests = [], writes = [], revoked = [];
  const dbRows = options.sharedRows || new Map((options.rows || []).map(r => [r.id, r]));
  const storage = options.sharedStorage || new Map([[KEY, options.saved ?? initial()]]);
  const elements = new Map(), timers = new Map(), listeners = new Map(), style = new Map();
  let timerCounter = 0, objectCounter = 0, idCounter = 0, quiet = false;
  const document = {
    hidden: false, activeElement: null,
    documentElement: {hasAttribute: k => k === "data-quiet-reader" && quiet, style: {setProperty: (k, v) => style.set(k, v)}},
    getElementById: id => elements.get(id),
    createElement: tag => new Element(tag),
    addEventListener: (event, fn) => listeners.set(event, fn)
  };
  class Element {
    constructor(tag = "div") {
      this.tagName = tag;
      this.children = [];
      this.className = "";
      this.attrs = new Map();
      this.listeners = new Map();
      this.classList = {
        toggle: (name, enabled) => {
          const classes = new Set(this.className.split(/\s+/).filter(Boolean));
          if (enabled) classes.add(name); else classes.delete(name);
          this.className = [...classes].join(" ");
        }
      };
    }
    append(...items) {
      for (const child of items) {
        if (typeof child === "object") child.parent = this;
        this.children.push(child);
      }
    }
    contains(el) { return !!el && (el === this || this.children.some(c => c.contains?.(el))); }
    replaceChildren(...items) {
      for (const child of this.children) if (typeof child === "object") child.parent = null;
      this.children = [];
      if (document.activeElement && !document.activeElement.parent) document.activeElement = null;
      this.append(...items);
    }
    remove() {
      this.parent.children = this.parent.children.filter(child => child !== this);
      this.parent = null;
    }
    setAttribute(k, v) { this.attrs.set(k, String(v)); }
    focus() { document.activeElement = this; }
    addEventListener(k, fn) { this.listeners.set(k, fn); }
    showModal() { this.open = true; }
    close() { this.open = false; this.listeners.get("close")?.(); }
  }
  class Image extends Element {
    set src(v) { this._src = v; requests.push({url: v, loading: this.loading}); }
    get src() { return this._src; }
    decode() { if (options.decodeImage) return options.decodeImage(this.src); return options.failImage?.(this.src) ? Promise.reject(new Error("decode failed")) : Promise.resolve(); }
  }
  for (const id of [
    "wallDialog", "wallGrid", "wallStatus", "wallAuto", "wallInterval", "wallUpload",
    "wallSettings", "wallClose", "wallPrev", "wallNext"
  ]) elements.set(id, new Element());
  elements.get("wallDialog").open = false;
  const db = {
    close() {},
    transaction() {
      const t = {
        objectStore() {
          const change = (action, value) => {
            queueMicrotask(() => {
              if (options.failWrite) {
                t.error = new Error("transaction aborted");
                t.onabort?.(); // abort-only must not leave pending promises
                return;
              }
              if (action === "delete") dbRows.delete(value);
              else dbRows.set(value.id, value);
              t.oncomplete?.();
            });
          };
          return {
            getAllKeys() {
              const req = {result: [...dbRows.keys()]};
              queueMicrotask(() => {
                if (options.failRead) { t.error = new Error("read aborted"); t.onabort?.(); }
                else { req.onsuccess?.(); queueMicrotask(() => t.oncomplete?.()); }
              });
              return req;
            },
            get(id) {
              const req = {result: dbRows.get(id)};
              queueMicrotask(() => req.onsuccess?.());
              return req;
            },
            getAll() {
              const req = {result: [...dbRows.values()]};
              queueMicrotask(() => {
                if (options.failRead) { t.error = new Error("read aborted"); t.onabort?.(); req.onerror?.(); }
                else { req.onsuccess?.(); t.oncomplete?.(); }
              });
              return req;
            },
            getKey(id) {
              const req = {result: dbRows.has(id) ? id : undefined};
              queueMicrotask(() => t.oncomplete?.());
              return req;
            },
            add: value => change("add", value),
            put: value => change("put", value),
            delete: value => change("delete", value)
          };
        }
      };
      return t;
    }
  };
  const setTimer = (fn, ms, repeat) => {
    const id = ++timerCounter;
    timers.set(id, {fn, ms, repeat});
    return id;
  };
  const context = vm.createContext({
    document, Image, Blob, Date, Math, window: {addEventListener: (event, fn) => listeners.set(event, fn)},
    indexedDB: {open() {
      const req = {result: db};
      queueMicrotask(() => {
        if (options.blockDb) req.onblocked?.();
        else if (options.failDb) { req.error = new Error("database unavailable"); req.onerror?.(); }
        else req.onsuccess?.();
      });
      return req;
    }},
    localStorage: {
      getItem(k) { if (options.failSettingsRead) throw new Error("unreadable"); return storage.get(k) ?? null; },
      setItem(k, v) { if (options.failSettingsWrite) throw new Error("quota"); writes.push(v); storage.set(k, v); }
    },
    URL: {
      createObjectURL(blob) { return "blob:mock/" + (++objectCounter) + "/" + (blob.name || "wall"); },
      revokeObjectURL(url) { revoked.push(url); }
    },
    crypto: options.noUUID ? {} : {randomUUID: () => "test-" + (++idCounter)},
    setTimeout: (fn, ms) => setTimer(fn, ms, false),
    setInterval: (fn, ms) => setTimer(fn, ms, true),
    clearTimeout: id => timers.delete(id),
    clearInterval: id => timers.delete(id)
  });
  vm.runInContext(source, context);
  const el = id => elements.get(id);
  return {
    el, document, requests, writes, revoked, timers, dbRows,
    style: () => style.get("--wall"),
    saved: () => JSON.parse(storage.get(KEY)),
    raw: () => storage.get(KEY),
    grid: () => el("wallGrid").children,
    status: () => el("wallStatus").textContent,
    async open() { el("wallSettings").onclick(); await flush(); },
    async close() { el("wallDialog").close(); await flush(); },
    async tick() {
      const [id, t] = [...timers.entries()][0] || [];
      if (!t) return;
      if (!t.repeat) timers.delete(id);
      await t.fn();
      await flush();
    },
    appearance(value) { quiet = value; listeners.get("zx-reader-appearance")?.(); },
    review(value) { elements.set("articleDiffDialog",{open:value}); listeners.get("zx-article-review")?.(); },
    async storageChanged() { listeners.get("storage")?.({key: KEY}); await flush(); },
    async visibility(hidden) { document.hidden = hidden; listeners.get("visibilitychange")?.(); await flush(); },
    async upload(files) { await el("wallUpload").onchange({target: {files, value: ""}}); await flush(); },
    selected() { return this.grid().find(t => t.children[0].attrs.get("aria-pressed") === "true")?.children[0]; }
  };
}

test("startup does not create hidden thumbnails or write preferences", async () => {
  const f = fixture();
  await flush();
  assert.equal(f.grid().length, 0);
  assert.deepEqual(new Set(f.requests.map(r => r.url)), new Set(["wallpapers/manga.webp"]));
  assert.equal(f.writes.length, 0);
  assert.equal(f.timers.size, 1);
});

test("dialog pauses slideshow; manual selection preserves card nodes and focus", async () => {
  const f = fixture();
  await flush();
  await f.open();
  assert.equal(f.timers.size, 0);
  assert.equal(f.grid().length, 4);
  const sakura = f.grid()[1].children[0];
  sakura.focus();
  await sakura.onclick();
  assert.equal(f.grid()[1].children[0], sakura);
  assert.equal(f.document.activeElement, sakura);
  assert.equal(f.selected(), sakura);
  assert.equal(f.saved().id, "sakura");
  const before = f.requests.length;
  await f.close();
  await f.tick();
  assert.equal(f.saved().id, "summer");
  assert.equal(f.requests.length, before + 1, "only the next image is decoded");
  await f.open();
  assert.equal(f.grid()[1].children[0], sakura);
  assert.equal(f.selected(), f.grid()[2].children[0]);
});

test("visibility pauses rotation; manual previous/next still includes excluded images", async () => {
  const f = fixture({saved: initial({excluded: ["sakura"]})});
  await flush();
  await f.visibility(true);
  assert.equal(f.timers.size, 0);
  await f.visibility(false);
  await f.tick();
  assert.equal(f.saved().id, "summer");
  await f.open();
  await f.el("wallPrev").onclick();
  await flush();
  assert.equal(f.saved().id, "sakura");
  assert.equal(f.grid()[1].children[1].children[0].checked, false);
});

test("checkbox keeps at least one participating image and does not recreate cards", async () => {
  const f = fixture({saved: initial({excluded: ["sakura", "summer", "night"]})});
  await flush();
  await f.open();
  const card = f.grid()[0], check = card.children[1].children[0];
  check.checked = false;
  check.onchange();
  assert.equal(check.checked, true);
  assert.match(f.status(), /至少保留一张/);
  assert.equal(f.grid()[0], card);
  assert.deepEqual(f.saved().excluded, ["sakura", "summer", "night"]);
  const other = f.grid()[1].children[1].children[0];
  other.checked = true;
  other.onchange();
  assert.deepEqual(f.saved().excluded, ["summer", "night"]);
});

test("failed custom library does not replace saved custom selection", async () => {
  const saved = initial({id: "custom-old", excluded: ["night", "custom-other"]});
  const f = fixture({saved, failDb: true});
  await flush();
  assert.equal(f.raw(), saved);
  assert.equal(f.writes.length, 0);
  assert.equal(f.timers.size, 0);
  await f.open();
  assert.match(f.status(), /原选定壁纸暂不可用/);
  assert.match(f.status(), /存储暂不可用/);
});

test("blocked or aborted database read surfaces a visible warning", async () => {
  for (const option of [{blockDb: true}, {failRead: true}]) {
    const f = fixture({...option, saved: initial({id: "custom-old"})});
    await flush();
    await f.open();
    assert.match(f.status(), /存储暂不可用/);
    assert.equal(f.writes.length, 0);
  }
});

test("unreadable settings never get overwritten during manual selection", async () => {
  const f = fixture({failSettingsRead: true});
  await flush();
  await f.open();
  await f.grid()[1].children[0].onclick();
  assert.equal(f.writes.length, 0);
  assert.match(f.style(), /sakura/);
  assert.match(f.status(), /不会覆盖旧设置/);
});

test("failed image decode or setting write is reported without claiming persistence", async () => {
  const f = fixture({failImage: url => url.includes("sakura")});
  await flush();
  await f.open();
  await f.grid()[1].children[0].onclick();
  assert.match(f.style(), /manga/);
  assert.equal(f.saved().id, "manga");
  assert.match(f.status(), /无法加载/);
  const g = fixture({failSettingsWrite: true});
  await flush();
  await g.open();
  await g.grid()[1].children[0].onclick();
  assert.match(g.style(), /sakura/);
  assert.equal(g.saved().id, "manga");
  assert.match(g.status(), /未能保存/);
});

test("upload validates decode, reports partial success, supports no randomUUID", async () => {
  const f = fixture({noUUID: true, failImage: url => url.includes("bad.png")});
  await flush();
  await f.open();
  const files = [
    new File(["good"], "good.png", {type: "image/png"}),
    new File(["bad"], "bad.png", {type: "image/png"}),
    new File(["text"], "notes.txt", {type: "text/plain"})
  ];
  await f.upload(files);
  assert.equal(f.dbRows.size, 1);
  const [row] = f.dbRows.values();
  assert.equal(row.name, "good.png");
  assert.equal(row.blob, files[0]);
  assert.match(row.id, /^custom-/);
  assert.equal(f.saved().id, row.id);
  assert.equal(f.grid().length, 5);
  assert.match(f.status(), /已保存 1 张/);
  assert.match(f.status(), /2 张格式无效/);
  assert.equal(f.revoked.length, 1);
});

test("aborted upload/delete does not mutate the previous image library or active selection", {timeout: 1000}, async () => {
  const old = {id: "custom-old", name: "old.png", blob: new File(["old"], "old.png", {type: "image/png"})};
  const f = fixture({rows: [old], failWrite: true, saved: initial({id: old.id})});
  await flush();
  await f.open();
  assert.equal(f.grid().length, 5);
  assert.equal(f.saved().id, old.id);
  await f.upload([new File(["new"], "new.png", {type: "image/png"})]);
  assert.deepEqual([...f.dbRows.keys()], [old.id]);
  assert.equal(f.saved().id, old.id);
  assert.match(f.status(), /因存储失败未保存/);
  await f.grid()[4].children[2].onclick();
  assert.deepEqual([...f.dbRows.keys()], [old.id]);
  assert.equal(f.grid().length, 5);
  assert.match(f.status(), /原壁纸已保留/);
});

test("existing IndexedDB records restore and can be removed without affecting built-ins", async () => {
  const old = {id: "custom-old", name: "old.png", blob: new Blob(["old"], {type: "image/png"})};
  const f = fixture({rows: [old], saved: initial({id: old.id, excluded: ["manga"]})});
  await flush();
  assert.match(f.style(), /blob:mock/);
  assert.equal(f.writes.length, 0);
  await f.open();
  const first = f.grid()[0];
  await f.grid()[4].children[2].onclick();
  assert.equal(f.dbRows.size, 0);
  assert.equal(f.grid().length, 4);
  assert.equal(f.grid()[0], first);
  assert.equal(f.saved().id, "manga");
  assert.match(f.style(), /manga/);
  assert.equal(f.revoked.length, 1);
});


test("failed image library leaves settings untouched during automatic fallback rotation", async () => {
  const saved = initial({id: "manga"});
  const f = fixture({saved, failDb: true});
  await flush();
  await f.tick();
  assert.match(f.style(), /sakura/);
  assert.equal(f.raw(), saved);
  assert.equal(f.writes.length, 0);
});


test("independent tabs merge only the changed setting and respect an external stop", async () => {
  const sharedStorage = new Map([[KEY, initial()]]);
  const a = fixture({sharedStorage}), b = fixture({sharedStorage});
  await flush();
  await a.open(); await b.open();
  a.el("wallAuto").checked = false;
  a.el("wallAuto").onchange();
  a.el("wallInterval").value = "300";
  a.el("wallInterval").onchange();
  // Even if delivery of the storage event is delayed, B must merge its
  // intended ID into the latest settings; unrelated fields remain unchanged.
  await b.grid()[1].children[0].onclick();
  assert.deepEqual(b.saved(), {...defaults, auto: false, interval: 300, id: "sakura"});
  await b.storageChanged();
  assert.equal(b.el("wallAuto").checked, false);
  assert.equal(b.el("wallInterval").value, "300");
  await b.close();
  assert.equal(b.timers.size, 0);
  const sharedTimerStorage = new Map([[KEY, initial()]]);
  const c = fixture({sharedStorage: sharedTimerStorage});
  await flush();
  sharedTimerStorage.set(KEY, initial({auto: false, interval: 300}));
  await c.tick();
  assert.equal(c.saved().id, "manga");
  assert.equal(c.timers.size, 0);
});

test("an invalid state written by another tab is not replaced by a later choice", async () => {
  const sharedStorage = new Map([[KEY, initial()]]);
  const b = fixture({sharedStorage});
  await flush(); await b.open();
  sharedStorage.set(KEY, "bad JSON");
  await b.grid()[1].children[0].onclick();
  assert.equal(b.raw(), "bad JSON");
  assert.equal(b.writes.length, 0);
  assert.match(b.status(), /不会覆盖旧设置/);
});

test("a stale tab cannot save a custom ID that another tab deleted", async () => {
  const old = {id: "custom-old", name: "removed.png", blob: new Blob(["old"], {type: "image/png"})};
  const sharedRows = new Map([[old.id, old]]);
  const sharedStorage = new Map([[KEY, initial()]]);
  const a = fixture({sharedStorage, sharedRows}), b = fixture({sharedStorage, sharedRows});
  await flush(); await a.open(); await b.open();
  const staleCard = b.grid()[4];
  await a.grid()[4].children[2].onclick();
  assert.equal(sharedRows.size, 0);
  await staleCard.children[0].onclick();
  assert.equal(b.saved().id, "manga");
  assert.equal(b.grid().length, 4);
  assert.match(b.status(), /已在其他页面移除/);
});

test("quiet reader pauses without changing preferences; other tabs retain ownership of explicit choices", async () => {
  const sharedStorage=new Map([[KEY,initial()]]),f=fixture({sharedStorage});await flush();
  const saved=f.raw(),requests=f.requests.length;
  f.appearance(true);assert.equal(f.timers.size,0);await f.tick();
  assert.equal(f.raw(),saved);assert.equal(f.writes.length,0);assert.equal(f.requests.length,requests);
  const other=initial({id:"night",interval:60,excluded:["sakura"]});
  sharedStorage.set(KEY,other);await f.storageChanged();
  assert.equal(f.timers.size,0);assert.equal(f.raw(),other);assert.equal(f.writes.length,0);
  f.appearance(false);assert.equal(f.timers.size,1);assert.equal([...f.timers.values()][0].ms,60000);
  assert.match(f.style(),/night/);assert.equal(f.raw(),other);assert.equal(f.writes.length,0);
  await f.tick();assert.equal(f.saved().id,"manga");assert.equal(f.writes.length,1);
});

for(const rapidExit of [false,true])test("quiet reader invalidates auto decode already in flight; rapid exit "+rapidExit, async () => {
  let release;const f=fixture({decodeImage:src=>src.includes("/sakura.")?new Promise(done=>{release=done}):Promise.resolve()});
  await flush();const saved=f.raw(),first=f.style();
  const rotating=f.tick();await flush();assert.equal(typeof release,"function");
  const attempts=f.requests.length;f.appearance(true);if(rapidExit)f.appearance(false);release();
  await rotating;assert.equal(f.raw(),saved);assert.equal(f.writes.length,0);assert.equal(f.style(),first);
  assert.equal(f.requests.length,attempts);assert.equal(f.timers.size,rapidExit?1:0);
  if(!rapidExit)f.appearance(false);assert.equal(f.timers.size,1);
  await f.tick();assert.equal(f.saved().id,"sakura");assert.equal(f.writes.length,1);
});

for(const rapidExit of [false,true])test("article source review invalidates a rotation already decoding; rapid exit "+rapidExit, async () => {
  let release;const f=fixture({decodeImage:src=>src.includes("/sakura.")?new Promise(done=>{release=done;}):Promise.resolve()});
  await flush();const saved=f.raw(),style=f.style(),rotation=f.tick();await flush();
  const n=f.requests.length;assert.equal(typeof release,"function");f.review(true);if(rapidExit)f.review(false);release();await rotation;
  assert.equal(f.raw(),saved);assert.deepEqual(f.writes,[]);assert.equal(f.style(),style);
  assert.equal(f.requests.length,n);assert.equal(f.timers.size,rapidExit?1:0);
  if(!rapidExit)f.review(false);
  await f.tick();assert.equal(f.saved().id,"sakura");assert.equal(f.writes.length,1);
});
