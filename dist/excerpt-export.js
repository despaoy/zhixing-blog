// A private notebook download. The source key and note identities bind a
// confirmation to its records but never form part of the portable document.
(() => {
 "use strict";
 const filename="知行札记-来源摘录.md";
 function snapshot(group){
  if(!group?.notes.length)return null;
  return {key:group.key,current:group.article?.title??null,rows:group.notes.map(({note,x})=>({
   id:note.id,caption:note.title,date:note.date,quote:x.text,captured:x.title,thought:note.body
  }))};
 }
 function matches(a,b){
  return !!a&&!!b&&a.key===b.key&&a.current===b.current&&a.rows.length===b.rows.length&&
   a.rows.every((r,i)=>{const q=b.rows[i];return r.id===q.id&&r.quote===q.quote&&r.captured===q.captured&&
    r.thought===q.thought&&r.caption===q.caption&&r.date===q.date});
 }
 // Choose a fence longer than ANY run of its character anywhere in this
 // field, so even CR-only lines and indented closing fences cannot escape.
 // A structural LF on BOTH sides is separate from the exact field bytes.
 function fence(s){
  if(!s.includes("~~~"))return "~~~";
  if(!s.includes("```"))return "```";
  let a=0,b=0,ma=0,mb=0;
  for(let i=0;i<s.length;i++){
   const c=s.charCodeAt(i);
   a=c===126?a+1:0;b=c===96?b+1:0;
   if(a>ma)ma=a;if(b>mb)mb=b;
  }
  return ma<mb?"~".repeat(ma+1):"`".repeat(mb+1);
 }
 function file(data,include){
  const parts=["# 读书笔记\n\n","来源：",data.current===null?"未能在当前目录核对；以下保留各条摘录时的篇名。\n\n":"当前文章篇名\n\n"];
  const literal=text=>{
   if(/\p{Surrogate}/u.test(text))throw new RangeError("incomplete-unicode");
   const f=fence(text);parts.push(f,"\n",text,"\n",f,"\n\n");
  };
  if(data.current!==null)literal(data.current);
  parts.push("本组共 "+data.rows.length+" 条摘录。\n\n");
  for(const [i,r] of data.rows.entries()){
   parts.push("## 摘录 "+(i+1)+"\n\n","摘录时篇名："+(r.captured?"\n\n":"未记录。\n\n"));
   if(r.captured)literal(r.captured);
   parts.push("原文摘录：\n\n");literal(r.quote);
   if(include){parts.push("我的想法：\n\n");literal(r.thought)}
  }
  return new Blob(parts,{type:"text/markdown;charset=utf-8"});
 }
 const clipped=s=>s.length<=72?s:s.slice(0,/^[\uDC00-\uDFFF]$/.test(s[70])?69:70)+"…";
 function bind({live,currentKey,read,downloadData,refresh}){
  const by=s=>document.getElementById("excerptExport"+s);
  const start=by(""),panel=by("Panel"),check=by("Thoughts"),ok=by("Confirm"),cancel=by("Cancel"),status=by("Status");
  const scope=by("Scope"),sample=by("Sample"),privacy=by("Privacy"),pick=document.getElementById("excerptSource");
  let groupRef=null,seen=null,plan=null,ticket=0,loading=false;
  const valid=(t,key)=>live()&&ticket===t&&currentKey()===key;
  const privacyText=()=>{
   privacy.textContent=check.checked?"文件将同时包含每条摘录已保存的私人想法，转发文件也会分享这些文字。仅下载到本机，不上传、不发布。":
    "只含出处和引文，不含私人想法、普通笔记或其他来源。仅下载到本机，不上传、不发布。";
  };
  function clear(msg="",focus=false){
   ticket++;plan=null;loading=false;panel.hidden=true;start.disabled=false;check.checked=false;check.disabled=false;ok.disabled=false;
   scope.textContent=sample.textContent=privacy.textContent="";status.textContent=msg;
   if(focus&&live())(start.hidden?pick:start).focus({preventScroll:true});
  }
  const stale="所选来源的摘录或出处已变化，未下载。请重新核对本组范围。";
  function refuseChanged(next){
   seen=next;start.hidden=!next;clear(stale,true);void refresh();
  }
  const sync=group=>{
   if(group===groupRef)return; // changing pages does not replace the underlying group
   groupRef=group;
   const next=snapshot(group),keyChanged=next?.key!==seen?.key;
   const focus=panel.contains(document.activeElement)||document.activeElement===start;
   start.hidden=!next;
   if(keyChanged||(plan&&!matches(plan,next))){
    clear(plan||loading?stale:"",focus);
   }
   seen=next;
  };
  start.onclick=async()=>{
   if(!live()||!seen||loading||plan)return;
   const key=currentKey(),t=++ticket;
   loading=true;start.disabled=true;panel.hidden=false;check.checked=false;check.disabled=ok.disabled=true;
   status.textContent="正在读取本机已保存的摘录…";cancel.focus();
   try{
    const fresh=snapshot(await read(key));if(!valid(t,key))return;
    if(!fresh||!matches(seen,fresh)){refuseChanged(fresh);return}
    plan=fresh;loading=false;check.disabled=ok.disabled=false;
    const title=clipped(fresh.current??fresh.rows[0].captured);
    scope.textContent="范围："+(title||"未记录篇名")+(fresh.current===null?"（来源无法核对）":"")+"；仅此来源，全部 "+fresh.rows.length+" 条摘录，包含所有分页。";
    sample.textContent="首条："+clipped(fresh.rows[0].quote)+(fresh.rows.length>1?" ／ 末条："+clipped(fresh.rows.at(-1).quote):"");
    status.textContent="";privacyText();check.focus();
   }catch{if(valid(t,key))clear("无法核对本机笔记，未下载，原笔记未改动。",true)}
  };
  check.onchange=privacyText;
  cancel.onclick=()=>{if(live())clear("已取消导出，原笔记未改动。",true)};
  panel.onkeydown=e=>{if(e.key==="Escape"&&live()){e.preventDefault();e.stopPropagation();cancel.click()}};
  ok.onclick=async()=>{
   if(!live()||!plan||loading)return;
   const key=currentKey(),t=++ticket,approved=plan,include=check.checked;
   loading=true;check.disabled=ok.disabled=true;status.textContent="正在再次核对该组摘录…";cancel.focus();
   try{
    const fresh=snapshot(await read(key));if(!valid(t,key))return;
    if(!matches(approved,fresh)){refuseChanged(fresh);return}
    const blob=file(fresh,include);
    downloadData(blob,filename);clear("已发起本地下载："+filename+"。请在浏览器下载记录核对；原笔记未改动。",true);
   }catch(e){
    if(!valid(t,key))return;
    clear(e?.message==="incomplete-unicode"?"所选文字含不完整的 Unicode 字符，无法无损导出 UTF-8。未下载；请保留原笔记，可另做 JSON 备份。":
     "无法核对笔记或发起下载，原笔记未改动。请重新核对后再试。",true);
   }
  };
  return {sync,abandon:()=>clear()};
 }
 const api=Object.freeze({snapshot,matches,file,bind});
 if(typeof module==="object"&&module.exports)module.exports=api;
 else globalThis.ZXExcerptExport=api;
})();
