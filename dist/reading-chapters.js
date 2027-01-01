// A render-local outline. Only an explicitly public article gets portable citations.
// Private readers and proofs never generate section keys or shareable URLs.
(() => {
  "use strict";
  const pageSize = 40;
  let copying=false; // One native write at a time, even across an in-tab route change.
  function label(node) {
    if (node.nodeType === Node.TEXT_NODE) return node.data;
    if (node.nodeName === "BR") return " ";
    if (node.classList?.contains("math-inline")) {
      const tex = node.querySelector('annotation[encoding="application/x-tex"]');
      return tex ? "$" + tex.textContent + "$" : node.textContent;
    }
    return Array.from(node.childNodes, label).join("");
  }
  // Non-secret content fingerprints for the public catalogue, not access tokens.
  // An ordinal alone could silently cite a different chapter after a revision.
  function fingerprint(s) {
    let a=2166136261,b=5381;
    for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=Math.imul(a^c,16777619);b=Math.imul(b,33)^c;}
    const hex=n=>(n>>>0).toString(16).padStart(8,"0");
    return hex(a)+hex(b);
  }
  function identify(headings, source) {
    const groups=new Map(),lines=source.split(/\r\n?|\n/);
    for(const [i,entry] of headings.entries()){
      // Actual Markdown token boundaries, not displayed text: TeX, code and
      // link destinations remain stable across renderer/MathML capabilities.
      const part=lines.slice(entry.start,headings[i+1]?.start??lines.length).join("\n").trimEnd();
      const key="s1-"+fingerprint(part);
      const group=groups.get(key)||[];group.push(entry);groups.set(key,group);
    }
    let edition;
    const byKey=new Map();
    for(const [base,group] of groups)group.forEach((entry,i)=>{
      // Indistinguishable peers (including a same-render hash collision):
      // their ordinal is safe only in this exact public article revision.
      entry.key=group.length===1?base:base+"-"+(edition??=fingerprint(source))+"-"+(i+1);
      byKey.set(entry.key,entry.h);
    });
    return byKey;
  }
  function mount(body, sourceLength, article, headingStarts) {
    const proof = body.closest("dialog"), toolbar = proof?.querySelector(".proof-toolbar");
    const host = toolbar || body.parentElement;
    host.querySelector(".chapter-nav")?.remove(); // re-opening a revised or source-only proof
    if (body.classList.contains("source-only")) return;
    const headings = [];
    const nodes=body.querySelectorAll("h1,h2,h3,h4,h5,h6");
    const citable=article&&nodes.length===headingStarts?.length;
    for (const [i,h] of nodes.entries()) {
      const name = label(h).replace(/\s+/g," ").trim();
      if (name) headings.push({ h, name, level: Number(h.tagName.slice(1)), start:headingStarts?.[i] });
    }
    // A few brief sections already fit at a glance; don't add a toolbar to a micro-note.
    const compact=headings.length < 2 || (headings.length <= 3 && sourceLength <= 240);
    if (!headings.length || (compact && !citable)) return;
    const byKey=citable&&identify(headings,article.body);
    const nav = document.createElement("nav");
    nav.className = "chapter-nav";
    nav.setAttribute("aria-label",compact?"引用本文章节":"文内章节导航");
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
    summary.textContent = (compact?"引用章节":citable?"章节目录与引用":"章节目录")+" · " + headings.length;
    // A single bounded, keyboard-accessible fallback lives in the panel, not
    // in the article body. File previews can share only a fragment, never a
    // local filesystem path. URLs drop credentials, query and previous hash.
    let copyLink;
    if(citable){
      const panel=nav.querySelector(".chapter-panel"), box=document.createElement("div");
      box.className="chapter-share";box.hidden=true;
      box.innerHTML='<span role="status" aria-live="polite"></span><label>手动复制<input readonly type="text" spellcheck="false" autocomplete="off"></label>';
      panel.prepend(box);
      const status=box.querySelector("span"),field=box.querySelector("input");
      let attempt=0;
      field.onclick=()=>field.select();
      copyLink=async(entry,button)=>{
        const ticket=++attempt,web=/^https?:$/.test(location.protocol);
        const fragment="#post/"+encodeURIComponent(article.id)+"/"+entry.key;
        const url=(web?location.origin+location.pathname:"")+fragment;
        const hint=web?"":"（本地预览：请接在公开站点地址后）";
        const manual="第 "+entry.index+" 节，可手动复制"+hint;
        box.hidden=false;field.value=url;status.textContent=manual;
        box.scrollIntoView({block:"nearest"});
        if(copying){status.textContent="上次复制尚未完成；"+manual;field.focus();field.select();return;}
        copying=true;
        try{
          const write=navigator.clipboard?.writeText(url);
          if(!write||typeof write.then!=="function")throw Error();
          await write;
          if(ticket===attempt)status.textContent="第 "+entry.index+" 节："+(web?"章节链接已复制":"站内片段已复制")+hint;
        }catch{
          if(ticket!==attempt)return;
          status.textContent="未能自动复制；"+manual;
          if(box.isConnected&&details.open&&document.activeElement===button){field.focus();field.select();}
        }finally{copying=false;}
      };
    }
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
      land(h);
    }
    function land(h) {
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
      for (const entry of matches.slice(start,start+pageSize)) {
        const {h,name,level,index}=entry;
        const row=document.createElement("li");
        if(!compact){
          const btn=document.createElement("button"),mark=document.createElement("small");
          btn.type="button"; btn.setAttribute("aria-label",`第 ${index} 节，${level} 级标题，${name}`);
          btn.style.setProperty("--level",level-1);
          mark.textContent=index+" · H"+level;
          btn.append(mark,document.createTextNode(name));btn.onclick=()=>jump(h);
          row.append(btn);
        }else {const title=document.createElement("span");title.textContent=index+" · "+name;row.append(title);}
        if(copyLink){
          row.className="chapter-citable";
          const copy=document.createElement("button");copy.type="button";copy.className="chapter-copy";copy.textContent="复制链接";
          copy.setAttribute("aria-label",`复制第 ${index} 节「${name}」的链接`);copy.onclick=()=>copyLink(entry,copy);
          row.append(copy);
        }
        rows.append(row);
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
    if(byKey)return key=>{
      const h=byKey.get(key);return h ? ()=>land(h) : null;
    };
  }
  globalThis.ZXChapters = Object.freeze({mount});
})();
