// #41. Every fixture here is invented. No file or real notebook is read.
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),api=require('../dist/note-links.js');
const k=n=>n.toString(16).padStart(32,'0'),edge=(id,key,opt)=>({id,key:k(key),...opt}),note=(id,key,to=[])=>({id,title:'同名',body:id+' 正文',extra:{retain:7},...(key?{noteLinks:{v:1,key:k(key),to}}:{})});
const src=note('src',1,[edge('gone',2),edge('reuse',3),edge('clash',4,{blocked:true}),edge('live',5),edge('legacy',7),edge('clash',88)]),
 reused=note('reuse',9),conflict=note('clash',4,[edge('src',1)]),peer=note('live',5),legacy=note('legacy'),blank=note('blank');
const rows=[src,reused,conflict,peer,legacy,blank],same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),idx=api.brokenIndex(rows).items;
test('review: priority, no name matching, distinct old incarnations; unknown source is counted, never parsed',()=>{
 const bad={...note('future'),noteLinks:{v:6}};
 const before=JSON.stringify(rows);
 assert.deepEqual(idx.map(j=>[j.edge.id,j.why]),[['gone','absent'],['reuse','identity'],['clash','blocked'],['legacy','unknown'],['clash','identity']]);
 assert.equal(api.brokenIndex([...rows,bad]).opaque,1);
 const duplicate=note('ambiguous',42,[edge('gone',2),edge('gone',2)]),xs=[duplicate,...rows];
 assert.equal(api.brokenIndex(xs).opaque,1);assert.equal(api.brokenIndex(xs).items.length,idx.length);
 assert.ok(!api.repair(xs,{source:duplicate,edge:duplicate.noteLinks.to[0],why:'absent',old:null},same).notes);
 assert.deepEqual(api.brokenIndex(rows.filter(n=>n!==conflict)).items.filter(j=>j.edge.id==='clash').map(j=>j.why),['blocked','absent']);
 assert.equal(JSON.stringify(rows),before);
});
test('review: explicitly resolve a blocked direction without changing its reciprocal, other old incarnation or metadata',()=>{
 const j={...idx[2],dst:conflict},out=api.repair(rows,j,same).notes,expected=structuredClone(rows);
 delete expected[0].noteLinks.to[2].blocked;assert.deepEqual(out,expected);
 assert.equal(api.inventory(out,out[0]).out.filter(x=>x.note?.id==='clash').length,1);
 assert.equal(api.inventory(out,out[0]).back.length,1);assert.deepEqual(out.slice(1),rows.slice(1));assert.deepEqual(rows[0],src);
 // Unlink only old key=88; the now-live key=4 and reverse edge remain.
 const other=api.brokenIndex(out).items.find(x=>x.edge.id==='clash');const next=api.repair(out,other,same).notes;
 expected[0].noteLinks.to.pop();assert.deepEqual(next,expected);
});
test('review: self, another live edge, another blocked edge, unsupported target and generated key collision all fail closed',()=>{
 for(const dst of [src,peer,conflict])assert.ok(api.repair(rows,{...idx[0],dst},same).error);
 const future={...blank,noteLinks:{v:2,opaque:true}},xs=[...rows.slice(0,-1),future];
 assert.ok(api.repair(xs,{...idx[0],dst:future},same).error);
 assert.ok(api.repair(rows,{...idx[0],dst:legacy},same,()=>k(7)).error);
 const next=api.repair(rows,{...idx[0],dst:blank},same,()=>k(55)).notes,expected=structuredClone(rows);
 expected[0].noteLinks.to[0]=edge('blank',55);expected.at(-1).noteLinks={v:1,key:k(55),to:[]};assert.deepEqual(next,expected);
});
test('review: snapshots cover both ends of old edge, selected new target and reason at atomic commit; unrelated changes kept',()=>{
 const job={...idx[1],dst:blank};
 for(const i of [0,1,5]){
  const removed=rows.filter((_,n)=>n!==i),changed=rows.map((r,n)=>i===n?{...r,body:'另页改动'}:r);
  for(const xs of [removed,changed]){const raw=JSON.stringify(xs);assert.ok(api.repair(xs,job,same).error);assert.equal(JSON.stringify(xs),raw)}
 }
 const occupied=[...rows,note('gone',99)];assert.ok(api.repair(occupied,{...idx[0],dst:blank},same).error);
 const revived=[...rows,note('gone',2)];assert.ok(api.repair(revived,idx[0],same).error);
 const changed=rows.map((r,n)=>n===2?{...r,body:'保留并发正文'}:r);const next=api.repair(changed,job,same,()=>k(55)).notes;assert.equal(next[2],changed[2]);
});
