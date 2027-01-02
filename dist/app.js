const initial=[
{id:"point-dg",category:"科研笔记",title:"三维点云域泛化：从问题出发",date:"2026-12-18",summary:"为什么模型在合成点云上学得很好，却可能在真实扫描场景中失效？从域偏移、类别语义与评估协议出发梳理研究问题。",tags:["点云","领域泛化"],body:"## 从合成点云到真实扫描\n\n域泛化的目标是在训练阶段只使用源域数据，使模型能够泛化到未见过的目标域。对于点云分类，合成模型与真实扫描之间的差异可能来自采样密度、遮挡、噪声和形状分布。\n\n## 如何评估未见域\n\n首先需要建立可信的评估协议：固定数据划分，记录每个源域和目标域的表现，并通过多个随机种子判断变化是否稳定。不要在未见目标域上反复选择超参数。\n\n## 模型学到了什么\n\n一个值得思考的问题是：网络是否学到了对分类真正有效的几何信息，还是利用了源域中特有的统计规律？可以从类别条件下的特征分布、域可预测性和错误样本入手，为后续方法提供动机。"},
{id:"rwkv-key",category:"科研笔记",title:"理解 RWKV 中的 Key 与特征聚合",date:"2026-12-18",summary:"从序列建模到三维视觉，理解 Key 在加权聚合中的作用，并思考跨域约束应当保留什么信息。",tags:["RWKV","特征表示"],body:"RWKV 将序列信息混合与通道特征变换结合起来。在点云视觉模型中，通常先将局部几何组织成 token，再进行全局信息交互。\n\nKey 与 Value 扮演不同的角色：前者参与决定信息聚合方式，后者承载被聚合的特征。不同 RWKV 版本的计算形式并不完全相同，具体机制应以对应实现为准。\n\n在域泛化任务中，不能仅凭某层特征的统计差异就判断其对分类有害。更合理的做法是结合类别条件、扰动实验和未见域上的实际收益进行诊断。"},
{id:"lora",category:"技术学习",title:"LoRA 聚合中的一个矩阵问题",date:"2026-12-18",summary:"联邦微调中，分别平均低秩因子与先计算参数增量再平均并不总是等价。",tags:["LoRA","联邦学习"],body:"LoRA 将可训练权重增量写为 ΔW = BA，其中 A 和 B 是两个低秩因子。\n\n当多个客户端分别训练时，直接对 A、B 做平均再相乘，通常不等于对各客户端的 BA 做加权平均。原因在于前一种操作会引入来自不同客户端的交叉项。\n\n因此，聚合方法需要权衡更新精度、通信开销、秩约束与客户端异构性。仅提高聚合的代数精确性，也不必然保证在所有任务上提升实际准确率。\n\n用两个客户端的标量因子就能看出差别：\n\n```python\n# 每对数依次是 B、A\npairs = [(1, 4), (3, 2)]\nmean_ba = sum(b * a for b, a in pairs) / len(pairs)\nmean_b = sum(b for b, _ in pairs) / len(pairs)\nmean_a = sum(a for _, a in pairs) / len(pairs)\nprint(mean_ba, mean_b * mean_a)  # 5.0 6.0\n```"},
{id:"reading",category:"日常思考",title:"如何真正读懂一篇科研论文",date:"2026-12-18",summary:"不止理解论文做了什么，也要追问为什么这样做，以及实验究竟能够说明什么。",tags:["科研方法","阅读"],body:"读论文时，我希望把注意力放在三个问题上：研究者观察到了什么问题？方法如何针对这个问题？实验能否支撑提出的解释？\n\n先梳理任务背景和动机，再画出方法的数据流，理解训练与测试阶段的不同。最后区分性能提升和机制证据：实验能够证明方法有效，并不意味着作者对原因的解释一定成立。\n\n把未理解的问题记下来，在合适的时候回头复习，比快速阅读更多论文更有价值。"}
];
initial.unshift({id:"anime-sample",category:"动漫游戏",title:"留一份给热爱的收藏夹",date:"2026-12-18",summary:"喜欢的动画、游戏和音乐，值得留在自己的小小收藏里。",tags:["兴趣","收藏"],body:"这里可以记录看过的动画、玩过的游戏，以及它们带来的感受。也可以把喜欢的音乐、角色和画面整理在一起，方便日后回顾。\n\n这是一篇示例文章，等待你填入自己的收藏和故事。"},
{id:"life-sample",category:"生活日常",title:"平凡日子里的小确幸",date:"2026-12-18",summary:"随手记录生活中的风景、想法与片刻心情。",tags:["随笔","生活"],body:"不一定每一篇笔记都需要有结论。偶然遇到的风景、有趣的对话，或者一次散步，都可以成为值得保存的片段。\n\n这是一篇示例文章。"});
const categories=["全部","科研笔记","技术学习","生活日常","动漫游戏","日常思考","本地笔记"];
const el=document.getElementById("content"), crumb=document.getElementById("crumb");
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
const DRAFT_KEY="zx-drafts";
// Storage holds a compact UTF-16 string; downloaded JSON is measured in UTF-8 bytes.
// Keep one file budget for both directions. Legacy indented arrays still import.
const NOTE_BACKUP_MIB=32;
const MAX_NOTE_BACKUP_BYTES=NOTE_BACKUP_MIB*1024*1024;
let drafts=[],draftLoadFailed=false,activeEditor=null,category="全部",query="",tag="";

// Keep malformed or unreadable storage untouched. Sample articles remain
// available, with a visible recovery action for the original stored value.
const draftNotice=document.createElement("div");
draftNotice.className="notice";
draftNotice.setAttribute("role","alert");
draftNotice.hidden=true;
const draftNoticeText=document.createElement("span");
const draftRecovery=document.createElement("button");
draftRecovery.className="smallbutton";
draftRecovery.type="button";
draftRecovery.textContent="下载原始笔记数据";
draftRecovery.hidden=true;
draftNotice.append(draftNoticeText," ",draftRecovery);
el.before(draftNotice);
function downloadData(data,name,type="application/json"){
 const url=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type}));
 try{
  const a=document.createElement("a");a.href=url;a.download=name;a.click();
 }finally{setTimeout(()=>URL.revokeObjectURL(url),1000)}
}
function showDraftNotice(message="",raw=null){
 draftNoticeText.textContent=message;
 draftNotice.hidden=!message;
 draftRecovery.hidden=raw===null;
 draftRecovery.onclick=raw===null?null:()=>{
  if(!/\p{Surrogate}/u.test(raw)){downloadData(raw,"知行札记-原始笔记数据.txt","text/plain");return}
  // UTF-8 Blob conversion would silently replace isolated UTF-16 units.
  const bytes=new Uint8Array(raw.length*2);
  for(let i=0;i<raw.length;i++){const n=raw.charCodeAt(i);bytes[2*i]=n&255;bytes[2*i+1]=n>>>8}
  downloadData(new Blob([bytes]),"知行札记-原始笔记数据.utf16le.bin","application/octet-stream");
 };
}
function validDrafts(value){
 if(!Array.isArray(value))return false;
 const ids=new Set(initial.map(p=>p.id));
 for(const p of value){
  if(!p||typeof p!=="object"||Array.isArray(p)||p.local!==true||
    !["id","title","category","summary","body","date"].every(k=>typeof p[k]==="string")||
    !p.id||!Array.isArray(p.tags)||!p.tags.every(t=>typeof t==="string")||ids.has(p.id))return false;
  try{encodeURIComponent(p.id)}catch{return false}
  ids.add(p.id);
 }
 return true;
}
const noteStore=globalThis.ZXDraftStore.create(DRAFT_KEY);
function parseDrafts(raw){
 if(raw===null)return {notes:[]};
 try{
  const notes=JSON.parse(raw);
  if(validDrafts(notes))return {notes,stored:raw};
 }catch{}
 return {error:"无法读取本地笔记：数据格式异常。为避免覆盖原始内容，已暂停笔记写入；请先下载原始数据。",raw};
}
async function readDrafts(inspect=false){
 // Public routes retain the original asynchronous storage-health diagnostic.
 // Comparing two private copies is reserved for a notebook-owned view.
 if(inspect){
  const pair=await noteStore.inspect();
  if(pair.authority!=="unavailable")return {...parseDrafts(pair.current),pair};
  return {...unavailableNotes(pair.legacy),pair};
 }
 try{return parseDrafts(await noteStore.read())}
 catch{
  let raw=null;try{raw=localStorage.getItem(DRAFT_KEY)}catch{}
  return unavailableNotes(raw);
 }
}
function unavailableNotes(raw){
 return {error:"无法读取本地笔记：浏览器的本机存储不可用。未修改数据。"+(raw===null?"":"可下载升级前的原始笔记备份；它可能不含之后的修改。"),raw};
}
let lastNoteSnapshot;
function reloadDrafts(snapshot){
 lastNoteSnapshot={raw:snapshot.stored??snapshot.raw,error:snapshot.error,cleanup:noteStore.cleanupPending,pair:snapshot.pair};
 drafts=snapshot.notes||[];
 draftLoadFailed=!!snapshot.error;
 const pair=snapshot.pair,oldExists=pair?.authority==="canonical"&&pair.legacy!==null;
 const msg=oldExists?"旧版笔记数据尚未清理。"+(pair.current===pair.legacy?"两份原文此刻相同。":"旧副本与新版原文不同。")+"请停止旧页写入，到「写私人笔记」下方分别备份核对。":
  pair?.legacyUnavailable?"目前无法核对旧版笔记副本，请勿清理浏览器资料。":
  !pair&&noteStore.cleanupPending?"旧版笔记数据尚未清理。可到「写私人笔记」核对。":"";
 showDraftNotice(snapshot.error||msg,snapshot.raw);
 renderNoteRecovery();
 return !draftLoadFailed;
}
function sameDraft(a,b){return !!a&&!!b&&JSON.stringify(a)===JSON.stringify(b)}
const draftConflict="这篇笔记已在其他页面修改或删除，本次操作未执行。请先复制尚未保存的内容，再打开最新笔记。";
function hasWebLocks(){try{return typeof navigator.locks?.request==="function"}catch{return false}}
const draftSinglePage="当前入口缺少 Web Locks。请只留一个页面写私人笔记，不要混用旧版页面。新版笔记仍须由本机事务存储确认，存储不可用时不会回退写入。";
const draftRecoveryHelp="请先复制或另存各页未保存的文字，再让其他页停止写入。下方「导出全部笔记」只备份当前已保存的版本。";
const draftChanged="这篇笔记已在其他页面修改或删除。当前编辑框仍保留本页内容；请先复制或另存，再打开最新版本。";
function confirmDraftAction(question,singlePage){
 return confirm(!singlePage?question:draftSinglePage+"\n"+draftRecoveryHelp+"\n\n"+question+" 仅在已确认只有本页写入时继续。");
}
function newDraftId(current){
 const base="local-"+(globalThis.crypto?.randomUUID?.()||Date.now()+"-"+Math.random().toString(36).slice(2));
 let id=base,n=0;
 while(current.some(p=>p.id===id))id=base+"-"+(++n);
 return id;
}
// All current writers (including the explicit single-page mode) use the same
// IDB authority. Never fork back to the legacy array if a lock or IDB fails.
async function changeDrafts(update,attempt,singlePage){
 const unlocked=!hasWebLocks();
 if(unlocked&&!singlePage){
  showDraftNotice("此入口当前无法取得写锁，本次没有写入。请先复制当前输入，再重新打开编辑页核对写入模式。");return false;
 }
 const run=async()=>{
  let result,snapshot;
  try{
   const pair=await noteStore.change(old=>{
    if(attempt&&(attempt.cancelled||!attempt.live()))return;
    snapshot=parseDrafts(old);
    if(snapshot.error)return;
    result=update(snapshot.notes);
    // No put for cancellation, conflict or duplicate-only import; in the
    // latter case preserve even the indentation of a legacy backup.
    if(!result.error&&result.notes!==snapshot.notes){
     const next=JSON.stringify(result.notes);
     // The compact portable array must remain importable. Explicit deletes
     // may progressively shrink an already oversize legacy notebook.
     if(result.notes.length>=snapshot.notes.length&&new Blob([next]).size>MAX_NOTE_BACKUP_BYTES){
      result={error:`未保存：全部笔记合并后超过 ${NOTE_BACKUP_MIB} MiB，无法完整备份恢复。请保留输入或原文件，先导出已保存的笔记，再移出部分内容后重试。`};
      return;
     }
     return next;
    }
   },{inspect:true,signal:attempt?.controller?.signal,oncommit:()=>{if(attempt)attempt.committed=true}});
   if(attempt?.cancelled)return false;
   if(snapshot)snapshot.pair=pair;
   if(snapshot?.error){reloadDrafts(snapshot);return false}
   if(!result)return false;
   if(result.error){reloadDrafts(snapshot);showDraftNotice(result.error);return false}
   ++noteReadEpoch;
   reloadDrafts({notes:result.notes,stored:pair.current,pair});
   return true;
  }catch{
   if(!attempt?.cancelled){
    if(draftLoadFailed&&lastNoteSnapshot?.error)showDraftNotice(lastNoteSnapshot.error,lastNoteSnapshot.raw);
    else showDraftNotice("本地存储不可用或空间不足，笔记未保存。请保留当前内容后重试。");
   }
   return false;
  }
 };
 try{
  if(!unlocked)return await (attempt?.controller?
   navigator.locks.request(DRAFT_KEY,{signal:attempt.controller.signal},run):navigator.locks.request(DRAFT_KEY,run));
  return await run();
 }catch{if(!attempt?.cancelled)showDraftNotice("无法取得笔记存储权限，笔记未保存。请稍后重试。");return false}
}
// The legacy export is a plain array of notes. IDs define identity; differing
// object field order alone is not an edit, but differing values are a conflict.
function sameBackupNote(a,b){
 // Both are validated JSON values. Walk iteratively so a deep unknown
 // extension cannot throw from JSON.stringify and hide the rescue buttons.
 const pending=[[a,b]];
 while(pending.length){
  const [x,y]=pending.pop();if(x===y)continue;
  if(!x||!y||typeof x!=="object"||typeof y!=="object"||Array.isArray(x)!==Array.isArray(y))return false;
  const keys=Object.keys(x);if(keys.length!==Object.keys(y).length)return false;
  for(const k of keys){if(!Object.hasOwn(y,k))return false;pending.push([x[k],y[k]])}
 }
 return true;
}
function planDraftImport(current,incoming,approved){
 return ZXNoteLinks.importPlan(current,incoming,approved,sameBackupNote);
}
function importCounts(plan){
 return `新增 ${plan.added} 篇，重复 ${plan.duplicates} 篇，冲突 ${plan.conflicts} 篇`+(plan.blocked?`，新增笔记中有 ${plan.blocked} 条关联因目标冲突或未获准恢复而暂停`:"")+(plan.skipped?`，因并发删除跳过 ${plan.skipped} 篇`:"");
}
// Recovery is a read-only view of two independently observed stores. Its
// controls live INSIDE the private editor and disappear on route departure.
const noteRecoveryMarkup=`<section id="noteLegacyRecovery" class="notice" style="overflow-wrap:anywhere" aria-labelledby="noteRecoveryHeading" hidden>
 <h3 id="noteRecoveryHeading">核对升级前后的笔记</h3>
 <p id="noteLegacySummary" role="status"></p>
 <div class="editor-buttons"><button class="smallbutton" type="button" id="noteCurrentRaw">下载新版权威笔记</button><button class="smallbutton" type="button" id="noteLegacyRaw">下载旧版笔记副本</button></div>
 <p id="noteLegacyHelp"></p>
 <div id="noteConflictPreview" hidden><label for="noteLegacyConflict">查看同 ID 的旧稿（输入序号）</label><input type="number" id="noteLegacyConflict" value="1" min="1" step="1">
 <p id="noteConflictLabel"></p><label for="noteLegacyBody">旧版正文（只读，可复制）</label><textarea id="noteLegacyBody" readonly></textarea></div>
 </section>`;
