// Source-level, bounded review. No storage handle, network, clipboard or renderer.
// Only a separate explicit confirmation delegates a write to the live editor.
(() => {
  "use strict";
  const MAX_TEXT=131072, MAX_LINES=4096, MAX_CELLS=1000000, PAGE=32;
  const labels={title:"标题",category:"分类",summary:"摘要"};
  const names={add:"新增",del:"删除",edit:"修改"};
  function limit(why) { throw Error("无法完整对照："+why+"。未展示部分结果。可以返回继续编辑或导出当前 Markdown。"); }
  function lines(text, ids) {
    const out=[]; let start=0;
    // Attach the terminator to its own line; a final LF is not a phantom extra line.
    const ends=/\r\n|\r|\n/g;
    function push(end,eol) {
      if(out.length===MAX_LINES)limit("每侧正文最多 "+MAX_LINES+" 行");
      const value=text.slice(start,end);
      if(!ids.has(value))ids.set(value,ids.size);
      out.push({value,token:ids.get(value),eol,line:out.length+1});
    }
    for(let m;(m=ends.exec(text));){push(m.index,m[0]);start=ends.lastIndex;}
    if(start<text.length)push(text.length,"");
    return out;
  }
  function compare(old,now) {
    // Bound before indexing, splitting, DP allocation or creating output nodes.
    for(const version of [old,now])for(const k of ["body",...Object.keys(labels)]){
      if(version[k].length>MAX_TEXT)limit("每侧每个字段最多 "+MAX_TEXT+" 个 UTF-16 单元");
      if(/\p{Surrogate}/u.test(version[k]))limit("输入含不完整的 Unicode 字符");
    }
    const rows=[],counts={add:0,del:0,edit:0};let meta=0;
    function change(field,before,after) {
      const kind=!before?"add":!after?"del":"edit";
      rows.push({kind,field,before,after});
      if(field==="正文")counts[kind]++;else meta++;
    }
    for(const [k,field] of Object.entries(labels))if(old[k]!==now[k])
      change(field,old[k]?{value:old[k]}:null,now[k]?{value:now[k]}:null);
    const ids=new Map(),a=lines(old.body,ids),b=lines(now.body,ids);
    // LCS on text-token IDs, not repeated long-string comparisons. EOL-only
    // changes remain real edits but do not prevent repeated lines from aligning.
    let head=0,ae=a.length,be=b.length;
    function aligned(x,y) {if(x.eol!==y.eol)change("正文",x,y);}
    while(head<ae&&head<be&&a[head].token===b[head].token){aligned(a[head],b[head]);head++;}
    while(head<ae&&head<be&&a[ae-1].token===b[be-1].token){ae--;be--;}
    let i=head,j=head;
    function gap(u,v) {
      // No semantic claim: pair the unmatched runs in line order, then emit
      // surplus removals/additions. Missing is distinct from a present blank line.
      while(i<u||j<v)change("正文",i<u?a[i++]:null,j<v?b[j++]:null);
    }
    const m=ae-head,n=be-head;
    if(m&&n){
      const stride=n+1,cells=(m+1)*stride;
      if(cells>MAX_CELLS)limit("去掉相同首尾后，行对齐表超过 "+MAX_CELLS+" 格");
      const dp=new Uint16Array(cells);
      for(let x=m-1;x>=0;x--)for(let y=n-1;y>=0;y--){
        const p=x*stride+y;
        dp[p]=a[head+x].token===b[head+y].token ? dp[p+stride+1]+1 : Math.max(dp[p+stride],dp[p+1]);
      }
      let x=0,y=0;
      while(x<m&&y<n){
        if(a[head+x].token===b[head+y].token){gap(head+x,head+y);aligned(a[i++],b[j++]);x++;y++;}
        else if(dp[(x+1)*stride+y]>=dp[x*stride+y+1])x++;
        else y++;
      }
    }
    gap(ae,be);
    while(i<a.length)aligned(a[i++],b[j++]);
    return {rows,counts,meta};
  }
  const trigger='<button type="button" class="smallbutton" id="articleCompare">对照未保存修改</button>';
  const markup=`<dialog id="articleDiffDialog" class="studio-proof article-diff" aria-labelledby="articleDiffTitle">
    <div class="proof-toolbar"><b id="articleDiffTitle">修改对照 · 仅本机</b><button type="button" class="smallbutton" id="articleDiffClose" autofocus>返回继续编辑</button></div>
    <div class="diff-sheet"><p role="status" id="articleDiffAuthority"></p><p>对照载入的原稿与本次待保存内容，不会自动保存。标题按保存规则去掉首尾空白；正文按源码逐行对照，不排版。修改指同一差异区间内按顺序配对的两行，不代表识别了段落移动。</p>
    <p role="status" id="articleDiffStatus"></p>
    <section id="articleDiffFork" aria-label="保留手头版本" hidden>
    <p id="articleDiffForkNote" role="status"></p><button type="button" class="smallbutton" id="articleDiffForkConfirm" aria-describedby="articleDiffForkNote">确认另存为独立新稿</button></section>
    <div id="articleDiffPager" hidden><button type="button" class="smallbutton" id="articleDiffPrev">上一组</button> <span id="articleDiffPage"></span> <button type="button" class="smallbutton" id="articleDiffNext">下一组</button></div>
    <ol id="articleDiffRows" aria-label="逐项修改"></ol></div></dialog>`;
  const el=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n;};
  const blank={title:"",category:"",summary:"",body:""};
  const endName={"\n":"LF","\r\n":"CRLF","\r":"CR","":"无换行"};
    function side(label,x) {
      const box=el("div","");
      let detail=x.line ? "第 "+x.line+" 行 · "+endName[x.eol] : "";
      if(x.value==="")detail+=(detail?" · ":"")+(x.line?"空行":"空值");
      else if(/^\s+$/u.test(x.value))detail+=(detail?" · ":"")+"仅空白";
      box.append(el("small",label+(detail?" · "+detail:"")),el("pre",x.value));
      return box;
    }
  function renderRows(rows,offset,before,after){
      const frag=document.createDocumentFragment();
      for(const r of rows.slice(offset,offset+PAGE)){
        const li=el("li","");li.dataset.kind=r.kind;
        li.append(el("strong",r.field+" · "+names[r.kind]));
        if(r.before)li.append(side(before,r.before));
        if(r.after)li.append(side(after,r.after));
        frag.append(li);
      }
    return frag;
  }
  function bind({fields,base,candidate,verify,canOpen,same,saveCopy,withdraw,restored}) {
    const id=s=>document.getElementById(s), button=id("articleCompare"), dialog=id("articleDiffDialog"),
      status=id("articleDiffStatus"),authority=id("articleDiffAuthority"),list=id("articleDiffRows"),
      pager=id("articleDiffPager"),prev=id("articleDiffPrev"),next=id("articleDiffNext"),pageLabel=id("articleDiffPage");
    const fork=id("articleDiffFork"), confirm=id("articleDiffForkConfirm"), forkNote=id("articleDiffForkNote");
    let last,caret,view,result,offset=0,composing=false;
    const position=()=>last&&({key:last,start:fields[last].selectionStart,end:fields[last].selectionEnd,
      direction:fields[last].selectionDirection,top:fields[last].scrollTop,left:fields[last].scrollLeft});
    const restore=(pos,focus)=>{
      const f=fields[pos?.key];if(!f)return;
      last=pos.key;
      if(focus)f.focus({preventScroll:true});
      f.setSelectionRange(pos.start,pos.end,pos.direction);f.scrollTop=pos.top;f.scrollLeft=pos.left;
    };
    for(const [k,f] of Object.entries(fields)){
      f.addEventListener("focus",()=>{last=k;});
      f.addEventListener("compositionstart",()=>{composing=true;button.disabled=true;});
      f.addEventListener("compositionend",()=>{composing=false;button.disabled=!canOpen();});
    }
    restore(restored,false);
    const clear=()=>{list.replaceChildren();pager.hidden=true;pageLabel.textContent="";result=null;offset=0;};
    function paint(){
      const {rows}=result,frag=renderRows(rows,offset,"原稿","当前");
      list.start=offset+1;list.replaceChildren(frag);
      pager.hidden=rows.length<=PAGE;prev.disabled=!offset;next.disabled=offset+PAGE>=rows.length;
      pageLabel.textContent="第 "+(1+offset/PAGE)+" / "+Math.ceil(rows.length/PAGE)+" 组";
    }
    // Called only with a completed, current authoritativeness check. A failure
    // invalidates displayed results; a conflict never changes the loaded base.
    function failed(message) {
      if (!view || !dialog.open) return;
      view.invalid=true;confirm.disabled=true;fork.hidden=false;forkNote.textContent=message;
    }
    function offer(state) {
      // A live notification may invalidate approval, never silently renew it.
      if(view.invalid)return;
      if(view.review && (!state.review || !same(view.review.row,state.review.row))) {
        failed("原稿在本次核对后再次变化或已无法核验。请返回编辑，重新打开对照再决定。");return;
      }
      if(!state.review || !result)return;
      view.review=state.review;fork.hidden=false;confirm.disabled=false;
      forkNote.textContent="可将本页的标题、分类、摘要和正文保存到一个新编号。只新增一篇，不覆盖或恢复原稿，也不发布。返回继续编辑则不保存。";
    }
    confirm.onclick=()=>{
      if(!canOpen() || !dialog.open || !result || !view?.review || view.invalid || confirm.disabled)return;
      confirm.disabled=true;forkNote.textContent="正在另存，请稍候。若仍在排队，返回继续编辑可撤回。";
      void saveCopy(view.now,view.review);
    };
    function checked(state) {
      if(!canOpen()||!dialog.open||!view)return;
      authority.textContent=state.message;
      if(!state.readable){offer(state);clear();status.textContent="本次对照未完成；不能判断当前库是否仍与载入基准一致。请返回后重试。";return;}
      if(result){offer(state);return;}
      try{
        result=compare(view.base||blank,view.now);paint();
        const c=result.counts;
        status.textContent=result.rows.length ? "元数据变化 "+result.meta+" 项；正文新增 "+c.add+" 行，删除 "+c.del+" 行，修改 "+c.edit+" 行。" : "无差异：待保存字段与"+(view.base?"载入原稿":"空白新稿")+"相同。";
        offer(state);
      }catch(e){clear();status.textContent=e.message||"无法完整对照，请返回继续编辑。";}
    }
    button.onclick=()=>{
      if(!canOpen()||composing||dialog.open)return;
      caret=position();view={base:base(),now:candidate()};clear();
      fork.hidden=true;confirm.disabled=true;forkNote.textContent="";
      authority.textContent="正在只读核对本机草稿库…";status.textContent="";
      dialog.showModal();dialog.scrollTop=0;
      // Pause only the automatic wallpaper; do not mutate its saved options.
      document.dispatchEvent(new Event("zx-article-review"));
      window.addEventListener("pagehide",dispose,{once:true});verify();
    };
    function dispose(){dismiss(false);}
    function dismiss(focus=true){
      if(!dialog.open)return;
      window.removeEventListener("pagehide",dispose);
      dialog.close();document.dispatchEvent(new Event("zx-article-review"));
      clear();view=null;authority.textContent=status.textContent="";
      if(focus && canOpen()){if(caret)restore(caret,true);else button.focus({preventScroll:true});}
      caret=null;
    }
    const close=()=>{
      if(view?.review && withdraw()===false){forkNote.textContent="正在提交，待本机存储确认后将显示结果。";return;}
      dismiss();
    };
    id("articleDiffClose").onclick=close;
    dialog.oncancel=e=>{e.preventDefault();close();};
    for(const [control,dir] of [[prev,-1],[next,1]])control.onclick=()=>{
      if(!result||!dialog.open||control.disabled)return;
      offset+=dir*PAGE;paint();
      (control.disabled?(dir>0?prev:next):control).focus({preventScroll:true});
      pager.scrollIntoView({block:"nearest"});
    };
    return {checked,failed,dispose,refocus:pos=>restore(pos,true),position:()=>dialog.open?caret:position()};
  }
  globalThis.ZXArticleCompare=Object.freeze({trigger,markup,bind,compare,renderRows,PAGE});
})();
