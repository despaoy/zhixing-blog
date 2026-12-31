// Single local manuscript. The selection and its preview belong to this list
// mount only. Never send a file to the render pipeline, another editor or a server.
(() => {
  "use strict";
  const maxBytes = 16 * 1024 * 1024, pageChars = 16 * 1024;
  const markup = `<section class="article-backup md-import" aria-labelledby="mdHeading">
    <h3 id="mdHeading">导入单篇 Markdown</h3>
    <label for="mdFile">选择本机 Markdown 文件</label>
    <input type="file" id="mdFile" accept=".md,.markdown" aria-describedby="mdHelp">
    <p class="note-help" id="mdHelp">一次一篇 .md 或 .markdown，UTF-8，最大 16 MiB。先核对源码，再新增独立草稿；不覆盖同名稿，不导入私人笔记，也不上传。</p>
    <p id="mdStatus" role="status"></p><p id="mdError" role="alert" class="studio-error"></p>
    <div id="mdPreview" hidden><p>所选文件：<bdi id="mdName"></bdi>（<span id="mdSize"></span> 字节）</p>
      <label for="mdTitle">新草稿标题（按文件名建议，可修改）</label><input id="mdTitle" maxlength="100" autocomplete="off">
      <label for="mdSource">正文源码预览（只读）</label>
      <textarea id="mdSource" rows="8" wrap="off" readonly spellcheck="false" aria-describedby="mdSourceHelp"></textarea>
      <div id="mdPages" hidden><button type="button" class="smallbutton" id="mdPrev">上一段源码</button>
        <span id="mdPage" role="status"></span> <button type="button" class="smallbutton" id="mdNext">下一段源码</button></div>
      <p class="note-help" id="mdSourceHelp">较长源码分段核对，确认后保存完整正文。原样保存换行、空白及开头已有的 UTF-8 BOM；不执行 HTML 或加载链接、图片。标题不写入正文，分类和摘要留空。</p>
      <button type="button" class="primary" id="mdApply">确认新增这篇草稿</button></div>
    <button type="button" class="smallbutton" id="mdCancel" hidden>取消本次导入</button>
    <a id="mdOpen" class="back" hidden>打开刚导入的草稿 →</a></section>`;

  // Match the editor's 100 UTF-16-unit limit, without splitting an emoji. A
  // filename is only a title suggestion: never infer records or strip a heading.
  function suggest(name) {
    const stem = name.replace(/\.(?:md|markdown)$/i,"").replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]+/g," ").trim();
    return stem.slice(0,100).replace(/[\ud800-\udbff]$/,"").trim() || "无标题草稿";
  }
  function bind({live,save,refresh}) {
    const node = id => document.getElementById(id);
    const file = node("mdFile"), preview = node("mdPreview"), title = node("mdTitle"), source = node("mdSource");
    const status = node("mdStatus"), error = node("mdError"), cancel = node("mdCancel"), apply = node("mdApply"), open = node("mdOpen");
    const name = node("mdName"), size = node("mdSize");
    const pages = node("mdPages"), prev = node("mdPrev"), next = node("mdNext"), page = node("mdPage");
    let state = null;
    // Keep large/one-line manuscripts out of the layout engine, but make
    // every character inspectable. Never divide a surrogate pair or CRLF.
    function showPart(s, i) {
      s.index = i;
      source.value = s.body.slice(s.starts[i],s.starts[i+1] ?? s.body.length);
      source.scrollTop = source.scrollLeft = 0;
      pages.hidden = s.starts.length === 1;
      prev.disabled = i === 0; next.disabled = i + 1 === s.starts.length;
      page.textContent = `第 ${i+1} / ${s.starts.length} 段`;
    }
    prev.onclick = () => { if (state && !prev.disabled) showPart(state,state.index-1); };
    next.onclick = () => { if (state && !next.disabled) showPart(state,state.index+1); };
    const here = s => state === s && file.isConnected && live();
    function clear() {
      if (state?.attempt && !state.attempt.committed) state.attempt.controller.abort();
      state?.lifetime.abort(); state = null;
      file.value = title.value = source.value = "";
      name.textContent = size.textContent = status.textContent = error.textContent = "";
      page.textContent = ""; pages.hidden = preview.hidden = cancel.hidden = open.hidden = true; open.removeAttribute("href");
      file.disabled = title.disabled = apply.disabled = false;
    }
    file.onchange = async () => {
      const chosen = file.files?.[0];
      if (!chosen || file.disabled) return;
      clear();
      const s = state = {lifetime:new AbortController(),attempt:null};
      // Catch departures immediately, even a rapid navigation away and Back
      // that leaves the original DOM connected. A download is not a departure.
      function withdraw() {
        if (!s.attempt || s.attempt.committed) return;
        s.attempt.controller.abort(); s.attempt = null;
        file.disabled = title.disabled = apply.disabled = false;
        status.textContent = "已撤回排队的导入。若留在本页，预览仍在；请核对后再次确认。";
      }
      const left = e => {
        if (e.type === "navigate") {
          if (e.downloadRequest != null) return;
          if (e.navigationType === "reload" || !e.destination.sameDocument) { withdraw(); return; }
        }
        if (e.type === "hashchange" && e.newURL === location.href && here(s)) return;
        clear(); status.textContent = "已撤回本次导入。若留在本页，请重新选择文件。";
      };
      const opts = {signal:s.lifetime.signal};
      window.navigation?.addEventListener("navigate",left,opts);
      window.addEventListener("hashchange",left,opts);
      // A parked editor may show the native exit dialog. Its lock can be
      // released by a different tab while that dialog is open, before pagehide.
      // Withdraw now, without asking for a second prompt or touching the editor.
      window.addEventListener("beforeunload",withdraw,opts);
      window.addEventListener("pagehide",left,opts);
      try {
        if (!/\.(md|markdown)$/i.test(chosen.name)) throw Error("请选择 .md 或 .markdown 文件；整库 JSON 请用「文章草稿备份」。");
        if (!chosen.size) throw Error("文件为空。请写入正文并另存后重新选择。");
        if (chosen.size > maxBytes) throw Error("文件超过 16 MiB。请保留原件，用文本编辑器拆成较小的 Markdown 文件再导入。");
        status.textContent = "正在本机读取源码…"; cancel.hidden = false;
        let bytes;
        try { bytes = await chosen.arrayBuffer(); } catch { throw Error("无法读取此文件。请确认文件仍在本机，另存副本后重新选择。"); }
        if (!here(s)) return;
        // ignoreBOM=true treats a leading U+FEFF as content. Export is
        // body-only UTF-8; consuming this character here would change the bytes.
        try { s.body = new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(bytes); }
        catch { throw Error("文件不是有效的 UTF-8。请在原编辑器中按正确编码打开，再另存为 UTF-8 Markdown。"); }
        if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(s.body))
          throw Error("正文含二进制控制字符。请检查原文件和编码，另存为不含此类字符的 UTF-8 Markdown。");
        name.textContent = chosen.name; size.textContent = String(chosen.size); title.value = suggest(chosen.name);
        s.starts = [];
        for (let i = 0; i < s.body.length;) {
          s.starts.push(i); i += pageChars;
          if (i < s.body.length && ((s.body[i-1] === "\r" && s.body[i] === "\n") ||
            (s.body.charCodeAt(i) >= 0xdc00 && s.body.charCodeAt(i) <= 0xdfff))) i++;
        }
        showPart(s,0); // the read-only display normalizes CR; the commit uses the original s.body
        preview.hidden = false; status.textContent = "尚未写入。请核对文件、标题和正文。";
      } catch (e) {
        if (here(s)) { clear(); error.textContent = e.message + " 未修改草稿。"; }
      }
    };
    cancel.onclick = () => {
      if (!state || state.attempt?.committed) return;
      clear(); status.textContent = "已取消导入，未修改草稿。"; file.focus();
    };
    apply.onclick = async () => {
      const s = state;
      if (!s || !here(s) || s.body === undefined || apply.disabled) return;
      const value = title.value.trim();
      if (!value) { error.textContent = "请先填写新草稿标题。"; title.focus(); return; }
      const attempt = s.attempt = {controller:new AbortController(),committed:false};
      const current = () => here(s) && s.attempt === attempt;
      file.disabled = title.disabled = apply.disabled = true; error.textContent = "";
      status.textContent = "正在等待本机写锁，可以取消…";
      try {
        if (!navigator.locks?.request) throw Error("当前入口缺少 Web Locks，不能安全新增。请保留原文件，按 README 在支持写锁的浏览器通过固定的本机地址重新导入。");
        const saved = await save(null,{title:value,category:"",summary:"",body:s.body},current,attempt);
        if (!saved || !current()) return;
        clear(); refresh(); open.href = "#compose/" + saved.id; open.hidden = false;
        status.textContent = "已新增一篇本机草稿，不覆盖同名稿，未发布。"; open.focus({preventScroll:true});
      } catch (e) {
        if (current()) {
          s.attempt = null; file.disabled = title.disabled = apply.disabled = false;
          status.textContent = "尚未写入，此次预览仍保留。";
          error.textContent = e.message + " 请保留原文件，处理后重试。";
        }
      }
    };
    return clear;
  }
  globalThis.ZXArticleMarkdownImport = Object.freeze({markup,bind});
})();
