// An opt-in Markdown extension for local, article-scoped scholarly references.
// No lookup service, URL, document-global ID, storage, or second Markdown parse.
(() => {
  "use strict";
  const MAX_MARKS = 1024;
  const limited = "文献标记超过 1024 处，本次未核对；全部标记保留原写法。";
  // Sticky, bounded scan at the inline parser's exact current character.
  const marker = /\{\{(cite|ref):([A-Za-z0-9\p{Script=Han}][A-Za-z0-9_.\p{Script=Han}-]{0,63})\}\}/uy;
  const returning=new WeakSet();
  // The renderer does not auto-link bare addresses. Only inspect the current
  // pending Markdown text: a URL in a preceding code/math/link token must
  // never swallow a citation just outside it. For many markers in one URL,
  // examine each new stretch once with a bounded scheme-prefix overlap.
  function inBareAddress(s) {
    if(!s.pending)return false;
    const from=s.pos-s.pending.length, w=s.bibWord;
    const continuing=w && from===w.from && s.pos>=w.at;
    let url=continuing && w.url;
    const tail=s.pending.slice(continuing?Math.max(0,w.at-from-36):0);
    for(const m of tail.matchAll(/(?:[a-z][a-z0-9+.-]{0,30}:\/\/|mailto:|file:)|[\s<>()[\]"'，。；！？、“”‘’（）《》]/gi))
      url=m[0].length>1;
    s.bibWord={from,at:s.pos,url};return url;
  }
  function install(md) {
    md.inline.ruler.before("escape", "article_bib", (s, silent) => {
      if (!s.env.bibliography || s.linkLevel || s.pos < (s.bibThrough || 0) || !s.src.startsWith("{{",s.pos)) return false;
      marker.lastIndex=s.pos;
      const m=marker.exec(s.src);
      if (!m || marker.lastIndex>s.posMax || inBareAddress(s)) return false;
      if (!silent) {
        const token=s.push("article_bib","",0);
        token.content=m[0]; token.meta={kind:m[1],key:m[2]};
      }
      s.pos+=m[0].length; return true;
    });
    // Link destinations are normally consumed whole. The site's deliberately
    // stricter URL policy may instead display a well-formed link as literal
    // Markdown. Keep that literal label/destination/title noninteractive too.
    // A silent probe can recognize the extent but NEVER produces renderer tokens.
    const lexical=Object.create(md); lexical.validateLink=()=>true;
    for (const [name,opener] of [["link","["],["image","!"],["autolink","<"]]) {
      const orig=md.inline.ruler.__rules__.find(r=>r.name===name).fn;
      md.inline.ruler.at(name,(s,silent)=>{
        if (!s.env.bibliography || silent || s.src[s.pos] !== opener) return orig(s,silent);
        const start=s.pos;
        if (orig(s,false)) return true;
        const real=s.md, end=s.posMax;
        // An unsafe/relative [label]: destination is not stripped by the
        // site's renderer. Protect its real Markdown label, destination and
        // optional quoted title, without accepting or rendering a link.
        if(name==="link" && (start===0 || s.src[start-1]==="\n")) {
          const close=md.helpers.parseLinkLabel(s,start);
          if(close>=0 && s.src[close+1]===":"){
            let a=close+2;while(a<end && /\s/.test(s.src[a]))a++;
            const d=md.helpers.parseLinkDestination(s.src,a,end);
            if(d.ok){
              let after=d.pos;while(after<end && /\s/.test(s.src[after]))after++;
              const title=after>d.pos && md.helpers.parseLinkTitle(s.src,after,end);
              s.bibThrough=Math.max(s.bibThrough||0,title?.ok?title.pos:d.pos);
            }
          }
        }
        try {
          s.md=lexical; s.pos=start;
          if (orig(s,true)) s.bibThrough=Math.max(s.bibThrough||0,s.pos);
        } finally { s.md=real; s.pos=start; s.posMax=end; }
        return false;
      });
    }
    // Only tokens actually rendered as prose count (not image alt children).
    // The same pass serves interactive and paper editions. Map keys are exact,
    // case-sensitive author labels, never a fuzzy or cross-document match.
    md.core.ruler.after("inline","article_bib_index",s=>{
      const b=s.env.bibliography;
      if (!b) return;
      b.ids=new Map(); b.count=0;
      for(const block of s.tokens) if(block.type==="inline") for(const t of block.children) {
        if(t.type!=="article_bib") continue;
        if(++b.count>MAX_MARKS){b.limited=true;b.ids.clear();return;}
        const {key,kind}=t.meta;
        const row=b.ids.get(key) || {cite:0,ref:0};
        row[kind]++; b.ids.set(key,row);
      }
    });
    md.renderer.rules.article_bib=(ts,i,_opts,env)=>{
      const t=ts[i],b=env.bibliography;
      if(b.limited) return md.utils.escapeHtml(t.content);
      const {kind,key}=t.meta, n=b.ids.get(key).ref;
      const id=md.utils.escapeHtml(key), text="["+id+"]";
      const warning=!n?"缺少条目":n>1?"条目重复":"";
      if(warning) return '<span class="bib-unresolved">'+text+'（'+warning+'）</span>';
      if(b.paper) return '<strong>'+text+'</strong>';
      return kind==="cite" ? '<button type="button" class="bib-cite" data-bib="'+id+'" aria-label="核对文献 '+id+'">'+text+'</button>' :
        '<strong class="bib-ref" data-bib="'+id+'" tabindex="-1">'+text+'</strong>';
    };
  }

  function mount(body, b) {
    if(!b?.count) return;
    const proof=body.closest("dialog");
    if(proof || b.limited) {
      const report=document.createElement("div");report.className="bib-report note-help";
      if(b.limited) report.textContent=limited;
      else {
        const missing=[],repeated=[];let uses=0,entries=0;
        for(const [key,r] of b.ids) {
          uses+=r.cite;entries+=r.ref;
          if(!r.ref)missing.push(key);else if(r.ref>1)repeated.push(key+" × "+r.ref);
        }
        report.textContent='本稿文献核对：引用 '+uses+' 处，条目 '+entries+' 处。';
        if(!missing.length&&!repeated.length)report.append("没有缺失或重复标识。");
        else {
          const details=document.createElement("details"),summary=document.createElement("summary");
          summary.textContent="缺少条目 "+missing.length+" 个标识；重复条目 "+repeated.length+" 个标识";
          details.append(summary);
          for(const [title,keys] of [["缺少条目",missing],["重复条目",repeated]])if(keys.length){
            const p=document.createElement("p");p.textContent=title+"："+keys.join("、");details.append(p);
          }
          report.append(details);
        }
      }
      body.before(report);
    }
    if(b.limited)return;
    const refs=new Map(Array.from(body.querySelectorAll(".bib-ref"),e=>[e.dataset.bib,e]));
    let back=null;
    for(const cite of body.querySelectorAll(".bib-cite")) {
      const ref=refs.get(cite.dataset.bib);
      if(!ref)continue;
      cite.onclick=()=>{
        back?.remove(); // only the latest actual occurrence is the return point
        const scroller=proof||document.scrollingElement;
        const portTop=()=>proof?proof.getBoundingClientRect().top+proof.clientTop:0;
        const before=cite.getBoundingClientRect().top-portTop(), y=scroller.scrollTop;
        const width=body.clientWidth, heightAtStart=proof?proof.clientHeight:innerHeight;
        const table=ref.closest(".note-table"),x=table?.scrollLeft;
        back=document.createElement("input");back.type="button";back.className="bib-back";
        back.value="返回刚才的引用";back.setAttribute("aria-label","返回刚才引用 "+cite.dataset.bib+" 的位置");
        ref.after(back);
        const bar=proof?.querySelector(".proof-toolbar")||body.parentElement.querySelector(".chapter-nav,.reader-appearance");
        // Show the label AND its author-supplied entry below the actual sticky
        // toolbar. Never scroll the background document behind the proof.
        if(table) {
          const r=ref.getBoundingClientRect(),v=table.getBoundingClientRect();
          if(r.left<v.left+2)table.scrollLeft+=r.left-v.left-4;
          else if(r.right>v.right-2)table.scrollLeft+=r.right-v.right+4;
        }
        ref.focus({preventScroll:true});
        scroller.scrollTop+=ref.getBoundingClientRect().top-portTop()-(bar?.getBoundingClientRect().height||0)-8;
        back.onclick=()=>{
          back.remove();back=null;
          if(table)table.scrollLeft=x;
          returning.add(cite);
          try {cite.focus({preventScroll:true});} finally {returning.delete(cite);}
          scroller.scrollTop=y;
          // If fonts/viewport wrapped while checking the reference, restore
          // the same occurrence and its old visual offset, not an old pixel row.
          const height=proof?proof.clientHeight:innerHeight,barHeight=bar?.getBoundingClientRect().height||0;
          const desired=(body.clientWidth===width && height===heightAtStart)?before:
            Math.min(Math.max(before,barHeight+5),Math.max(barHeight+5,height-cite.offsetHeight-4));
          scroller.scrollTop+=cite.getBoundingClientRect().top-portTop()-desired;
        };
      };
    }
  }
  globalThis.ZXBibliography=Object.freeze({install,mount,limited,isReturning:node=>returning.has(node)});
})();
