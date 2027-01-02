// Portable backup of saved manuscripts. This module has no storage handle;
// the studio supplies only its article reader, locked writer and file downloader.
(() => {
  "use strict";
  const format = "zhixing.article-drafts";
  const keys = ["id", "title", "category", "summary", "body", "revision", "updated"];
  const maxBytes = 32 * 1024 * 1024;
  const shape = (o, ks) => o !== null && typeof o === "object" && !Array.isArray(o) &&
    Object.keys(o).length === ks.length && ks.every(k => Object.hasOwn(o,k));
  const project = a => Object.fromEntries(keys.map(k => [k,a[k]]));
  const equal = (a,b) => !!a && !!b && keys.every(k => a[k] === b[k]);
  const validArticle = a => !!a &&
    ["id","title","category","summary","body","updated"].every(k => typeof a[k] === "string") &&
    /^pub-[a-z0-9-]+$/.test(a.id) && Number.isSafeInteger(a.revision) && a.revision > 0;
  function validArticles(articles) {
    if (!Array.isArray(articles)) return false;
    const ids = new Set();
    for (const a of articles) {
      if (!validArticle(a) || ids.has(a.id)) return false;
      ids.add(a.id);
    }
    return true;
  }
  function encode(articles) {
    return JSON.stringify({format,version:1,articles:articles.map(project)});
  }
  // IDB can outgrow the old localStorage quota. Every changed collection
  // must still fit one portable restore file; never count UTF-16 as bytes.
  // The cheap bound covers the envelope, keys, integer and worst-case JSON
  // escape (six ASCII bytes per string code unit); it never rejects a write.
  function fitsBackup(articles) {
    let upper = 64 + articles.length*128;
    for (const a of articles) for (const k of keys)
      if (k !== "revision") upper += 6*a[k].length;
    return upper <= maxBytes || new Blob([encode(articles)]).size <= maxBytes;
  }
  function decode(text) {
    let doc;
    try { doc = JSON.parse(text); } catch { throw Error("不是有效的 JSON 文件。"); }
    if (Array.isArray(doc)) throw Error("文章草稿不接受笔记 JSON 数组。私人笔记备份请在「写私人笔记」中导入。");
    if (!shape(doc,["format","version","articles"]) || doc.format !== format || doc.version !== 1)
      throw Error("不是受支持的文章草稿备份（类型或版本不符）。");
    if (!validArticles(doc.articles) || !doc.articles.every(a => shape(a,keys)))
      throw Error("文章草稿记录无效、含未知字段或存在重复 ID。");
    return doc.articles.map(project);
  }
  // Only articles approved as new in the displayed preview can be added.
  // In particular, a deleted conflict/duplicate cannot silently reappear.
  function plan(current, incoming, approved) {
    const existing = new Map(current.map(a => [a.id,a]));
    const add = [];
    let duplicate = 0, conflict = 0, removed = 0;
    for (const a of incoming) {
      const old = existing.get(a.id);
      if (old) { if (equal(old,a)) duplicate++; else conflict++; }
      else if (!approved || approved.has(a.id)) add.push(a);
      else removed++;
    }
    return {add,duplicate,conflict,removed};
  }
  const counts = p => `新增 ${p.add.length} 篇，重复 ${p.duplicate} 篇，冲突 ${p.conflict} 篇` +
    (p.removed ? `，因其他标签页删除而跳过 ${p.removed} 篇` : "");
  const markup = `<section class="article-backup" aria-label="本机文章草稿备份">
    <h3>文章草稿备份</h3><p class="note-help">只包含已保存的文章草稿及 Markdown 源码，不含手动保留的本机版本、私人笔记、壁纸或未保存的输入。清理资料前，请先保存各标签页的编辑并妥善保管下载的 JSON。文件未加密。</p>
    <div class="studio-actions"><button type="button" class="smallbutton" id="articleExport">导出文章草稿（JSON）</button></div>
    <label for="articleImport">导入文章草稿备份（JSON）</label>
    <input id="articleImport" type="file" accept=".json,application/json" aria-describedby="articleImportHelp">
    <p id="articleImportHelp" class="note-help">单文件最大 32 MiB，保存后的整库 JSON 也须能一次导出和恢复。先预览，再确认仅新增。重复和同 ID 冲突均不覆盖，不清空、不上传或发布。</p>
    <p id="articleBackupStatus" role="status"></p><p id="articleBackupError" role="alert" class="studio-error"></p>
    <div id="articleImportControls" hidden><button type="button" class="primary" id="articleImportApply">确认仅新增</button>
    <button type="button" class="smallbutton" id="articleImportCancel">取消导入</button></div></section>`;
  function bind({readStore,changeStore,live,dirty,refresh,downloadData}) {
    const byId = id => document.getElementById(id);
    const fileInput = byId("articleImport"), exp = byId("articleExport");
    const controls = byId("articleImportControls"), apply = byId("articleImportApply");
    const cancel = byId("articleImportCancel"), status = byId("articleBackupStatus"), error = byId("articleBackupError");
    const here = () => fileInput.isConnected && live();
    let generation = 0, pending = null, lifetime = null;
    const clear = () => {
      generation++; pending = null; lifetime?.abort(); lifetime = null;
      controls.hidden = true; fileInput.disabled = apply.disabled = cancel.disabled = exp.disabled = false;
      error.textContent = status.textContent = "";
    };
    exp.onclick = async () => {
      // Do not disrupt an existing import preview, including its counts.
      if (pending || fileInput.disabled) return;
      clear();
      const turn = generation; exp.disabled = true;
      try {
        if (dirty()) throw Error("当前文章有未保存的输入。请先保存，再导出；本次未生成备份。");
        const {articles} = await readStore();
        if (!here() || turn !== generation) return;
        if (dirty()) throw Error("当前文章有未保存的输入。请先保存，再导出；本次未生成备份。");
        if (!articles.length) throw Error("当前入口没有已保存的文章草稿可导出。若刚换过入口，请回原文件或原网址导出。");
        const json = encode(articles);
        if (new Blob([json]).size > maxBytes) throw Error("文章草稿备份超过 32 MiB 的恢复上限，未生成不完整的备份。请另存源码。");
        downloadData(json,"知行札记-文章草稿-v1.json");
        status.textContent = `已发起下载：${articles.length} 篇已保存的文章草稿。请确认文件已保存在站点外，再清理资料。`;
      } catch (e) { if (here() && turn === generation) error.textContent = "导出失败：" + e.message; }
      finally { if (here() && turn === generation) exp.disabled = false; }
    };
    fileInput.onchange = async () => {
      const file = fileInput.files?.[0]; fileInput.value = "";
      if (!file || fileInput.disabled) return;
      clear();
      const turn = generation;
      // A queued file read/write belongs to this visit, even if a very fast
      // Back restores the same hash and DOM before the original lock is granted.
      lifetime = new AbortController();
      const left = event => {
        // A local .md download also dispatches "navigate", but the editor and
        // this import preview stay put. Real departures must still abort.
        if (event.type === "navigate" && event.downloadRequest != null) return;
        clear(); status.textContent = "已离开备份操作，导入已取消。";
      };
      const opts = {signal:lifetime.signal};
      window.navigation?.addEventListener("navigate",left,opts);
      window.addEventListener("hashchange",left,opts);
      window.addEventListener("pagehide",left,opts);
      exp.disabled = true;
      try {
        if (!file.size || file.size > maxBytes) throw Error("请选择非空 UTF-8 JSON 文件，单文件最大 32 MiB。");
        status.textContent = "正在读取本地备份…";
        let bytes, text;
        try { bytes = await file.arrayBuffer(); } catch { throw Error("无法读取所选文件。"); }
        if (!here() || turn !== generation) return;
        try { text = new TextDecoder("utf-8",{fatal:true}).decode(bytes); } catch { throw Error("文件不是有效的 UTF-8 文本。"); }
        const articles = decode(text);
        const target = await readStore();
        if (!here() || turn !== generation) return;
        const preview = plan(target.articles,articles);
        pending = {articles,approved:new Set(preview.add.map(a => a.id))};
        status.textContent = `备份共 ${articles.length} 篇，预计${counts(preview)}。确认后只添加本次预览为新增且届时仍不存在的文章草稿。`;
        controls.hidden = false;
      } catch (e) {
        if (here() && turn === generation) {
          clear(); error.textContent = "导入失败：" + e.message + " 未修改本机数据。";
        }
      } finally { if (here() && turn === generation) exp.disabled = !!pending; }
    };
    cancel.onclick = () => { clear(); exp.disabled = false; status.textContent = "已取消导入，未修改本机数据。"; };
    apply.onclick = async () => {
      if (!pending || apply.disabled) return;
      const {articles,approved} = pending, turn = generation;
      apply.disabled = fileInput.disabled = true;
      status.textContent = "正在核对最新草稿…";
      try {
        const outcome = await changeStore(() => here() && turn === generation, db => {
          const p = plan(db.articles,articles,approved);
          return {db:p.add.length ? {...db,articles:p.add.concat(db.articles)} : undefined,result:p};
        },lifetime.signal,()=>{cancel.disabled=true});
        if (!outcome || !here() || turn !== generation) return;
        clear(); exp.disabled = false;
        status.textContent = "导入完成（按最新草稿核对）：" + counts(outcome) + "。未覆盖现有草稿。";
        refresh();
      } catch (e) {
        if (here() && turn === generation) {
          clear(); exp.disabled = false;
          error.textContent = "导入失败：" + e.message + " 未覆盖现有草稿；请保留备份文件，处理后重新选择。";
        }
      }
    };
  }
  globalThis.ZXArticleBackup = Object.freeze({markup,bind,validArticles,equal,encode,decode,plan,fitsBackup});
})();
