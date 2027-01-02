// Private notebook only. A row ID is portable but an import may reuse it;
// an explicit relationship also pins the identity issued to that incarnation.
(() => {
 "use strict";
 const field="noteLinks",limit=256,token=k=>typeof k==="string"&&/^[0-9a-f]{32}$/.test(k);
 const shape=(o,keys)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).every(k=>keys.includes(k));
 function meta(n){
  if(!n||!Object.hasOwn(n,field))return null;
  const m=n[field];
  if(!shape(m,["v","key","to"])||m.v!==1||!token(m.key)||!Array.isArray(m.to)||m.to.length>limit)return false;
  const seen=new Map();
  for(const e of m.to){
   if(!shape(e,["id","key","blocked"])||typeof e.id!=="string"||!e.id||!token(e.key)||
     (Object.hasOwn(e,"blocked")&&e.blocked!==true))return false;
   if(!seen.has(e.id))seen.set(e.id,new Set());
   if(seen.get(e.id).has(e.key))return false;seen.get(e.id).add(e.key);
  }
  return m;
 }
 const matches=(n,e)=>!!n&&n.id===e.id&&meta(n)?.key===e.key;
 function inventory(rows,source){
  const byId=new Map(rows.map(n=>[n.id,n])),m=meta(source);
  if(!m)return {out:[],back:[]};
  const out=m.to.map(e=>({edge:e,note:!e.blocked&&matches(byId.get(e.id),e)?byId.get(e.id):null}));
  const back=rows.filter(n=>meta(n)?.to?.some(e=>!e.blocked&&e.id===source.id&&e.key===m.key));
  return {out,back};
 }
 function fresh(){return Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,"0")).join("")}
 const changed="所选笔记已修改或删除。未写入关联，请核对最新笔记，再重新选择。";
 function edit(rows,src,dst,remove,same,issueKey=fresh){
  const source=rows.find(n=>n.id===src.id),sm=meta(source);
  if(!same(source,src)||sm===false)return {error:changed};
  if(remove){
   if(!sm||!sm.to.some(e=>e.id===remove.id&&e.key===remove.key))return {error:changed};
   return {notes:rows.map(n=>n!==source?n:{...n,[field]:{...sm,to:sm.to.filter(e=>e.id!==remove.id||e.key!==remove.key)}})};
  }
  const target=rows.find(n=>n.id===dst?.id),tm=meta(target);
  if(!target||source===target||!same(target,dst)||tm===false)return {error:changed};
  const s=sm||{v:1,key:issueKey(),to:[]},t=tm||{v:1,key:issueKey(),to:[]};
  if(s.to.some(e=>e.id===target.id&&e.key===t.key&&!e.blocked))return {notes:rows};
  // Clearing an import block requires a new explicit selection of this target.
  const to=s.to.filter(e=>e.id!==target.id||e.key!==t.key);
  if(to.length>=limit)return {error:"这篇笔记最多可保留 "+limit+" 条主动关联。请先解除不再需要的关联。"};
  return {notes:rows.map(n=>n===source?{...n,[field]:{...s,to:[...to,{id:target.id,key:t.key}]}}:
   n===target&&!tm?{...n,[field]:t}:n)};
 }
 function blockImported(note,rejected){
  const m=meta(note);
  if(!m?.to?.some(e=>!e.blocked&&rejected.has(e.id)))return note;
  return {...note,[field]:{...m,to:m.to.map(e=>!e.blocked&&rejected.has(e.id)?{...e,blocked:true}:e)}};
 }
 // Quarantine edges on newly admitted sources if their backup target was
 // skipped, even when it has the same identity but divergent fields. A source
 // with a missing external endpoint may resolve ONLY against an exact identity.
 function importPlan(current,incoming,approved,same){
  const byId=new Map(current.map(n=>[n.id,n]));
  const rejected=new Set(approved?.rejected||[]);
  for(const n of incoming){
   const local=byId.get(n.id);
   if(local?!same(local,n):approved&&!approved.addedIds.has(n.id))rejected.add(n.id);
  }
  const added=[];let duplicates=0,conflicts=0,skipped=0,blocked=0;
  for(const n of incoming){
   const existing=byId.get(n.id),guarded=blockImported(n,rejected);
   if(existing){if(same(existing,n)||same(existing,guarded))duplicates++;else conflicts++}
   else if(!approved||approved.addedIds.has(n.id)){
    added.push(guarded);if(guarded!==n){const original=meta(n).to;blocked+=meta(guarded).to.filter((e,i)=>e.blocked&&!original[i].blocked).length}
   }else skipped++;
  }
  return {notes:added.length?[...added,...current]:current,added:added.length,addedIds:new Set(added.map(n=>n.id)),rejected,duplicates,conflicts,skipped,blocked};
 }
 const node=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e};
 function button(text,fn){const b=node("button",text);b.type="button";b.className="smallbutton";b.onclick=fn;return b}
 const label=n=>n.title+" · "+n.category+" · "+n.date+" · 编号："+n.id;
 function mount(box,notes,source,state,{open,mutate,live,same}){
  const m=meta(source),{out,back}=inventory(notes,source);
  box.className="note-relations";
  const heading=node("h3","关联笔记");heading.tabIndex=-1;box.append(heading);
  const status=node("p",state.message||"");status.id="noteLinkStatus";status.setAttribute("role","status");box.append(status);
  if(m===false){status.textContent="当前笔记的关联格式无法识别。未解析、修改或丢弃原数据。";return {}}
  const already=new Set(out.map(r=>r.note));
  const focusables=new Map(),fkey=(kind,e)=>JSON.stringify([kind,e.id,e.key]);
  let busy=false;
  async function change(dst,remove){
   if(busy||!live())return;
   busy=true;box.setAttribute("aria-busy","true");
   try{await mutate(source,dst,remove)}
   finally{busy=false;box.removeAttribute("aria-busy")}
  }
  function rows(title,items,inbound){
   box.append(node("h4",title+"（"+items.length+"）"));
   if(!items.length){box.append(node("p",inbound?"还没有笔记引用这篇。":"还没有主动关联。"));return}
   const list=node("ul");box.append(list);
   const slot=inbound?"backPage":"outPage",kind=inbound?"来源":"关联",max=Math.ceil(items.length/40);
   const pager=node("div"),prev=button("上一组"+kind,()=>turn(-1)),next=button("下一组"+kind,()=>turn(1)),count=node("span");
   if(max>1){focusables.set(slot+"Prev",prev);focusables.set(slot+"Next",next);pager.append(prev," ",count," ",next);box.append(pager)}
   const onPage=new Set();
   function turn(step){state[slot]+=step;show();(step>0&&next.disabled?prev:step<0&&prev.disabled?next:step>0?next:prev).focus()}
   function show(){
   for(const k of onPage)focusables.delete(k);onPage.clear();list.replaceChildren();
   const i=state[slot]=Math.max(0,Math.min(max-1,state[slot]||0));
   prev.disabled=i===0;next.disabled=i===max-1;count.textContent=(i+1)+"/"+max+" 组";
   for(const {edge,note} of items.slice(i*40,i*40+40)){
    const li=node("li");list.append(li);
    if(note){
     const key=fkey(inbound?"in":"out",edge);
     const b=button((inbound?"查看来源：":"阅读关联：")+label(note),()=>{if(!busy&&live())open(note,key)});
     b.dataset.noteJump=inbound?"in":"out";focusables.set(key,b);onPage.add(key);li.append(b);
    }else li.append(node("span",(edge.blocked?"备份目标有冲突或未获准恢复，未连接":"目标已删除、不在本机或编号已复用，未连接")+" · 编号："+edge.id));
    if(!inbound){const drop=button("解除关联",()=>change(null,edge));drop.setAttribute("aria-label","解除关联："+(note?label(note):edge.id));
     const key=fkey("remove",edge);focusables.set(key,drop);onPage.add(key);li.append(" ",drop)}
   }
   }show();
  }
  rows("这篇笔记关联到",out,false);
  rows("引用这篇的来源",back.map(n=>({note:n,edge:{id:n.id,key:meta(n).key}})),true);
  const details=node("details");details.id="noteLinkPicker";details.open=!!state.open;
  const summary=node("summary","选择另一篇本机笔记建立关联");details.append(summary);box.append(details);
  details.ontoggle=()=>{if(live())state.open=details.open};
  const query=node("input");query.type="search";query.id="noteLinkQuery";query.value=state.query||"";
  const ql=node("label","按标题、分类或完整编号查找");ql.htmlFor=query.id;
  const pick=node("select");pick.id="noteLinkTarget";
  const pl=node("label","目标笔记（同名请核对编号）");pl.htmlFor=pick.id;
  const desc=node("p");desc.id="noteLinkChoice";pick.setAttribute("aria-describedby",desc.id);
  const prev=button("上一组",()=>page(-1)),next=button("下一组",()=>page(1)),count=node("span");
  const add=button("确认建立关联",()=>{if(state.selected)change(state.selected,null)});add.id="noteLinkAdd";
  details.append(ql,query,pl,pick,desc,prev," ",count," ",next," ",add);
  let present=[];
  const hint=()=>{desc.textContent=state.selected?label(state.selected)+(state.selected.summary?" · "+state.selected.summary.slice(0,140):""):"尚未选择目标。";add.disabled=!state.selected};
  function render(){
   const q=query.value.trim().toLowerCase();
   const filtered=notes.filter(n=>n!==source&&!already.has(n)&&meta(n)!==false&&
    (!q||[n.title,n.category,n.id].some(s=>s.toLowerCase().includes(q))));
   const max=Math.max(1,Math.ceil(filtered.length/40));state.page=Math.min(max-1,Math.max(0,state.page||0));
   present=filtered.slice(state.page*40,state.page*40+40);pick.replaceChildren(new Option("请选择，不会自动关联",""));
   for(const [i,n] of present.entries())pick.append(new Option(label(n),String(i)));
   const i=present.findIndex(n=>state.selected&&n.id===state.selected.id);
   if(i>=0&&same(present[i],state.selected))pick.value=String(i);
   else if(state.selected){state.selected=null;status.textContent="目标已变化或不在本组，请重新选择。"}
   hint();count.textContent=filtered.length+" 篇 · "+(state.page+1)+"/"+max+" 组";prev.disabled=!state.page;next.disabled=state.page+1===max;
  }
  function page(step){state.page+=step;state.selected=null;render()}
  query.oninput=()=>{state.query=query.value;state.page=0;state.selected=null;render()};
  pick.onchange=()=>{state.selected=pick.value===""?null:present[Number(pick.value)];hint()};
  render();
  for(const [k,control] of Object.entries({summary,query,pick,prev,next,add,status,heading}))focusables.set(k,control);
  return {capture:control=>{for(const [k,e] of focusables)if(e===control)return k;return "heading"},
   focus:key=>{const e=focusables.get(key);return e&&!e.disabled?e:heading}};
 }
 const api={meta,matches,inventory,edit,importPlan,mount};
 globalThis.ZXNoteLinks=Object.freeze(api);
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
})();
