'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const api=require('../dist/note-links.js'),same=(a,b)=>!!a&&!!b&&JSON.stringify(a)===JSON.stringify(b);
const A='a'.repeat(32),B='b'.repeat(32),C='c'.repeat(32),r=(id,key,to=[])=>({id,title:'同名',...(key?{noteLinks:{v:1,key,to}}:{})});
const a=r('s',A,[{id:'t',key:B}]),b=r('t',B),add=(xs,src,dst)=>api.edit(xs,src,dst,null,same);
test('private graph: exact ID AND incarnation, no matching by name, missing and unknown readable',()=>{
 for(const replacement of [r('u',B),r('t',C),r('t'),{...b,noteLinks:{v:2,key:B,to:[]}}]){
  assert.equal(api.inventory([a,replacement],a).out[0].note,null);assert.deepEqual(api.inventory([a,replacement],replacement).back,[]);
 }
 assert.equal(api.inventory([a,b],a).out[0].note,b);
 const renamed={...b,title:'新名字'};assert.equal(api.inventory([a,renamed],renamed).back[0],a);
});
test('private graph: add/remove are atomic proposals, opaque metadata and stale endpoints refused',()=>{
 const src=r('s'),dst=r('t'),xs=[src,dst],keys=[A,B];
 const next=api.edit(xs,src,dst,null,same,()=>keys.shift()).notes;
 assert.deepEqual(next,[a,b]);assert.deepEqual(xs,[r('s'),r('t')]);
 assert.equal(add(next,a,b).notes,next);
 assert.ok(add([a,{...b,title:'改名'}],a,b).error);assert.ok(add([a],a,b).error);assert.ok(add(next,src,b).error);
 const bad={...b,noteLinks:{v:2}};assert.ok(add([a,bad],a,bad).error);
 assert.deepEqual(api.edit(next,a,null,a.noteLinks.to[0],same).notes,[r('s',A),b]);
});
test('private graph: import blocks both preview and commit-time collisions, including same identity distinct content',()=>{
 const local={...b,title:'本机不同'},file=[a,b];
 for(const scenario of [
  {preview:[local],now:[local]}, {preview:[],now:[local]}, {preview:[local],now:[]},
  {preview:[b],now:[]}, {preview:[local],now:[b]}
 ]){
  const pre=api.importPlan(scenario.preview,file,null,same),res=api.importPlan(scenario.now,file,pre,same);
  assert.equal(res.added,1);assert.equal(res.blocked,1);assert.equal(res.notes[0].noteLinks.to[0].blocked,true);
  assert.deepEqual(res.notes.slice(1),scenario.now);assert.equal(api.inventory(res.notes,res.notes[0]).out[0].note,null);
 }
 assert.deepEqual(api.importPlan([],file,null,same).notes,file);
 assert.equal(api.importPlan(file,file,null,same).notes,file);
});
test('private graph: blocked edges remain inert after export, only explicit selection reconnects',()=>{
 const foreign={...b,title:'另一版本'},xs=api.importPlan([foreign],[a,b],null,same).notes;
 const re=JSON.parse(JSON.stringify(xs)),rest=api.importPlan([],re,null,same).notes;
 assert.equal(api.inventory(rest,rest[0]).out[0].note,null);
 const confirmed=add(rest,rest[0],rest[1]).notes;assert.equal(api.inventory(confirmed,confirmed[0]).out[0].note,foreign===rest[1]?foreign:rest[1]);
 assert.equal(rest[0].noteLinks.to[0].blocked,true);
});
test('neighborhood: reciprocal/cyclic/self links collapse; unresolved incarnations remain separate; only direct nodes',()=>{
 const a=r('a',A,[{id:'a',key:A},{id:'b',key:B},{id:'b',key:C},{id:'c',key:C,blocked:true}]);
 const b=r('b',B,[{id:'a',key:A},{id:'c',key:C}]),c=r('c',C,[{id:'a',key:A}]),other=r('d',C,[{id:'b',key:B}]);
 const frozen=JSON.stringify([a,b,c,other]),n=api.neighborhood(a,api.inventory([a,b,c,other],a));
 assert.equal(n.loop.note,a);assert.deepEqual(n.neighbors.map(x=>[x.id,x.note?.id,x.in,x.out,x.missing]),
  [['b','b',true,true,null],['b',undefined,false,false,'missing'],['c','c',true,false,'blocked']]);
 assert.equal(JSON.stringify([a,b,c,other]),frozen);
 const plain=r('unlinked');assert.deepEqual(api.neighborhood(plain,api.inventory([plain],plain)),{neighbors:[],loop:null});
});
