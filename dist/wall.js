(() => {
  "use strict";

  // Keep the original storage keys, record shape and built-in image paths.
  const SETTINGS_KEY = "zx-wall-state";
  const DEFAULTS = {id: "manga", auto: true, interval: 30, excluded: []};
  const INTERVALS = [10, 30, 60, 300];
  const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
  const builtins = [
    {id: "manga", name: "漫画手账", src: "wallpapers/manga.webp"},
    {id: "sakura", name: "樱花物语", src: "wallpapers/sakura.webp"},
    {id: "summer", name: "夏日海岸", src: "wallpapers/summer.webp"},
    {id: "night", name: "深夜小屋", src: "wallpapers/night.webp"}
  ];
  const byId = id => document.getElementById(id);
  const dialog = byId("wallDialog"), grid = byId("wallGrid"), status = byId("wallStatus");
  const auto = byId("wallAuto"), interval = byId("wallInterval"), upload = byId("wallUpload");
  let settingsReadable = true, writeWarning = "", libraryWarning = "", actionStatus = "";
  let custom = [], db = null, timer = null, initialized = false;
  let activeWall = builtins[0], selectionVersion = 0, userChoseWall = false;
  let pendingManual = 0, deferredRestore = false;
  let channel = null, reading = null, readAgain = false, libraryReadable = false, libraryVersion = 0;
  const tiles = new Map(), verified = new Set(), failed = new Set(), removing = new Set();

  function parseSettings(raw) {
    if (raw === null) return {...DEFAULTS, excluded: []};
    const saved = JSON.parse(raw);
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) throw new Error("invalid settings");
    return {
      id: typeof saved.id === "string" && saved.id ? saved.id : DEFAULTS.id,
      auto: typeof saved.auto === "boolean" ? saved.auto : DEFAULTS.auto,
      interval: INTERVALS.includes(Number(saved.interval)) ? Number(saved.interval) : DEFAULTS.interval,
      excluded: Array.isArray(saved.excluded) ? [...new Set(saved.excluded.filter(x => typeof x === "string"))] : []
    };
  }

  function readSettings() {
    try {
      return parseSettings(localStorage.getItem(SETTINGS_KEY));
    } catch {
      // A failed read is not evidence that there is no saved state.
      // Never replace unreadable settings with defaults during this visit.
      settingsReadable = false;
      return {...DEFAULTS, excluded: []};
    }
  }
  let state = readSettings();
  const allWalls = () => [...builtins, ...custom];
  const participants = () => allWalls().filter(w => !state.excluded.includes(w.id));
  const currentText = () => "当前壁纸：" + activeWall.name;

  function showStatus(message = actionStatus) {
    actionStatus = message;
    status.textContent = [
      actionStatus,
      !settingsReadable ? "旧壁纸设置暂无法读取，本次调整仅当前页面有效，不会覆盖旧设置。" : "",
      writeWarning,
      libraryWarning
    ].filter(Boolean).join(" ");
  }

  // Merge the specific user choice into the latest stored settings rather
  // than writing a stale snapshot from a second browser tab. An invalid or
  // unreadable value is never overwritten by a later action.
  function persist(change, memoryOnly = false) {
    let current = state, canWrite = settingsReadable && !memoryOnly;
    if (canWrite) {
      try {
        current = parseSettings(localStorage.getItem(SETTINGS_KEY));
      } catch {
        canWrite = false;
        writeWarning = "旧壁纸设置暂无法读取，本次调整不会覆盖旧设置。";
      }
    }
    const next = change(current);
    state = next || current;
    if (next && canWrite) {
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
        writeWarning = "";
      } catch {
        writeWarning = "壁纸设置未能保存，本次调整可能在刷新后丢失。";
      }
    }
    auto.checked = state.auto;
    interval.value = String(state.interval);
    showStatus();
    return !!next;
  }

  function syncFromSettings() {
    auto.checked = state.auto;
    interval.value = String(state.interval);
    updateGrid();
    if (initialized && state.id !== activeWall.id) {
      if (allWalls().some(w => w.id === state.id)) void selectWall(state.id, "restore");
      else showStatus("原选定壁纸暂不可用。" + currentText() + "；旧选择仍保留，可手动选择漫画手账恢复默认。");
    }
    restart();
  }

  function openDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open("zx-wallpapers", 1);
      let blocked = false;
      req.onupgradeneeded = () => req.result.createObjectStore("images", {keyPath: "id"});
      req.onblocked = () => {
        blocked = true;
        reject(new Error("wallpaper database blocked"));
      };
      req.onsuccess = () => {
        if (blocked) req.result.close();
        else resolve(req.result);
      };
      req.onerror = () => reject(req.error);
    });
  }

  // IDs are immutable (uploads use add, never put). Read the keys and only
  // fetch new blobs, all in one readonly transaction. A failed scan is not an
  // empty library. Keep using the old URLs until a complete snapshot arrives.
  function libraryDelta(connection) {
    const known = new Set(allWalls().map(w => w.id));
    return new Promise((resolve, reject) => {
      const t = connection.transaction("images"), store = t.objectStore("images");
      const keys = store.getAllKeys(), added = [];
      keys.onsuccess = () => {
        for (const id of keys.result) if (!known.has(id)) {
          const r = store.get(id);
          r.onsuccess = () => added.push(r.result);
        }
      };
      t.oncomplete = () => resolve({ids: new Set(keys.result), added});
      t.onerror = t.onabort = () => reject(t.error || new Error("wallpaper read interrupted"));
    });
  }

  function forgetWall(w) {
    if (!custom.includes(w)) return;
    custom = custom.filter(c => c !== w);
    if (activeWall === w) applyWall(builtins[0]); // switch CSS before revoking
    verified.delete(w.id);
    failed.delete(w.id);
    URL.revokeObjectURL(w.src);
  }

  function refreshLibrary() {
    if (!db) return;
    if (reading) { readAgain = true; return reading; }
    const connection = db;
    reading = (async () => {
      do {
        readAgain = false;
        const version = libraryVersion;
        try {
          const {ids, added} = await libraryDelta(connection);
          if (db !== connection) return;
          // A committed local upload/delete or a new invalidation overtook
          // this snapshot. Don't undo it or allocate stale object URLs.
          if (version !== libraryVersion || readAgain) { readAgain = true; continue; }
          const removedActive = activeWall.local && !ids.has(activeWall.id);
          const focused = grid.contains(document.activeElement);
          for (const w of custom) if (!ids.has(w.id)) forgetWall(w);
          let skipped = 0, selectedAdded = false;
          for (const w of added) {
            try {
              if (!w || typeof w.id !== "string" || typeof w.name !== "string" ||
                  !(w.blob instanceof Blob)) throw new Error("invalid image record");
              custom.push({id: w.id, name: w.name, src: URL.createObjectURL(w.blob), local: true});
              if (w.id === state.id) selectedAdded = true;
            } catch { skipped++; }
          }
          libraryReadable = true;
          libraryWarning = skipped ? "有 " + skipped + " 张旧壁纸暂无法读取，原文件没有删除。" : "";
          updateGrid();
          if (focused && dialog.open && !grid.contains(document.activeElement)) tiles.get(activeWall.id)?.btn.focus();
          if (initialized && (removedActive || selectedAdded)) {
            showStatus(removedActive ? "当前自定义壁纸已移除。" + currentText() : currentText());
            syncFromSettings();
          }
        } catch {
          if (db === connection) {
            libraryReadable = false;
            libraryWarning = "自定义壁纸存储暂不可用，已有图片和设置不会被自动覆盖。";
          }
        }
        showStatus();
      } while (readAgain && db === connection);
    })().finally(() => { reading = null; });
    return reading;
  }

  // Only invalidate after committed library mutations. No names, image data,
  // or object URLs cross tabs; each tab reads its own same-origin IndexedDB.
  try {
    channel = new BroadcastChannel("zx-wallpapers");
    channel.onmessage = () => { void refreshLibrary(); };
  } catch { /* settings events, opening the dialog and resuming still rescan */ }
  function notifyLibrary() {
    try { channel?.postMessage("changed"); } catch { /* rescan on return */ }
  }

  function dbWrite(action, value) {
    return new Promise((resolve, reject) => {
      if (!db) throw new Error("wallpaper database unavailable");
      const t = db.transaction("images", "readwrite");
      t.oncomplete = resolve;
      t.onerror = t.onabort = () => reject(t.error || new Error("wallpaper write interrupted"));
      t.objectStore("images")[action](value);
    });
  }

  function hasRecord(id) {
    return new Promise((resolve, reject) => {
      if (!db) throw new Error("wallpaper database unavailable");
      const t = db.transaction("images");
      const r = t.objectStore("images").getKey(id);
      t.oncomplete = () => resolve(r.result !== undefined);
      t.onerror = t.onabort = () => reject(t.error || new Error("wallpaper read interrupted"));
    });
  }

  function decodeImage(src) {
    const img = new Image();
    if (typeof img.decode === "function") {
      img.src = src;
      return img.decode();
    }
    return new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = src;
    });
  }

  function setParticipation(w, checked) {
    const saved = persist(current => {
      const excluded = current.excluded.filter(id => id !== w.id);
      if (!checked) excluded.push(w.id);
      if (!allWalls().some(x => !excluded.includes(x.id))) return null;
      return {...current, excluded};
    });
    syncFromSettings();
    showStatus(saved ? currentText() : "至少保留一张参与轮播。");
  }

  function makeTile(w) {
    const tile = document.createElement("div");
    tile.className = "wall-item";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "wall-option";
    const img = new Image();
    img.loading = "lazy";
    img.decoding = "async";
    img.alt = "";
    img.src = w.src;
    const label = document.createElement("span");
    label.textContent = w.name;
    btn.append(img, label);
    btn.onclick = () => selectWall(w.id);
    tile.append(btn);

    const pick = document.createElement("label");
    pick.className = "wall-pick";
    const check = document.createElement("input");
    check.type = "checkbox";
    check.setAttribute("aria-label", w.name + " 加入轮播");
    check.onchange = () => setParticipation(w, check.checked);
    pick.append(check, " 加入轮播");
    tile.append(pick);

    if (w.local) {
      const del = document.createElement("button");
      del.type = "button";
      del.className = "remove-wall";
      del.textContent = "移除";
      del.setAttribute("aria-label", "移除 " + w.name);
      del.onclick = () => removeWall(w, del);
      tile.append(del);
    }
    return {tile, btn, check};
  }

  // The hidden dialog never constructs image nodes. While open, reconcile
  // only added/removed items; selection or checkbox changes retain focus.
  function updateGrid() {
    const walls = allWalls(), ids = new Set(walls.map(w => w.id));
    for (const [id, entry] of tiles) {
      if (!ids.has(id)) {
        entry.tile.remove();
        tiles.delete(id);
      }
    }
    if (!dialog.open) return;
    for (const w of walls) {
      if (!tiles.has(w.id)) {
        const entry = makeTile(w);
        tiles.set(w.id, entry);
        grid.append(entry.tile);
      }
      const {btn, check} = tiles.get(w.id);
      const selected = activeWall.id === w.id;
      btn.classList.toggle("active", selected);
      btn.setAttribute("aria-pressed", String(selected));
      check.checked = !state.excluded.includes(w.id);
    }
  }

  function applyWall(w) {
    activeWall = w;
    document.documentElement.style.setProperty("--wall", 'url("' + w.src + '")');
    updateGrid();
  }

  // Temporary reading/review pauses never persist an "auto" or wallpaper change.
  // A decode started before entry must not save even if the reader exits again
  // before that decode completes. Manual/other-tab changes remain authoritative.
  let appearanceEpoch = 0;
  const paused = () => document.documentElement.hasAttribute("data-quiet-reader") || byId("articleDiffDialog")?.open || byId("versionDialog")?.open;
  const pauseChanged = () => { ++appearanceEpoch; restart(); };
  document.addEventListener("zx-reader-appearance", pauseChanged);
  document.addEventListener("zx-article-review", pauseChanged);
  async function selectWall(id, source = "manual") {
    const epoch = appearanceEpoch;
    if (source === "auto" && paused()) return false;
    const w = allWalls().find(x => x.id === id);
    if (!w || removing.has(id)) return false;
    // Invalidation can finish while a newer explicit click is decoding. Apply
    // the latest settings afterwards; a passive restore must not cancel it.
    if (source === "restore" && pendingManual) { deferredRestore = true; return false; }
    const version = ++selectionVersion, previousId = activeWall.id, previousInterval = state.interval;
    if (source === "manual") { userChoseWall = true; pendingManual = version; }
    try {
      if (!verified.has(id)) await decodeImage(w.src);
      if (version !== selectionVersion || removing.has(id) || !allWalls().includes(w)) return false;
      verified.add(id);
      // A tab may still have an object URL for an image another tab deleted.
      // Check that it remains in IndexedDB before writing its ID into settings.
      if (w.local) {
        let exists;
        try { exists = await hasRecord(id); }
        catch {
          if (version === selectionVersion) showStatus("无法确认这张自定义壁纸仍已保存，请刷新后重试。");
          return false;
        }
        if (version !== selectionVersion || removing.has(id) || !allWalls().includes(w)) return false;
        if (!exists) {
          ++libraryVersion;
          forgetWall(w);
          updateGrid();
          showStatus("这张壁纸已在其他页面移除，未改变已保存的选择。");
          return false;
        }
      }
      if (source === "restore" && id !== state.id) return false;
      if (source === "auto" && (epoch !== appearanceEpoch || paused() || dialog.open || document.hidden || !state.auto)) return false;
      if (source !== "restore") {
        const accepted = persist(current => {
          // The timer may have started before another tab changed its prefs.
          if (source === "auto" && (!current.auto || current.id !== previousId ||
              current.interval !== previousInterval || current.excluded.includes(id))) return null;
          return {...current, id: w.id};
        }, source === "auto" && !libraryReadable);
        if (!accepted) {
          syncFromSettings();
          return false;
        }
      }
      failed.delete(id);
      applyWall(w);
      showStatus(currentText());
      return true;
    } catch {
      if (version === selectionVersion && !removing.has(id) && allWalls().includes(w)) {
        failed.add(id);
        showStatus("无法加载「" + w.name + "」，已保留当前壁纸。");
      }
      return false;
    } finally {
      if (version === pendingManual) {
        pendingManual = 0;
        if (deferredRestore) { deferredRestore = false; syncFromSettings(); }
      }
      if (version === selectionVersion) restart();
    }
  }

  function move(n, manual = true) {
    const items = (manual ? allWalls() : participants()).filter(w => !failed.has(w.id) && !removing.has(w.id));
    if (!items.length) return;
    const i = items.findIndex(w => w.id === activeWall.id);
    const next = i < 0 ? (n > 0 ? 0 : items.length - 1) : (i + n + items.length) % items.length;
    return selectWall(items[next].id, manual ? "manual" : "auto");
  }

  function restart() {
    clearTimeout(timer);
    timer = null;
    // If a previously selected custom image could not be read, keep the
    // fallback on screen without silently replacing its saved ID.
    if (!initialized || !state.auto || paused() || dialog.open || document.hidden || activeWall.id !== state.id) return;
    const available = participants().filter(w => !failed.has(w.id) && !removing.has(w.id));
    if (!available.some(w => w.id !== activeWall.id)) return;
    timer = setTimeout(async () => {
      timer = null;
      await move(1, false);
      restart();
    }, state.interval * 1000);
  }

  async function removeWall(w, button) {
    if (removing.has(w.id)) return;
    removing.add(w.id);
    button.disabled = true;
    try {
      await dbWrite("delete", w.id);
      const hadFocus = document.activeElement === button;
      ++libraryVersion;
      forgetWall(w);
      persist(current => {
        let excluded = current.excluded.filter(id => id !== w.id);
        if (!allWalls().some(x => !excluded.includes(x.id))) excluded = [];
        return {...current, excluded, id: current.id === w.id ? builtins[0].id : current.id};
      });
      syncFromSettings();
      notifyLibrary();
      if (hadFocus && dialog.open) tiles.get(activeWall.id)?.btn.focus();
      showStatus("已移除「" + w.name + "」。" + currentText());
      restart();
    } catch {
      showStatus("移除失败，原壁纸已保留，请稍后重试。");
    } finally {
      removing.delete(w.id);
      button.disabled = false;
    }
  }

  function makeId() {
    // randomUUID may be unavailable on non-secure HTTP origins.
    return "custom-" + (globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + "-" + Math.random().toString(36).slice(2));
  }

  async function uploadWalls(e) {
    const files = [...e.target.files];
    e.target.value = "";
    if (!files.length) return;
    if (!db || !libraryReadable) {
      showStatus("当前浏览器无法保存自定义壁纸，请稍后重试。");
      return;
    }
    upload.disabled = true;
    showStatus("正在检查并保存图片…");
    let count = 0, invalid = 0, unsaved = 0, last;
    try {
      for (const file of files) {
        if (!file.type.startsWith("image/") || !file.size || file.size > MAX_IMAGE_BYTES) {
          invalid++;
          continue;
        }
        let src;
        try {
          src = URL.createObjectURL(file);
          await decodeImage(src);
        } catch {
          if (src) URL.revokeObjectURL(src);
          invalid++;
          continue;
        }
        const id = makeId();
        try {
          // add, rather than put, prevents an unlikely ID collision from
          // replacing an existing private image.
          await dbWrite("add", {id, name: file.name, blob: file});
          ++libraryVersion;
          custom.push({id, name: file.name, src, local: true});
          verified.add(id);
          last = id;
          count++;
        } catch {
          URL.revokeObjectURL(src);
          unsaved++;
        }
      }
      if (last) { notifyLibrary(); await selectWall(last); }
      updateGrid();
      showStatus([
        count ? "已保存 " + count + " 张图片。" : "未能保存图片。",
        invalid ? invalid + " 张格式无效或超过单张 25 MB 限制。" : "",
        unsaved ? unsaved + " 张因存储失败未保存，已有壁纸未被覆盖。" : ""
      ].filter(Boolean).join(" "));
    } finally {
      upload.disabled = false;
    }
  }

  auto.checked = state.auto;
  interval.value = String(state.interval);
  auto.onchange = () => {
    const enabled = auto.checked;
    persist(current => ({...current, auto: enabled}));
    syncFromSettings();
    showStatus(currentText());
  };
  interval.onchange = () => {
    const value = Number(interval.value);
    if (!INTERVALS.includes(value)) return;
    persist(current => ({...current, interval: value}));
    syncFromSettings();
    showStatus(currentText());
  };
  window.addEventListener("storage", e => {
    if (e.key !== SETTINGS_KEY && e.key !== null) return;
    if (!channel) void refreshLibrary();
    if (!settingsReadable) return;
    try {
      state = parseSettings(localStorage.getItem(SETTINGS_KEY));
      writeWarning = "";
      syncFromSettings();
      if (channel && !allWalls().some(w => w.id === state.id)) void refreshLibrary();
      showStatus();
    } catch {
      writeWarning = "旧壁纸设置暂无法读取，本次调整不会覆盖旧设置。";
      showStatus();
    }
  });
  byId("wallSettings").onclick = () => {
    if (!dialog.open) dialog.showModal();
    void refreshLibrary();
    restart();
    updateGrid();
    showStatus(actionStatus || currentText());
  };
  byId("wallClose").onclick = () => dialog.close();
  dialog.addEventListener("close", restart);
  function resume() {
    if (!document.hidden) void refreshLibrary();
    restart();
  }
  document.addEventListener("visibilitychange", resume);
  window.addEventListener("pageshow", e => { if (e.persisted) resume(); });
  byId("wallPrev").onclick = () => move(-1);
  byId("wallNext").onclick = () => move(1);
  upload.onchange = uploadWalls;

  (async () => {
    const builtinRestore = builtins.some(w => w.id === state.id) ? selectWall(state.id, "restore") : null;
    try {
      const connection = await openDb();
      db = connection;
      connection.onversionchange = () => {
        connection.close();
        db = null;
        libraryReadable = false;
        libraryWarning = "自定义壁纸存储已被其他页面更新，请刷新后重试。";
        showStatus();
      };
      await refreshLibrary();
    } catch {
      libraryWarning = "自定义壁纸存储暂不可用，旧图片和设置不会被自动覆盖。";
    }

    if (builtinRestore) await builtinRestore;
    initialized = true;
    if (!userChoseWall && state.id !== activeWall.id) {
      if (allWalls().some(w => w.id === state.id)) await selectWall(state.id, "restore");
      else showStatus("原选定壁纸暂不可用，已显示默认壁纸；旧选择仍保留。");
    }
    updateGrid();
    showStatus(actionStatus || currentText());
    restart();
  })();
})();
