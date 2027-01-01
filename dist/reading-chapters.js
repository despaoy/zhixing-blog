// A reading aid, not a route. Keep references to this render's actual headings;
// title/position never enter a fragment, browser history, or either local store.
(() => {
  "use strict";
  const pageSize = 40;
  function label(node) {
    if (node.nodeType === Node.TEXT_NODE) return node.data;
    if (node.nodeName === "BR") return " ";
    if (node.classList?.contains("math-inline")) {
      const tex = node.querySelector('annotation[encoding="application/x-tex"]');
      return tex ? "$" + tex.textContent + "$" : node.textContent;
    }
    return Array.from(node.childNodes, label).join("");
  }
  function mount(body, sourceLength) {
    const proof = body.closest("dialog"), toolbar = proof?.querySelector(".proof-toolbar");
    const host = toolbar || body.parentElement;
    host.querySelector(".chapter-nav")?.remove(); // re-opening a revised or source-only proof
    if (body.classList.contains("source-only")) return;
    const headings = [];
    for (const h of body.querySelectorAll("h1,h2,h3,h4,h5,h6")) {
      const name = label(h).replace(/\s+/g," ").trim();
      if (name) headings.push({ h, name, level: Number(h.tagName.slice(1)) });
    }
    // A few brief sections already fit at a glance; don't add a toolbar to a micro-note.
    if (headings.length < 2 || (headings.length <= 3 && sourceLength <= 240)) return;
    const nav = document.createElement("nav");
    nav.className = "chapter-nav";
    nav.setAttribute("aria-label","文内章节导航");
    // Static chrome only; all author-controlled labels below are text, never HTML.
    nav.innerHTML = `<details><summary></summary><div class="chapter-panel">
      <label hidden>查找章节<input type="search" autocomplete="off"></label>
      <ol></ol><div class="chapter-pages" hidden><button type="button">上一组</button>
      <span role="status"></span><button type="button">下一组</button></div>
      </div></details><button class="chapter-back" type="button" hidden>返回跳转前</button>`;
    const details = nav.querySelector("details"), summary = nav.querySelector("summary"), list = nav.querySelector("ol");
    const search = nav.querySelector("input"), pages = nav.querySelector(".chapter-pages"), back = nav.querySelector(".chapter-back");
    const [prev,next] = pages.querySelectorAll("button"), status = pages.querySelector("span");
    const scroller = proof || document.scrollingElement, bar = toolbar || nav;
    summary.textContent = "章节目录 · " + headings.length;
    let previous = null, fromBody = null, opening = null, start = 0, matches = headings;
    // Opening by pointer, Enter or Space runs the summary's native click
    // before the panel appears. Tabbing a long list can scroll its ancestors.
    const origin = () => ({y:scroller.scrollTop, focus:fromBody});
    summary.addEventListener("click", () => { opening = details.open ? null : origin(); });
    details.addEventListener("toggle", () => {
      if (!details.open) opening = null;
      else opening ??= origin();
    });
    nav.addEventListener("focusin", e => {
      if (!nav.contains(e.relatedTarget)) fromBody = body.contains(e.relatedTarget) ? e.relatedTarget : null;
    });
    nav.addEventListener("focusout", e => {
      if (!nav.contains(e.relatedTarget)) details.open = false;
    });
    nav.addEventListener("keydown", e => {
      if (details.open && e.key === "Escape") {
        e.preventDefault(); e.stopPropagation(); details.open = false; summary.focus({preventScroll:true});
      }
    });
    function jump(h) {
      previous = opening || origin(); opening = null;
      back.hidden = false; details.open = false;
      h.tabIndex = -1;
      h.focus({preventScroll:true});
      // The dialog is its OWN scrollport. Its sticky toolbar may wrap at
      // narrow widths or larger text sizes; measure the actual closed bar.
      const top = proof ? toolbar.getBoundingClientRect().bottom : nav.getBoundingClientRect().height;
      scroller.scrollTop += h.getBoundingClientRect().top - top - 8;
    }
    back.onclick = () => {
      if (!previous) return;
      const {y,focus} = previous; previous = null;
      details.open = false; back.hidden = true;
      scroller.scrollTop = y;
      const r = focus?.getBoundingClientRect();
      const inView = r && r.bottom > bar.getBoundingClientRect().bottom &&
        r.top < (proof ? proof.getBoundingClientRect().bottom : innerHeight);
      (inView ? focus : summary).focus({preventScroll:true});
    };
    // Even a within-budget input can have thousands of tiny headings. Keep
    // the popup bounded; all headings stay reachable by search or paging.
    headings.forEach((entry,i) => { entry.index = i+1; });
    function draw(focusFirst = false) {
      const rows = document.createDocumentFragment();
      for (const {h,name,level,index} of matches.slice(start,start+pageSize)) {
        const row = document.createElement("li"), btn = document.createElement("button");
        const mark = document.createElement("small");
        btn.type = "button"; btn.setAttribute("aria-label",`第 ${index} 节，${level} 级标题，${name}`);
        btn.style.setProperty("--level",level-1);
        mark.textContent = index + " · H" + level;
        btn.append(mark,document.createTextNode(name)); btn.onclick = () => jump(h);
        row.append(btn); rows.append(row);
      }
      list.replaceChildren(rows);
      // Move off the paging button BEFORE disabling it at either end. A
      // disabled focused button blurs to the document, closing the disclosure.
      if (focusFirst) list.firstElementChild?.firstElementChild?.focus();
      prev.disabled = start === 0; next.disabled = start+pageSize >= matches.length;
      status.textContent = matches.length ? `${start+1}–${Math.min(start+pageSize,matches.length)} / ${matches.length}` : "无匹配章节";
    }
    if (headings.length > pageSize) {
      search.parentElement.hidden = pages.hidden = false;
      search.oninput = () => {
        const q = search.value.trim().toLowerCase();
        matches = q ? headings.filter(e=>e.name.toLowerCase().includes(q)) : headings;
        start = 0; draw();
      };
      const flip = delta => {
        start += delta; draw(true);
      };
      prev.onclick = () => flip(-pageSize); next.onclick = () => flip(pageSize);
    }
    draw();
    if (toolbar) toolbar.append(nav);
    else (body.previousElementSibling?.classList.contains("render-status") ? body.previousElementSibling : body).before(nav);
  }
  globalThis.ZXChapters = Object.freeze({mount});
})();
