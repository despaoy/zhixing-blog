// Local article preparation. This module never reads or writes the private notebook.
(() => {
  "use strict";
  const KEY = "zx-article-drafts-v1";
  const EMPTY = () => ({ version: 1, articles: [] });
  const backup = globalThis.ZXArticleBackup;
  const fail = text => { throw Error(text); };
  const corrupt = "草稿库格式异常，未写入或替换原数据。";
  const conflict = "这篇文章草稿已在其他标签页修改或删除。你的输入还在；请对照未保存修改，可另存为独立新稿或导出当前正文。";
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
    // Inspect is read-only and scope-specific. Normal reads/writes still use
    // the authority alone; a second copy is never used as an editor base.
    const sources = await store.inspect();
    const rescue = sources.authority !== "pre-migration" && (sources.legacy !== null || sources.legacyUnavailable) ? sources : null;
    if (sources.authority === "unavailable")
      return {error:unavailable + (sources.legacy !== null ? " 可下载仍可读取的旧版副本；它可能不含最新修改。" : ""),rescue};
    try {
      const raw = sources.current, db = parse(raw);
      return backup.fitsBackup(db.articles) ? {db,rescue} : {db,raw,oversize:true,rescue};
    } catch (e) { return {error:e.message,raw:e.raw,rescue}; }
  }
  // Editor optimistic concurrency covers the entire stored record (including
  // future extension fields); portable backup equality uses only its seven keys.
  const same = (a,b) => a === b || (!!a && !!b && JSON.stringify(a) === JSON.stringify(b));
  const changedAgain = "原稿在本次核对后再次变化，未新增或改写任何草稿。请返回编辑，重新打开对照再决定。";
  // Only the new ID crosses the same-tab route change; never persist a
  // receipt, a title, or the relationship between these local manuscripts.
  let createdCopyId;
  function locked(operation,signal) {
    if (!navigator.locks?.request) fail("当前入口缺少 Web Locks，无法安全写入。请先复制未保存的文字或导出当前正文（Markdown），不要关闭编辑页。仍可读取的已保存草稿，可在原入口另开草稿箱导出 JSON。按 README 启动本机服务后，用支持 Web Locks 的浏览器打开 http://127.0.0.1:8000，再手动导入备份。");
    return signal ? navigator.locks.request(KEY,{signal},operation) : navigator.locks.request(KEY,operation);
  }
  // update() and record validation run inside the very same IDB readwrite
  // transaction. The legacy raw is input only if no canonical record exists.
  function changeStore(live,update,signal,oncommit,verify) {
    return locked(async () => {
      if (!live()) return null;
      const sources = await verify?.(); // reserve original IDs from the reviewed ledger under the shared article lock
      if (!live()) return null;
      let result = null, appError;
      try {
        await store.change(raw => {
          if (!live()) return;
          try {
            const next = update(parse(raw),sources); result = next.result;
            if (!next.db) return; // intentional no-op, including a duplicate-only import
            if (!backup.fitsBackup(next.db.articles))
              fail("整库文章草稿备份将超过 32 MiB，无法完整恢复，本次未写入。请保留原文件或另存当前正文，再缩短稿件重试。");
            return JSON.stringify(next.db);
          } catch (e) { appError = e; throw e; }
        },{signal,oncommit});
      } catch(e) {
        if (appError) throw appError;
        if (signal?.aborted) throw e;
        fail(writeFailed);
      }
      return result;
    },signal);
  }
  function save(base,fields,live,attempt,review,version) {
    return changeStore(live, (db,sources) => {
      if (base && !same(db.articles.find(a => a.id === base.id), base)) fail(conflict);
      // Recheck precisely the reviewed source row inside the transaction which
      // appends the copy. Other articles may have changed meanwhile.
      if (review && (base || !same(db.articles.find(a => a.id === review.id) ?? null, review.row))) fail(changedAgain);
      let id = base?.id;
      if (!id) {
        for (let i=0; i<16; i++) {
          const next = "pub-" + (globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + "-" + Math.random().toString(36).slice(2));
          if (next !== review?.id && next !== version?.source && next !== version?.editing && !sources?.has(next) && !db.articles.some(a => a.id === next)) { id=next; break; }
        }
        if (!id) fail("未能分配新的草稿编号，本次未写入。返回编辑后可重试或导出当前正文。");
      }
      const article = { ...base, id, ...fields, revision: (base?.revision || 0) + 1, updated: new Date().toISOString() };
      if (!Number.isSafeInteger(article.revision)) fail(corrupt);
      // Past this synchronous callback the transaction may already be committing
      // when Escape arrives: only advertise cancellation while the work is queued.
      attempt.writing=true;
      return {db:{ ...db, articles: [article, ...(base ? db.articles.filter(a => a.id !== id) : db.articles)] },result:article};
    },attempt.controller?.signal,()=>{attempt.committed=true},version?.verify);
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
      <details id="articleScopeHelp"><summary>换了入口，找不到原来的草稿？</summary><p>看不到原稿不代表它已删除。请在原浏览器资料中打开原文件或原网址，在「文章草稿」中导出文章草稿 JSON；再到新入口选择该文件，核对篇数后点「确认仅新增」。手动保留的历史请在「本机版本」中单独导出和导入；私人笔记亦须单独备份。</p></details>`;
    const expectedHash = location.hash;
    const justForked = page === "compose" && !!id && createdCopyId === id;
    createdCopyId = undefined;
    const versions=globalThis.ZXArticleVersions;
    const versionButton=versions?.trigger ?? '<span class="note-help">本机版本功能未加载。</span>';
    const versionPanel=options=>versions?.bind({locked,downloadData,downloadMarkdown:({title,body})=>{
      if(!body.length || /\p{Surrogate}/u.test(body))fail("正文为空或含不完整 Unicode，不能无损另存 Markdown；请使用独立新稿及 JSON 保全字段。");
      downloadData(body,markdownFilename(title),"text/markdown;charset=utf-8");
    },restore:(row,live,attempt,verify,editing)=>
      save(null,row.fields,live,attempt,null,{source:row.source,editing,verify}),...options});
    const bind = options => backup.bind({readStore,changeStore,downloadData,...options});
    // Distinguish raw recovery of the current source from an explicitly labeled
    // old upgrade copy. Neither is a seven-field portable import.
    const recovery = `<button type="button" id="articleRaw" class="smallbutton" hidden>下载原始文章草稿数据</button><p id="articleOversize" class="note-help" hidden>现有草稿超过 32 MiB 的整库 JSON 恢复上限。可下载原始数据用于保全（不是可直接导入的备份），再分别另存 Markdown 或缩短正文。</p>
      <section id="articleLegacyRecovery" class="notice" aria-label="文章草稿升级副本核对" hidden>
      <h3>核对升级前后的文章草稿</h3><p role="status" id="articleLegacyStatus"></p>
      <p>先把各旧标签页还在编辑框中的文字另存，再停止旧页写入并刷新全部页面。下列下载分别保存已核对的快照，不含未保存输入；点击时如发现副本变化，会先提示重新核对。文件未加密，只在本机处理。</p>
      <div class="studio-actions"><button type="button" class="smallbutton" id="articleCurrentBackup">导出当前版文章草稿备份（JSON）</button>
      <button type="button" class="smallbutton" id="articleLegacyBackup">导出旧版文章草稿备份（JSON）</button>
      <button type="button" class="smallbutton" id="articleCurrentRaw">下载当前版文章草稿原始数据</button>
      <button type="button" class="smallbutton" id="articleLegacyRaw">下载升级前旧版文章草稿副本</button></div>
      <p>原始数据保留原格式和扩展字段，并非可直接导入的备份。要找回仅旧版有的稿件，请在草稿箱选择旧版 JSON 备份，预览后「确认仅新增」；取消不写入，同 ID 从不覆盖。</p>
      <div id="articleLegacyChoice" hidden><label for="articleLegacyPick">想把某篇旧正文保留为另一篇？选择旧稿</label><select id="articleLegacyPick"></select>
      <button type="button" class="smallbutton" id="articleLegacyMarkdown">另存所选旧正文（Markdown）</button>
      <p class="note-help">在草稿箱「导入单篇 Markdown」（UTF-8，最大 16 MiB）预览后确认，可生成独立的新稿，不改变同 ID 的当前版本。Markdown 只含正文；分类、摘要等请参照旧版 JSON 补回。</p></div>
      <p class="note-help">已经被覆盖或删除、两份数据和其他备份都没有的文字无法还原。这里不是历史版本库，也不会自动合并或清理旧副本。</p>
      </section><p role="status" id="articleRescueResult"></p>`;
    let listedRaw, refreshAfterChange;
    function sameObservation(a,b) {
      return a.authority===b.authority && a.current===b.current && a.legacy===b.legacy && a.legacyUnavailable===b.legacyUnavailable;
    }
    function showRecovery(snapshot) {
      const {rescue:r} = snapshot;
      const report = message => { const out=byId("articleRescueResult"); if(out)out.textContent=message; };
      const getFile = (id,enabled,download) => {
        const button=byId(id); button.hidden=!enabled;
        button.onclick=enabled ? async () => {
          const here=()=>button.isConnected && location.hash===expectedHash;
          const selection=byId("articleLegacyPick")?.value;
          try {
            if(r){
              const checked=await store.inspect();
              if(!here())return;
              if(!sameObservation(r,checked)){
                if(refreshAfterChange)await refreshAfterChange();
                else{const latest=await load();if(here())showRecovery(latest);}
                if(here())report("核对期间数据有变化，未下载先前快照。请查看更新后的状态并重新选择。");
                return;
              }
            }
            download(selection);report("已发起所选快照的下载。请确认文件保存在站点外；本机数据未修改。");
          } catch (e) {if(here())report(e.message || "下载未完成；原数据未修改，请重试。");}
        } : null;
      };
      const rawFile = (raw,stem) => globalThis.ZXDraftStore.downloadRaw(downloadData,raw,"知行札记-"+stem);
      const oversize=byId("articleOversize");oversize.hidden=!snapshot.oversize;
      const hasRaw=typeof snapshot.raw==="string";
      getFile("articleRaw",hasRaw,()=>rawFile(snapshot.raw,"原始文章草稿数据"));
      byId("articleLegacyRecovery").hidden=!r;
      if(!r){
        if(listedRaw!==undefined){
          byId("articleLegacyPick").replaceChildren();byId("articleLegacyStatus").textContent="";report("");
          for(const id of ["articleCurrentBackup","articleLegacyBackup","articleCurrentRaw","articleLegacyRaw","articleLegacyMarkdown"])
            byId(id).onclick=null;
        }
        listedRaw=undefined;return;
      }
      const current=snapshot.db, currentAvailable=r.authority==="canonical";
      let old; if(r.legacy!==null)try {old=parse(r.legacy);}catch{}
      const messages=[];
      if(r.legacyUnavailable)messages.push("无法读取旧版副本，暂时不能判断是否有遗漏。");
      else if(!currentAvailable)messages.push("当前权威库暂不可读取；下方旧版副本不是当前库，不能据此判断哪份更新。");
      else if(r.current===r.legacy)messages.push("当前库和旧版副本的原始内容完全相同。"+(current?"无需从旧版补入。":"请保留原始副本以便排查格式。"));
      else messages.push("发现当前库和旧版副本的原始内容不同。新版只以当前库为准，不会据此自动替换或合并。");
      if(current&&old&&r.current!==r.legacy){
        const p=backup.plan(current.articles,old.articles);
        messages.push(`按可备份字段核对：仅旧版有 ${p.add.length} 篇，同 ID 同内容 ${p.duplicate} 篇，同 ID 冲突 ${p.conflict} 篇，仅当前版有 ${current.articles.length-p.duplicate-p.conflict} 篇。空格、顺序或扩展字段的差异只反映在原始数据中。`);
      }
      if(!current&&currentAvailable)messages.push("当前库格式损坏或不受支持；未使用旧版替换。");
      if(!old&&r.legacy!==null)messages.push("旧版副本格式损坏或不受支持，不能直接导入，请下载旧版原始数据。");
      const oldFits=!!old&&backup.fitsBackup(old.articles);
      if(old&&!oldFits)messages.push("旧版整库超过 32 MiB，不能生成可导入的整库备份；请另存原始数据及所需正文。");
      byId("articleLegacyStatus").textContent=messages.join(" ");
      const portable=(db,which) => downloadData(backup.encode(db.articles),"知行札记-"+which+"版文章草稿-v1.json");
      getFile("articleCurrentBackup",!!current&&!snapshot.oversize,()=>portable(current,"当前"));
      getFile("articleLegacyBackup",oldFits,()=>portable(old,"旧"));
      getFile("articleCurrentRaw",currentAvailable&&!hasRaw,()=>rawFile(r.current,"当前版文章草稿原始数据"));
      getFile("articleLegacyRaw",r.legacy!==null,()=>rawFile(r.legacy,"旧版文章草稿副本"));
      const choice=byId("articleLegacyChoice"),pick=byId("articleLegacyPick");
      choice.hidden=!old?.articles.length;
      if(listedRaw!==r.legacy){
        const previous=pick.value;
        const options=document.createDocumentFragment();
        for(const a of old?.articles||[])options.append(new Option(a.title.slice(0,100)+" · "+a.id,a.id));
        pick.replaceChildren(options);
        if(old?.articles.some(a=>a.id===previous))pick.value=previous;
        listedRaw=r.legacy;
      }
      getFile("articleLegacyMarkdown",!choice.hidden,id=>{
        const article=old.articles.find(a=>a.id===id);
        if(!article)throw Error("找不到所选旧稿，请重新核对。");
        if(!article.body.length || /\p{Surrogate}/u.test(article.body))
          throw Error("正文为空或含不完整的 Unicode 字符，不适合另存为 Markdown；请保留旧版 JSON 或原始副本。");
        downloadData(article.body,markdownFilename(article.title),"text/markdown;charset=utf-8");
      });
    }
    if (page === "studio") {
      const markdownImport = globalThis.ZXArticleMarkdownImport;
      el.innerHTML = `<section class="page studio-page"><div class="folio-label">AUTHOR'S DESK · 本机</div><h2>文章草稿箱</h2>
        <p class="muted">${note} 私人笔记不会自动带入。要带走单篇 Markdown 源稿，请打开对应的草稿；带回本机文件，请使用下方「导入单篇 Markdown」。</p>${scopeHelp}${recovery}
        <div class="studio-actions"><a class="primary" href="#compose">＋ 新建文章草稿</a><a class="smallbutton" href="#notebook">查看私人笔记</a></div>
        <h3>待编辑的草稿</h3><div class="studio-filters" role="search" aria-label="查找本机文章草稿">
        <label>关键词<input id="studioQuery" type="search" autocomplete="off" spellcheck="false" placeholder="标题、分类、摘要或正文"></label>
        <label>草稿分类<select id="studioCategory"></select></label>
        <button type="button" class="smallbutton" id="studioReset">清空筛选</button></div>
        <p class="note-help" role="status" id="studioCount"></p><div id="articleDraftList"></div>
        ${markdownImport.markup}<div class="studio-actions">${versionButton}</div>${backup.markup}</section>${versions?.markup||""}`;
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
          target.innerHTML = rows.length ? rows.map(a => `<a class="post studio-row" href="#compose/${a.id}"><span class="tag">未发布</span> <span class="tag">${esc(label(a.category))}</span><h3>${esc(a.title)}</h3><p>${esc(a.summary || a.body.slice(0,100))}</p><small class="draft-id">本机编号：${esc(a.id)}</small></a>`).join("") :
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
      refreshAfterChange=refresh;
      search.oninput = () => { filters.query = search.value; render(); };
      select.onchange = () => { filters.category = select.value ? select.value.slice(1) : null; categories(); render(); };
      byId("studioReset").onclick = () => {
        filters.query = search.value = ""; filters.category = null;
        categories(); render(); search.focus();
      };
      paint(articleSnapshot);
      const live = () => location.hash === expectedHash;
      bind({live, dirty:() => false, refresh});
      const importer=markdownImport.bind({live,save,refresh});
      const history=versionPanel({live,afterRestore:refresh});
      return {refresh,dispose(){importer();history?.dispose();}};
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
    const compareModule=globalThis.ZXArticleCompare;
    el.innerHTML = `${goStudio}<section class="page editor studio-page"><div class="folio-label">MANUSCRIPT · 本机</div>
      <h2>${base ? "编辑文章草稿" : "新建文章草稿"}</h2>${base ? `<p class="note-help draft-id">本机编号：${esc(base.id)}</p>` : ""}<p class="muted">${note} 保存完成后，刷新可继续编辑。未保存时切到列表，输入只暂留在当前标签页；请返回编辑并保存。关闭或刷新可能丢失输入，手机上不一定会提醒。</p>${scopeHelp}
      <form id="articleForm" autocomplete="off"><label for="articleTitle">文章标题</label><input id="articleTitle" maxlength="100" required>
      <label for="articleCategory">分类</label><input id="articleCategory" maxlength="100" placeholder="例如：生活随笔（可选）">
      <label for="articleSummary">摘要</label><input id="articleSummary" maxlength="200" placeholder="一句话概括（可选）">
      <label for="articleSource">文章正文</label><p id="studioHelp" class="note-help">支持 Markdown、LaTeX 公式和代码块；预览使用文章阅读页的排版。正文用 {{cite:文献ID}}，对应条目前写 {{ref:文献ID}}；点「预览阅读效果」可核对缺失或重复标识。</p>
      <textarea id="articleSource" required aria-describedby="studioHelp"></textarea>
      <div class="editor-buttons"><button type="submit" class="primary" id="articleSave">保存文章草稿</button>
      <button type="button" class="smallbutton" id="articlePreview">预览阅读效果</button>
      ${compareModule?.trigger ?? '<span class="note-help">修改对照未加载；仍可编辑和导出。</span>'}
      <button type="button" class="smallbutton" id="articleMarkdown" aria-describedby="markdownHelp">导出当前正文（Markdown）</button>
      ${versionButton}<a class="smallbutton" id="articleCancel" href="#studio">取消编辑</a></div>
      <p id="markdownHelp" class="note-help">.md 只含当前编辑框的正文，包括尚未保存的修改；不写入草稿箱。标题用作文件名，同名稿请分别另存。</p>
      ${globalThis.ZXArticleRefCheck?.markup ?? '<p class="note-help">引用检查器未加载；仍可编辑与导出。</p>'}
      <p id="studioStatus" role="status" class="note-help"></p><p id="studioError" role="alert" class="studio-error"></p></form>${recovery}${backup.markup}</section>
      <dialog id="articleProof" class="studio-proof" aria-labelledby="proofLabel"><div class="proof-toolbar"><b id="proofLabel">阅读预览 · 仅本机</b><button type="button" class="smallbutton" id="returnToDraft" autofocus>← 返回编辑</button></div>
      <article class="page reading-sheet"><header class="reading-head"><div class="folio-label"><span>FIELD NOTES</span><i></i> 内页</div><div class="post-meta"><span class="tag" data-proof="category"></span><span>文章草稿 · 未发布</span></div><h2 class="article-title" data-proof="title"></h2><p class="muted" data-proof="summary"></p>${globalThis.ZXArticlePrint?.trigger||""}</header><div class="article-body" data-proof="body"></div><footer class="reading-end" aria-hidden="true">◇　FIN</footer></article></dialog>${compareModule?.markup ?? ""}${versions?.markup||""}`;
    showRecovery(articleSnapshot);
    const fields = { title: byId("articleTitle"), category: byId("articleCategory"), summary: byId("articleSummary"), body: byId("articleSource") };
    const fill = values => Object.entries(fields).forEach(([k,f]) => { f.value = values?.[k] ?? ""; });
    const values = () => Object.fromEntries(Object.entries(fields).map(([k,f]) => [k,f.value]));
    fill(base);
    let origText = fields.body.value;
    // Preserve an existing draft's original CRLF on metadata-only edits, as in the notebook.
    const source = () => base && fields.body.value === origText ? base.body : fields.body.value;
    // Compare exactly the same candidate fields that an explicit save would use.
    const candidate = () => ({...values(),title:fields.title.value.trim(),body:source()});
    let clean = values();
    const dirty = () => Object.entries(fields).some(([k,node]) => node.value !== clean[k]);
    if (suspended) fill(suspended.fields);
    const form = byId("articleForm"), preview = byId("articlePreview"), dialog = byId("articleProof");
    const submit = byId("articleSave"), status = byId("studioStatus"), error = byId("studioError");
    const report = msg => { error.textContent = msg; };
    let disposed = false, pending = null, comparison, history;
    function discard() {
      disposed = true; delete visit.articleInput; comparison?.dispose(); history?.dispose();
      if (pending && !pending.committed) pending.controller?.abort();
    }
    function withdraw() {
      if (pending?.review && pending.writing) return false;
      if (!pending || pending.committed) return;
      const attempt = pending; pending = null; attempt.controller?.abort();
      disable(false); status.textContent = "已撤回排队的保存。若留在本页，输入仍在；请再次点击保存。"; exit.sync();
      if (attempt.review) comparison?.failed("已撤回独立新稿的保存，输入仍在。请返回编辑再核对。");
    }
    const exit = guardEditorExit(form, () => !disposed && !pending?.committed && (!!pending || dirty()), withdraw, discard);
    const live = () => !disposed && form.isConnected && location.hash === expectedHash;
    const markdown = byId("articleMarkdown"), check = byId("articleCheckRefs");
    globalThis.ZXArticleRefCheck?.bind(fields.body, () => live() && !pending);
    comparison=compareModule?.bind({fields,base:()=>base,candidate,canOpen:()=>live()&&!pending,verify:verifyComparison,same,saveCopy:persist,withdraw,restored:suspended?.position});
    const disable = value => { for (const f of [...Object.values(fields), submit, preview, markdown, check, byId("articleCompare"), byId("articleVersions")]) if(f) f.disabled = value; };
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
      const body = source() || "尚未撰写正文。";
      showNoteBody(dialog.querySelector('[data-proof="body"]'),body,true,undefined,true);
      globalThis.ZXArticlePrint?.bind(dialog.querySelector("[data-article-print]"),()=>({draft:true,title:display.title,category:display.category,summary:display.summary,body}));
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
    form.onsubmit = e => { e.preventDefault(); void persist(candidate()); };
    async function persist(data,review) {
      if (pending || !live()) return;
      const reject = message => { report(message); if (review) comparison.failed(message); };
      if (review && (base?.id !== review.id || !same(data,candidate()))) {
        reject("编辑内容与本次对照不再一致，本次未写入。请返回编辑再核对。"); return;
      }
      if (!data.title || !data.body.trim()) { reject("请填写文章标题和正文。"); return; }
      const attempt = pending = {review,committed:false,controller:typeof AbortController==="function"?new AbortController():null};
      const current = () => pending === attempt && live();
      report(""); status.textContent = "正在保存文章草稿…"; disable(true); exit.sync();
      try {
        const saved = await save(review ? null : base,data,current,attempt,review);
        if (!saved || !current()) return;
        if (review || !base) {
          if (review) createdCopyId = saved.id;
          discard(); exit.stop();
          visit.savedRoute = "#compose/" + saved.id;
          location.replace(visit.savedRoute);
        } else {
          base = saved; origText = fields.body.value; fields.title.value = saved.title; clean = values(); status.textContent = "文章草稿已保存到当前入口，未发布。"; void refresh();
        }
      } catch (err) {
        if (current()) { status.textContent = ""; reject(err.message || "保存失败，输入仍保留。"); }
      } finally { if (current()) { pending = null; disable(false); exit.sync(); } }
    }
    status.textContent = justForked && base ? "已另存为独立新稿，现在打开的就是新增稿。本机编号："+base.id+"。原稿未改动；可按编号在草稿箱和 JSON 备份中核对。" : base ? "当前为已保存的本机草稿。修改后请再次保存。" : "新建草稿尚未保存。";
    if (initialError) report(initialError);
    let epoch = 0, checkEpoch = 0;
    function comparisonState(db,row,stale,message) {
      if(!db)return {readable:false,message:message || unavailable};
      if(!base)return {readable:true,message:"新稿尚无已保存基准，以下与空白新稿对照。"};
      if(stale)return {readable:true,review:{id:base.id,row:row ?? null},message:"基准已变化："+(row?"其他页面已修改原稿。":"原稿已从本机库删除。")+"以下仅与本页载入的旧稿对照，不是库中最新版。未覆盖原稿，当前输入仍保留。"};
      return {readable:true,message:"已核对本机库：载入的原稿（版本 "+base.revision+"）在核对时仍一致。保存时会再次核验。"};
    }
    async function verifyComparison() {
      const ticket=++checkEpoch;let db,reason;
      try{db=await readStore();}catch(e){reason=e.message;}
      if(!live()||ticket!==checkEpoch)return;
      applyObservation(db,reason);
    }
    function applyObservation(db,reason) {
      const row=base && db?.articles.find(a=>a.id===base.id);
      const stale=!!(db && base && !same(row,base));
      comparison?.checked(comparisonState(db,row,stale,reason));
      if(!db)report(reason || unavailable);
      else if(stale)report(conflict);
      else if ([conflict,corrupt].includes(error.textContent) || error.textContent.startsWith(unavailable)) report("");
    }
    const refresh = async () => {
      // A newer compare-only read must not cancel unrelated recovery controls.
      const ticket=++epoch, check=++checkEpoch, snapshot=await load();
      if (!live() || ticket !== epoch) return;
      if(check===checkEpoch)applyObservation(snapshot.db,snapshot.error);
      showRecovery(snapshot);
    };
    history=versionPanel({live:()=>live()&&!pending,editor:()=>({source:base?.id??null,revision:base?.revision??null,fields:{...values(),body:source()}}),
      caret:()=>comparison?.position(),refocus:pos=>comparison?.refocus(pos),afterRestore:refresh});
    refreshAfterChange=refresh;
    bind({live,dirty,refresh});
    return {
      keepLive: () => !disposed,
      snapshot() {
        exit.stop();
        if (disposed || pending?.committed) return undefined;
        const snapshot = dirty() ? {base,fields:values(),position:comparison?.position()} : undefined;
        discard(); // a queued write belongs to this mount only
        return snapshot;
      },
      refresh
    };
  }
  globalThis.ZXArticleStudio = Object.freeze({ KEY, mount, load, subscribe:store.subscribe });
})();