const sameNotePair=(a,b)=>a===b||!!a&&!!b&&a.authority===b.authority&&a.current===b.current&&a.legacy===b.legacy&&a.legacyUnavailable===b.legacyUnavailable;
function renderNoteRecovery(){
 const panel=document.getElementById("noteLegacyRecovery");if(!panel)return;
 const pair=lastNoteSnapshot?.pair;
 if(sameNotePair(panel.seenPair,pair))return;
 panel.seenPair=pair;
 panel.hidden=!pair||pair.authority==="pre-migration"||(pair.legacy===null&&!pair.legacyUnavailable);
 if(panel.hidden)return;
 const byId=id=>document.getElementById(id),summary=byId("noteLegacySummary"),help=byId("noteLegacyHelp");
 const current=pair.authority==="canonical"&&!draftLoadFailed?drafts:null;
 const old=pair.legacy===null?null:parseDrafts(pair.legacy).notes;
 const portable=(raw,rows)=>{
  if(!rows||/\p{Surrogate}/u.test(raw)||new Blob([raw]).size>MAX_NOTE_BACKUP_BYTES)return false;
  try { return new Blob([JSON.stringify(rows)]).size<=MAX_NOTE_BACKUP_BYTES; } catch {return false}
 };
 const format=(raw,rows)=>portable(raw,rows)?"json":"txt";
 const save=(id,side,stem)=>{
  const button=byId(id);button.hidden=typeof pair[side]!=="string";
  button.onclick=button.hidden?null:async()=>{
   const hash=location.hash;
   try {
    const latest=await readDrafts(true);
    if(byId("noteLegacyRecovery")!==panel||location.hash!==hash)return;
    const raw=latest.pair[side];
    if(!sameNotePair(pair,latest.pair))void refreshNotes();
    if(typeof raw!=="string"||latest.pair.authority==="pre-migration"){
     showDraftNotice("所选笔记版本已不可读取，未生成文件。请保留已有备份，不要清理当前入口。");return;
    }
    const rows=side==="current"?latest.notes:parseDrafts(raw).notes;
    globalThis.ZXDraftStore.downloadRaw(downloadData,raw,stem,format(raw,rows));
   }catch{if(byId("noteLegacyRecovery")===panel&&location.hash===hash)showDraftNotice("未能下载所选笔记版本，两份存储均未改动。请保留当前页面后重试。")}
  };
 };
 save("noteCurrentRaw","current","知行札记-新版权威笔记");
 save("noteLegacyRaw","legacy","知行札记-旧版笔记副本");
 const describe=(name,raw,rows)=>name+"："+(raw===null?"不可读取":rows?rows.length+" 篇":"格式异常，仅供原样保全");
 let text=describe("新版权威库",pair.current,current)+"；"+describe("旧版副本",pair.legacy,old)+"。";
 let conflicts=[];
 if(current&&old){
  const fresh=new Map(current.map(n=>[n.id,n]));
  const unique=old.filter(n=>!fresh.has(n.id)).length;
  conflicts=old.filter(n=>fresh.has(n.id)&&!sameBackupNote(fresh.get(n.id),n));
  text+=(pair.current===pair.legacy?"两份原文完全相同。":"两份原文不同。")+
   `旧版独有 ${unique} 篇，新版独有 ${current.length-old.length+unique} 篇，同 ID 内容不同 ${conflicts.length} 篇，相同记录 ${old.length-unique-conflicts.length} 篇。`;
 }else if(pair.authority!=="canonical")text+="未能核对新库。旧版不是权威版本，可能缺少更新；不能据此恢复整库。";
 else if(pair.legacyUnavailable)text+="旧存储不可访问，无法判断其中是否仍有内容。";
 else if(!old)text+="旧副本损坏，不能作为笔记导入。";
 else text+="新版数据异常；不要用旧副本覆盖它。";
 summary.textContent=text;
 const both="先另存未保存的输入，停止旧页写入。每次下载时重新读取所选原文；两个下载不是同时进行的，不会自动合并或删除。";
 const steps=old&&current&&portable(pair.legacy,old)?"要恢复旧版独有笔记，可将旧版 JSON 选入下方「导入笔记备份」，核对后确认仅新增；同 ID 冲突会跳过。":"请先下载各份可读原文，在本机核对或修复后再处理。";
 help.textContent=both+steps+(conflicts.length?"要保留同 ID 的两个版本，可从下方复制旧稿正文，在空白的「写私人笔记」中另存为新笔记；原笔记不会被替换。":"")+
  "原文为 .txt 或 .utf16le.bin 时仅用于保全，不是可直接导入的备份。未保存、被覆盖或已清除且无备份的文字无法从这里找回。";
 const preview=byId("noteConflictPreview"),index=byId("noteLegacyConflict"),label=byId("noteConflictLabel"),body=byId("noteLegacyBody");
 preview.hidden=!conflicts.length;body.value="";label.textContent="";index.oninput=null;
 if(!conflicts.length)return;
 index.max=String(conflicts.length);index.value="1";
 index.oninput=()=>{
  const i=Number(index.value)-1,n=Number.isInteger(i)?conflicts[i]:null;
  label.textContent=n?`第 ${i+1}/${conflicts.length} 篇 · 旧版标题：${n.title}（ID：${n.id}）`:"请输入有效序号。";body.value=n?.body??"";
 };index.oninput();
}
function setupDraftImport(){
 const input=document.getElementById("draftImport");
 const status=document.getElementById("draftImportStatus");
 input.onchange=async()=>{
  const file=input.files?.[0];
  input.value="";
  if(!file||input.disabled)return;
  input.disabled=true;
  const stillOpen=()=>document.getElementById("draftImport")===input;
  const report=message=>{if(stillOpen())status.textContent=message;else showDraftNotice(message)};
  let completed=false;
  try{
   if(!globalThis.ZXNoteLinks){report("导入已暂停：私人笔记关联校验未加载。原笔记、备份文件均未改动；仍可导出，请重新打开完整网站后再导入。");return;}
   if(!file.size||file.size>MAX_NOTE_BACKUP_BYTES){
    report(`导入失败：请选择非空 UTF-8 JSON 文件，单个文件不超过 ${NOTE_BACKUP_MIB} MiB。未修改现有笔记。`);return;
   }
   report("正在读取本地备份…");
   let incoming;
   try{
    incoming=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer()));
    if(!validDrafts(incoming))throw Error("invalid notes");
   }catch{
    if(stillOpen())report("导入失败：备份不是有效的笔记 JSON 数组，或包含无效笔记、重复 ID。文章草稿文件请到「文章草稿」导入。未修改现有笔记。");
    return;
   }
   if(!stillOpen())return;
   const latest=await readDrafts(true);
   if(!stillOpen())return;
   if(!reloadDrafts(latest)){
    report("导入失败：无法安全读取现有笔记，原始数据未被修改。");return;
   }
   const preview=planDraftImport(drafts,incoming),singlePage=!hasWebLocks();
   if(!confirmDraftAction(`备份中共 ${incoming.length} 篇笔记，预计${importCounts(preview)}。\n按本页读取的版本跳过重复及同 ID 的冲突笔记，不主动覆盖。仅在当前浏览器导入笔记，不含壁纸，也不会上传。\n仅新增本次预览为新增的笔记，保存时重新检查；预览时存在的 ID 不会转为新增，实际新增数不超过预计。确定导入？`,singlePage)){
    report("已取消导入，未修改现有笔记。");return;
   }
   let applied;
   const updated=await changeDrafts(current=>{
    applied=planDraftImport(current,incoming,preview);
    return {notes:applied.notes};
   },null,singlePage);
   completed=updated;
   if(!updated){
    if(stillOpen())report("导入失败：未修改现有笔记，请查看提示后重试。");
    // Retain the storage error (and its original-data download) on navigation.
   }else{
    const changed=importCounts(applied)!==importCounts(preview);
    const result=!singlePage?`导入完成：${importCounts(applied)}。重复和冲突的笔记均已跳过，现有笔记未被覆盖。`:
     `本页已提交导入：${importCounts(applied)}。统计对应本次提交；其他页面之后的修改不在其中。请保留原备份，在只读页核对结果。`;
    report(`${result}${changed?" 已按最新数据重新统计。":""}${applied.skipped?" 若要恢复因并发删除跳过的笔记，请重新选择备份确认。":""}`);
   }
   if(stillOpen()){
    if(!draftLoadFailed&&activeEditor?.note.id&&!sameDraft(drafts.find(d=>d.id===activeEditor.note.id),activeEditor.note)&&updated)showDraftNotice(draftChanged);
    renderDraftManager();
   }else if(updated){
    // Another route may have been opened during the confirmed import.
    if(document.getElementById("posts"))renderList();
    else if(activeEditor)renderDraftManager();
   }
  }catch{
   if(stillOpen())report(completed?"备份已导入，但页面未能刷新；请先保存当前编辑，再重新打开笔记管理。":"导入失败：无法处理此备份文件，未修改现有笔记。");
  }finally{
   if(stillOpen())input.disabled=false;
  }
 };
}
function renderDraftManager(){
 renderNoteRecovery();
 const manager=document.getElementById("draftManager");
 if(!manager)return;
 manager.innerHTML=draftLoadFailed?'<p class="muted">本地笔记暂时无法读取。</p>':drafts.length?
  drafts.map(d=>`<div class="draft-row"><a href="#post/${encodeURIComponent(d.id)}">${esc(d.title)}</a><a class="smallbutton" href="#write/${encodeURIComponent(d.id)}">编辑</a><button class="smallbutton danger" data-delete="${esc(d.id)}">删除</button></div>`).join("")+'<button class="smallbutton" id="export">导出全部笔记</button>':
  '<p class="muted">还没有本地笔记。</p>';
 document.querySelectorAll("[data-delete]").forEach(b=>{
  const shown=drafts.find(d=>d.id===b.dataset.delete);
  b.onclick=async()=>{
   const singlePage=!hasWebLocks();
   if(!shown||b.disabled||!confirmDraftAction("确定删除这篇本地笔记？",singlePage))return;
   b.disabled=true;
   const removed=await changeDrafts(current=>{
    if(!sameDraft(current.find(d=>d.id===shown.id),shown))return {error:draftConflict};
    return {notes:current.filter(d=>d.id!==shown.id)};
   },null,singlePage);
   if(document.getElementById("draftManager")!==manager)return;
   if(removed&&singlePage){
    document.getElementById("saveStatus").textContent="本页已提交删除。当前编辑框的文字仍可复制或另存，请核对结果。";
    renderDraftManager();
   }else if(removed&&activeEditor?.note.id===shown.id)location.hash="write";
   else renderDraftManager();
  };
 });
 document.getElementById("export")?.addEventListener("click",async()=>{
  const snapshot=await readDrafts(true);
  if(document.getElementById("draftManager")!==manager)return;
  if(!reloadDrafts(snapshot)){renderDraftManager();return}
  try{
   // Do not pretty-print: indentation in nested legacy fields can dwarf the
   // stored JSON. Never slice records, tags, unknown fields or source text.
   const json=JSON.stringify(drafts),file=new Blob([json],{type:"application/json"});
   if(file.size>MAX_NOTE_BACKUP_BYTES){
    showDraftNotice(`未生成普通备份：完整文件超过 ${NOTE_BACKUP_MIB} MiB 的导入上限。原笔记未改动，可下载完整原始数据在本机另存；不要清理当前浏览器。`,snapshot.stored);
   }else downloadData(file,"知行札记-本地笔记.json");
  }catch{
   showDraftNotice("未能生成笔记备份。原笔记未改动；请另存原始数据，不要清理当前浏览器。",snapshot.stored);
  }
  renderDraftManager();
 });
}
// Reader-facing discovery is a static catalogue. The notebook has its own
// explicitly private search and archive; publication drafts live in another store.
const isNotebook=page=>page==="notebook"||page==="notearchive";
const listPages=["home","articles","notebook"];
const scopes={public:{category:"全部",query:"",tag:""},private:{category:"全部",query:"",tag:""}};
let listScope="public",studioController=null;
// A Web Lock orders callbacks, not the localStorage caches of different
// renderer processes. The shelf's single authoritative record is read/changed
// inside IndexedDB transactions. Store only IDs, never visits or article data.
const LATER_KEY="zx-read-later-v1",LATER_DB="zx-read-later-v2",LATER_STORE="shelf",LATER_RECORD="ids";
const publicArticles=new Map(initial.map(p=>[p.id,p]));
const laterReadError="无法读取本机收藏，未改动原数据。请检查浏览器的本地存储后刷新。";
let later={loading:true},laterReadEpoch=0,laterChannel=null;
function laterIds(value){
 if(!Array.isArray(value)||!value.every(id=>typeof id==="string"&&id.length)||new Set(value).size!==value.length)
  throw Error("invalid shelf");
 return new Set(value);
}
function legacyLater(){
 const raw=localStorage.getItem(LATER_KEY);
 return {ids:laterIds(raw===null?[]:JSON.parse(raw)),legacyRaw:raw};
}
// A read of a site that never used the shelf must not create a new database
// or migrate any old data. Abort the initial version upgrade on read-only open.
function openLater(write){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open(LATER_DB,1);let absent=false,blocked=false;
  req.onupgradeneeded=()=>{
   if(!write||blocked){absent=!write;req.transaction.abort();return}
   req.result.createObjectStore(LATER_STORE);
  };
  req.onblocked=()=>{blocked=true;reject(Error("shelf database blocked"))};
  req.onerror=()=>absent&&req.error?.name==="AbortError"?resolve(null):reject(req.error);
  req.onsuccess=()=>{
   const db=req.result;
   if(blocked){db.close();return}
   db.onversionchange=()=>db.close();
   resolve(db);
  };
 });
}
async function laterTransaction(change){
 const db=await openLater(!!change);
 if(!db)return legacyLater();
 try{
  return await new Promise((resolve,reject)=>{
   const tx=change?db.transaction(LATER_STORE,"readwrite",{durability:"strict"}):db.transaction(LATER_STORE,"readonly");
   const store=tx.objectStore(LATER_STORE);
   let result,problem;
   tx.oncomplete=()=>resolve(result);
   tx.onabort=()=>reject(problem||tx.error||Error("shelf transaction aborted"));
   const req=store.get(LATER_RECORD);
   req.onsuccess=()=>{
    try{
     // An existing empty array is authoritative too. Never re-import an
     // old v1 snapshot after the user removes their last saved article.
     result=req.result===undefined?legacyLater():{ids:laterIds(req.result)};
     if(change?.active()){
      const changed=change.apply(result.ids);
      if(changed){
       store.put([...result.ids],LATER_RECORD);
       result.changed=true;
      }
     }
    }catch(error){problem=error;tx.abort()}
   };
  });
 }finally{db.close()}
}
async function readLater(){try{return await laterTransaction()}catch{return {error:laterReadError}}}
function laterEqual(a,b){
 return a.loading===b.loading&&a.error===b.error&&a.ids?.size===b.ids?.size&&
  (!a.ids||[...a.ids].every(id=>b.ids.has(id)));
}
const laterStatus='<p class="note-help later-status" id="laterStatus" role="status" aria-atomic="true"></p>';
function laterControl(p){
 const saved=!!later.ids?.has(p.id),action=later.loading?"正在核对收藏":later.error?"收藏暂不可用":saved?"取消收藏":"加入收藏";
 return {saved,action,label:action+"：《"+p.title+"》"};
}
function laterButton(p){
 const {saved,action,label}=laterControl(p);
 return `<button type="button" class="smallbutton later-toggle" data-later="${esc(p.id)}" aria-label="${esc(label)}" ${later.error||later.loading?"disabled":`aria-pressed="${saved}"`}>${action}</button>`;
}
function updateLaterButtons(){
 for(const b of document.querySelectorAll("button[data-later]")){
  const p=publicArticles.get(b.dataset.later);if(!p)continue;
  const {saved,action,label}=laterControl(p);
  b.disabled=!!(later.error||later.loading);b.textContent=action;b.setAttribute("aria-label",label);
  if(later.error||later.loading)b.removeAttribute("aria-pressed");else b.setAttribute("aria-pressed",saved);
 }
}
function laterMessage(message=""){
 const node=document.getElementById("laterStatus");if(node)node.textContent=later.error||message||(later.loading?"正在核对本机收藏…":"");
}
function missingLater(){return [...(later.ids||[])].filter(id=>!publicArticles.has(id))}
function renderLater(){
 const box=document.getElementById("laterEntries"),focus=document.activeElement;
 // Rebuild only the shelf, restoring the same control or its nearest neighbor.
 const links=()=>[...box.querySelectorAll("a.post,button")];
 const before=links(),i=before.indexOf(focus);
 const cards=[];
 for(const p of initial)if(later.ids?.has(p.id))cards.push(post(p,cards.length));
 const missing=missingLater().length;
 document.getElementById("laterCount").textContent=later.error||later.loading?"":cards.length+" 篇文章";
 box.innerHTML=later.error||later.loading?"":(cards.length?'<div class="post-list">'+cards.join("")+'</div>':'<p class="empty">还没有可阅读的收藏。到<a class="back" href="#articles">文章目录</a>挑一篇吧。</p>')+
  (missing?`<p class="note-help">有 ${missing} 条收藏不在当前公开目录中。<button class="smallbutton" type="button" id="clearMissingLater">移除失效收藏</button></p>`:"");
 if(i>=0){
  const after=links();
  const same=after.find(b=>b.tagName===focus.tagName&&(focus.hasAttribute("data-later")?b.dataset.later===focus.dataset.later:
   focus.hasAttribute("href")?b.getAttribute("href")===focus.getAttribute("href"):b.id===focus.id));
  (same||after[Math.min(i,after.length-1)]||document.getElementById("laterHeading")).focus();
 }
}
async function refreshLater(message=""){
 if(!document.getElementById("laterStatus"))return;
 const ticket=++laterReadEpoch,visit=view;
 const next=await readLater();
 // A late async reader may not overwrite newer results or another route.
 if(ticket!==laterReadEpoch||view!==visit||!document.getElementById("laterStatus"))return;
 const changed=!laterEqual(later,next);later=next;
 const restore=view.laterRestore,ownsFallback=restore&&document.activeElement===restore.focus;
 if(changed){if(view.page==="later")renderLater();else updateLaterButtons()}
 // A stale shelf can initially focus a heading OR a neighboring card. If
 // the missing target comes back in the transaction read, restore it only
 // while the user still owns that exact fallback focus (check before redraw).
 if(restore&&!next.error){
  delete view.laterRestore;
  if(ownsFallback){
   const cards=[...document.querySelectorAll("#laterEntries a.post")];
   const card=cards.find(a=>a.getAttribute("href")===restore.card)||cards[Math.min(restore.index,cards.length-1)];
   if(card){card.focus({preventScroll:true});card.scrollIntoView({block:"nearest"})}
  }
 }
 laterMessage(message);
}
function connectLaterChannel(){
 try{
  laterChannel=new BroadcastChannel(LATER_DB);
  laterChannel.onmessage=e=>{if(e.data==="changed")refreshLater()};
 }catch{} // On engines without the channel, activation/route re-reads.
}
el.addEventListener("click",async e=>{
 const b=e.target.closest?.("button[data-later],#clearMissingLater");if(!b||b.disabled)return;
 const p=publicArticles.get(b.dataset.later),clean=b.id==="clearMissingLater";
 if(!clean&&!p)return;
 const add=!clean&&b.getAttribute("aria-pressed")!=="true",obsolete=clean?missingLater():[];
 const visit=view,active=()=>view===visit&&(location.hash||"#home")===visit.hash;
 // Preserve the requested end state rather than blindly toggling the
 // transaction's current value. No-op intents issue no put or notification.
 let message="";
 try{
  if(!hasWebLocks()){laterMessage("当前入口缺少 Web Locks，无法安全更新收藏；已有收藏仍可阅读。");return}
  await navigator.locks.request(LATER_KEY,async ()=>{
   if(!active())return;
   const result=await laterTransaction({active,apply:ids=>{
    const oldSize=ids.size;
    if(clean)obsolete.forEach(id=>ids.delete(id));else if(add)ids.add(p.id);else ids.delete(p.id);
    return ids.size!==oldSize;
   }});
   if(result.changed){
    // This callback is reached only after IDB's transaction complete event.
    // Retire the old bytes only after commit, and avoid deleting a visibly
    // different legacy value. A cleanup failure cannot undo the new commit.
    let cleanupFailed=false;
    if(result.legacyRaw!=null){
     try{
      if(localStorage.getItem(LATER_KEY)===result.legacyRaw)localStorage.removeItem(LATER_KEY);
      else cleanupFailed=localStorage.getItem(LATER_KEY)!==null;
     }catch{cleanupFailed=true}
    }
    try{laterChannel?.postMessage("changed")}catch{}
    if(cleanupFailed)message="收藏已保存；旧版收藏数据尚未清理，请关闭旧版本页面后核对。";
   }
   if(!message)message=clean?"已移除失效收藏。":add?"已加入稍后阅读。":"已取消收藏。";
  });
 }catch{message="本机存储不可用或空间不足，收藏未更改。请检查浏览器设置后重试。"}
 // Even if the author navigated while a transaction committed, any newly
 // mounted reader view should observe the new authoritative record.
 refreshLater(active()?message:"");
});
function archivePage(records,personal){
 const label=personal?"私人笔记归档":"文章归档";
 return `<section class="page"><h2>${label}</h2><p class="muted">${personal?'仅当前浏览器可见。 <a class="back" href="#notebook">返回私人笔记</a>':'按时间浏览博客中的文章。'}</p>${personal?"":laterStatus}${[...new Set(records.map(p=>p.date.slice(0,7)))].sort().reverse().map(m=>`<h3>${esc(m.replace("-"," 年 "))} 月</h3><div class="post-list">${records.filter(p=>p.date.startsWith(m)).sort((a,b)=>b.date.localeCompare(a.date)).map((p,i)=>post(p,i)).join("")}</div>`).join("")}</section>`;
}
function formatDate(d){return d.replaceAll("-",".")}
function post(p,i,bodyHit=false){const link=`<a class="post" href="#post/${encodeURIComponent(p.id)}"><div class="post-meta"><span class="entry-no" aria-hidden="true">Nº ${String(i+1).padStart(2,"0")}</span><span class="tag">${esc(p.category)}</span><span>${formatDate(esc(p.date))}</span><span>·</span><span>${p.local?"本地笔记":"示例文章"}</span></div><h3>${esc(p.title)}</h3>${bodyHit?'<p class="body-hit"></p>':'<p>'+esc(p.summary)+'</p>'}<div class="post-footer"><span>阅读全文</span><span>${[...recordTags([p])].map(t=>"#"+esc(t)).join("　")}</span></div></a>`;return p.local?link:`<div class="public-post">${link}${laterButton(p)}</div>`}
// Records are replaced (never edited in place) on storage reload. Weak keys
// keep the index local to the live catalogue/note, not persistent or global by ID.
const searchIndexes=new WeakMap();
function searchIndex(p){
 let entry=searchIndexes.get(p);
 if(!entry){
  // The old search joins these fields with literal spaces, without trimming.
  // The space before body also separates any contextual lowercase mappings.
  const prefix=[p.title,p.summary,p.category,...p.tags,""].join(" ").toLowerCase();
  entry={text:prefix+p.body.toLowerCase(),bodyAt:prefix.length};
  searchIndexes.set(p,entry);
 }
 return entry;
}
const splitPair=(s,i)=>i>0&&i<s.length&&/[\uD800-\uDBFF]/.test(s[i-1])&&/[\uDC00-\uDFFF]/.test(s[i]);
// A folded offset isn't necessarily a source offset (İ → i + combining dot).
// Only length-changing bodies need the sparse map; don't build a per-character
// array or rescan a multi-MiB prefix for every new keystroke.
function sourceOffset(s,entry,offset,roundUp){
 if(s.length===entry.text.length-entry.bodyAt)return offset;
 if(!entry.blocks){
  const blocks=[[0,0]];
  for(let i=0,fold=0;i<s.length;){
   let stop=Math.min(s.length,i+1024);
   if(splitPair(s,stop))stop++;
   fold+=s.slice(i,stop).toLowerCase().length;
   blocks.push([stop,fold]);i=stop;
  }
  entry.blocks=blocks;
 }
 const blocks=entry.blocks;
 let lo=0,hi=blocks.length;
 while(hi-lo>1){const m=Math.floor((hi+lo)/2);if(blocks[m][1]<=offset)lo=m;else hi=m}
 let [raw,fold]=blocks[lo];
 while(fold<offset){
  const char=String.fromCodePoint(s.codePointAt(raw));
  fold+=char.toLowerCase().length;
  if(fold>offset&&!roundUp)break;
  raw+=char.length;
 }
 return raw;
}
const graphemes=typeof globalThis.Intl?.Segmenter==="function"?new Intl.Segmenter(undefined,{granularity:"grapheme"}):null;
function clipBoundary(s,entry,i,up){
 if(i<=0||i>=s.length)return Math.max(0,Math.min(i,s.length));
 // The common Chinese/ASCII case is always a grapheme boundary.
 const plain=c=>c>=32&&c<=126||c>=0x4e00&&c<=0x9fff;
 if(plain(s.charCodeAt(i-1))&&plain(s.charCodeAt(i)))return i;
 if(graphemes){
  const part=(entry.segments??=graphemes.segment(s)).containing(i);
  return up&&part.index<i?part.index+part.segment.length:part.index;
 }
 return splitPair(s,i)?i+(up?1:-1):i; // older engines: never split a surrogate pair
}
function appendBodyHit(node,p,entry,offset,length){
 const s=p.body,label=document.createElement("span");
 label.className="hit-label";label.textContent="正文命中";node.append(label," ");
 const start=clipBoundary(s,entry,sourceOffset(s,entry,offset,false),false);
 // Only locate the leading portion of a very long query. The full literal has
 // already matched; neither the query nor the rest of the body goes in the card.
 const shown=Math.min(length,128);
 const end=clipBoundary(s,entry,sourceOffset(s,entry,offset+shown,true),true);
 const stop=clipBoundary(s,entry,Math.min(start+64,end),false);
 if(stop===start){node.append("命中超长字符组合，请打开阅读全文。");return}
 const clipped=stop<end||shown<length;
 if(clipped)label.textContent="正文命中（仅显示关键词开头）";
 const left=clipBoundary(s,entry,start-32,true);
 const right=clipped?stop:clipBoundary(s,entry,stop+48,false);
 const mark=document.createElement("mark");
 mark.textContent=s.slice(start,stop);
 node.append((left?"…":"")+s.slice(left,start),mark,s.slice(stop,right)+(right<s.length?"…":""));
}
// Scope first, then filter. Neither the tag vocabulary nor hits consult the other
// collection. Legacy tags stay exact (incl. case/spaces); blank labels aren't controls.
const listRecords=()=>listScope==="private"?drafts:initial;
function recordTags(records){
 const tags=new Set();
 for(const record of records)for(const label of record.tags)if(label.trim())tags.add(label);
 return tags;
}
function refreshTagOptions(){
 const select=document.getElementById("tagFilter"),options=recordTags(listRecords());
 select.innerHTML="";
 function append(value,text){
  const option=document.createElement("option");option.value=value;option.textContent=text;select.append(option);
 }
 append("","全部标签");
 for(const label of options)append(label,"#"+label);
 // A cross-tab deletion must not silently broaden a user's active search.
 if(tag&&!options.has(tag))append(tag,"已无记录：#"+tag);
 select.value=tag;
}
function mountList(){
 el.innerHTML=listPage(view.page==="home",isNotebook(view.page));
 const search=document.getElementById("search"),select=document.getElementById("tagFilter");
 document.querySelectorAll(".chip").forEach(b=>b.onclick=()=>{category=b.dataset.cat;renderList()});
 search.value=query;search.oninput=()=>{query=search.value;renderList()};
 if(view.page==="notebook"){mountExcerptReview();mountLinkReview()}
 refreshTagOptions();select.onchange=()=>{tag=select.value;renderList()};
 document.getElementById("clearFilters").onclick=()=>{
  category="全部";query="";tag="";search.value="";refreshTagOptions();renderList();search.focus();
 };
 renderList();
}
function renderList(){
 const target=document.getElementById("posts");if(!target)return;
 const needle=query.toLowerCase(),cards=[],hits=[];
 for(const p of listRecords()){
  if(tag&&!p.tags.includes(tag))continue;
  if(category!=="全部"&&!(category==="本地笔记"?p.local:p.category===category))continue;
  let bodyHit=false;
  if(needle){
   const entry=searchIndex(p),first=entry.text.indexOf(needle);
   if(first<0)continue;
   const at=first>=entry.bodyAt?first:entry.text.indexOf(needle,entry.bodyAt);
   if(at>=0){bodyHit=true;hits.push({p,entry,offset:at-entry.bodyAt})}
  }
  cards.push(post(p,cards.length,bodyHit));
 }
 target.innerHTML=cards.length?cards.join(""):'<div class="empty">没有找到匹配的'+(listScope==="private"?"笔记":"文章")+'。试试其他标签、分类或关键词，也可以清空筛选。</div>';
 // Snippet/source/query text is never parsed as HTML or Markdown.
 if(hits.length)target.querySelectorAll(".body-hit").forEach((node,i)=>{
  const {p,entry,offset}=hits[i];appendBodyHit(node,p,entry,offset,needle.length);
 });
 document.getElementById("count").textContent=cards.length+(listScope==="private"?" 篇笔记":" 篇文章");
 document.querySelectorAll(".chip").forEach(b=>{b.classList.toggle("active",b.textContent===category);b.setAttribute("aria-pressed",b.textContent===category)});
}
// Original sticker drawing, inline so the cover does not need another request.
const nightScout=`<svg viewBox="0 0 136 112" aria-hidden="true" focusable="false" class="scout"><g stroke="#443451" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path fill="#fdf4db" d="M32 21 31 5l18 12q15-5 33 1L99 5l-1 23q10 13 4 32-5 17-24 19l7 16-39 3 4-16Q21 80 21 57q-2-21 11-36Z"/><path fill="#eda3a9" stroke="none" d="m35 14 0 10 8-5Zm57 1-8 6 8 3Z"/><path fill="none" d="M37 45q5-6 10 0m15-3q4-6 9-1m-20 9q4 6 8-1"/><path fill="#ebaabc" stroke="none" d="M32 50q5-4 10 0-5 5-10 0Zm34-2q5-4 10 0-5 5-10 0Z"/><path fill="#849ebe" d="m36 72 52-7 2 8-20 5 16 12-10 6-16-15-18 2Z"/><path fill="#fac663" d="m112 25 2 5 6 1-5 4 1 5-5-3-5 2 1-6-4-3 6-1Z"/></g></svg>`;
function listPage(home,personal=false){return (home?`<section class="hero"><div class="hero-inner"><div class="folio-label"><span>FIELD JOURNAL</span><i></i> VOL. 01</div><h2>把喜欢的事，<br><em>写进手账。</em></h2><p>从实验室的灵感，到片尾曲响起的那一刻。这里收藏科研、技术与平凡日子里的小事。</p><a class="hero-link" href="#articles">翻开文章目录 <span aria-hidden="true">↗</span></a></div><div class="cover-print" aria-hidden="true"><div class="print-window"><span class="print-mark">✦</span></div><div class="print-caption"><b>图记 / 01</b><span>FROM MY LITTLE WORLD</span></div>${nightScout}</div></section>`:"")+`<section class="list-wrap"><div class="index-heading"><div class="folio-label"><span>NOTE INDEX</span><i></i> 目录</div><div class="section-title"><h2>${personal?"我的私人笔记":home?"最近文章":"全部文章"}</h2><span id="count" role="status" aria-atomic="true"></span></div></div>${personal?'<p class="note-help">仅保存在当前浏览器，不进入文章目录、草稿箱或公开归档。</p><div class="studio-actions"><a class="primary" href="#write">写私人笔记</a><a class="smallbutton" href="#notearchive">私人归档</a></div>'+excerptReviewMarkup+'<details id="noteLinkReview"></details>':laterStatus}<div class="filters"><div class="chips">${categories.slice(0,-1).map(c=>`<button class="chip" data-cat="${c}">${c}</button>`).join("")}</div><div class="topic-filters"><label for="tagFilter">标签</label><select id="tagFilter"></select><input class="search" id="search" type="search" placeholder="${personal?"搜索私人笔记":"搜索文章"}…" aria-label="${personal?"搜索私人笔记":"搜索文章"}"><button type="button" class="smallbutton" id="clearFilters">清空筛选</button></div></div><div id="posts" class="post-list"></div></section>`}
// Only the vetted local renderer may produce HTML. Missing assets or any
// whole-note rendering error leave a visible text-only view, never a write.
function showRenderStatus(target,text){
 // Keep UI copy outside the source (including selection, backup and DOM text).
 let status=target.previousElementSibling;
 if(!status?.classList.contains("render-status")){
  if(!text)return;
  status=document.createElement("p");status.className="render-status note-help";
  status.setAttribute("role","status");target.before(status);
 }
 if(status.textContent!==text)status.textContent=text;
 status.hidden=!text;
}
function showNoteBody(target,source,withChapters=false,publicArticle,draftProof=false){
 const feedback={},headingStarts=publicArticle?[]:undefined,codeBlocks=publicArticle?[]:undefined;
 const bibliography=(publicArticle || draftProof)?{}:undefined;
 // A reopened proof may now have no markers or be source-only.
 if(draftProof)target.parentElement.querySelector(".bib-report")?.remove();
 let text;
 try{
  target.innerHTML=globalThis.ZXNote.render(source,feedback,headingStarts,codeBlocks,bibliography);
  text=[feedback.math,feedback.longMath,feedback.code].filter(Boolean).join(" ");
  if(bibliography && !globalThis.ZXBibliography && source.includes("{{"))text+=" 文献核对未加载，保留原写法。";
  target.classList.toggle("source-only",false);
 }catch{
  target.textContent=source;
  target.classList.toggle("source-only",true);
  text=feedback.whole||"排版暂不可用，整篇显示纯文本原文，正文未截断。";
  if(bibliography && source.includes("{{"))text+=" 文献标记尚未核对。";
  if(withChapters)text+=" 纯文本模式没有章节目录，可用浏览器的页内查找定位。";
 }
 showRenderStatus(target,text);
 if(codeBlocks?.length&&!target.classList.contains("source-only"))globalThis.ZXChapters?.mountCodeCopy?.(target,codeBlocks);
 if(bibliography && !target.classList.contains("source-only"))globalThis.ZXBibliography?.mount(target,bibliography);
 if(withChapters)return globalThis.ZXChapters?.mount(target,source.length,publicArticle,headingStarts);
}
// A different tab can release its lock WHILE the native dialog is open. On a
// leave attempt, withdraw only the queued write; keep the input for "stay".
// Only pagehide confirms that the document actually left.
function warnDocumentExit(event){event.preventDefault();event.returnValue=true}
function guardEditorExit(form,atRisk,withdraw,discard){
 let armed=false;
 function warn(event){
  if(!atRisk())return;
  withdraw();
  // Saving an unchanged existing form can queue, too. After withdrawal there
  // is nothing to lose; do not ask the browser to show a confirmation.
  if(atRisk())warnDocumentExit(event);
 }
 function departed(event){
  if(!atRisk())return;
  discard();stop();
  // A cached DOM can come back without a fresh script run. A confirmed exit
  // must return to stored/empty fields, not our discarded DOM or queued save.
  if(event.persisted)window.addEventListener("pageshow",()=>route(true),{once:true});
 }
 function sync(){
  const needed=!!atRisk();
  if(needed===armed)return;
  if(needed){window.addEventListener("beforeunload",warn);window.addEventListener("pagehide",departed);armed=true}
  else stop();
 }
 function stop(){
  if(!armed)return;
  window.removeEventListener("beforeunload",warn);window.removeEventListener("pagehide",departed);armed=false;
 }
 form.addEventListener("input",sync);form.addEventListener("change",sync);
 sync();
 return {sync,stop};
}
// Per-history-entry reading positions live only in this tab. History receives an
// opaque token, never notes, form content, filters or titles. New visits start fresh.
const visitCache=new Map();
let view=null,sequence=0,openedCard=null,topicJump=null;
let readerControls=null,excerptTrip=null,linkPanel=null,linkAttempt=null;
function openPrivateVisit(owner,target,focus,live,report){
   if(!live())return;
   if(!historyAPI){report("浏览器无法保留返回位置，未跳转。");return}
   if(forwardDraftAtRisk()||!roomForPrivateVisit()){
    report("尚有未保存的编辑。请先用浏览器历史返回原编辑页，保存或明确取消后再打开关联。原输入未改动。");return;
   }
   const expected={id:target.id,key:ZXNoteLinks.meta(target)?.key};
   if(!ZXNoteLinks.matches(target,expected))return;
   owner.linkFocus=focus;
   const key=visitSession+"-"+(++sequence),hash="#notelink";
   const child={key,hash,y:0,trip:{...expected,origin:owner.key}};
   // The address and history.state contain neither endpoint nor relationship.
   // Only this live document knows which incarnation was explicitly selected.
   try{historyAPI.pushState({zxVisit:key},"",hash)}catch{
    report("浏览器无法保留返回位置，未跳转。");return;
   }
   visitCache.set(key,child);void route();
}
function mountLinkReview(){
 const owner=view,box=document.getElementById("noteLinkReview"),api=globalThis.ZXNoteLinks;
 if(!box)return;
 if(!api?.mountReview){box.textContent="断链核对未加载。";return}
 const live=()=>view===owner&&box.isConnected&&location.hash===owner.hash&&(!historyAPI||historyAPI.state?.zxVisit===owner.key);
 const state=owner.linkReview??={};
 const review=api.mountReview(box,state,{
  live,read:()=>({rows:drafts,error:draftLoadFailed}),same:sameBackupNote,
  open:(target,focus,report)=>openPrivateVisit(owner,target,focus,live,report),
  cancel(){
   if(!linkAttempt)return true;
   if(linkAttempt.committed)return false;
   linkAttempt.cancelled=true;linkAttempt.controller.abort();return true;
  },
  async save(job,selected){
   if(!live()||!selected()||linkAttempt)return "操作未执行，请重新核对。";
   const single=!hasWebLocks();
   if(single&&!confirmDraftAction("仅修改预览中的这一条关联？",true))return "已取消，未修改关联。";
   const attempt=linkAttempt={live:()=>live()&&selected(),controller:new AbortController(),cancelled:false};
   const ok=await changeDrafts(rows=>api.repair(rows,job,sameBackupNote),attempt,single);
   if(linkAttempt===attempt)linkAttempt=null;
   if(!live()||attempt.cancelled)return "已取消，未修改关联。";
   refreshTagOptions();renderList();document.getElementById("excerptReview")?.refresh();
   return ok?(job.dst?"已更换这一条关联，正文未改动。":"已解除这一条关联，正文未改动。"):(draftNoticeText.textContent||"关联未保存，请重新核对。");
  }
 });
 box.refresh=review.refresh;box.returnControl=review.focus;
}
function mountPrivateLinks(record){
 const owner=view,box=document.getElementById("noteLinks"),api=globalThis.ZXNoteLinks;
 if(!box)return;
 if(!api){box.textContent="私人笔记关联校验未加载，无法建立或打开关联。原笔记仍可阅读及导出。";return}
 const state=owner.links??={};
 const live=()=>view===owner&&box.isConnected&&location.hash===owner.hash&&(!historyAPI||historyAPI.state?.zxVisit===owner.key);
 linkPanel=api.mount(box,drafts,record,state,{
  live,same:sameBackupNote,open(target,focus){
   openPrivateVisit(owner,target,focus,live,s=>box.querySelector('[role=status]').textContent=s);
  },
  async mutate(src,dst,remove){
   if(!live()||linkAttempt)return;
   const single=!hasWebLocks();
   if((single||remove)&&!confirmDraftAction(remove?"只解除这条关联？两篇笔记正文均保留。":"确认建立这条关联？",single))return;
   const attempt=linkAttempt={live,controller:new AbortController(),cancelled:false};
   let unchanged=false;
   const ok=await changeDrafts(rows=>{
    const r=api.edit(rows,src,dst,remove,(a,b)=>!!a&&!!b&&sameBackupNote(a,b));unchanged=r.notes===rows;return r;
   },attempt,single);
   if(linkAttempt===attempt)linkAttempt=null;
   if(!live())return;
   state.selected=null;
   if(ok){
    state.open=false;state.message=remove?"已解除关联，笔记正文未改动。":unchanged?"这条关联已存在。":"已建立关联，可从目标笔记查看来源。";
    owner.relationFocus="status";
    await route(true);
   }else{
    state.message=draftNoticeText.textContent||"关联未保存。请核对最新笔记，重新选择后再试。";
    box.querySelector('[role=status]').textContent=state.message;
    // Reload any competing snapshot even if changeDrafts already observed it.
    await route(true);
   }
  }
 });
}
function returnFromLink(){
 const parent=visitCache.get(view?.trip?.origin),nav=window.navigation;
 if(!parent||!historyAPI||historyAPI.state?.zxVisit!==view.key)return;
 if(nav&&parent.entryKey){
  if(nav.entries().some(e=>e.sameDocument&&e.key===parent.entryKey))nav.traverseTo(parent.entryKey).finished.catch(()=>{});
 }else historyAPI.back(); // entry was explicitly pushed immediately after its origin
}
// A private-note extension, never parsed as Markdown. Unrecognized imports
// remain untouched and exportable; do not interpret unknown schemas as URLs.
function literalExcerpt(record){
 const x=record?.excerpt;
 return x?.v===1 && ["articleId","title","text"].every(k=>typeof x[k]==="string"&&x[k].length>0&&x[k].length<=MAX_NOTE_BACKUP_BYTES)
   && !Array.isArray(x)?x:null;
}
// A quote with readable text but incomplete provenance is still useful. Never
// interpret a future schema or guess its source from title, URL or note ID.
function reviewExcerpt(note){
 const x=note?.excerpt;
 if(!x||Array.isArray(x)||typeof x!=="object"||typeof x.text!=="string"||!x.text)return null;
 return {text:x.text,title:typeof x.title==="string"?x.title:"",source:literalExcerpt(note)?.articleId??null};
}
function excerptGroups(notes,onlyKey=null){
  const map=new Map();
  // Long imported labels must not fill a native menu. Original titles/text
  // remain intact in the private row; menu ordinals also distinguish duplicates.
  const short=s=>s.length<=80?s:s.slice(0,48)+"…"+s.slice(-24);
  for(const note of notes){
   const x=reviewExcerpt(note);if(!x)continue;
   // Keep even title-identical unverified entries separate when the saved
   // source key itself is missing; note identity is not an article identifier.
   const key=x.source===null?"note:"+note.id:"source:"+x.source;
   if(onlyKey!==null&&key!==onlyKey)continue;
   if(!map.has(key)){
    const article=x.source!==null?publicArticles.get(x.source):null;
    const label=article?short(article.title)+" · "+short(article.id):x.source!==null?short(x.title||"未记录篇名")+" · "+short(x.source)+"（来源待核对）":
      short(x.title||"未记录篇名")+" · 来源不完整（单条笔记："+short(note.title||"未命名")+"）";
    map.set(key,{key,article,label,notes:[]});
   }
   map.get(key).notes.push({note,x});
  }
  return [...map.values()];
}
const excerptReviewMarkup=`<details id="excerptReview" class="excerpt-review"><summary>按来源回顾摘录</summary>
 <p class="note-help">按摘录时保存的文章标识归组，不受下方笔记筛选影响。这里只回顾，不修改笔记。</p>
 <label for="excerptSource">来源文章</label><select id="excerptSource"></select>
 <p id="excerptGroupStatus" role="status" aria-atomic="true"></p><div id="excerptSourceInfo"></div>
 <button id="excerptExport" type="button" class="smallbutton" hidden>导出本组摘录（Markdown）</button>
 <section id="excerptExportPanel" aria-labelledby="excerptExportHeading" hidden><h3 id="excerptExportHeading">核对读书笔记</h3>
 <p id="excerptExportScope"></p><p id="excerptExportSample" class="note-help"></p>
 <label><input id="excerptExportThoughts" type="checkbox"> 同时导出我的私人想法</label>
 <p id="excerptExportPrivacy"></p><div class="studio-actions">
 <button id="excerptExportConfirm" type="button" class="primary">确认下载 Markdown</button><button id="excerptExportCancel" type="button" class="smallbutton">取消导出</button></div></section>
 <p id="excerptExportStatus" role="status" aria-atomic="true"></p><div id="excerptPages" hidden><label for="excerptPage">摘录分页</label><select id="excerptPage"></select></div><div id="excerptReviewRows"></div></details>`;
