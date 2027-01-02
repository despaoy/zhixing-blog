// A render-local outline. Only an explicitly public article gets portable citations.
// Private readers and proofs never generate section keys or shareable URLs.
(() => {
  "use strict";
  const pageSize = 40;
  // A single lane for chapter links AND code. A newer gesture supersedes the
  // old confirmation, but cannot cancel a clipboard request already in flight.
  let copying=false, generation=0;
  async function writeText(text) {
    const ticket=++generation;
    if(copying)return "busy"; // never queue a later write without its own gesture
    copying=true;
    let result="failed";
    try {
      const write=navigator.clipboard?.writeText(text);
      if(write && typeof write.then==="function"){await write;result="copied";}
    }catch{ /* Permission, context or API failure: keep the manual route. */ }
    finally{copying=false;}
    return ticket===generation?result:"stale";
  }

  // No IDs, URLs or storage. Input values and generated chrome do not enter
  // the selectable article text. Only one manual field for the whole reader.
  function mountCodeCopy(body, payloads) {
    const blocks=body.querySelectorAll("pre > code");
    if(!blocks.length||blocks.length!==payloads.length)return; // fail closed on renderer drift
    const status=document.createElement("span");
    status.className="code-copy-status";status.setAttribute("role","status");
    status.setAttribute("aria-atomic","true");body.after(status);
    let active=null,field=null,manualButton=null,attempt=0;
    for(const [i,code] of blocks.entries()){
      const bar=document.createElement("div"),button=document.createElement("input");
      bar.className="code-tools";button.type="button";button.className="code-copy";
      button.value="复制代码";button.setAttribute("aria-label",`复制代码（第 ${i+1} 段）`);
      bar.append(button);code.parentElement.before(bar);
      button.onclick=async()=>{
        // Some pointer/touch browsers do not focus a pressed native button.
        // Establish the intended control now, never steal focus on a late denial.
        if(document.activeElement!==button)button.focus({preventScroll:true});
        if(manualButton===button){
          manualButton=null;field.hidden=false;field.focus();field.select();return;
        }
        manualButton=null;
        const ticket=++attempt,href=location.href;
        if(active)delete active.dataset.message;
        field?.remove();field=null;active=bar;status.textContent="";
        bar.dataset.message="正在复制…";
        const result=await writeText(payloads[i]);
        if(ticket!==attempt||!bar.isConnected||location.href!==href)return;
        if(result==="stale"){delete bar.dataset.message;return;}
        const copied=result==="copied";
        const message=copied?"已复制代码":result==="busy"?"上次复制尚未完成，可手动复制":"未能自动复制，可手动复制";
        bar.dataset.message=message;status.textContent=`第 ${i+1} 段代码：${message}`;
        if(copied)return;
        field=document.createElement("textarea");field.className="code-manual";
        field.readOnly=true;field.wrap="off";field.spellcheck=false;
        field.setAttribute("aria-label",`第 ${i+1} 段代码，手动复制`);
        field.value=payloads[i];
        // Ctrl+A may leave the button focused while selecting the whole page.
        // In that case both endpoints can lie OUTSIDE the article. Let the
        // reader explicitly open the manual field with one more activation.
        if(document.activeElement===button){
          const sel=window.getSelection();
          if(sel && !sel.isCollapsed && sel.rangeCount && sel.getRangeAt(0).intersectsNode(body)){
            manualButton=button;field.hidden=true;
            bar.dataset.message="未自动复制；再点复制代码可选中原码";
            status.textContent=`第 ${i+1} 段代码：${bar.dataset.message}`;
          }
        }
        bar.append(field);
        if(!field.hidden&&document.activeElement===button){field.focus();field.select();}
      };
    }
  }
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
  // A reading position is a live character (or a rendered block), never a
  // saved excerpt or CSS selector. Sample only the visible page: a single
  // paragraph or the plain-text fallback may span hundreds of screens.
  function readingMark(body,bar) {
    const mark={y:scrollY}, b=bar.getBoundingClientRect(), r=body.getBoundingClientRect();
    const end=Math.min(r.bottom,innerHeight),start=Math.max(b.bottom,r.top);
    if(b.bottom<=0 || start>=end)return mark; // no readable body in the window
    // Before the bar sticks, an already visible paragraph can sit near the
    // foot of the screen. Preserve its viewport line rather than scrollY=0.
    const flow=b.top>1;
    const x=r.left+Math.min(40,r.width/3);
    const atPoint=point=>{
      const top=point.getBoundingClientRect().top;
      return {...mark,point,flow,gap:flow?top:top-b.height};
    };
    let block;
    for(const step of [8,28,56,88]){
      const y=flow ? Math.min(end-1,start+(end-start)/2+step-8) : Math.max(b.bottom+step,r.top+2);
      if(y>=Math.min(r.bottom,innerHeight))break;
      const hit=document.elementFromPoint(x,y);
      if(!body.contains(hit))continue;
      // Keep a display equation or a copy control as one object. No KaTeX
      // annotations, generated labels or clipboard payloads enter the mark.
      const box=hit.closest(".math-block,.math-inline,.code-tools");
      if(box){block=box;break;}
      let node,offset;
      if(document.caretPositionFromPoint){
        const caret=document.caretPositionFromPoint(x,y);node=caret?.offsetNode;offset=caret?.offset;
      }else{
        const caret=document.caretRangeFromPoint?.(x,y);node=caret?.startContainer;offset=caret?.startOffset;
      }
      if(node?.nodeType===Node.TEXT_NODE && node.length && body.contains(node)){
        const range=document.createRange(),at=Math.min(offset,node.length-1);
        range.setStart(node,at);range.setEnd(node,at+1);
        const line=range.getBoundingClientRect();
        if(line.height && line.bottom>=b.bottom && Math.abs(line.top-y)<65){
          return atPoint(range);
        }
      }
      if(hit!==body)block??=hit;
    }
    return block?atPoint(block):mark;
  }
  function restoreReading(mark,bar) {
    if(mark.point){
      const top=mark.point.getBoundingClientRect().top;
      document.scrollingElement.scrollTop+=top-(mark.flow?mark.gap:bar.getBoundingClientRect().height+mark.gap);
    }else document.scrollingElement.scrollTop=mark.y;
  }
  function layoutKey(body){
    const sheet=body.parentElement.dataset;
    return [sheet.readSize,sheet.readLeading,body.clientWidth].join("/");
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
        const href=location.href,result=await writeText(url);
        if(ticket!==attempt||result==="stale"||!box.isConnected||location.href!==href)return;
        if(result==="copied")status.textContent="第 "+entry.index+" 节："+(web?"章节链接已复制":"站内片段已复制")+hint;
        else{
          status.textContent=(result==="busy"?"上次复制尚未完成；":"未能自动复制；")+manual;
          if(details.open&&document.activeElement===button){field.focus();field.select();}
        }
      };
    }
    let previous = null, fromBody = null, opening = null, start = 0, matches = headings;
    // Opening by pointer, Enter or Space runs the summary's native click
    // before the panel appears. Tabbing a long list can scroll its ancestors.
    const origin = () => ({y:scroller.scrollTop, focus:fromBody,
      mark:!proof && readingMark(body,bar), layout:!proof && layoutKey(body)});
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
      const {y,focus,mark,layout} = previous; previous = null;
      details.open = false; back.hidden = true;
      if(mark && layout!==layoutKey(body))restoreReading(mark,bar);
      else scroller.scrollTop = y;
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
  // The mounted reader owns this presentation, not the saved wallpaper, theme,
  // or visit history. Keep the exact sheet, scrollport and text metrics alive.
  function setAppearance(quiet) {
    const root=document.documentElement;
    if(root.hasAttribute("data-quiet-reader")===quiet)return;
    root.toggleAttribute("data-quiet-reader",quiet);
    document.dispatchEvent(new Event("zx-reader-appearance"));
  }
  function mountAppearance(body, excerptAction) {
    let bar=body.parentElement.querySelector(".chapter-nav");
    if(!bar){
      // Headingless notes and the full-source fallback still have a way out.
      bar=document.createElement("div");bar.className="reader-appearance";
      (body.previousElementSibling?.classList.contains("render-status")?body.previousElementSibling:body).before(bar);
    }
    const button=document.createElement("button");button.type="button";button.className="reader-toggle";
    button.textContent="专注阅读";button.title="暂时收起壁纸和装饰";
    button.onclick=()=>{
      const quiet=!document.documentElement.hasAttribute("data-quiet-reader");
      setAppearance(quiet);
      button.textContent=quiet?"恢复外观":"专注阅读";
      button.title=quiet?"退出专注阅读，恢复壁纸和装饰":"暂时收起壁纸和装饰";
    };
    const settings=document.createElement("button");
    settings.type="button";settings.className="reader-type-toggle";settings.textContent="排版";
    settings.setAttribute("aria-expanded","false");settings.setAttribute("aria-controls","readerTypePanel");
    const panel=document.createElement("div");panel.id="readerTypePanel";panel.className="reader-type-panel";panel.hidden=true;
    panel.innerHTML=`<label>字号<select><option value="small">小</option><option selected value="">标准</option><option value="large">大</option><option value="largest">特大</option></select></label>
      <label>行距<select><option value="tight">紧凑</option><option selected value="">标准</option><option value="loose">宽松</option></select></label>
      <button type="button">恢复默认</button>`;
    bar.append(button,settings,panel);
    const [size,leading]=panel.querySelectorAll("select"), sheet=body.parentElement;
    // Reuse the very same character across successive edits; repeatedly
    // sampling the new left edge of a wrapped line would gradually drift.
    let mark,lastY,width;
    function reflow(change){
      if(!mark || Math.abs(scrollY-lastY)>1 || width!==body.clientWidth)mark=readingMark(body,bar);
      change();restoreReading(mark,bar);lastY=scrollY;width=body.clientWidth;
    }
    function disclose(open){
      if(open===!panel.hidden)return;
      bar.querySelector("details")?.removeAttribute("open");
      reflow(()=>{panel.hidden=!open;settings.setAttribute("aria-expanded",String(open));});
    }
    settings.onclick=()=>disclose(panel.hidden);
    bar.querySelector("summary")?.addEventListener("click",()=>disclose(false),true);
    bar.addEventListener("keydown",e=>{
      if(e.key==="Escape" && !panel.hidden){
        e.preventDefault();disclose(false);settings.focus({preventScroll:true});
      }
    });
    function apply(){
      reflow(()=>{
        for(const [key,val] of [["readSize",size.value],["readLeading",leading.value]]){
          if(val)sheet.dataset[key]=val;else delete sheet.dataset[key];
        }
      });
    }
    // A sticky element can occlude an otherwise "in-viewport" tab stop.
    // Native Tab may focus a copy button without scrolling it out from under
    // this bar. Correct only a still-focused interactive target, after the
    // browser has had its own chance to position it.
    let focusEpoch=0;
    body.addEventListener("pointerdown",e=>{
      // Pressing an already focused citation does not fire another focusin.
      if(e.target.closest(".bib-cite"))++focusEpoch;
    });
    body.addEventListener("focusin",e=>{
      const item=e.target,epoch=++focusEpoch;
      // Citation return restores its measured pointer/keyboard reading origin
      // synchronously. Do not shift it a second time on the next frame.
      // A pressed citation is already under the pointer. Moving it before click
      // would replace the reading origin with one chosen by the sticky bar.
      if(globalThis.ZXBibliography?.isReturning(item) || item.matches(".bib-cite:active") || !item.matches("a,button,input,textarea,select,pre,.math-block,.note-table"))return;
      requestAnimationFrame(()=>{
        if(epoch!==focusEpoch || document.activeElement!==item)return;
        const b=bar.getBoundingClientRect(),r=item.getBoundingClientRect();
        if(b.top<=1 && b.bottom>0 && r.top<b.bottom+3 && r.bottom>=0 &&
           (r.height<innerHeight-b.height || r.bottom<=b.bottom+3)){
          document.scrollingElement.scrollTop+=r.top-b.bottom-6;
        }
      });
    });
    let dispose;
    if(excerptAction){
      const quote=document.createElement("button"),notice=document.createElement("p");
      quote.type="button";quote.className="reader-excerpt";quote.textContent="摘录";
      quote.setAttribute("aria-label","摘录到私人笔记");
      quote.title="选中正文后摘录到私人笔记（Alt+Shift+N）";
      quote.setAttribute("aria-keyshortcuts","Alt+Shift+N");
      notice.className="note-help excerpt-status";notice.setAttribute("role","status");notice.hidden=true;
      settings.before(quote);bar.after(notice);
      function selected(){
        const sel=window.getSelection();
        if(!sel || sel.isCollapsed || sel.rangeCount!==1)return;
        const range=sel.getRangeAt(0),owns=n=>body.contains(n)&&!(n.parentElement||n).closest?.(".code-tools,annotation,input,textarea,button");
        if(!owns(range.startContainer)||!owns(range.endContainer))return;
        // Native rendered selection (not Range.textContent or Markdown):
        // paragraph breaks, partial tokens and code indentation are retained;
        // hidden TeX annotations, control values and link URLs are not copied.
        const text=sel.toString();
        return text.trim()?text:undefined;
      }
      let pointer;
      quote.onpointerdown=e=>{pointer=e.button===0?selected():undefined;};
      quote.onpointercancel=()=>{pointer=undefined;};
      quote.onmousedown=e=>{if(e.button===0)e.preventDefault();}; // don't collapse the reader's selection
      function invoke(text){
        if(!body.isConnected)return;
        const hint=text?excerptAction(text):"请先在正文中选中要保留的文字，再点摘录；也可按 Alt+Shift+N。";
        if(hint){notice.classList.remove("excerpt-feedback");notice.textContent=hint;notice.hidden=false;}
      }
      quote.onclick=e=>{const text=selected()||(e.detail>0?pointer:undefined);pointer=undefined;invoke(text);};
      const shortcut=e=>{
        if(!e.defaultPrevented && !e.repeat && e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && e.code==="KeyN" &&
           !document.querySelector("dialog[open]") && !e.target.closest?.("input,textarea,select,[contenteditable=true]")){
          e.preventDefault();invoke(selected());
        }
      };
      // Route disposal also removes the document-level shortcut, so private
      // editors/previews cannot accidentally activate a detached public reader.
      document.addEventListener("keydown",shortcut);
      dispose=()=>document.removeEventListener("keydown",shortcut);
    }
    // A short trip to the private notebook is different from a fresh visit.
    // Encode the sampled character as a child-index path + offset only. Live
    // DOM ranges would refer to the old body after the router remounts it.
    function pathOf(node){
      const path=[];
      while(node && node!==body){const parent=node.parentNode;if(!parent)return;path.push(Array.prototype.indexOf.call(parent.childNodes,node));node=parent;}
      return node===body?path.reverse():undefined;
    }
    function capture(){
      const m=readingMark(body,bar),r=m.point instanceof Range?m.point:null;
      return {quiet:document.documentElement.hasAttribute("data-quiet-reader"),size:size.value,leading:leading.value,
        panel:!panel.hidden,y:m.y,gap:m.gap,flow:m.flow,path:m.point&&pathOf(r?r.startContainer:m.point),at:r?.startOffset};
    }
    function restore(s){
      setAppearance(s.quiet);button.textContent=s.quiet?"恢复外观":"专注阅读";
      button.title=s.quiet?"退出专注阅读，恢复壁纸和装饰":"暂时收起壁纸和装饰";
      size.value=s.size;leading.value=s.leading;panel.hidden=!s.panel;settings.setAttribute("aria-expanded",String(s.panel));
      if(size.value)sheet.dataset.readSize=size.value;if(leading.value)sheet.dataset.readLeading=leading.value;
      let point=s.path?.reduce((n,i)=>n?.childNodes[i],body);
      if(typeof s.at==="number"){
        if(point?.nodeType===Node.TEXT_NODE && s.at<point.length){
          const r=new Range();r.setStart(point,s.at);r.setEnd(point,s.at+1);point=r;
        }else point=null;
      }
      document.scrollingElement.scrollTop=s.y;
      restoreReading({...s,point},bar);
      bar.querySelector(".reader-excerpt")?.focus({preventScroll:true});
    }
    size.onchange=leading.onchange=apply;
    panel.querySelector("button").onclick=()=>{size.value=leading.value="";apply();};
    return {capture,restore,dispose};
  }
  globalThis.ZXChapters = Object.freeze({mount,mountCodeCopy,mountAppearance,resetAppearance:()=>setAppearance(false)});
})();
