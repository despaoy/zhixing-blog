// Local compose-only preflight. No rendering author HTML, I/O, persistence or URL navigation.
(() => {
  "use strict";
  const markup = `<section aria-labelledby="articleRefTitle" class="article-ref-check">
    <h3 id="articleRefTitle">公开前 · 检查正文引用</h3>
    <p class="note-help">检查当前正文中的 Markdown 链接、图片和引用定义，跳过代码与公式，不检查纯文本网址、HTML 标签的 src/href 属性或附件。仅看写法，不访问网址或本机文件，也不会修改、保存或发布草稿。</p>
    <button type="button" class="smallbutton" id="articleCheckRefs">检查正文引用</button>
    <p id="articleRefStatus" role="status"></p><ol id="articleRefList"></ol></section>`;
  const kinds = {local:"本地依赖", review:"需人工确认", web:"普通 HTTPS"};
  const LIMIT = 128 * 1024, MAX_ROWS = 400;
  class CheckLimit extends Error {}
  const stop = msg => { throw new CheckLimit(msg); };

  function classify(dest, raw) {
    // Markdown unescapes punctuation, including an initial UNC backslash pair.
    if (/^(?:file:|blob:|filesystem:|[a-z]:[\\/]|\\\\|~[\\/])/i.test(dest) || /^(?:[a-z]:[\\/]|\\\\)/i.test(raw))
      return ["local","地址依赖本机文件、共享目录或浏览器会话；请改为读者能访问的资源。"];
    if (dest.startsWith("#")) return ["review","页内锚点，不是本机文件；请核对发布页面的章节标识。"];
    if (!dest) return ["review","没有目标地址，请补上或删除这条引用。"];
    const web = /^https?:\/\//i.test(dest), protocolRelative = dest.startsWith("//");
    if (web || protocolRelative) {
      // URL is a pure parser; no DNS, HTTP, document anchor or media element.
      let u; try { u = new URL(protocolRelative ? "https:" + dest : dest); }
      catch { return ["review","网址格式不完整，请核对原文。"]; }
      const h = u.hostname.toLowerCase().replace(/\.$/,"");
      // URL already canonicalizes numeric IPv4 spellings. Check complete addresses
      // and IPv4-mapped IPv6, not an arbitrary DNS name beginning with "127.".
      const mapped=/^\[::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})\]$/.exec(h);
      const octets=mapped ? mapped.slice(1).map(x=>parseInt(x,16)).flatMap(x=>[x>>>8,x&255]) :
        /^\d+\.\d+\.\d+\.\d+$/.test(h)?h.split(".").map(Number):[];
      const [a,b]=octets;
      if (h === "localhost" || h.endsWith(".localhost") || a===127 || octets.join(".")==="0.0.0.0" || h==="[::1]" || h==="[::]")
        return ["local","指向读者自己的设备，不会指向作者机器。"];
      if (a===10 || a===192&&b===168 || a===169&&b===254 || a===100&&b>=64&&b<=127 || a===172&&b>=16&&b<=31 ||
          /^\[(?:f[cd]|fe[89ab])/.test(h) ||
          (h.endsWith(".local") || h.endsWith(".home.arpa") || h==="home.arpa" || h.endsWith(".internal")) || (!h.includes(".") && !h.startsWith("[")))
        return ["review","内网或局域网地址；请确认站外读者的网络与权限。"];
      if (octets.length || h.startsWith("["))return ["review","IP 地址；请确认发布后读者的网络和访问权限。"];
      if (protocolRelative || u.protocol !== "https:" || u.username || u.password || /%(?![\da-f]{2})/i.test(dest))
        return ["review","请核对协议、地址及读者权限；没有访问此目标。"];
      return ["web","HTTPS 地址写法正常；未验证是否存在、需要登录或允许公开访问。"];
    }
    if (/^[a-z][a-z\d+.-]*:/i.test(dest)) return ["review","非普通网页协议；请核对用途，勿公开私有目标。"];
    return ["review",dest[0] === "/" ? "根路径既可能是站点资源，也可能是本机路径；请核对部署位置。" :
      "相对路径或站内地址；请确认文件随文章部署、路径及大小写正确。"];
  }

  // Bind a pinned markdown-it rule at its actual token boundary. Parser instances and
  // helpers are private to one invocation; changing inspection cannot relax preview.
  function wrap(ruler,name,decorate) {
    const rule=ruler.__rules__.find(r=>r.name===name);
    ruler.at(name,decorate(rule.fn),{alt:rule.alt});
  }
  function inspect(src) {
    if (src.length > LIMIT) stop("正文超过 131072 个 UTF-16 单元，本次未检查。可分段另行核对；仍可导出原文。");
    if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\p{Surrogate}]/u.test(src))
      stop("正文含控制字符或不完整的 Unicode 字符，本次未检查。可保留 JSON 原稿后核对编码。");
    let syntaxMarks=0;
    for(let i=0;i<src.length;i++)
      if("[]|<>$".includes(src[i]) && ++syntaxMarks>8192)stop("语法标记超过检查预算，本次未完成。可分段另行核对。");
    const md=globalThis.ZXNote.syntaxParser(), env={feedback:{},scanLeft:96*1024,tableCellBudget:4096};
    md.validateLink=()=>true; // inspect rejected schemes as data; never render tokens
    md.normalizeLink=md.normalizeLinkText=s=>s;
    const rows=[], defs=new Map(), blocks=[], lines=src.split("\n"), starts=[];
    let offset=0; for(const line of lines){starts.push(offset);offset+=line.length+1;}
    function add(start,end,type,dest,extra={}) {
      if (!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<start||end>src.length)
        stop("无法可靠定位此处源码，本次未完成。请人工核对嵌套 Markdown。");
      if(rows.length>=MAX_ROWS)stop("引用超过 400 处，本次未完成。可分段另行核对。");
      const raw=src.slice(start,end), [kind,reason]=classify(dest,raw);
      const row={start,end,type,dest,kind,reason,...extra};rows.push(row);return row;
    }
    let capture=null, project=null, unresolvedEnd=0;
    const pd=md.helpers.parseLinkDestination;
    md.helpers.parseLinkDestination=(s,p,max)=>{
      const d=pd(s,p,max);
      if (capture && d.ok) {
        const angle=s[p]==="<";capture.dest={source:s,start:p+(angle?1:0),end:d.pos-(angle?1:0),value:d.str};
      }
      return d;
    };
    wrap(md.block.ruler,"reference",original=>(s,start,end,silent)=>{
      const prev=capture, frame=capture=silent?null:{};let ok;
      try {ok=original(s,start,end,silent);} finally {capture=prev;}
      if(ok && !silent){
        const token=s.tokens.at(-1), label=token.meta.label, d=frame.dest, first=!defs.has(label);
        // This pinned reference rule passes state.src, not a concatenated title/
        // continuation buffer. Fail closed if a vendor upgrade changes that.
        if(!d || d.source!==src || d.start<starts[token.map[0]] || d.end>(starts[token.map[1]]??src.length))
          stop("引用定义的位置无法可靠确认，本次未完成。");
        const row=add(d.start,d.end,first?"引用定义":"重复定义（不生效）",d.value);
        if(first)defs.set(label,row);
      } return ok;
    });
    for(const name of ["link","image","autolink"])wrap(md.inline.ruler,name,original=>(s,silent)=>{
      const prev=capture, frame=capture=!silent && project && !s.env.probeCode ? {} : null;
      const start=s.pos,before=s.tokens.length;let ok;
      try {ok=original(s,silent);} finally {capture=prev;}
      if (!frame) return ok;
      if(!ok) {
        // Only explicit [text][missing] / ![text][] syntax. A bare [word]
        // without a known definition is ordinary prose, not necessarily a link.
        const shift=name==="image"?1:0;
        if(start<unresolvedEnd || name==="autolink" || (shift && s.src[start]!=="!") || s.src[start+shift]!=="[")return ok;
        const labelEnd=md.helpers.parseLinkLabel(s,start+shift,name==="link");
        if(labelEnd<0 || s.src[labelEnd+1]!=="[")return ok;
        const tail=s.src.slice(labelEnd+2,Math.min(s.posMax,labelEnd+1003));
        const explicit=/^((?:\\[^\n]|[^\[\]\\\n]){0,999})\]/.exec(tail);
        if(explicit) {
          const normalized=md.utils.normalizeReference(explicit[1]||s.src.slice(start+shift+1,labelEnd));
          if(!defs.has(normalized)) {
            unresolvedEnd=labelEnd+2+explicit[0].length;
            add(project(start),project(unresolvedEnd),"引用式写法","",
              {kind:"review",reason:"找不到对应的引用定义，请补齐标签或核对拼写。"});
          }
        }
        return ok;
      }
      const type=name==="image"?"图片":"链接";
      let token=s.tokens[before];if(token?.type==="text")token=s.tokens[before+1];
      const def=defs.get(token?.meta?.label);
      if(def) {
        add(project(start),project(s.pos),"引用式"+type,def.dest,{kind:def.kind,reason:def.reason,def});return ok;
      }
      if(name==="autolink"){
        add(project(start+1),project(s.pos-1),type,token.attrGet("href"));return ok;
      }
      const d=frame.dest;
      if(d && d.end>d.start) add(project(d.start),project(d.end),type,d.value);
      else add(project(start),project(s.pos),type,"");
      return ok;
    });
    // Block parser supplies source lines and accepted definitions. Code, fences,
    // display math and literal tokens never go through the inline audit loop.
    md.block.parse(src,md,env,blocks);
    let tableRow=null, cursor=0, tableProjection=null;
    for (const token of blocks) {
      if(token.type==="tr_open"){tableRow=token.map[0];cursor=0;tableProjection=null;continue;}
      if(token.type==="tr_close"){tableRow=null;continue;}
      if(token.type!=="inline" || !token.content)continue;
      const table=tableRow!==null, line=table?tableRow:token.map[0];
      const parts=token.content.split("\n"), segments=[];
      let rel=0;
      for(let i=0;i<parts.length;i++){
        const part=parts[i], lineNo=line+i, raw=lines[lineNo]??"";
        let text=raw, index=null;
        // Markdown table tokenization removes only the backslash before a pipe.
        if(table && tableProjection){({text,index}=tableProjection);}
        else if(table && raw.includes("\\|")){
          text="";index=[];for(let k=0;k<raw.length;k++){
            index.push(k);if(raw[k]==="\\"&&raw[k+1]==="|")k++;text+=raw[k];
          }index.push(raw.length);
        }
        if(table&&!tableProjection)tableProjection={text,index};
        const from=table?cursor:0, pos=text.indexOf(part,from);
        // In nested lists a tab may be expanded by block indentation. Only
        // the exactly matched non-whitespace suffix may be used as a destination.
        let skip=0, match=pos;
        if(pos<0){skip=part.length-part.trimStart().length;match=text.indexOf(part.slice(skip),from);}
        if(table)cursor=match<0?text.length:match+part.length-skip;
        segments.push({rel,limit:rel+part.length,match,skip,index,base:starts[lineNo]});rel+=part.length+1;
      }
      project=p=>{
        let lo=0,hi=segments.length;while(lo+1<hi){const mid=(lo+hi)>>1;if(segments[mid].rel<=p)lo=mid;else hi=mid;}
        const a=segments[lo],v=a.match+p-a.rel-a.skip;
        if(a.match<0||p<a.rel+a.skip||p>a.limit||a.base===undefined)
          stop("部分嵌套语法无法可靠定位。本次未完成，请人工核对原文。");
        return a.base+(a.index?a.index[v]:v);
      };
      unresolvedEnd=0;
      md.inline.parse(token.content,md,env,[]);
      project=null;
    }
    rows.sort((a,b)=>a.start-b.start||a.end-b.end);
    let l=0;for(const r of rows){while(l+1<starts.length&&starts[l+1]<=r.start)l++;r.line=l+1;}
    return rows;
  }

  // Native setSelectionRange controls the real selection, but a focused textarea
  // does not reliably scroll to it. Measure wrap in an ephemeral, noninteractive
  // text-only mirror; never shorten/reassign the real field (even temporarily).
  function reveal(field,src,row) {
    field.focus({preventScroll:true});field.setSelectionRange(row.start,row.end);
    field.scrollIntoView({block:"center",behavior:"instant"});
    const mirror=document.createElement("div"), point=document.createElement("span"), cs=getComputedStyle(field);
    for(const key of ["font","lineHeight","letterSpacing","wordSpacing","tabSize","padding","wordBreak","direction","textIndent","textAlign"])
      mirror.style[key]=cs[key];
    Object.assign(mirror.style,{position:"fixed",left:"0",top:"0",visibility:"hidden",pointerEvents:"none",
      width:field.clientWidth+"px",boxSizing:"border-box",whiteSpace:"pre-wrap",overflowWrap:"break-word"});
    const cp=src.codePointAt(row.start), ch=cp===undefined?"":String.fromCodePoint(cp);
    point.textContent=ch||"\u200b";
    const after=row.start+ch.length, next=src.indexOf("\n",after);
    mirror.append(src.slice(0,row.start),point,src.slice(after,next<0?src.length:next));field.after(mirror);
    const y=point.getBoundingClientRect().top-mirror.getBoundingClientRect().top;mirror.remove();
    field.scrollTop=Math.max(0,y-field.clientHeight/2);
  }
  function bind(field,live) {
    const button=document.getElementById("articleCheckRefs"),status=document.getElementById("articleRefStatus"),list=document.getElementById("articleRefList");
    let checked=null;
    function clear(msg){checked=null;list.replaceChildren();status.textContent=msg;}
    field.addEventListener("input",()=>{if(checked)clear("正文已修改，旧结果已清除。请重新检查。");});
    button.onclick=()=>{
      if(!live())return;
      clear(""); const src=field.value;
      try {
        const rows=inspect(src), ticket=checked={src}, counts={local:0,review:0,web:0}, frag=document.createDocumentFragment();
        const makeButton=(label,attr,row)=>{
          const b=document.createElement("button");b.type="button";b.className="smallbutton";b.textContent=label;b.setAttribute(attr,"");
          b.onclick=()=>{
            if(!live()||!b.isConnected||checked!==ticket)return;
            if(field.value!==src){clear("正文已变化，不能使用旧位置。请重新检查。");return;}
            reveal(field,src,row);
          };return b;
        };
        for(const r of rows){
          counts[r.kind]++;const li=document.createElement("li"), title=document.createElement("strong"), detail=document.createElement("p"),path=document.createElement("bdi");
          li.dataset.kind=r.kind;title.textContent=`第 ${r.line} 行 · ${kinds[r.kind]} · ${r.type}`;
          const seen=src.slice((r.def||r).start,(r.def||r).end);
          path.textContent=(seen.length>120?seen.slice(0,119)+"…":seen).replace(/[\u202a-\u202e\u2066-\u2069]/g,"�");
          detail.textContent=r.reason;li.append(title,path,detail,makeButton("定位原文","data-ref-locate",r));
          if(r.def)li.append(makeButton(`到定义（第 ${r.def.line} 行）`,"data-ref-def",r.def));
          frag.append(li);
        }
        list.replaceChildren(frag);
        status.textContent=`共 ${rows.length} 处（用法与定义分别计数）：本地依赖 ${counts.local}，需人工确认 ${counts.review}，普通 HTTPS ${counts.web}。未验证资源可达性。`;
      } catch(e){clear(e instanceof CheckLimit ? e.message : "语法较复杂或检查器不可用，本次未完成。请人工核对；原文及导出不受影响。");}
    };
  }
  globalThis.ZXArticleRefCheck=Object.freeze({markup,bind});
})();
