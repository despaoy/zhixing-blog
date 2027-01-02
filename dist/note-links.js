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
 // A one-hop projection, not a recursive traversal. A quarantined outgoing
 // direction is never promoted to a live one, even if the other direction exists.
 const identity=e=>JSON.stringify([e.id,e.key]);
 function neighborhood(source,{out,back}){
  const unique=new Map(),self=identity({id:source.id,key:meta(source)?.key});
  function entry(edge){
   const k=identity(edge);
   if(!unique.has(k))unique.set(k,{id:edge.id,key:edge.key,note:null,out:false,in:false,missing:null});
   return unique.get(k);
  }
  for(const {edge,note} of out){
   const n=entry(edge);
   if(note){n.note=note;n.out=true}
   else n.missing=edge.blocked?"blocked":"missing";
  }
  for(const note of back){
   const n=entry({id:note.id,key:meta(note).key});n.note=note;n.in=true;
  }
  const loop=unique.get(self)||null;unique.delete(self);
  return {neighbors:[...unique.values()],loop};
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
 // The dialog changes only this visit's center and viewport. It does not open
 // a reader or branch browser history unless the separate reading action is used.
 function graph(box,notes,source,originInventory,state,focusables,{open,live}){
  const launch=button("查看局部关系图",()=>start("graphLaunch"));
  const dialog=node("dialog");dialog.className="note-graph-dialog";dialog.id="noteGraph";
  if(typeof dialog.showModal!=="function")return; // Text relations remain available.
  launch.id="noteGraphLaunch";launch.setAttribute("aria-haspopup","dialog");box.append(launch,dialog);
  const top=document.getElementById("noteGraphTop");
  if(top){top.hidden=false;top.onclick=()=>start("graphTop");focusables.set("graphTop",top)}
  focusables.set("graphLaunch",launch);dialog.setAttribute("aria-labelledby","graphTitle");

  // An old isolate has no persistent incarnation to pin. On a refreshed
  // snapshot require a new explicit launch rather than guessing identity.
  let g=state.graph;
  if(g&&(!g.origin||!matches(source,g.origin)))g.unverifiedOrigin=true;
  const center=()=>g.center?notes.find(n=>matches(n,g.center)):source;
  const size=6;
  let projected=[],visible=[],section,pager,info,query,current,prev,next;
  const transient=new Set();
  function control(key,el){focusables.set(key,el);transient.add(key);return el}
  function clearKeys(){for(const key of transient)focusables.delete(key);transient.clear()}
  function mark(text,style){const e=node("span",text);e.className=style;return e}
  const direction=r=>r.out&&r.in?"双向关联":r.out?"中心引用它":r.in?"它引用中心":"出向断链";
  function displayPage(){
   for(const [key] of focusables)if(key.startsWith("graph-node:")){focusables.delete(key);transient.delete(key)}
   section.replaceChildren();
   const term=query.value.trim().toLowerCase();
   visible=term?projected.filter(r=>[r.id,r.note?.title,r.note?.category].some(s=>s?.toLowerCase().includes(term))):projected;
   const total=Math.max(1,Math.ceil(visible.length/size));
   g.page=Math.max(0,Math.min(total-1,g.page||0));
   info.textContent=(term?"匹配 "+visible.length+" / "+projected.length:"相邻节点 "+projected.length)+" · 第 "+(g.page+1)+" / "+total+" 页";
   prev.disabled=!g.page;next.disabled=g.page+1===total;pager.hidden=total<=1;
   section.classList.toggle("has-neighbors",!!visible.length);
   if(!visible.length){section.append(node("li",term?"没有匹配的相邻节点。":"没有其他直接相邻的笔记。"));return}
   for(const r of visible.slice(g.page*size,g.page*size+size)){
    const li=node("li"),badge=mark(direction(r),"graph-direction");
    const arrow=mark(r.out&&r.in?"↔ ":r.out?"→ ":r.in?"← ":"× ","graph-arrow");arrow.setAttribute("aria-hidden","true");badge.prepend(arrow);li.append(badge);
    if(r.note){
     const note=r.note,b=button("",()=>{if(live()){g.center={id:note.id,key:r.key};reset(true)}});
     b.dataset.graphNeighbor="";b.setAttribute("aria-label","切换中心："+label(note)+"；"+direction(r));
     b.append(mark(note.title,"graph-node-title"),mark(note.category+" · "+note.date+" · 编号："+note.id,"graph-node-id"));
     control("graph-node:"+identity(r),b);li.append(b);
    }else li.append(mark("编号："+r.id,"graph-node-id"));
    if(r.missing){li.classList.add("graph-broken");li.append(mark(r.missing==="blocked"?"出向关联因备份冲突被阻断":"出向目标缺失或身份已变，未连接","graph-warning"))}
    section.append(li);
   }
  }
  function reset(focus){
   g.scroll=0;g.page=0;g.term="";render(focus);
  }
  function render(focus=false){
   clearKeys();dialog.replaceChildren();
   const topbar=node("header"),title=node("h3","局部关系图");title.id="graphTitle";topbar.className="graph-head";
   const close=control("graphClose",button("返回阅读位置",finish));topbar.append(title,close);dialog.append(topbar);
   if(g.unverifiedOrigin){
    dialog.append(node("p","起点身份无法核对，笔记库已刷新。请返回阅读位置，核对笔记后重新打开图谱。"));
    return;
   }
   const here=center();
   if(!here){
    const notice=node("p","刚才查看的中心已删除或身份已变。不会自动连接同名或同编号笔记。");
    const home=control("graphHome",button("回到起点笔记",()=>{g.center=null;reset(true)}));
    dialog.append(notice,home);if(focus)home.focus();return;
   }
   const {neighbors,loop}=neighborhood(here,here===source?originInventory:inventory(notes,here));projected=neighbors;
   const hint=node("p","只显示直接相连的一层。选择相邻笔记切换中心，不会改动笔记。");
   const actions=node("div");actions.className="graph-tools";
   if(here!==source){
    const home=control("graphHome",button("回到起点笔记",()=>{g.center=null;reset(true)}));
    const read=control("graphRead",button("阅读中心笔记",()=>{
     if(!live())return;
     const from=g.from;finish();open(here,from);
    }));actions.append(home,read);
   }
   const figure=node("div");figure.className="graph-figure";
   current=node("div");current.className="graph-center";current.setAttribute("role","group");current.setAttribute("aria-label","中心笔记："+label(here));current.tabIndex=-1;control("graphCenter",current);
   current.append(mark("中心笔记","graph-kicker"),mark(here.title,"graph-node-title"),mark(here.category+" · "+here.date+" · 编号："+here.id,"graph-node-id"));
   if(loop)current.append(mark(loop.missing?"自身出向关联被阻断":"本笔记也引用自身","graph-warning"));
   section=node("ul");section.className="graph-spokes";section.setAttribute("aria-label","与中心直接相连的节点");
   figure.append(current,section);
   const tools=node("div");tools.className="graph-tools";tools.hidden=neighbors.length<=size&&!g.term;
   const qlabel=node("label","查找相邻笔记（标题、分类或编号）");qlabel.htmlFor="noteGraphQuery";
   query=control("graphQuery",node("input"));query.type="search";query.id=qlabel.htmlFor;query.value=g.term||"";
   query.oninput=()=>{g.term=query.value;g.page=0;displayPage()};tools.append(qlabel,query);
   pager=node("div");pager.className="graph-tools";
   const page=step=>{g.page+=step;displayPage();(step>0?(next.disabled?prev:next):(prev.disabled?next:prev)).focus()};
   prev=control("graphPrev",button("上一页节点",()=>page(-1)));next=control("graphNext",button("下一页节点",()=>page(1)));pager.append(prev,next);
   info=node("p");info.id="noteGraphCount";info.setAttribute("role","status");
   dialog.append(hint,actions,tools,info,figure,pager);displayPage();
   if(focus){dialog.scrollTop=0;current.focus({preventScroll:true})}
  }
  function start(from){
   if(!live()||dialog.open)return;
   g=state.graph={from,y:window.scrollY,origin:meta(source)?{id:source.id,key:meta(source).key}:null};
   g.center=null;g.scroll=0;g.page=0;g.term="";render();dialog.showModal();
   current?.focus({preventScroll:true});dialog.scrollTop=0;
  }
  function finish(){
   if(!dialog.open)return;
   const {from,y}=g;
   dialog.close();clearKeys();dialog.replaceChildren();projected=[];visible=[];
   section=pager=info=query=current=prev=next=null;
   delete state.graph;g=null;
   focusables.get(from)?.focus({preventScroll:true});window.scrollTo(0,y||0);
  }
  dialog.addEventListener("cancel",e=>{e.preventDefault();finish()});
  dialog.onscroll=()=>{if(live()&&dialog.open&&g)g.scroll=dialog.scrollTop};
  if(g){render();dialog.showModal();dialog.scrollTop=g.scroll||0}
 }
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
  graph(box,notes,source,{out,back},state,focusables,{live,open});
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
   focus:key=>{const e=focusables.get(key);return e&&!e.disabled&&!e.closest("[hidden]")?e:state.graph?(focusables.get("graphCenter")||focusables.get("graphHome")||focusables.get("graphClose")):heading}};
 }
 const api={meta,matches,inventory,neighborhood,edit,importPlan,mount};
 globalThis.ZXNoteLinks=Object.freeze(api);
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
})();