function mountExcerptReview(){
 const box=document.getElementById("excerptReview"),pick=document.getElementById("excerptSource");
 const status=document.getElementById("excerptGroupStatus"),info=document.getElementById("excerptSourceInfo"),rows=document.getElementById("excerptReviewRows");
 const visit=view,make=(tag,text,cls)=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e};
 const pages=document.getElementById("excerptPages"),pagePick=document.getElementById("excerptPage"),pageSize=12;
 let groups=[],shownKey=null,shownPage=-1;
 const live=()=>!detached&&box.isConnected&&view===visit&&view.page==="notebook"&&location.hash===visit.hash;
 const exporter=globalThis.ZXExcerptExport?.bind({
  live:()=>live()&&box.open,currentKey:()=>visit.reviewKey,
  async read(key){
   const snapshot=parseDrafts(await noteStore.read());
   if(snapshot.error)throw Error("Unreadable notes");
   return excerptGroups(snapshot.notes,key)[0];
  },downloadData,refresh:refreshNotes
 });
 function show(){
  const group=groups.find(g=>g.key===visit.reviewKey);
  const active=document.activeElement,wasLink=info.contains(active),focusedLong=rows.contains(active)&&active.closest(".excerpt-full");
  const nPages=Math.ceil((group?.notes.length||0)/pageSize);
  const page=Math.min(visit.reviewPage||0,Math.max(0,nPages-1));
  // A notebook commit replaces every record object, even for an unrelated
  // new ordinary note. Keep expanded text and keyboard focus only for the
  // same note on the same displayed page in the same source group.
  const samePage=!!group&&group.key===shownKey&&page===shownPage;
  const expanded=new Set(samePage?[...rows.querySelectorAll(".excerpt-full[open]")].map(d=>d.reviewNote):[]);
  let restoreLong=null;
  shownKey=group?.key;shownPage=page;info.replaceChildren();rows.replaceChildren();
  visit.reviewPage=page;pages.hidden=nPages<=1;pagePick.replaceChildren();
  if(nPages>1){
   for(let i=0;i<nPages;i++)pagePick.add(new Option("第 "+(i+1)+" 页",String(i)));
   pagePick.value=String(page);
  }
  status.textContent=draftLoadFailed?"暂时无法读取私人笔记。":group?`共 ${group.notes.length} 条摘录`:visit.reviewKey?"该来源已无可回顾的摘录。":groups.length?"请选择一篇来源文章。":"还没有可回顾的摘录。";
  if(group){
   if(group.article){
    const link=make("a","阅读原文："+group.article.title);
    link.id="excerptOriginal";link.href="#post/"+encodeURIComponent(group.article.id);info.append(link);
   }else info.textContent="来源无法核对，已保留摘录原文；不会跳转到其他文章。";
   const fragment=document.createDocumentFragment();
   for(const {note,x} of group.notes.slice(page*pageSize,(page+1)*pageSize)){
    const row=make("section","","excerpt-review-row");
    row.append(make("h4",note.title||"未命名笔记"),make("p",note.date+" · 摘录时篇名："+(x.title||"未记录"),"note-help"));
    const content=host=>host.append(make("b","原文摘录"),make("blockquote",x.text),
     make("b","我的想法"),make("p",note.body||"尚未填写想法。","excerpt-thought"));
    if(x.text.length+note.body.length<=32768)content(row);
    else {
     const full=make("details","","excerpt-full"),body=make("div","");
     const toggle=make("summary","长摘录：展开全文与想法");
     full.reviewNote=note.id;full.append(toggle,body);row.append(full);
     if(expanded.has(note.id)){full.open=true;content(body)}
     if(samePage&&focusedLong&&focusedLong.reviewNote===note.id)restoreLong=toggle;
     full.ontoggle=()=>{if(!live()||!full.isConnected)return;if(full.open){if(!body.hasChildNodes())content(body)}else body.replaceChildren()};
    }
    fragment.append(row);
   }
   rows.append(fragment);
  }
  exporter?.sync(group);
  if(wasLink)(document.getElementById("excerptOriginal")||pick).focus({preventScroll:true});
  else if(focusedLong)(restoreLong||pick).focus({preventScroll:true});
  else if(active===pagePick&&pages.hidden)pick.focus({preventScroll:true});
 }
 function refresh(){
  if(!live()||!box.open)return;
  groups=excerptGroups(drafts);
  pick.replaceChildren(new Option("选择来源文章",""));
  for(const [i,g] of groups.entries())pick.add(new Option((i+1)+". "+g.label+" · "+g.notes.length+" 条",String(i)));
  const chosen=groups.findIndex(g=>g.key===visit.reviewKey);
  if(chosen>=0)pick.value=String(chosen);
  else if(visit.reviewKey){pick.add(new Option("原先选择的来源（已无摘录）","missing"));pick.value="missing"}
  show();
 }
 pick.onchange=()=>{
  if(!live()||!box.open)return;
  if(pick.value==="missing")return;
  visit.reviewPage=0;visit.reviewKey=(pick.value!==""&&groups[Number(pick.value)]?.key)||null;show();
 };
 pagePick.onchange=()=>{if(live()&&box.open&&!pages.hidden){visit.reviewPage=Number(pagePick.value);show()}};
 box.ontoggle=()=>{
  if(!live())return;
  visit.reviewOpen=box.open;
  if(box.open)refresh();
  else {exporter?.sync(null);groups=[];pick.replaceChildren();pages.hidden=true;pagePick.replaceChildren();rows.replaceChildren();info.replaceChildren();status.textContent=""}
 };
 box.refresh=refresh;box.abandonExport=exporter?.abandon;
 if(visit.reviewOpen){box.open=true;refresh()}
}
function mountExcerpt(before,x,goBack){
 if(!x)return;
 const box=document.createElement("aside"),label=document.createElement("strong"),q=document.createElement("blockquote"),source=document.createElement("div");
 box.className="note-excerpt";label.textContent="原文摘录";q.textContent=x.text;source.append("出处：");
 const article=publicArticles.get(x.source);
 if(article){
  const a=document.createElement("a");a.href="#post/"+encodeURIComponent(article.id);a.textContent=article.title;source.append(a);
  if(x.title!==article.title)source.append("（摘录时篇名："+x.title+"）");
  if(goBack)a.onclick=e=>{if(e.button===0&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey&&goBack())e.preventDefault()};
 }else source.append((x.title||"未记录篇名")+"（来源无法核对，原文已不在公开目录或来源记录不完整）");
 box.append(label,q,source);before.before(box);
}
// The only transfer is between this live public visit and one newly-created
// #write entry. No excerpt, title, bookmark or thought enters browser history.
function forwardDraftAtRisk(){
 const nav=window.navigation,entries=nav?.entries(),index=nav?.currentEntry?.index;
 return [...visitCache.values()].some(v=>(v.unsaved||v.articleInput)&&(!entries||entries.some(e=>e.key===v.entryKey&&e.index>index)));
}
function roomForPrivateVisit(){
 return visitCache.size<64||[...visitCache.values()].some(v=>v!==view&&!v.unsaved&&!v.articleInput);
}
function startExcerpt(article,text){
 if(view?.hash!==(location.hash||"#home")||publicArticles.get(article.id)!==article||excerptTrip)return;
 if(!historyAPI)return "当前浏览器无法保留原阅读位置，未创建笔记。";
 const nav=window.navigation;
 if(forwardDraftAtRisk())return "尚有未保存的编辑。请先用浏览器历史返回原编辑页，保存或明确取消，再来摘录；原输入未改动。";
 if(!roomForPrivateVisit())return "标签页中有多处未保存的编辑。请先保存或取消其中一处，再来摘录。";
 const excerpt={v:1,articleId:article.id,title:article.title,text};
 if(!literalExcerpt({excerpt}))return "这段选区过大，未创建笔记。请缩短选区再试。";
 view.excerptMark=readerControls.capture();
 excerptTrip={from:view.key,excerpt};
 location.hash="write";
 excerptTrip.to=nav?.currentEntry?.key;
 if(!excerptTrip.to){
  const token=visitSession+"-"+(++sequence);
  try{historyAPI.replaceState({...historyAPI.state,zxVisit:token},"");excerptTrip.token=token;}
  catch{excerptTrip=null;} // Never attach selected content to an unverified visit.
 }
}
function returnExcerpt(visit){
 const origin=visitCache.get(visit.excerptOrigin);
 if(visit!==view || visit.hash!==(location.hash||"#home"))return false;
 const nav=window.navigation;
 const unavailable=()=>{if(view===visit){
  const status=document.getElementById("saveStatus");
  if(status)status.textContent=(visit.excerptCommitted?"私人笔记已保存。":"")+"原阅读位置暂不可达；请用浏览器历史返回，不会另开一条历史分支。";
 }};
 if(!origin){unavailable();return true;}
 if(nav && origin.entryKey){
  if(nav.entries().some(e=>e.key===origin.entryKey&&e.sameDocument)){
   nav.traverseTo(origin.entryKey).finished.catch(unavailable);
  }else unavailable();
 }else historyAPI.back(); // This new editor was opened directly from origin.
 return true;
}
// The actual button value is only in this document. Its destination is always
// an unparameterized scoped list; it never writes a tag into the URL/history.
function mountReadingTopics(record){
 const target=document.getElementById("readingTopics"),labels=recordTags([record]);
 if(!labels.size)return;
 const hint=document.createElement("span");
 hint.textContent=record.local?"查看全部同标签笔记：":"查看全部同标签文章：";target.append(hint);
 for(const label of labels){
  const b=document.createElement("button");b.type="button";b.className="topic-button";b.value=label;b.textContent="#"+label;
  b.onclick=()=>{
   const to=record.local?"#notebook":"#articles";
   topicJump={from:view.key,to,tag:label};location.hash=to;
  };
  target.append(b);
 }
}
window.addEventListener("click",e=>{
 const a=e.target?.closest?.('a[href^="#"]');
 openedCard=a&&view&&e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey?
  {from:view.key,to:a.getAttribute("href"),fromLive:(location.hash||"#home")===view.hash&&window.history?.state?.zxVisit===view.key}:null;
});
const visitSession=globalThis.crypto?.randomUUID?.()||Math.random().toString(36);
const historyAPI=window.history;
if(historyAPI&&"scrollRestoration" in historyAPI)historyAPI.scrollRestoration="manual";
function visitKey(){
 const token=historyAPI?.state?.zxVisit;
 if(typeof token==="string"&&(visitCache.has(token)||token===excerptTrip?.token))return token;
 const key=visitSession+"-"+(++sequence);
 try{historyAPI?.replaceState({...historyAPI.state,zxVisit:key},"")}catch{}
 return key;
}
function rememberView(){
 if(!view)return;
 view.y=window.scrollY||0;
 // The native open bit changes on activation, before the queued toggle
 // listener runs. Capture only the outgoing visit's disclosure, never its job.
 const review=view.page==="notebook"&&view.linkReview&&el.querySelector("#noteLinkReview");
 if(review)view.linkReview.open=review.open;
 if(listPages.includes(view.page)){view.category=category;view.query=query;view.tag=tag;scopes[listScope]={category,query,tag}}
 studioController?.dispose?.();
 if(studioController?.snapshot)view.articleInput=studioController.snapshot();
 if(activeEditor)view.unsaved=activeEditor.snapshot();
}
// Only a list reached from a dirty editor owns a return receipt. It holds
// identifiers, not a second copy of the text. Never reopen a same-hash form
// as a substitute for traversing to that particular history entry.
let clearReturnNotice=()=>{};
function listReturnNotice(previous,neighbor,directClick){
 const list=view;
 if(![...listPages,"later","archive","notearchive","studio"].includes(list.page)&&!(list.page==="post"&&list.noteScoped))return;
 const nav=window.navigation;
 let receipts=list.editReturns||[];
 if(previous!==list&&neighbor&&(previous?.unsaved||previous?.articleInput)){
  const old=receipts.find(r=>r.visit===previous.key);
  const back=Number.isInteger(previous.index)&&Number.isInteger(list.index)?
   previous.index<list.index:!!(directClick||old?.back);
  const receipt={visit:previous.key,entry:previous.entryKey,back};
  // Only one neighbor per side. A new forward branch replaces the old
  // forward receipt, never the still-reachable draft behind this list.
  receipts=list.editReturns=[receipt,...receipts.filter(r=>r!==old&&r.back!==back)];
 }
 const entries=nav?.entries()||[];
 const exact=r=>r.entry&&entries.some(e=>e.key===r.entry&&e.sameDocument);
 const target=receipts.find(r=>{
  const s=visitCache.get(r.visit);
  return (s?.unsaved||s?.articleInput)&&(r.entry?s.entryKey===r.entry&&exact(r):
   r.back||previous?.key===r.visit||(previous===list&&list.shownReturn===r));
 });
 // A storage-driven redraw may keep the receipt already shown, not bring
 // back an unverified forward branch that disappeared on reentering the list.
 list.shownReturn=target;
 if(!target)return;
 const source=visitCache.get(target.visit);
 // With no Navigation API we know Back only for a fresh, directly clicked
 // list entry. Do not guess a direction for an unknown/multi-step traversal.
 const canReturn=!!(target.entry||target.back);
 const kind=source.page==="write"?"私人笔记":"文章草稿";
 el.insertAdjacentHTML("afterbegin",`<aside id="returnNotice" class="notice" tabindex="-1" aria-labelledby="returnRisk"><p id="returnRisk">${kind}有未保存的修改，只暂留在此标签页。刷新或关闭会丢失这些修改。${source.page==="write"&&source.unsaved.base?.id?"若原笔记已在其他页更改或删除，返回后仍可复制本页文字；不会覆盖其他版本。":""}</p>${canReturn?'<button type="button" class="smallbutton" id="returnEdit">返回编辑</button>':'请使用浏览器历史返回原编辑页，再保存。'}</aside>`);
 const box=document.getElementById("returnNotice"),button=document.getElementById("returnEdit");
 const live=()=>view===list&&historyAPI?.state?.zxVisit===list.key&&box.isConnected;
 if(button)button.onclick=()=>{
  if(!live()||button.disabled)return;
  button.disabled=true;
  if(target.entry&&nav.entries().some(e=>e.key===target.entry&&e.sameDocument)){
   nav.traverseTo(target.entry).finished.catch(()=>{if(live())button.disabled=false});
  }else if(!target.entry&&target.back)historyAPI.back();
  else button.disabled=false;
 };
 const warn=e=>{if(live())warnDocumentExit(e)};
 window.addEventListener("beforeunload",warn);
 clearReturnNotice=()=>{window.removeEventListener("beforeunload",warn);box.remove();clearReturnNotice=()=>{}};
 return box;
}
// A genuine document departure is not an in-page route. A BFCache return
// must not resurrect any other parked visit after the user has left.
window.addEventListener("pagehide",()=>{
 clearReturnNotice();excerptTrip=null;document.getElementById("excerptReview")?.abandonExport?.();
 for(const v of visitCache.values()){delete v.excerptOrigin;delete v.excerptCommitted;delete v.excerptMark;delete v.unsaved;delete v.articleInput;delete v.editReturns;delete v.shownReturn}
});
// Ignore obsolete hashchange events during fast switches. No transition callback
// mounts, removes or disables a view. Storage refreshes do not navigate.
let routeEpoch=0,noteReadEpoch=0,detached=null;
async function route(refresh=false){
 const hash=location.hash||"#home";
 const eventHash=url=>url?.includes("#")?url.slice(url.indexOf("#")):"#home";
 if(refresh?.newURL&&eventHash(refresh.newURL)!==hash)return;
 const ticket=++routeEpoch;
 if(!detached&&refresh!==true&&view?.hash===hash&&studioController?.keepLive?.()!==false){
  const token=historyAPI?.state?.zxVisit;
  // Back may return to this entry before a cancel's departure event even
   // mounts the next page. A disposed editor is not a valid live view:
   // remount from storage/empty fields instead of reviving discarded input.
   if((!historyAPI||token===view.key)&&(!activeEditor||activeEditor.keepLive()))return;
  if(!token&&(activeEditor?.keepLive()||studioController?.keepLive?.())){
   // A fresh same-URL entry may retain the live editor/selection. An article
   // must NOT inherit the old entry's origin: an intermediate hash may now
   // precede it, so history.back() would land somewhere else.
   try{historyAPI.replaceState({...historyAPI.state,zxVisit:view.key},"");view.entryKey=window.navigation?.currentEntry?.key;view.index=window.navigation?.currentEntry?.index}catch{}
   return;
  }
 }
 const names={later:"稍后阅读",home:"首页",articles:"文章",projects:"项目",archive:"归档",about:"关于",write:"写私人笔记",post:"文章",notebook:"私人笔记",notearchive:"私人归档",studio:"文章草稿箱",compose:"编辑文章草稿"};
 let page="home",id,section=null,sectionTarget,linkRoute=false;
 try{
  const parts=(location.hash.slice(1)||"home").split("/");
  // Parse the article independently: an obsolete/malformed chapter must not
  // send the reader home or fall through into a private note with the same ID.
  if(parts.length===1&&parts[0]==="notelink"){
   linkRoute=true;page="post";id=visitCache.get(historyAPI?.state?.zxVisit)?.trip?.id;
  }else if(parts[0]==="post"&&parts.length>=3){
   id=decodeURIComponent(parts[1]);page="post";section=parts.length===3?parts[2]:"";
  }else{
  const decoded=parts.map(part=>decodeURIComponent(part));
  if(decoded.length<=2&&Object.prototype.hasOwnProperty.call(names,decoded[0])&&
    (decoded.length===1||["post","write","compose"].includes(decoded[0])))[page,id]=decoded;
  }
 }catch{}
 // A real departure snapshots the outgoing form exactly once, before async
 // storage I/O. Never leave another scope's private text or clickable controls
 // mounted under the new address while waiting for its authority.
 const previous=view;
 if(!detached){
  if(previous)delete previous.laterRestore;
  if(readerControls&&previous?.excerptMark){
   const returningEditor=visitCache.get(historyAPI?.state?.zxVisit);
   if(returningEditor?.excerptOrigin===previous.key)previous.excerptMark=readerControls.capture();
   else if(!excerptTrip)delete previous.excerptMark;
  }
  if(refresh===true&&previous&&document.activeElement?.closest?.("#noteLinks, #noteGraphTop")){
   const e=document.activeElement;
   previous.relationControl={key:linkPanel?.capture?.(e),start:e.selectionStart,end:e.selectionEnd};
  }
  clearReturnNotice();rememberView();
  if(linkAttempt&&!linkAttempt.committed){linkAttempt.cancelled=true;linkAttempt.controller.abort()}
  linkAttempt=null;linkPanel=null;
  detached={shelf:previous?.page==="later"?[...document.querySelectorAll("#laterEntries a.post")].map(a=>a.getAttribute("href")):[]};
  readerControls?.dispose?.();readerControls=null;
  globalThis.ZXChapters?.resetAppearance?.();
  activeEditor=null;studioController=null;
  el.innerHTML='<p class="muted" role="status">正在打开…</p>';showDraftNotice();
 }
 const readArticle=page==="studio"||page==="compose";
 // Built-in articles and catalogue pages are independent of the notebook.
 // Never leave a public route waiting for an unrelated IDB lock/open/read.
 // An unknown post ID, however, may be a private note and must be resolved
 // against its authority before anything is shown.
 const readNotes=page==="write"||isNotebook(page)||(page==="post"&&section===null&&!publicArticles.has(id));
 const navEntry=window.navigation?.currentEntry?.key;
 const articleSnapshot=readArticle?await globalThis.ZXArticleStudio.load():null;
 const noteSnapshot=readNotes?await readDrafts(true):null;
 if(ticket!==routeEpoch||hash!==(location.hash||"#home"))return;
 if(navEntry!==window.navigation?.currentEntry?.key){
  // The navigation entry can settle/change during an asynchronous read
  // without a new hashchange. Do not mount a stale visit or strand the
  // loading placeholder if no route superseded this one.
  return route(refresh);
 }
 ++noteReadEpoch;
 const outgoing=detached;detached=null;
 const key=refresh===true&&view?view.key:visitKey();
 const known=visitCache.get(key);
 const seedExcerpt=!known && page==="write" && !id && previous && excerptTrip?.from===previous.key &&
    (excerptTrip.to?excerptTrip.to===navEntry:excerptTrip.token===key)?excerptTrip.excerpt:null;
 excerptTrip=null;
 const incomingIndex=window.navigation?.currentEntry?.index;
 view=known||{key,hash,y:0,index:incomingIndex};
 view.entryKey=window.navigation?.currentEntry?.key;view.index=incomingIndex;
 visitCache.set(key,view);
 if(visitCache.size>64){
  const old=[...visitCache.values()].find(v=>v!==view&&v!==previous&&!v.unsaved&&!v.articleInput);
  if(old)visitCache.delete(old.key);
 }
 activeEditor=null;
 studioController=null;
 view.page=page;view.noteScoped=readNotes;
 if(readNotes)reloadDrafts(noteSnapshot);
 else showDraftNotice();

 if(listPages.includes(page)){
  listScope=isNotebook(page)?"private":"public";
  ({category,query,tag}=scopes[listScope]);
  if(known){category=view.category??category;query=view.query??query;tag=view.tag??tag}
  else if(topicJump&&topicJump.from===previous?.key&&topicJump.to===hash&&previous.page==="post"){
   // A reader asks for ALL peers, not the subset hidden by an earlier query.
   category="全部";query="";tag=topicJump.tag;view.topicOrigin=previous.key;view.sourceTag=tag;
  }
 }
 // A repeated URL inside a burst is not proof of adjacency. Native indexes
 // verify it when available; older engines recognize a normal card activation.
 const adjacent=Number.isInteger(incomingIndex)&&Number.isInteger(previous?.index)?
  incomingIndex===previous.index+1:openedCard?.from===previous?.key&&openedCard?.to===hash;
 const neighbor=previous&&(!refresh?.oldURL||eventHash(refresh.oldURL)===previous.hash)&&
  (!Number.isInteger(incomingIndex)||!Number.isInteger(previous.index)||Math.abs(incomingIndex-previous.index)===1);
 const directClick=!known&&openedCard?.fromLive&&openedCard.from===previous?.key&&openedCard?.to===hash&&refresh?.oldURL&&eventHash(refresh.oldURL)===previous.hash;
 openedCard=null;
 if(!known&&page==="post"&&previous&&adjacent&&(!refresh?.oldURL||eventHash(refresh.oldURL)===previous.hash)&&
    ["home","articles","later","archive","notebook","notearchive"].includes(previous.page)){
  view.origin=previous.key;
  // A pointer click doesn't always focus links on every platform.
  previous.card="#post/"+encodeURIComponent(id??"");
  if(previous.page==="later")previous.shelfIndex=outgoing.shelf.indexOf(previous.card);
 }
 topicJump=null;
 // Studio criteria stay in the tab's visit cache, never in URLs or history.state.
 const fromPrevious=adjacent&&(!refresh?.oldURL||eventHash(refresh.oldURL)===previous?.hash);
 if(!known&&page==="compose"){
  if(fromPrevious&&previous?.page==="studio"){
   view.studioOrigin=previous.key;
   previous.card=id?"#compose/"+encodeURIComponent(id):null;
  }else if(previous?.savedRoute===hash){view.studioOrigin=previous.studioOrigin}
 }
 if(!known&&page==="studio"&&fromPrevious&&previous?.page==="compose"){
  const from=visitCache.get(previous.studioOrigin);
  if(from){view.studioFilters={...from.studioFilters};view.card=from.card;view.y=from.y}
 }
 const originView=visitCache.get(view.origin);
 const privateCandidate=page==="post"&&readNotes&&drafts.find(n=>n.id===id);
 const proof=view.trip||view.noteProof;
 const privateNote=privateCandidate&&(!proof||globalThis.ZXNoteLinks?.matches(privateCandidate,proof))?privateCandidate:null;
 if(privateNote&&globalThis.ZXNoteLinks?.meta(privateNote)?.key)view.noteProof={id:privateNote.id,key:ZXNoteLinks.meta(privateNote).key};
 if(!privateNote&&view.links)delete view.links.graph; // A vanished origin cannot reopen a stale graph, even after a restore.
 const privateReader=page==="post"&&!!(privateNote||linkRoute||proof);
 const returnHash=originView?({later:"#later",home:"#home",articles:"#articles",archive:"#archive",notebook:"#notebook",notearchive:"#notearchive"})[originView.page]:(privateReader?"#notebook":"#articles");
 const returnText=returnHash==="#later"?"返回稍后阅读":returnHash==="#notebook"?"返回私人笔记":returnHash==="#notearchive"?"返回私人归档":originView?.page==="home"?"返回首页文章区":originView?.page==="archive"?"返回归档":"返回文章列表";
 const backLink=view.trip&&visitCache.has(view.trip.origin)?`<button type="button" class="smallbutton" data-link-return>${visitCache.get(view.trip.origin)?.page==="notebook"?"返回断链核对清单":"返回刚才的阅读位置"}</button>`:`<a class="back" data-return href="${returnHash}"><span aria-hidden="true">←</span> ${returnText}</a>`;
 crumb.textContent="个人博客 / "+(privateReader?"私人笔记":names[page]);
 document.querySelectorAll("[data-nav]").forEach(a=>{
  const selected=a.dataset.nav===(page==="post"?(privateReader?"notebook":originView?.page==="later"?"later":"articles"):page==="compose"?"studio":page==="write"||page==="notearchive"?"notebook":page);
  a.classList.toggle("active",selected);
  if(selected)a.setAttribute("aria-current",page==="post"?"location":"page");
  else a.removeAttribute("aria-current");
 });
if(listPages.includes(page)){mountList()}
else if(page==="later"){el.innerHTML=`<section class="list-wrap"><div class="section-title"><h2 id="laterHeading" tabindex="-1">稍后阅读</h2><span id="laterCount"></span></div><p class="note-help">只保存你主动收藏的公开文章，仅限当前浏览器和站点，不记录阅读历史。</p>${laterStatus}<div id="laterEntries"></div></section>`;renderLater()}
else if(page==="post"){let p=(!linkRoute&&publicArticles.get(id))||privateNote;el.innerHTML=p?`${backLink}<article class="page reading-sheet"><header class="reading-head"><div class="folio-label"><span>FIELD NOTES</span><i></i> 内页</div><div class="post-meta"><span class="tag">${esc(p.category)}</span><span>${esc(p.date)}</span><span>${p.local?"本地笔记":"示例文章"}</span></div><h2 class="article-title">${esc(p.title)}</h2><div class="reading-topics" id="readingTopics"></div>${p.local?'<button class="smallbutton" id="noteGraphTop" type="button" aria-haspopup="dialog" hidden>查看局部关系图</button>':laterButton(p)+laterStatus}${publicArticles.get(id)===p?(globalThis.ZXArticlePrint?.trigger||""):""}</header><div id="articleBody" class="article-body"></div>${p.local?`<section id="noteLinks" aria-label="私人笔记关联"></section><div class="editor-buttons"><a class="smallbutton" href="#write/${encodeURIComponent(p.id)}">编辑笔记</a></div>`:""}<footer class="reading-end"><span aria-hidden="true">◇　FIN</span>${backLink}</footer></article>`:privateReader?`<div class="page"><h2>关联的私人笔记无法打开</h2><p>目标不在本机、已删除、身份不同或本次阅读记录已失效。不会按同名或同编号自动跳转。</p>${view.trip?backLink:""} <a class="back" href="#notebook">返回私人笔记</a></div>`:'<div class="page"><h2>文章不存在</h2><a class="back" href="#articles">返回列表</a></div>';
  if(view.trip)document.querySelectorAll('[data-link-return]').forEach(b=>b.onclick=returnFromLink);
  if(p){
  const body=document.getElementById("articleBody");
  mountReadingTopics(p);sectionTarget=showNoteBody(body,p.body,true,publicArticles.get(id));
  if(publicArticles.get(id)===p)globalThis.ZXArticlePrint?.bind(el.querySelector("[data-article-print]"),()=>p);
  if(p.local){mountExcerpt(body,reviewExcerpt(p));mountPrivateLinks(p)}
  readerControls=globalThis.ZXChapters?.mountAppearance?.(body,publicArticles.get(id)===p?text=>startExcerpt(p,text):null);
  // Keep the existing private graph trigger in reach while reading a long
  // paragraph; if the optional sticky toolbar is unavailable it stays up top.
  const graphLaunch=p.local&&document.getElementById("noteGraphTop"),typePanel=graphLaunch&&body.parentElement?.querySelector?.("#readerTypePanel");
  if(graphLaunch&&!graphLaunch.hidden&&typePanel){
   graphLaunch.className="reader-type-toggle";graphLaunch.textContent="关系图";
   graphLaunch.setAttribute("aria-label","查看局部关系图");typePanel.before(graphLaunch);
  }
  if(originView&&historyAPI)document.querySelectorAll("[data-return]").forEach(a=>a.onclick=e=>{
   if(e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
   e.preventDefault();historyAPI.back();
  });
 }}
else if(page==="projects"){el.innerHTML=`<section class="page"><h2>项目与研究</h2><p class="muted">持续记录研究过程、技术方案与复现心得。</p><div class="project-grid"><div class="project"><span class="tag">三维视觉</span><h3>PointVRWKV</h3><p>以 RWKV 为基础，探索三维点云分类中的跨域泛化与特征表示。</p><a href="#post/point-dg">阅读研究笔记</a></div><div class="project"><span class="tag">参数高效微调</span><h3>联邦 LoRA 微调</h3><p>关注低秩适配、联邦聚合和通信效率之间的关系。</p><a href="#post/lora">阅读技术笔记</a></div></div></section>`}
else if(page==="archive"||page==="notearchive"){el.innerHTML=archivePage(isNotebook(page)?drafts:initial,isNotebook(page))}
else if(page==="studio"||page==="compose"){
 studioController=globalThis.ZXArticleStudio.mount({el,page,id,visit:view,articleSnapshot,esc,showNoteBody,downloadData,guardEditorExit});
}
else if(page==="about"){el.innerHTML=`<section class="page"><h2>关于知行札记</h2><p>这里是一个属于自己的小天地，记录科研探索、技术学习、动漫游戏与生活中的小事。</p><h3>关注方向</h3><p>三维视觉、机器学习、域泛化、深度学习架构和参数高效微调。</p><h3>关于文章</h3><p>网站目前提供了一些示例文章，以便展示博客的阅读体验。真实的个人经历、成果和联系方式可以后续补充。</p><h3>笔记管理</h3><p>「私人笔记」用于记录和备份。准备给读者看的内容，请到「文章草稿」另建一篇；两者都仅保存在本机，预览不等于发布。</p></section>`}
else if(page==="write"){const current=drafts.find(x=>x.id===id);
 // A parked input belongs only to its original visit and original base.
 // A cross-tab edit/deletion is a conflict, NOT permission to discard that
 // input or rebase it silently. The user can copy it; stale writes still fail.
 const parked=view.unsaved,staleParked=!!(id&&parked?.base?.id===id&&!sameDraft(current,parked.base));
 const existing=staleParked?parked.base:current;
 if(id&&!existing){
  el.innerHTML='<section class="page"><h2>本地笔记不存在或暂时无法读取</h2><a class="back" href="#write">返回笔记管理</a></section>';
 }else{
 if(seedExcerpt)view.excerptOrigin=previous.key;
 let p=existing||parked?.base||(seedExcerpt?{excerpt:seedExcerpt}:{});
 const excerpt=literalExcerpt(p),travel=!!(excerpt&&view.excerptOrigin);
 const singlePage=!hasWebLocks();
 el.innerHTML=`<section class="page editor"><h2 id="noteHeading">${p.id?"编辑笔记":"写一篇笔记"}</h2><div class="notice">这是私人笔记。保存后可在<a href="#notebook">我的私人笔记</a>中阅读、搜索，也可在下方编辑或导出。不会进入文章列表或文章草稿箱。未保存时切到列表，输入只暂留在当前标签页；请返回编辑并保存。刷新或关闭可能丢失输入，手机上不一定会提醒。</div>${singlePage?`<div class="notice" id="singlePageWarning"><strong>私人笔记 · 单页写入模式</strong><p>${draftSinglePage}</p><p>${draftRecoveryHelp}</p></div>`:""}<form id="editor" autocomplete="off"><label for="title">标题</label><input id="title" required maxlength="100" value="${esc(p.title)}" placeholder="今天想记录什么？"><label for="category">分类</label><select id="category"></select><label for="summary">摘要</label><input id="summary" maxlength="200" value="${esc(p.summary)}" placeholder="一句话概括（可选）"><label for="tags">标签</label><input id="tags" value="${esc(p.tags?.join("，"))}" placeholder="多个标签用逗号分隔"><label for="body">正文</label><p id="bodyHelp" class="note-help">可写纯文本或 Markdown：用 # 写标题，$…$ 写行内公式，$$ 单独成行写独立公式，三个反引号加 python 写代码块。</p><textarea id="body" required aria-describedby="bodyHelp" placeholder="写下你的思考…"></textarea><details class="note-preview" open><summary>正文预览</summary><div id="bodyPreview" class="article-body"></div></details><div class="editor-buttons"><button class="primary" type="submit">保存本地笔记</button>${singlePage?'<button class="smallbutton" type="button" id="keepNoteInput">另存当前输入（TXT）</button>':""}<a class="smallbutton" id="cancelEdit" href="#articles">取消</a></div><p class="note-help" id="saveStatus" role="status"></p>${singlePage?'<a id="checkNote" target="_blank" rel="noopener" hidden>在新页核对已保存的版本</a>':""}</form><div class="drafts"><h3>我的本地笔记</h3><div id="draftManager"></div>${noteRecoveryMarkup}<label for="draftImport">导入笔记备份（JSON）</label><input id="draftImport" type="file" accept=".json,application/json" aria-describedby="draftImportHelp"><p class="muted" id="draftImportHelp">可导入「导出全部笔记」生成的 JSON 文件，文章草稿备份请在「文章草稿」中导入。单个文件最大 ${NOTE_BACKUP_MIB} MiB（按 UTF-8 文件字节计）；恢复还需要足够的本机存储空间。按 ID 仅新增，不含壁纸，也不会上传。升级前请先另存各旧页未保存的文字，再刷新所有旧页；此处无法找回从未保存、已被覆盖或已清除且无备份的内容。${singlePage?"单页模式：恢复期间其他页面请勿写入。":""}</p><p class="muted" id="draftImportStatus" role="status"></p></div></section>`;
 const categoryField=document.getElementById("category");
 const choices=categories.slice(1,-1);
 if(existing&&!choices.includes(p.category))choices.push(p.category);
 for(const c of choices){
  // An imported category is data, including spaces or markup-like text.
  const option=document.createElement("option");
  option.value=c;option.textContent=c.trim()?c:"（空白分类）";
  categoryField.append(option);
 }
 if(existing)categoryField.value=p.category;
 if(excerpt){
  const label=document.querySelector('label[for="body"]'),body=document.getElementById("body");
  const sourceVisit=view;mountExcerpt(label,reviewExcerpt(p),travel?()=>returnExcerpt(sourceVisit):null);
  label.textContent="我的想法（可选）";body.required=false;
  body.placeholder="补充你的想法，或只保留原文摘录…";
  if(!p.id)document.getElementById("title").value=excerpt.title.slice(0,splitPair(excerpt.title,100)?99:100);
  if(travel){
   const cancel=document.getElementById("cancelEdit");
   cancel.textContent="取消并返回原文";cancel.href=visitCache.get(view.excerptOrigin)?.hash||"#articles";
   document.getElementById("saveStatus").textContent="摘录尚未保存，仅在当前标签页。";
  }
 }
 const bodyField=document.getElementById("body"),preview=document.getElementById("bodyPreview");
 bodyField.value=p.body??"";
 // Textareas normalize CRLF/CR to LF. Preserve original bytes on a metadata-only save.
 let initialBody=bodyField.value;
 const sourceBody=()=>p.id&&bodyField.value===initialBody?p.body:bodyField.value;
 if(singlePage)document.getElementById("keepNoteInput").onclick=()=>{
  const value=id=>document.getElementById(id).value;
  const provenance=excerpt?"原文摘录："+excerpt.text+"\n出处："+excerpt.title+(publicArticles.has(excerpt.articleId)?"（#post/"+encodeURIComponent(excerpt.articleId)+"）":"")+"\n\n我的想法：\n":"";
  downloadData(`标题：${value("title")}\n分类：${categoryField.value}\n摘要：${value("summary")}\n标签：${value("tags")}\n\n${provenance}${sourceBody()}`,"知行札记-当前输入.txt","text/plain;charset=utf-8");
 };
 const updatePreview=()=>{
  if(bodyField.value)showNoteBody(preview,sourceBody());
  else{showRenderStatus(preview,"");preview.classList.toggle("source-only",false);preview.textContent="输入正文后，这里会显示阅读效果。"}
 };
 const editorVisit=view;
 const fieldIds=["title","category","summary","tags","body"];
 const fieldNodes=fieldIds.map(k=>document.getElementById(k));
 const readFields=()=>fieldNodes.map(node=>node.value);
 const originalFields=readFields();
 // Only an actual traversal to this same entry may restore unfinished input.
 // A new visit, a save or explicit cancel never restores a parked input.
 const suspended=editorVisit.unsaved;
 delete editorVisit.unsaved;
 if(suspended&&(!p.id?!suspended.base.id:sameDraft(p,suspended.base))){
  fieldIds.forEach((k,i)=>{document.getElementById(k).value=suspended.values[i]});
 }
 if(staleParked&&!draftLoadFailed)showDraftNotice(draftChanged);
 let disposed=false,pendingSave=null,submittedInSinglePage=false;
 const form=document.getElementById("editor");
 const exit=guardEditorExit(form,()=>!disposed&&!pendingSave?.committed&&(
  !!pendingSave||!!(excerpt&&!p.id)||fieldNodes.some((node,i)=>node.value!==originalFields[i])||
  // A previously submitted single-page copy may be the last copy after a
  // competing write. Arm only on an observed conflict, not every clean save.
  (submittedInSinglePage&&(draftLoadFailed||!sameDraft(drafts.find(d=>d.id===p.id),p)))
 ),()=>pendingSave?.withdraw(),discard);
 function discard(){
  disposed=true;delete editorVisit.unsaved;
  if(pendingSave&&!pendingSave.committed){pendingSave.cancelled=true;pendingSave.controller?.abort()}
 }
 document.getElementById("cancelEdit").onclick=e=>{
  if(e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  if(pendingSave?.committed){e.preventDefault();return} // saved; do not imply undo
  discard();exit.stop();
   // A return can precede delivery of any hashchange. Discard the displayed
   // input now as well as the history snapshot; no storage mutation is needed.
   fieldNodes.forEach((node,i)=>{node.value=originalFields[i]});
   clearTimeout(previewTimer);updatePreview();
   if(travel){e.preventDefault();returnExcerpt(editorVisit);delete editorVisit.excerptOrigin}
 };
 let previewTimer;
 bodyField.oninput=()=>{clearTimeout(previewTimer);previewTimer=setTimeout(updatePreview,100)};
 updatePreview();
 const submit=form.querySelector("button[type=submit]");
 activeEditor={note:p,form,syncExit:exit.sync,keepLive:()=>!disposed&&!pendingSave?.committed,snapshot(){
  exit.stop();
  if(disposed||pendingSave?.committed)return;
  const values=readFields();
  // Native Back can remove a still-focused textarea, firing change after
  // exit.stop(). Dispose this mount so that event cannot re-arm its guard.
  discard();
  return ((excerpt&&!p.id)||values.some((value,i)=>value!==originalFields[i]))?{values,base:p}:undefined;
 }};
 renderDraftManager();
 setupDraftImport();
 form.onsubmit=async e=>{
  e.preventDefault();
  if(submit.disabled||disposed||editorVisit!==view||location.hash!==editorVisit.hash)return;
  const v=k=>document.getElementById(k).value.trim();
  if(!v("title")||(!v("body")&&!excerpt)){if(!draftLoadFailed)showDraftNotice("请输入标题和正文，笔记未保存。");return}
  const fields={title:v("title"),category:categoryField.value,summary:v("summary")||(v("body")||excerpt?.text||"").slice(0,90),body:sourceBody(),tags:v("tags").split(/[,，]/).map(t=>t.trim()).filter(Boolean),date:new Date().toLocaleDateString("sv-SE"),local:true};
  if(singlePage&&!confirmDraftAction("要保存这篇私人笔记吗？",singlePage)){
   document.getElementById("saveStatus").textContent="已取消保存，没有写入。当前输入仍可复制或另存。";return;
  }
  let written;
  // Prevent new keystrokes or another submit while a cross-tab lock is pending.
  const controls=[submit,...["title","category","summary","tags","body"].map(k=>document.getElementById(k))];
  controls.forEach(control=>control.disabled=true);
  submit.textContent="正在保存…";
  document.getElementById("saveStatus").textContent="正在保存。若正在等待其他标签页，站内切换后可用后退继续编辑；确认刷新或关闭会丢弃尚未写入的更改。";
  const attempt=pendingSave={cancelled:false,committed:false,live:()=>!disposed&&editorVisit===view&&location.hash===editorVisit.hash&&document.getElementById("editor")===form,
   controller:typeof AbortController==="function"?new AbortController():null,
   withdraw(){
    attempt.cancelled=true;pendingSave=null;attempt.controller?.abort();
    controls.forEach(control=>control.disabled=false);submit.textContent="保存本地笔记";
    document.getElementById("saveStatus").textContent="已撤回排队的保存。若留在本页，输入仍在；请再次点击保存。";
    exit.sync();
   }
  };exit.sync();
  const saved=await changeDrafts(current=>{
   if(p.id&&!sameDraft(current.find(x=>x.id===p.id),p))return {error:draftConflict};
   written={...p,id:p.id||newDraftId(current),...fields};
   return {notes:[written,...current.filter(x=>x.id!==written.id)]};
  },attempt,singlePage);
  if(pendingSave!==attempt||document.getElementById("editor")!==form)return;
  if(saved&&singlePage){
   // Keep the actual inputs in this tab even if another tab replaces storage.
   // The next edit must compare against this exact intended version and ID.
   p=written;activeEditor.note=p;initialBody=bodyField.value;
   originalFields.splice(0,originalFields.length,...readFields());
   pendingSave=null;submittedInSinglePage=true;delete editorVisit.unsaved;exit.sync();
   const editHash="#write/"+encodeURIComponent(p.id);
   if(location.hash!==editHash&&historyAPI){
    try{historyAPI.replaceState(historyAPI.state,"",editHash);editorVisit.hash=editHash}catch{}
   }
   document.getElementById("noteHeading").textContent="编辑笔记";
   if(travel){editorVisit.excerptCommitted=true;document.getElementById("cancelEdit").textContent="放弃未保存修改并返回原文";}
   document.getElementById("saveStatus").textContent="本页已提交保存，当前输入仍可复制或另存。请在新页核对后再关闭本页。";
   const check=document.getElementById("checkNote");check.href="#post/"+encodeURIComponent(p.id);check.hidden=false;
   submit.textContent="保存本地笔记";controls.forEach(control=>control.disabled=false);renderDraftManager();
  }else if(saved){disposed=true;exit.stop();delete editorVisit.unsaved;
   if(travel)editorVisit.excerptCommitted=true;
   if(travel&&returnExcerpt(editorVisit)){
    const origin=visitCache.get(editorVisit.excerptOrigin);if(origin)origin.excerptSaved=true;delete editorVisit.excerptOrigin;
   }else{category="全部";query="";tag="";location.hash="post/"+encodeURIComponent(written.id)}
  }
  else{pendingSave=null;exit.sync();submit.textContent="保存本地笔记";document.getElementById("saveStatus").textContent="未保存，输入仍保留。请查看上方提示后重试。";controls.forEach(control=>control.disabled=false);renderDraftManager()}
 };
 }}

// Restore synchronously after the content has its final layout, not after an
// animation. The heading receives focus on a new view; a return focuses its card.
 laterMessage();
 refreshLater();
 const returnNotice=listReturnNotice(previous,neighbor,directClick);
 const linkReturning=previous&&previous!==view&&previous.trip?.origin===view.key;
 if(previous&&refresh!==true){
  const card=(known||page==="studio")&&view.card&&[...document.querySelectorAll(".post")].find(a=>a.getAttribute("href")===view.card);
  const fromTopic=page==="post"&&previous.topicOrigin===view.key&&
   [...document.querySelectorAll(".topic-button")].find(b=>b.value===previous.sourceTag);
  // If the reader just removed its own shelf entry, retain their place in
  // the remaining list rather than focusing an off-screen heading.
  const returningToShelf=page==="later"&&previous.origin===view.key;
  const shelfCards=returningToShelf&&!card?document.querySelectorAll("#laterEntries a.post"):[];
  const near=shelfCards[Math.min(view.shelfIndex??0,shelfCards.length-1)];
  const original=page==="notebook"&&known&&view.reviewOpen&&previous.origin===view.key&&document.getElementById("excerptOriginal");
  const reviewReturn=original&&original.getAttribute("href")===previous.hash?original:null;
  const relationReturn=linkReturning&&(page==="post"?linkPanel?.focus?.(view.linkFocus):page==="notebook"&&document.getElementById("noteLinkReview")?.returnControl?.());
  const control=relationReturn||card||reviewReturn||near||fromTopic||(view.topicOrigin&&document.getElementById("tagFilter"));
  const focusTarget=relationReturn||returnNotice||control||el.querySelector(".article-title, h2");
  if(focusTarget){if(!control)focusTarget.setAttribute("tabindex","-1");focusTarget.focus({preventScroll:true})}
  if(returningToShelf&&!card&&focusTarget)
   view.laterRestore={focus:focusTarget,card:view.card,index:Math.max(0,view.shelfIndex??0)};
 }
 // A fresh citation (including reload) requests a chapter. Traversal within
 // this document, however, restores what was actually being read in that visit.
 const citation=section!==null&&publicArticles.has(id),land=citation&&sectionTarget?.(section);
 if(citation&&!land){
  const title=el.querySelector(".article-title"),msg=document.createElement("p");
  msg.className="note-help";msg.setAttribute("role","status");msg.textContent="引用的章节已不存在或已变更，已打开这篇文章的开头。";
  title.after(msg);
 }
 if(citation&&!known){
  if(land)land();
  else {
   const title=el.querySelector(".article-title");
   title.tabIndex=-1;title.focus({preventScroll:true});window.scrollTo(0,0);title.scrollIntoView({block:"nearest"});
  }
 }else if(returnNotice&&previous!==view&&!linkReturning)returnNotice.scrollIntoView({block:"nearest"});
 else {
  window.scrollTo(0,view.y);
  if(page==="later"&&previous?.origin===view.key)document.activeElement?.scrollIntoView({block:"nearest"});
  if(!known&&view.topicOrigin)document.getElementById("tagFilter").scrollIntoView({block:"nearest"});
 }
 if(page==="post"&&view.relationControl){
  const saved=view.relationControl;delete view.relationControl;
  const ctrl=linkPanel?.focus?.(saved.key);
  if(ctrl){ctrl.focus({preventScroll:true});if(typeof saved.start==="number"&&ctrl.setSelectionRange)ctrl.setSelectionRange(saved.start,saved.end)}
 }
 if(page==="post"&&view.relationFocus==="status"){
  const status=document.getElementById("noteLinkStatus");
  if(status){status.tabIndex=-1;status.focus({preventScroll:true})}
  delete view.relationFocus;
 }
 if(page==="post"&&readerControls&&view.excerptMark){
  readerControls.restore(view.excerptMark);
  if(previous?.excerptOrigin!==view.key)delete view.excerptMark;
  if(view.excerptSaved){
   const msg=document.querySelector(".excerpt-status");
   // Keep the success acknowledgement in the live region without inserting
   // a new line above the restored paragraph.
   if(msg){
    msg.classList.add("excerpt-feedback");msg.hidden=false;msg.textContent="私人笔记已保存，已回到原文。";
    setTimeout(()=>{if(msg.isConnected&&msg.classList.contains("excerpt-feedback"))msg.hidden=true;},4200);
   }
   delete view.excerptSaved;
  }
 }
 // Preserve the original storage-recovery notice, but make this diagnostic
 // independent of public rendering. Its late result must never redraw a
 // public reader or list, navigate, or expose stale private controls.
 if(!readNotes&&!readArticle&&page!=="later")void refreshNotes();
}
let theme="light";try{theme=localStorage.getItem("zx-theme")||"light"}catch{};function setTheme(t){theme=t;document.documentElement.dataset.theme=t;document.getElementById("theme").textContent=t==="dark"?"☀":"☾";try{localStorage.setItem("zx-theme",t)}catch{}}setTheme(theme);document.getElementById("theme").onclick=()=>setTheme(theme==="dark"?"light":"dark");window.addEventListener("hashchange",route);
// A traversal between two visited entries with the SAME hash fires popstate
// but no hashchange. In particular two #studio lists can own different receipts.
window.addEventListener("popstate",event=>{
 const token=event.state?.zxVisit;
 if(view?.hash===(location.hash||"#home")&&token&&token!==view.key)route();
});
connectLaterChannel();
function articleView(){return view?.page==="studio"||view?.page==="compose"}
async function refreshNotes(){
 if(detached||!view||view.hash!==(location.hash||"#home")||articleView()||view.page==="later")return;
 const owner=view,ticket=++noteReadEpoch,before=await readDrafts(view.noteScoped);
 if(detached||ticket!==noteReadEpoch||owner!==view||view.hash!==(location.hash||"#home"))return;
 if(!view.noteScoped){reloadDrafts(before);return}
 if(lastNoteSnapshot&&lastNoteSnapshot.raw===(before.stored??before.raw)&&lastNoteSnapshot.error===before.error&&lastNoteSnapshot.cleanup===noteStore.cleanupPending&&sameNotePair(lastNoteSnapshot.pair,before.pair))return;
 if(!activeEditor){
  if(document.getElementById("posts")){reloadDrafts(before);if(listScope==="private"){refreshTagOptions();renderList();document.getElementById("excerptReview")?.refresh();document.getElementById("noteLinkReview")?.refresh()}}
  else if(view.page==="post"||view.page==="notearchive")route(true);
  else reloadDrafts(before);
  return;
 }
 if(reloadDrafts(before)&&activeEditor.note.id&&!sameDraft(drafts.find(d=>d.id===activeEditor.note.id),activeEditor.note))showDraftNotice(draftChanged);
 activeEditor.syncExit();
 renderDraftManager();
}
function activated(){
 refreshLater();
 if(articleView())studioController?.refresh?.();else refreshNotes();
}
window.addEventListener("pageshow",event=>{if(event.persisted)activated()});
window.addEventListener("focus",activated);
document.addEventListener?.("visibilitychange",()=>{if(document.visibilityState==="visible")activated()});
noteStore.subscribe(refreshNotes);
globalThis.ZXArticleStudio?.subscribe?.(()=>{if(articleView())studioController?.refresh?.()});
window.addEventListener("storage",event=>{
 if(event.key===LATER_KEY||event.key===null){refreshLater();if(event.key===LATER_KEY)return}
 if(articleView()){
  if(event.key===globalThis.ZXArticleStudio.KEY||event.key===null)studioController?.refresh?.();
 }else if(event.key===DRAFT_KEY||event.key===null)refreshNotes();
});
route();
