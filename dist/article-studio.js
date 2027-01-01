// Local article preparation. This module never reads or writes the private notebook.
(() => {
  "use strict";
  const KEY = "zx-article-drafts-v1";
  const EMPTY = () => ({ version: 1, articles: [] });
  const backup = globalThis.ZXArticleBackup;
  const fail = text => { throw Error(text); };
  const corrupt = "草稿库格式异常，未写入或替换原数据。";
  const conflict = "这篇文章草稿已在其他标签页修改或删除。你的输入还在；请先复制，再打开最新草稿。";
  const store = globalThis.ZXDraftStore.create(KEY);
  const unavailable = "无法读取本机文章草稿，未修改数据。请保留输入，恢复存储访问后重试。";
  const writeFailed = "未能读取或写入本机草稿，可能是存储暂不可用或空间不足。输入仍保留，可以复制后重试。";
  // A null snapshot means a genuinely absent store, never a failed IDB read.
  function parse(raw) {
    if (raw === null) return EMPTY();
    let db;
    try { db = JSON.parse(raw); } catch {}
    if (!db || db.version !== 1 || !backup.validArticles(db.articles))
      throw Object.assign(Error(corrupt),{raw});
    return db;
  }
  async function readRaw() {
    try { return await store.read(); } catch { fail(unavailable); }
  }
  async function readStore() { return parse(await readRaw()); }
  async function load() {
    try {
      const raw = await readRaw(), db = parse(raw);
      return backup.fitsBackup(db.articles) ? {db} : {db,raw,oversize:true};
    }
    catch(e) {
      if (e.message === unavailable) {
        // An explicit rescue copy may still exist. Never parse it here, display
        // it as the current draft, or allow a write based on it.
        let legacy = null; try { legacy = localStorage.getItem(KEY); } catch {}
        if (legacy !== null) return {error:unavailable+" 可下载仍可读取的旧版副本；它可能不含最新修改。",raw:legacy,legacy:true};
      }
      return {error:e.message,raw:e.raw};
    }
  }
  // Editor optimistic concurrency covers the entire stored record (including
  // future extension fields); portable backup equality uses only its seven keys.
  const same = (a,b) => a && b && JSON.stringify(a) === JSON.stringify(b);
  function locked(operation,signal) {
    if (!navigator.locks?.request) fail("当前入口缺少 Web Locks，无法安全写入。请先复制未保存的文字或导出当前正文（Markdown），不要关闭编辑页。仍可读取的已保存草稿，可在原入口另开草稿箱导出 JSON。按 README 启动本机服务后，用支持 Web Locks 的浏览器打开 http://127.0.0.1:8000，再手动导入备份。");
    return signal ? navigator.locks.request(KEY,{signal},operation) : navigator.locks.request(KEY,operation);
  }
  // update() and record validation run inside the very same IDB readwrite
  // transaction. The legacy raw is input only if no canonical record exists.
  function changeStore(live,update,signal,oncommit) {
    return locked(async () => {
      if (!live()) return null;
      let result = null, appError;
      try {
        await store.change(raw => {
          if (!live()) return;
          try {
            const next = update(parse(raw)); result = next.result;
            if (!next.db) return; // intentional no-op, including a duplicate-only import
            if (!backup.fitsBackup(next.db.articles))
              fail("整库文章草稿备份将超过 32 MiB，无法完整恢复，本次未写入。请保留原文件或另存当前正文，再缩短稿件重试。");
            return JSON.stringify(next.db);
          } catch (e) { appError = e; throw e; }
        },{signal,oncommit:()=>{
          oncommit?.();
          const notice=document.getElementById("articleMigrationNotice");
          if(notice && store.cleanupPending)notice.hidden=false;
        }});
      } catch(e) {
        if (appError) throw appError;
        if (signal?.aborted) throw e;
        fail(writeFailed);
      }
      return result;
    },signal);
  }
  function save(base,fields,live,attempt) {
    return changeStore(live, db => {
      if (base && !same(db.articles.find(a => a.id === base.id), base)) fail(conflict);
      let id = base?.id;
      if (!id) do {
        id = "pub-" + (globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + "-" + Math.random().toString(36).slice(2));
      } while (db.articles.some(a => a.id === id));
      const article = { ...base, id, ...fields, revision: (base?.revision || 0) + 1, updated: new Date().toISOString() };
      if (!Number.isSafeInteger(article.revision)) fail(corrupt);
      return {db:{ ...db, articles: [article, ...db.articles.filter(a => a.id !== id)] },result:article};
    },attempt.controller?.signal,()=>{attempt.committed=true});
  }
  const byId = id => document.getElementById(id);
  function markdownFilename(title) {
    // One portable path component. Budget in UTF-8 bytes (also bounds UTF-16
    // units on Windows), leaving room for .md and browser duplicate suffixes.
    const safe = title.replace(/[<>:"/\\|?*\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\p{Surrogate}]+/gu, "-").trim();
    const encoder = new TextEncoder();
    let stem = "", bytes = 0;
    for (const ch of safe) {
      bytes += encoder.encode(ch).length;
      if (bytes > 180) break;
      stem += ch;
    }
    stem = stem.replace(/^[. ]+|[. ]+$/g, "") || "无标题草稿";
    // Device names are reserved even before an extension, including COM¹ etc.
    if (/^(?:con|prn|aux|nul|conin\$|conout\$|(?:com|lpt)[1-9¹²³]) *(?:\.|$)/i.test(stem)) stem = "_" + stem;
    return stem + ".md";
  }
  function mount({ el, page, id, visit, esc, showNoteBody, downloadData, guardEditorExit, articleSnapshot }) {
    const goStudio = '<a class="back" href="#studio">← 返回文章草稿箱</a>';
    const note = "草稿只存本机，不会出现在首页、文章目录或归档，也不会上传。";
    // Describe only this entry. Never probe another origin or expose a local file path.
    const entry = location.protocol === "file:" ? "本地文件（file://，存储范围由浏览器决定）" : location.origin;
    const scopeHelp = `<p id="articleScope" class="note-help">当前入口：<strong>${esc(entry)}</strong>。这里只显示当前浏览器资料在此入口可读取的草稿。</p>
      <details id="articleScopeHelp"><summary>换了入口，找不到原来的草稿？</summary><p>看不到原稿不代表它已删除。请在原浏览器资料中打开原文件或原网址，在「文章草稿」中导出文章草稿 JSON；再到新入口选择该文件，核对篇数后点「确认仅新增」。私人笔记须单独备份。</p></details>`;
    const expectedHash = location.hash;
    const bind = options => backup.bind({readStore,changeStore,downloadData,...options});
    // Distinguish raw recovery of the current source from an explicitly labeled
    // old upgrade copy. Neither is a seven-field portable import.
    const recovery = '<button type="button" id="articleRaw" class="smallbutton" hidden>下载原始文章草稿数据</button><p id="articleOversize" class="note-help" hidden>现有草稿超过 32 MiB 的整库 JSON 恢复上限。可下载原始数据用于保全（不是可直接导入的备份），再分别另存 Markdown 或缩短正文。</p><p id="articleMigrationNotice" class="note-help" role="status" hidden>新库已保存，但旧副本未能清理。请停止旧版标签页写入，导出当前文章草稿 JSON 后再清理浏览器资料。</p>';
    function showRecovery(snapshot) {
      const notice = byId("articleMigrationNotice"); if (notice) notice.hidden = !store.cleanupPending;
      const oversize = byId("articleOversize"); if (oversize) oversize.hidden = !snapshot.oversize;
      const button = byId("articleRaw"); if (!button) return;
      button.hidden = typeof snapshot.raw !== "string";
      button.textContent=snapshot.legacy?"下载升级前旧版文章草稿副本":"下载原始文章草稿数据";
      const filename=snapshot.legacy?"知行札记-旧版文章草稿副本":"知行札记-原始文章草稿数据";
      button.onclick = button.hidden ? null : () => {
        // Blob([string]) silently changes an unpaired surrogate to U+FFFD.
        // Normally offer a readable UTF-8 file; use explicit LE code units
        // only for an ill-formed string so even damaged input is recoverable.
        if (!/\p{Surrogate}/u.test(snapshot.raw)) {
          downloadData(snapshot.raw,filename+".txt","text/plain"); return;
        }
        const bytes = new Uint8Array(snapshot.raw.length*2);
        for(let i=0;i<snapshot.raw.length;i++){
          const unit=snapshot.raw.charCodeAt(i); bytes[2*i]=unit & 255; bytes[2*i+1]=unit >>> 8;
        }
        downloadData(new Blob([bytes]),filename+".utf16le.bin","application/octet-stream");
      };
    }
    if (page === "studio") {
      const markdownImport = globalThis.ZXArticleMarkdownImport;
      el.innerHTML = `<section class="page studio-page"><div class="folio-label">AUTHOR'S DESK · 本机</div><h2>文章草稿箱</h2>
        <p class="muted">${note} 私人笔记不会自动带入。要带走单篇 Markdown 源稿，请打开对应的草稿；带回本机文件，请使用下方「导入单篇 Markdown」。</p>${scopeHelp}
        <div class="studio-actions"><a class="primary" href="#compose">＋ 新建文章草稿</a><a class="smallbutton" href="#notebook">查看私人笔记</a></div>
        <h3>待编辑的草稿</h3><div class="studio-filters" role="search" aria-label="查找本机文章草稿">
        <label>关键词<input id="studioQuery" type="search" autocomplete="off" spellcheck="false" placeholder="标题、分类、摘要或正文"></label>
        <label>草稿分类<select id="studioCategory"></select></label>
        <button type="button" class="smallbutton" id="studioReset">清空筛选</button></div>
        <p class="note-help" role="status" id="studioCount"></p><div id="articleDraftList"></div>
        ${recovery}${markdownImport.markup}${backup.markup}</section>`;
      const target = byId("articleDraftList"), count = byId("studioCount");
      const search = byId("studioQuery"), select = byId("studioCategory");
      const filters = visit.studioFilters ||= {query:"", category:null};
      search.value = filters.query;
      let articles = [], readError = "";
      // One lazy fold per immutable record in this visit. A refresh rereads JSON,
      // so even a same-ID external edit gets a fresh key. Never index other stores.
      const foldedBodies = new WeakMap();
      function containsQuery(a, q) {
        if ([a.title,a.category,a.summary].some(s => s.toLowerCase().includes(q))) return true;
        let body = foldedBodies.get(a);
        if (body === undefined) {
          body = a.body.toLowerCase();
          foldedBodies.set(a,body);
        }
        return body.includes(q);
      }
      // The empty option is 'all'; even an empty or literal '全部' category gets its own prefixed value.
      const optionValue = c => c === null ? "" : ":" + c;
      const label = c => c === "" ? "未分类（空分类）" : "分类：" + (c.trim() === c && !c.startsWith('"') ? c : JSON.stringify(c));
      function categories() {
        const names = new Set(articles.map(a => a.category));
        const options = [new Option("全部分类（不限）", "")];
        for (const c of names) options.push(new Option(label(c), optionValue(c)));
        if (filters.category !== null && !names.has(filters.category))
          options.push(new Option("当前无草稿：" + label(filters.category), optionValue(filters.category)));
        select.replaceChildren(...options); select.value = optionValue(filters.category);
      }
      function render() {
        const focused = target.contains(document.activeElement) ? document.activeElement.getAttribute("href") : null;
        if (readError) {
          count.textContent = ""; target.setAttribute("role", "alert"); target.textContent = readError;
        } else {
          target.removeAttribute("role");
          const q = filters.query.trim().toLowerCase();
          const rows = articles.filter(a => (filters.category === null || a.category === filters.category) &&
            (!q || containsQuery(a,q)));
          count.textContent = `显示 ${rows.length} / ${articles.length} 篇本机文章草稿`;
          target.innerHTML = rows.length ? rows.map(a => `<a class="post studio-row" href="#compose/${a.id}"><span class="tag">未发布</span> <span class="tag">${esc(label(a.category))}</span><h3>${esc(a.title)}</h3><p>${esc(a.summary || a.body.slice(0,100))}</p></a>`).join("") :
            `<p class="muted">${articles.length ? "没有符合当前条件的文章草稿。可修改关键词或清空筛选。" : "这个入口还没有已保存的文章草稿。"}</p>`;
        }
        if (focused) ([...target.children].find(a => a.getAttribute("href") === focused) || search).focus({preventScroll:true});
      }
      // Read only on mount, import or a real storage notification, never on each keystroke.
      function paint(snapshot) {
        articles = snapshot.db?.articles || []; readError = snapshot.error || "";
        showRecovery(snapshot); categories(); render();
      }
      let epoch = 0;
      const refresh = async () => {
        const ticket = ++epoch, snapshot = await load();
        if (ticket === epoch && target.isConnected && location.hash === expectedHash) paint(snapshot);
      };
      search.oninput = () => { filters.query = search.value; render(); };
      select.onchange = () => { filters.category = select.value ? select.value.slice(1) : null; categories(); render(); };
      byId("studioReset").onclick = () => {
        filters.query = search.value = ""; filters.category = null;
        categories(); render(); search.focus();
      };
      paint(articleSnapshot);
      const live = () => location.hash === expectedHash;
      bind({live, dirty:() => false, refresh});
      return { refresh, dispose: markdownImport.bind({live,save,refresh}) };
    }
    let base = articleSnapshot.db?.articles.find(a => a.id === id) || null, initialError = articleSnapshot.error || "";
    // A dirty history visit keeps its ORIGINAL base. A different or missing
    // stored revision must not erase the input or make a stale save look safe.
    const suspended = visit.articleInput;
    delete visit.articleInput;
    if (suspended?.base && suspended.base.id === id && !same(base,suspended.base)) {
      base = suspended.base; initialError ||= conflict;
    }
    if (id && !base) {
      el.innerHTML = `${goStudio}<section class="page"><h2>无法打开这篇文章草稿</h2><p role="alert">${esc(initialError || "这个入口找不到这份草稿。")}</p>${scopeHelp}${recovery}</section>`;
      showRecovery(articleSnapshot); return {};
    }
    el.innerHTML = `${goStudio}<section class="page editor studio-page"><div class="folio-label">MANUSCRIPT · 本机</div>
      <h2>${base ? "编辑文章草稿" : "新建文章草稿"}</h2><p class="muted">${note} 保存完成后，刷新可继续编辑。未保存时切到列表，输入只暂留在当前标签页；请返回编辑并保存。关闭或刷新可能丢失输入，手机上不一定会提醒。</p>${scopeHelp}
      <form id="articleForm" autocomplete="off"><label for="articleTitle">文章标题</label><input id="articleTitle" maxlength="100" required>
      <label for="articleCategory">分类</label><input id="articleCategory" maxlength="100" placeholder="例如：生活随笔（可选）">
      <label for="articleSummary">摘要</label><input id="articleSummary" maxlength="200" placeholder="一句话概括（可选）">
      <label for="articleSource">文章正文</label><p id="studioHelp" class="note-help">支持 Markdown、LaTeX 公式和代码块；预览使用文章阅读页的排版。</p>
      <textarea id="articleSource" required aria-describedby="studioHelp"></textarea>
      <div class="editor-buttons"><button type="submit" class="primary" id="articleSave">保存文章草稿</button>
      <button type="button" class="smallbutton" id="articlePreview">预览阅读效果</button>
      <button type="button" class="smallbutton" id="articleMarkdown" aria-describedby="markdownHelp">导出当前正文（Markdown）</button>
      <a class="smallbutton" id="articleCancel" href="#studio">取消编辑</a></div>
      <p id="markdownHelp" class="note-help">.md 只含当前编辑框的正文，包括尚未保存的修改；不写入草稿箱。标题用作文件名，同名稿请分别另存。</p>
      <p id="studioStatus" role="status" class="note-help"></p><p id="studioError" role="alert" class="studio-error"></p></form>${recovery}${backup.markup}</section>
      <dialog id="articleProof" class="studio-proof" aria-labelledby="proofLabel"><div class="proof-toolbar"><b id="proofLabel">阅读预览 · 仅本机</b><button type="button" class="smallbutton" id="returnToDraft" autofocus>← 返回编辑</button></div>
      <article class="page reading-sheet"><header class="reading-head"><div class="folio-label"><span>FIELD NOTES</span><i></i> 内页</div><div class="post-meta"><span class="tag" data-proof="category"></span><span>文章草稿 · 未发布</span></div><h2 class="article-title" data-proof="title"></h2><p class="muted" data-proof="summary"></p></header><div class="article-body" data-proof="body"></div><footer class="reading-end" aria-hidden="true">◇　FIN</footer></article></dialog>`;
    showRecovery(articleSnapshot);
    const fields = { title: byId("articleTitle"), category: byId("articleCategory"), summary: byId("articleSummary"), body: byId("articleSource") };
    const fill = values => Object.entries(fields).forEach(([k,f]) => { f.value = values?.[k] ?? ""; });
    const values = () => Object.fromEntries(Object.entries(fields).map(([k,f]) => [k,f.value]));
    fill(base);
    let origText = fields.body.value;
    // Preserve an existing draft's original CRLF on metadata-only edits, as in the notebook.
    const source = () => base && fields.body.value === origText ? base.body : fields.body.value;
    let clean = values();
    const dirty = () => Object.entries(fields).some(([k,node]) => node.value !== clean[k]);
    if (suspended) fill(suspended.fields);
    const form = byId("articleForm"), preview = byId("articlePreview"), dialog = byId("articleProof");
    const submit = byId("articleSave"), status = byId("studioStatus"), error = byId("studioError");
    const report = msg => { error.textContent = msg; };
    let disposed = false, pending = null;
    function discard() {
      disposed = true; delete visit.articleInput;
      if (pending && !pending.committed) pending.controller?.abort();
    }
    const exit = guardEditorExit(form, () => !disposed && !pending?.committed && (!!pending || dirty()), () => {
      if (!pending) return;
      const attempt = pending; pending = null; attempt.controller?.abort();
      disable(false); status.textContent = "已撤回排队的保存。若留在本页，输入仍在；请再次点击保存。"; exit.sync();
    }, discard);
    const live = () => !disposed && form.isConnected && location.hash === expectedHash;
    const markdown = byId("articleMarkdown");
    const disable = value => { for (const f of [...Object.values(fields), submit, preview, markdown]) f.disabled = value; };
    markdown.onclick = () => {
      if (!live() || pending) return;
      const body = source(); // never search by title or reread a possibly newer revision
      if (!body.length) { status.textContent = "当前没有正文可导出。"; return; }
      if (/\p{Surrogate}/u.test(body)) {
        status.textContent = "正文含不完整的 Unicode 字符，无法无损导出 UTF-8 文件。未生成 Markdown，原文未改动。"; return;
      }
      try {
        const name = markdownFilename(fields.title.value);
        downloadData(body,name,"text/markdown;charset=utf-8");
        status.textContent = `已发起下载，建议文件名：${name}（以浏览器下载记录为准）。仅含本页当前正文，未写入草稿箱。`;
      } catch { status.textContent = "无法下载 Markdown。请复制当前正文另存，原文未改动。"; }
    };
    preview.onclick = () => {
      const display = { ...values(), title: fields.title.value.trim() || "无标题草稿", category: fields.category.value.trim() || "未分类" };
      for (const k of ["title","category","summary"]) dialog.querySelector('[data-proof="'+k+'"]').textContent = display[k];
      showNoteBody(dialog.querySelector('[data-proof="body"]'),source() || "尚未撰写正文。",true);
      dialog.showModal();
      dialog.scrollTop = 0;
      byId("returnToDraft").focus();
    };
    byId("returnToDraft").onclick = () => dialog.close();
    dialog.onclose = () => {
      // Native close normally restores focus before its queued close event.
      // Do not steal it back if the author already returned to a field.
      const active = document.activeElement;
      if (live() && !dialog.open && (!active || active === document.body || dialog.contains(active))) {
        preview.focus({preventScroll:true});
      }
    };
    // Preview is an inert-background dialog, not a URL, a save, or a published article.
    byId("articleCancel").onclick = event => {
      if (event.button === 0 && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
        discard(); exit.stop(); fill(base);
      }
    };
    form.onsubmit = async e => {
      e.preventDefault();
      if (pending || disposed) return;
      const data = values(); data.title = data.title.trim(); data.body = source();
      if (!data.title || !data.body.trim()) { report("请填写文章标题和正文。"); return; }
      const attempt = pending = {committed:false,controller:typeof AbortController==="function"?new AbortController():null};
      const current = () => pending === attempt && live();
      report(""); status.textContent = "正在保存文章草稿…"; disable(true); exit.sync();
      try {
        const saved = await save(base,data,current,attempt);
        if (!saved || !current()) return;
        if (!base) {
          discard(); exit.stop();
          visit.savedRoute = "#compose/" + saved.id;
          location.replace(visit.savedRoute);
        } else {
          base = saved; origText = fields.body.value; fields.title.value = saved.title; clean = values(); status.textContent = "文章草稿已保存到当前入口，未发布。";
        }
      } catch (err) {
        if (current()) { status.textContent = ""; report(err.message || "保存失败，输入仍保留。"); }
      } finally { if (current()) { pending = null; disable(false); exit.sync(); } }
    };
    status.textContent = base ? "当前为已保存的本机草稿。修改后请再次保存。" : "新建草稿尚未保存。";
    if (initialError) report(initialError);
    let epoch = 0;
    const refresh = async () => {
      const ticket = ++epoch, snapshot = await load();
      if (!live() || ticket !== epoch) return;
      showRecovery(snapshot);
      if (snapshot.error) report(snapshot.error);
      else if (base && !same(base,snapshot.db.articles.find(a=>a.id===base.id))) report(conflict);
      else if ([conflict,corrupt].includes(error.textContent) || error.textContent.startsWith(unavailable)) report("");
    };
    bind({live,dirty,refresh});
    return {
      keepLive: () => !disposed,
      snapshot() {
        exit.stop();
        if (disposed || pending?.committed) return undefined;
        const snapshot = dirty() ? {base,fields:values()} : undefined;
        discard(); // a queued write belongs to this mount only
        return snapshot;
      },
      refresh
    };
  }
  globalThis.ZXArticleStudio = Object.freeze({ KEY, mount, load, subscribe:store.subscribe });
})();
