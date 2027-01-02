// A print is a fresh, short-lived article, never a screenshot/clone of the app.
(() => {
  "use strict";
  const bindings = new WeakMap();
  const trigger = '<button type="button" class="smallbutton" data-article-print aria-describedby="articlePrintHelp">打印 / 另存 PDF</button><small class="article-print-help" id="articlePrintHelp">分享前，请在打印设置中关闭「页眉和页脚」，避免附带网址或本机路径。</small>';
  function current() {
    const button = document.querySelector("[data-article-print]");
    const binding = bindings.get(button);
    if (!binding || location.hash !== binding.hash || !button.isConnected) return null;
    // Ignore a closed proof, a different open dialog (versions, settings, etc.)
    // or a stale route waiting on storage. A private note is never bound.
    const dialogs = [...document.querySelectorAll("dialog[open]")];
    const proof = button.closest("dialog");
    if (proof ? dialogs.length !== 1 || dialogs[0] !== proof : dialogs.length) return null;
    return binding;
  }
  function bind(button, read) {
    const binding = {hash: location.hash, read};
    bindings.set(button, binding);
    button.onclick = () => { if (current() === binding) window.print(); };
  }
  function element(tag, text, cls) {
    const e = document.createElement(tag);
    if (text !== undefined) e.textContent = text;
    if (cls) e.className = cls;
    return e;
  }
  function prepare() {
    clear();
    const data = current()?.read();
    if (!data) return;
    const sheet = element("article"); sheet.id = "articlePrintSheet";
    const head = element("header");
    head.append(element("p", data.draft ? "本机文章草稿 · 未发布" : "公开文章", "print-label"), element("h1", data.title));
    const meta = [data.category, data.date].filter(Boolean).join(" · ");
    if (meta) head.append(element("p", meta, "print-meta"));
    if (data.summary) head.append(element("p", data.summary, "print-summary"));
    const body = element("div", undefined, "print-body");
    const feedback = {}, bibliography={paper:true};
    try { body.innerHTML = globalThis.ZXNote.render(data.body, feedback, undefined, undefined, bibliography);
      if(!globalThis.ZXBibliography && data.body.includes("{{"))head.append(element("p","文献核对未加载，保留原写法。","print-meta"));
      if(bibliography.limited)head.append(element("p", globalThis.ZXBibliography.limited, "print-meta")); }
    catch {
      body.classList.add("print-source"); body.textContent = data.body;
      head.append(element("p", "正文以完整 Markdown 原文排印（未截断）。"+(data.body.includes("{{")?"文献标记尚未核对。":""), "print-meta"));
    }
    // Extremely wide tables become labeled rows instead of shrinking all
    // columns to illegible slivers. Work on the paper copy only.
    for (const table of body.querySelectorAll("table")) {
      const headers = [...(table.tHead?.rows[0]?.cells || [])];
      if (headers.length <= 6) continue;
      const rows = table.tBodies[0]?.rows || [], names = headers.map(cell => cell.textContent);
      const group = element("div", undefined, "print-records");
      // Complex/very long headers are printed just once. Do not duplicate a
      // formula's hidden annotation, or multiply a large header by every row.
      const legend = !rows.length || headers.some((h,i) => h.childElementCount || names[i].length > 35) ||
        names.reduce((n,s) => n+s.length,0) * rows.length > 128 * 1024;
      function field(record, label, cell) {
        const line = element("div"); line.append(element("b", label + "："));
        while (cell.firstChild) line.append(cell.firstChild);
        record.append(line);
      }
      if (legend) {
        const key = element("div"); headers.forEach((h,i) => field(key, "第 " + (i+1) + " 列", h)); group.append(key);
      }
      for (const row of rows) {
        const record = element("div");
        Array.from(row.cells).forEach((c,i) => field(record, (!legend && names[i]) || "第 " + (i+1) + " 列", c));
        group.append(record);
      }
      table.replaceWith(group);
    }
    sheet.append(head, body); document.body.append(sheet);
    // Measure in the fixed A4 text column, not the phone/reader viewport.
    // Short MathML stays typeset. An indivisible oversized expression gets
    // its full, wrap-safe TeX, including in table cells and nested lists.
    const replacements = [];
    for (const math of body.querySelectorAll("math")) {
      const wrap = math.closest(".math-block, .math-inline");
      const area = wrap.parentElement.closest("p,li,th,td,blockquote,div,h1,h2,h3,h4,h5,h6");
      const css = getComputedStyle(area);
      const available = area.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
      const rect = math.getBoundingClientRect();
      if (rect.width + 2 > available || rect.height > 760)
        replacements.push([wrap, math.querySelector('annotation[encoding="application/x-tex"]')?.textContent]);
    }
    for (const [wrap, tex] of replacements) if (tex !== undefined) {
      wrap.classList.add("print-tex");
      wrap.textContent = (wrap.classList.contains("math-block") ? "公式源码：" : "TeX：") + tex;
    }
  }
  function clear() { document.getElementById("articlePrintSheet")?.remove(); }
  window.addEventListener("beforeprint", prepare);
  window.addEventListener("afterprint", clear);
  window.addEventListener("hashchange", clear);
  window.addEventListener("pagehide", clear);
  globalThis.ZXArticlePrint = Object.freeze({trigger, bind});
})();
