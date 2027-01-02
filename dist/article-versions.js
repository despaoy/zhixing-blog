// An opt-in, local-only append-only ledger. No article/legacy read on public pages;
// the first successful capture is its first persistent write. Old article clients
// cannot discard versions by rewriting their own database or importing old backups.
(() => {
  "use strict";
  const KEY="zx-article-versions-v1", LIMIT=32*1024*1024, LIST=30, CHUNK=8192;
  const names={title:"标题",category:"分类",summary:"摘要",body:"正文"};
  const bytes=text=>new Blob([text]).size, bad=msg=>{throw Error(msg);};
  const shape=(o,keys)=>o!==null&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
  const validFields=o=>shape(o,Object.keys(names))&&Object.keys(names).every(k=>typeof o[k]==="string");
  const broken="本机版本库格式异常或不受支持，未替换、清理或写入版本。";
  const iso=s=>typeof s==="string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString()===s;
  const FORMAT="zx.articlelog.v1"; // Same envelope size as {version:1,rows:…}; a full #35 ledger always fits.
  const pack=rows=>JSON.stringify({[FORMAT]:rows});
  const storeText=rows=>JSON.stringify({version:1,rows});
  function validate(rows,error){
    if(!Array.isArray(rows))bad(error);
    const seen=new Set();
    for(const r of rows){
      if(!shape(r,["id","source","revision","created","note","fields"])||typeof r.id!=="string"||!/^v-[a-z0-9-]+$/.test(r.id)||seen.has(r.id)||
        !((r.source===null&&r.revision===null)||(typeof r.source==="string"&&/^pub-[a-z0-9-]+$/.test(r.source)&&Number.isSafeInteger(r.revision)&&r.revision>0))||
        !iso(r.created)||typeof r.note!=="string"||r.note.length>200||!validFields(r.fields))bad(error);
      seen.add(r.id);
    }
    return rows;
  }
  function parse(raw){
    if(raw===null)return {version:1,rows:[]};
    let d;try{d=JSON.parse(raw);}catch{bad(broken);}
    if(!shape(d,["version","rows"])||d.version!==1)bad(broken);
    validate(d.rows,broken);return d;
  }
  function unpack(text){
    let d;try{d=JSON.parse(text);}catch{bad("文件不是有效的 JSON。");}
    if(!shape(d,[FORMAT]))bad("不是受支持的文章历史备份；不要选择文章草稿、私人笔记或其他 JSON。");
    const rows=validate(d[FORMAT],"版本记录损坏、编号重复或含未知字段。");
    // JSON.parse otherwise silently discards earlier values of a repeated key.
    // After full shape validation there must be exactly 1+10N member separators.
    let count=0,quoted=false;
    for(let i=0;i<text.length;i++){
      const c=text.charCodeAt(i);
      if(quoted&&c===92)i++;
      else if(c===34)quoted=!quoted;
      else if(!quoted&&c===58)count++;
    }
    if(count!==1+rows.length*10)bad("JSON 含重复键，不能确定要恢复的内容。");
    return rows;
  }
  let store;
  const ledger=()=>store ||= globalThis.ZXDraftStore.create(KEY,{hasLegacy:false});
  const trigger='<button type="button" class="smallbutton" id="articleVersions">本机版本 · 保留与回看</button>';
  const btn=(id,title)=>'<button type="button" class="smallbutton" id="'+id+'">'+title+'</button>';
  const markup=`<dialog class="studio-proof article-diff" id="versionDialog" aria-labelledby="versionHeading">
    <div class="proof-toolbar"><b id="versionHeading">本机文章版本</b>${btn("versionClose","返回，不再操作")}</div>
    <div class="diff-sheet version-sheet"><p>版本只存在当前浏览器资料和入口。每份都完整保留标题、分类、摘要、Markdown 正文，以及备注、时间、版本编号和所载入原稿的编号、修订号。不会自动保留、合并、发布或清理。</p>
    <p>版本不随文章草稿 JSON 导出；清除站点数据会丢失。迁移前请使用下方「历史版本备份」，与当前文章草稿分开保存。每份按完整 JSON 的 UTF-8 字节计，整个版本库上限 32 MiB；实际磁盘用量和可用空间由浏览器决定。</p>
    <section id="versionMake"><h3>重写前，留一份</h3><p>保留本页编辑框当前内容，包括未保存的修改，不是重新读取已保存稿。正文未动时保留原换行。其他标签页的修改不会自动带入。本操作不保存、清空或切换正在编辑的稿件。</p>
    <label for="versionNote">这份版本的备注（可选，最多 200 字符）</label><input id="versionNote" maxlength="200" autocomplete="off">
    ${btn("versionCapture","确认保留当前编辑框版本")}</section>
    <h3>回看手动保留的版本</h3><p role="status" id="versionSpace"></p>
    <label for="versionQuery">按时间、备注、标题或原稿编号查找</label><input id="versionQuery" type="search" autocomplete="off" placeholder="例如：2027-01 或 改写讨论前">
    <div id="versionScopeBox"><label for="versionScope">查找范围</label><select id="versionScope"><option value="this">相同来源编号（不核验稿件身份）</option><option value="all">全部版本（含已删除原稿）</option></select></div>
    <label for="versionPick">版本（最新的在前，请核对时间、备注和编号）</label><select id="versionPick"></select><p id="versionCount"></p>
    <div class="studio-actions" id="versionLists" hidden>${btn("versionPrev","上一组版本")}${btn("versionNext","下一组版本")}</div>
    ${btn("versionInspect","查看所选版本")}
    <section id="versionReview" hidden><h3>所选版本</h3><p id="versionInfo"></p>
    <label for="versionField">查看完整字段（按段读取源码）</label><select id="versionField"><option value="body">正文</option><option value="title">标题</option><option value="category">分类</option><option value="summary">摘要</option></select>
    <b>保留的版本</b><pre id="versionOld"></pre><div id="versionNowBox"><b>本页正在编辑的内容</b><pre id="versionNow"></pre></div>
    <div class="studio-actions" id="versionSlices" hidden>${btn("versionEarlier","上一段源码")}<span id="versionSlice"></span>${btn("versionLater","下一段源码")}</div>
    <div id="versionDiff"><p role="status" id="versionDiffStatus"></p><div id="versionDiffPager" class="studio-actions" hidden>${btn("versionDiffPrev","上一组差异")}<span id="versionDiffPage"></span>${btn("versionDiffNext","下一组差异")}</div><ol id="versionRows"></ol></div>
    <p>恢复只会把所选版本的标题、分类、摘要和正文复制为一篇独立的新草稿，保留原稿和所有版本。不会替换编辑框或复活已删除原稿，也不会发布。</p>
    <div class="studio-actions">${btn("versionRestore","确认恢复为独立新稿")}${btn("versionMarkdown","只导出此版本正文（Markdown）")}</div></section>
    <section aria-labelledby="versionBackupHeading"><h3 id="versionBackupHeading">历史版本备份 · 换浏览器</h3>
    <p id="versionBackupHelp">只带走全部手动保留的历史版本，不受当前搜索或来源筛选限制。文件是未加密的 JSON，含历史全文、时间、备注、版本编号与来源编号/修订；不含当前草稿库、未保留的输入、私人笔记或壁纸。仅在本机读写，不上传。请将文件保存在站点外。</p>
    ${btn("versionExport","预览导出全部历史版本")}
    <label for="versionImport">选择历史版本 JSON（仅预览）</label><input id="versionImport" type="file" accept=".json,application/json" aria-describedby="versionBackupHelp versionPolicy">
    <p id="versionPolicy">单文件、合并后的版本库均限 32 MiB。按版本编号核对：完全相同的跳过；同编号内容不同则整批不写。不会按标题关联、重建原稿或覆盖数据。跨资料恰好相同的来源编号也不证明是同一篇稿。</p>
    <p role="status" id="versionBackupStatus"></p><div id="versionBackupActions" class="studio-actions" hidden>
    ${btn("versionBackupApply","确认")}${btn("versionBackupCancel","取消备份操作")}</div></section>
    <p role="status" id="versionStatus"></p><a class="back" id="versionNew" hidden>查看新增草稿（离开当前视图）</a></div></dialog>`;
  const clock=s=>new Date(s).toLocaleString("zh-CN",{hour12:false});
  const label=r=>(r.fields.title.slice(0,80)||"无标题")+" · "+(r.note||"无备注")+" · "+(r.source||"未保存的新稿");
  const equal=(a,b)=>!!a&&!!b&&Object.keys(names).every(k=>a.fields[k]===b.fields[k])&&["id","source","revision","created","note"].every(k=>a[k]===b[k]);
  function boundary(s,n){
    let p=Math.min(n*CHUNK,s.length);
    if(p>0&&p<s.length&&((s.charCodeAt(p-1)>=0xd800&&s.charCodeAt(p-1)<=0xdbff&&s.charCodeAt(p)>=0xdc00&&s.charCodeAt(p)<=0xdfff)||(s[p-1]==="\r"&&s[p]==="\n")))p--;
    return p;
  }
  function bind({live,locked,restore,editor,caret,refocus,afterRestore,downloadData,downloadMarkdown}){
    const id=s=>document.getElementById(s),button=id("articleVersions"),dialog=id("versionDialog"),pick=id("versionPick"),scope=id("versionScope"),query=id("versionQuery"),
      review=id("versionReview"),status=id("versionStatus"),receipt=id("versionNew"),keep=id("versionCapture"),inspect=id("versionInspect"),copy=id("versionRestore"),note=id("versionNote");
    const compare=globalThis.ZXArticleCompare,exp=id("versionExport"),imp=id("versionImport"),apply=id("versionBackupApply"),cancel=id("versionBackupCancel"),actions=id("versionBackupActions"),backupStatus=id("versionBackupStatus");
    let transfer=null;
    let rows=[],chosen=null,current=null,result=null,ready=false,offset=0,group=0,chunk=0,attempt=null,ticket=0,unsub,lifetime,pos,composing=false,done=false,editorId=null;
    const here=()=>dialog.open&&dialog.isConnected&&live();
    const announce=s=>status.textContent=s;
    const draft=()=>editor?.();
    const editorForm=id("articleForm");
    editorForm?.addEventListener("compositionstart",()=>{composing=true;button.disabled=true;});
    editorForm?.addEventListener("compositionend",()=>{composing=false;button.disabled=!live();});
    function clearReview(){
      chosen=current=result=null;group=chunk=0;done=false;review.hidden=true;receipt.hidden=true;receipt.removeAttribute("href");
      for(const key of ["versionInfo","versionOld","versionNow","versionDiffStatus","versionRows"])id(key).replaceChildren();
    }
    function controls(busy){
      exp.disabled=imp.disabled=busy||!!transfer||!ready;
      actions.hidden=!transfer;
      apply.disabled=busy||!transfer?.allowed;
      cancel.disabled=!!attempt?.writing;
      busy=busy||!!transfer;
      for(const c of [scope,pick,query,note,id("versionMarkdown"),id("versionPrev"),id("versionNext")])c.disabled=busy;
      inspect.disabled=busy||!ready||!pick.value;keep.disabled=busy||!ready;copy.disabled=busy||!chosen||done;
    }
    function render(wanted=pick.value){
      const q=query.value.trim().toLowerCase(),source=editorId;
      const matches=rows.filter(r=>(scope.value!=="this"||r.source===source)&&(!q||
        [r.created,clock(r.created),r.fields.title,r.note,r.source||"",r.id].some(x=>x.toLowerCase().includes(q))));
      const where=matches.findIndex(r=>r.id===wanted);
      if(where>=0)offset=Math.floor(where/LIST)*LIST;
      offset=Math.min(Math.max(0,offset),Math.max(0,Math.floor((matches.length-1)/LIST)*LIST));
      const slice=matches.slice(offset,offset+LIST);
      pick.replaceChildren(...slice.map(r=>new Option(clock(r.created)+" · "+label(r),r.id)));
      if(where>=0)pick.value=wanted;
      id("versionCount").textContent=matches.length?"共 "+matches.length+" 份；显示第 "+(offset+1)+"–"+(offset+slice.length)+" 份。":"此范围还没有符合条件的版本。";
      id("versionLists").hidden=matches.length<=LIST;
      controls(!!attempt);id("versionPrev").disabled=!!attempt||!!transfer||!offset;id("versionNext").disabled=!!attempt||!!transfer||offset+LIST>=matches.length;
      if(chosen && (pick.value!==chosen.id||!equal(rows.find(r=>r.id===chosen.id),chosen))){clearReview();announce("所选版本已不在本次结果中，请重新选择。");}
    }
    async function read(){
      let raw;try{raw=await ledger().read();}catch{bad("无法读取本机版本库，请恢复存储访问后重试。");}
      return {db:parse(raw),raw,size:raw===null?0:bytes(raw)};
    }
    async function refresh(wanted){
      const turn=++ticket;
      try{
        const {db,size}=await read();if(!here()||turn!==ticket)return;
        ready=true;rows=db.rows.sort((a,b)=>b.created.localeCompare(a.created));id("versionSpace").textContent="版本库："+rows.length+" 份，"+size+" / "+LIMIT+" 字节（序列化 UTF-8）。";render(wanted);
      }catch(e){if(here()&&turn===ticket){ready=false;rows=[];clearReview();render();id("versionSpace").textContent="版本库用量未知。";announce(e.message);}}
    }
    function showChunk(){
      const k=id("versionField").value,before=chosen.fields[k],now=current?.fields[k]||"";
      const pages=Math.max(1,Math.ceil(Math.max(before.length,now.length)/CHUNK));
      chunk=Math.min(Math.max(0,chunk),pages-1);
      for(const [key,s] of [["versionOld",before],["versionNow",now]])id(key).textContent=s.slice(boundary(s,chunk),boundary(s,chunk+1));
      id("versionSlice").textContent="源码第 "+(chunk+1)+" / "+pages+" 段";id("versionSlices").hidden=pages<=1;
      id("versionEarlier").disabled=!chunk;id("versionLater").disabled=chunk+1>=pages;
    }
    function showDiff(){
      if(!result)return;
      const n=compare.PAGE,off=group*n,list=id("versionRows");list.start=off+1;list.replaceChildren(compare.renderRows(result.rows,off,"保留版本","编辑框"));
      id("versionDiffPager").hidden=result.rows.length<=n;id("versionDiffPrev").disabled=!group;id("versionDiffNext").disabled=off+n>=result.rows.length;
      id("versionDiffPage").textContent="第 "+(group+1)+" / "+Math.max(1,Math.ceil(result.rows.length/n))+" 组";
    }
    function inspectRow(){
      if(!here()||attempt||!ready)return;
      const r=rows.find(r=>r.id===pick.value);clearReview();announce("");if(!r)return;
      chosen=r;current=draft();review.hidden=false;copy.disabled=false;
      id("versionInfo").textContent=clock(r.created)+"（"+r.created+"） · "+label(r)+"\n版本编号："+r.id+"；来源载入修订："+(r.revision??"无")+"；此份 "+bytes(JSON.stringify(r))+" 字节。";
      id("versionField").value="body";id("versionNowBox").hidden=id("versionDiff").hidden=!current;id("versionDiffPager").hidden=true;showChunk();
      if(!current)return;
      const side=current.source?"（编辑原稿："+current.source+"）":"（未保存的新稿）";
      try{
        if(!compare)bad("未加载差异工具，可逐字段对照完整源码。");
        result=compare.compare(r.fields,current.fields);showDiff();
        const c=result.counts;
        id("versionDiffStatus").textContent="保留版本 → 本页当前输入"+side+"，不是其他标签页的最新稿。"+(result.rows.length?
          "元数据变化 "+result.meta+" 项；正文新增 "+c.add+" 行、删除 "+c.del+" 行、修改 "+c.edit+" 行。":"四个字段无差异。");
      }catch(e){id("versionDiffStatus").textContent=e.message+" 可在上方逐字段、分段核对两侧完整源码；恢复不依赖差异算法。";}
    }
    async function mutate(capturing){
      if(!ready||!here()||attempt||transfer||(!capturing&&(!chosen||done)))return;
      const source=draft(),reviewed=chosen,frozenNote=note.value;
      if(capturing && (!source||Object.values(source.fields).every(v=>!v.length))){announce("当前编辑框全部为空，尚无内容可保留。");return;}
      const a=attempt={writing:false,committed:false,controller:new AbortController()},ok=()=>attempt===a&&here()&&!a.controller.signal.aborted;
      controls(true);announce(capturing?"正在保留版本；仍在排队时可返回取消。":"正在恢复为独立新稿；仍在排队时可返回取消。");
      try{
        if(capturing){
          let sid;
          await locked(async()=>{
            if(!ok())return;
            await ledger().change(raw=>{
              if(!ok())return;
              const db=parse(raw);
              for(let i=0;i<16;i++){const candidate="v-"+(globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+"-"+Math.random().toString(36).slice(2));if(!db.rows.some(r=>r.id===candidate)){sid=candidate;break;}}
              if(!sid)bad("未能分配独立版本编号；原版本未改动。");
              const row={id:sid,source:source.source,revision:source.revision,created:new Date().toISOString(),note:frozenNote,fields:source.fields};
              const text=JSON.stringify({version:1,rows:[row,...db.rows]});
              if(bytes(text)>LIMIT)bad("加入这份版本将超过 32 MiB，未保留；不会自动清理旧版本。");
              a.writing=true;return text;
            },{signal:a.controller.signal,oncommit:()=>{a.committed=true;}});
          },a.controller.signal);
          if(!ok()||!a.committed)return;
          note.value="";query.value="";clearReview();await refresh(sid);
          if(ok()&&ready)announce("已保留当前编辑框版本。原稿未保存或改写，编辑框未变。");
        }else{
          const verify=async()=>{const {db}=await read();if(!equal(db.rows.find(r=>r.id===reviewed.id),reviewed))bad("所选版本已变化或不存在，未恢复。请重新查看。");return new Set(db.rows.map(r=>r.source));};
          const added=await restore(reviewed,ok,a,verify,source?.source);
          if(!added||!ok())return;
          done=true;receipt.href="#compose/"+added.id;receipt.hidden=false;
          announce("已恢复为独立新稿："+added.id+"。当前编辑内容、原稿和保留版本均未改动。");void afterRestore?.();
        }
      }catch(e){if(ok())announce((e.name==="Error"?e.message:"存储不可用或空间不足。")+" 本次未完成；原稿、输入和既有版本均未改动。");}
      finally{if(attempt===a){attempt=null;if(here())render();}}
    }
    // Version IDs name immutable records; source IDs are provenance only.
    function plan(local,incoming){
      const byId=new Map(local.map(r=>[r.id,r])),add=[];
      let duplicate=0,conflict=0;
      for(const r of incoming){
        const old=byId.get(r.id);
        if(!old)add.push(r);else if(equal(old,r))duplicate++;else conflict++;
      }
      return {add,duplicate,conflict};
    }
    const counts=p=>"新增 "+p.add.length+" 份，完全重复 "+p.duplicate+" 份，编号冲突 "+p.conflict+" 份";
    function endTransfer(msg){
      transfer=null;imp.value="";backupStatus.textContent=msg;controls(!!attempt);
    }
    async function preview(file){
      if(!here()||!ready||attempt||transfer)return;
      const t=transfer={file:!!file,allowed:false},active=()=>here()&&transfer===t;
      clearReview();announce("");controls(false);backupStatus.textContent="正在本机核对…";
      try{
        if(file){
          if(!file.size||file.size>LIMIT)bad("请选择非空历史 JSON，单文件最大 32 MiB。");
          const buf=await file.arrayBuffer();if(!active())return;
          let text;try{text=new TextDecoder("utf-8",{fatal:true}).decode(buf);}catch{bad("文件不是有效的 UTF-8 文本。");}
          t.rows=unpack(text);
        }
        const {db,raw}=await read();if(!active())return;
        if(!file){
          if(!db.rows.length)bad("本机没有手动保留的历史版本可导出。");
          t.json=pack(db.rows);const n=bytes(t.json);if(n>LIMIT)bad("历史备份超过 32 MiB，无法生成可完整导入的文件。");
          t.raw=raw;t.allowed=true;
          backupStatus.textContent="导出预览：全部 "+db.rows.length+" 份历史版本，文件 "+n+" 字节。未加密，含全文和备注；不含当前草稿或私人笔记。";
          apply.textContent="确认下载全部历史版本";
        }else{
          const p=plan(db.rows,t.rows);
          t.approved=new Set(p.add.map(r=>r.id));
          const size=p.conflict?null:bytes(storeText(p.add.concat(db.rows)));
          t.allowed=!p.conflict&&size<=LIMIT;
          backupStatus.textContent="导入预览：文件 "+file.size+" 字节，共 "+t.rows.length+" 份；"+counts(p)+"。"+
            (p.conflict?"因编号冲突，整批不写。":("合并后 "+size+" / "+LIMIT+" 字节。"+(t.allowed?"仅新增历史版本，不恢复草稿。":"超过 32 MiB，整批不写。")));
          apply.textContent="确认仅导入历史版本";
        }
        controls(false);if(t.allowed)apply.focus();else cancel.focus();
      }catch(e){if(active()){endTransfer("无法准备备份："+e.message+" 未写入数据。");(file?imp:exp).focus();}}
    }
    async function applyTransfer(){
      const t=transfer;if(!here()||!t?.allowed||attempt)return;
      const a=attempt={writing:false,committed:false,controller:new AbortController()},ok=()=>here()&&transfer===t&&attempt===a&&!a.controller.signal.aborted;
      controls(true);backupStatus.textContent=t.file?"正在核对最新版本；排队时可以取消。":"正在核对导出预览…";
      try{
        if(!t.file){
          const {raw}=await read();if(!ok())return;
          if(raw!==t.raw)bad("版本库在预览后发生变化，请重新预览全部版本。");
          downloadData(t.json,"知行札记-文章历史版本-v1.json");
          endTransfer("已发起下载全部历史版本；请确认文件已保存在站点外，再清理浏览器。");return;
        }
        let p;
        await locked(async()=>{
          if(!ok())return;
          await ledger().change(raw=>{
            if(!ok())return;
            const db=parse(raw);p=plan(db.rows,t.rows);
            if(p.conflict||p.add.some(r=>!t.approved.has(r.id)))bad("版本库在预览后变化："+counts(p)+"；请重新选择文件，整批未写。");
            if(!p.add.length)return; // No rewrite (also when another tab completed this import).
            const json=storeText(p.add.concat(db.rows));if(bytes(json)>LIMIT)bad("合并后超过 32 MiB；整批未写。");
            a.writing=true;controls(true);return json;
          },{signal:a.controller.signal,oncommit:()=>{a.committed=true;}});
        },a.controller.signal);
        if(!ok()||!p)return;
        if(p.add.length&&!a.committed)bad("尚未取得本机事务回执。");
        endTransfer("导入完成："+counts(p)+"；未覆盖版本，未改动草稿或笔记。");
        await refresh();
      }catch(e){
        if(ok())endTransfer("备份操作未完成："+(e.name==="Error"?e.message:"存储不可用或空间不足。")+" 既有数据保留，请重新预览。");
      }finally{if(attempt===a){attempt=null;if(here()){render();(t.file?imp:exp).focus();}}}
    }
    exp.onclick=()=>void preview(null);
    imp.onchange=()=>{const f=imp.files?.[0];imp.value="";if(f)void preview(f);};
    apply.onclick=()=>void applyTransfer();
    cancel.onclick=()=>{
      if(!transfer||attempt?.writing)return;
      const back=transfer.file?imp:exp;attempt?.controller.abort();attempt=null;
      endTransfer("已取消，未写入数据。");render();back.focus();
    };
    function close(focus=true){
      if(!dialog.open)return;
      if(focus && attempt?.writing){announce("正在提交，待本机存储确认后显示结果。");return;}
      attempt?.controller.abort();attempt=null;++ticket;unsub?.();unsub=null;
      lifetime?.abort();lifetime=null;
      endTransfer("");dialog.close();document.dispatchEvent(new Event("zx-article-review"));clearReview();rows=[];ready=false;pick.replaceChildren();query.value=note.value="";
      if(focus&&live()){if(pos&&refocus)refocus(pos);else button.focus({preventScroll:true});}pos=null;
    }
    function withdraw(){if(transfer&&!attempt?.writing){cancel.onclick();return;}if(attempt&&!attempt.writing){attempt.controller.abort();attempt=null;if(here()){render();announce("已撤回排队操作，未写入。");}}}
    function dispose(){close(false);}
    button.onclick=()=>{
      if(!live()||composing||dialog.open)return;
      pos=caret?.();const source=editorId=draft()?.source;
      scope.value=source?"this":"all";id("versionMake").hidden=!editor;id("versionScopeBox").hidden=!source;
      ready=false;offset=0;clearReview();announce("");controls(false);id("versionSpace").textContent="正在读取本机版本…";
      dialog.showModal();dialog.scrollTop=0;document.dispatchEvent(new Event("zx-article-review"));
      // Invalidate on the first SPA departure, not only when the router finally
      // replaces this DOM. A rapid Back can otherwise revive a queued write.
      lifetime=new AbortController();const opts={signal:lifetime.signal};
      const left=e=>{
        if(e.type==="navigate"){
          if(e.downloadRequest!=null)return;
          if(!e.destination.sameDocument||e.navigationType==="reload"){withdraw();return;}
        }
        if(e.type==="hashchange"&&e.newURL===location.href&&here())return;
        dispose();
      };
      window.navigation?.addEventListener("navigate",left,opts);window.addEventListener("hashchange",left,opts);
      window.addEventListener("pagehide",dispose,opts);window.addEventListener("beforeunload",withdraw,opts);
      unsub=ledger().subscribe(()=>{if(here())void refresh();});void refresh();
    };
    query.oninput=scope.onchange=()=>{if(!attempt){clearReview();offset=0;render("");announce("");}};
    pick.onchange=()=>{if(!attempt){clearReview();announce("");}};
    for(const [key,step] of [["versionPrev",-1],["versionNext",1]])id(key).onclick=()=>{clearReview();offset+=step*LIST;render("");};
    for(const [key,step] of [["versionEarlier",-1],["versionLater",1]])id(key).onclick=()=>{chunk+=step;showChunk();};
    for(const [key,step] of [["versionDiffPrev",-1],["versionDiffNext",1]])id(key).onclick=()=>{group+=step;showDiff();};
    id("versionField").onchange=()=>{chunk=0;showChunk();};
    id("versionMarkdown").onclick=()=>{
      if(!here()||attempt||!chosen)return;
      // Download the explicitly displayed immutable snapshot, not another tab's editor.
      try{downloadMarkdown(chosen.fields);announce("已发起下载所选版本的 Markdown 正文，不含备注或其他字段。未写入草稿。");}
      catch(e){announce(e.message||"下载失败，本机数据未改动。");}
    };
    inspect.onclick=inspectRow;keep.onclick=()=>void mutate(true);copy.onclick=()=>void mutate(false);
    id("versionClose").onclick=()=>close();dialog.oncancel=e=>{e.preventDefault();close();};
    return {dispose};
  }
  globalThis.ZXArticleVersions=Object.freeze({trigger,markup,bind});
})();
