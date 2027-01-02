'use strict';
// Synthetic fixtures only; runs against a versioned dist/note-links.js or private mutant.
const {isDeepStrictEqual:eq}=require('node:util'), assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),M=require('node:module');
const file=path.resolve(process.argv[2]),code=fs.readFileSync(file,'utf8');
const key=n=>n.toString(16).padStart(32,'0'),edge=(id,n,b)=>({id,key:key(n),...(b?{blocked:true}:{})});
function row(id,n,to=[]){return {id,title:'同名 A/B',body:'私 41\n\r\n\u0000'+id,category:'同类',summary:'private',tags:['a','b'],date:'2027-01-02',local:true,extra:{opaque:[{a:1,b:'文本'}]},...(n?{noteLinks:{v:1,key:key(n),to}}:{})}}
const fresh=()=>[row('src',1,[edge('stale',2),edge('gone',3),edge('dst',4,true),edge('stale',8,true),edge('loop',6),edge('nokey',11),edge('unknown',12)]),row('stale',5),row('dst',4,[edge('src',1)]),row('next',7,[edge('loop',6)]),row('loop',6,[edge('src',1)]),row('nokey'),{...row('unknown'),noteLinks:{v:9}},{...row('spare',9,[edge('nokey',15)])}];
function load(str){const mod=new M(file);mod._compile(str,file);return mod.exports}
function deep(x){return structuredClone(x)}
function test(a){
 const obs={};let rows=fresh(),items=a.brokenIndex(rows);assert.equal(items.opaque,1);
 assert.deepEqual(items.items.map(r=>[r.source.id,r.edge.id,r.edge.key,r.why]),[['src','stale',key(2),'identity'],['src','gone',key(3),'absent'],['src','dst',key(4),'blocked'],['src','stale',key(8),'blocked'],['src','nokey',key(11),'unknown'],['src','unknown',key(12),'unknown'],['spare','nokey',key(15),'unknown']]);obs.reasonCases=7;
 assert.equal(a.inventory(rows,rows[2]).back.length,0);let jobs=0,blocked=0,applied=0;
 for(const it of items.items){for(const dst of [null,...rows]){
  const job={...it,dst}, input=deep(rows), bytes=JSON.stringify(input);
  const {notes,error}=a.repair(input,job,eq,()=>key(21));
  const src=rows.find(x=>x.id===it.source.id),idx=src.noteLinks.to.findIndex(e=>eq(e,it.edge));
  const expected=deep(rows);
  const duplicate=dst&&src.noteLinks.to.some((e,i)=>i!==idx&&e.id===dst.id&&e.key===dst.noteLinks?.key);
  if(dst===it.source||dst?.noteLinks?.v===9||duplicate){assert.ok(error&&!notes);blocked++}
  else{const s=expected.find(x=>x.id===it.source.id),d=expected.find(x=>x.id===dst?.id);
   if(d){if(!Object.hasOwn(d,'noteLinks'))d.noteLinks={v:1,key:key(21),to:[]};s.noteLinks.to[idx]={id:d.id,key:d.noteLinks.key}}
   else s.noteLinks.to.splice(idx,1);
   assert.deepEqual(notes,expected);assert.ok(!error);applied++;
   const expectedOutgoing=s.noteLinks.to.map(e=>!e.blocked&&expected.some(n=>n.id===e.id&&n.noteLinks?.key===e.key)?e.id:null);
   const inventory=a.inventory(notes,s);assert.deepEqual(inventory.out.map(x=>x.note?.id||null),expectedOutgoing);
   const graph=a.neighborhood(s,inventory);
   for(const e of expectedOutgoing.filter(x=>x!==null))assert.ok([...graph.neighbors,...(graph.loop?[graph.loop]:[])].some(x=>x.out&&x.id===e));
   // reverse directions are not created by source mutation.
   const expectedIn=expected.filter(x=>x.noteLinks?.to?.some(e=>e.id===s.id&&e.key===s.noteLinks.key&&!e.blocked)).map(n=>n.id);assert.deepEqual(inventory.back.map(r=>r.id),expectedIn);
  }
  assert.equal(JSON.stringify(input),bytes,'no mutation of snapshot, even on error');jobs++;
 }}
 // Stale snapshots change one field at a time. Old/new target share neither ID nor identity.
 const job={...items.items[0],dst:rows[3]};
 const changes=[arr=>arr[0].body+='!',arr=>arr[0].extra.opaque[0].a++,
  arr=>arr[0].noteLinks.key=key(99),arr=>arr[0].noteLinks.to[0].blocked=true,
  arr=>arr[0].noteLinks.to[0].key=key(29),arr=>arr[0].noteLinks.to.shift(),
  arr=>arr[1].title+='!',arr=>arr[1].extra.opaque[0].b+='!',arr=>arr.splice(1,1),arr=>arr[1].noteLinks.key=key(21),
  arr=>arr[3].body+='!',arr=>arr[3].noteLinks.to=[],arr=>arr.splice(3,1),arr=>arr[3].noteLinks.key=key(26)];
 for(const change of changes){const input=deep(rows);change(input);const s=JSON.stringify(input);assert.ok(a.repair(input,job,eq).error);assert.equal(JSON.stringify(input),s)}
 const appeared=deep(rows);appeared.push(row('gone',13));assert.ok(a.repair(appeared,{...items.items[1],dst:rows[3]},eq).error);
 const uncouple=deep(rows);uncouple[7].summary='changed after preview';const r=a.repair(uncouple,job,eq);assert.ok(r.notes);assert.equal(r.notes[7],uncouple[7]);
 // Copied job fields with altered proof must be rejected, even when source snapshot is genuine.
 for(const [field,val] of [['why','blocked'],['edge',{...job.edge,blocked:true}],['edge',{...job.edge,key:key(88)}]])assert.ok(a.repair(deep(rows),{...job,[field]:val},eq).error);
 // A newly allocated target key must not silently activate a different source's historical edge.
 assert.ok(a.repair(deep(rows),{...job,dst:rows[5]},eq,()=>key(15)).error);assert.ok(a.repair(deep(rows),{...job,dst:rows[5]},eq,()=>'bad').error);
 // Cycles are still one hop; restored quarantined source cannot reconnect through ID equality.
 const importSrc=row('new',65,[edge('dst',4)]), imported=a.importPlan(rows,[importSrc,{...rows[2],body:'diverges'}],null,eq);
 assert.equal(imported.notes[0].noteLinks.to[0].blocked,true);const bi=a.brokenIndex(imported.notes).items.find(x=>x.source.id==='new');assert.equal(bi.why,'blocked');
 return {...obs,jobs,applied,blocked,staleCases:changes.length+1,forgedProofCases:3,collisionCases:2,importConflict:1};
}
const mutants=[
 ['wrong-id-only','m.key!==edge.key?"identity":null','false?"identity":null'],
 ['ignore-blocks','edge.blocked?"blocked":!n','false?"blocked":!n'],
 ['ignore-changed-source','!same(src,source)||',''],
 ['ignore-changed-old','(prior!==old&&(!prior||!old||!same(prior,old)))','false'],
 ['ignore-changed-new','!next||!same(next,dst)','!next'],
 ['ignore-old-proof','!!saved.blocked!==!!edge.blocked||',''],
 ['merge-duplicate','if(to.some((e,i)=>i!==idx&&e.id===target.id&&e.key===key))','if(false)'],
 ['allow-self','target===src||tm===false','tm===false'],
 ['revive-historical','!token(key)||rows.some(n=>meta(n)?.to?.some(e=>e.id===target.id&&e.key===key))','!token(key)'],
 ['erase-both-directions','to.splice(idx,1)','to.splice(idx)'],
 ['activate-backlink-on-block','e=>!e.blocked&&e.id===source.id&&e.key===m.key','e=>e.id===source.id&&e.key===m.key'],
];
const base=test(load(code)),detected=[];
for(const [name,from,to] of mutants){assert.ok(code.includes(from),'recalibrate negative control '+name);let error;try{test(load(code.replace(from,to)))}catch(e){error=e}assert.ok(error,'surviving mutation '+name);detected.push({name,signal:error.code||error.name})}
console.log(JSON.stringify({baseline:base,deliberateBrokenVariants:detected},null,2));
