'use strict';
const a=require('node:assert/strict'),path=require('node:path');
const m=require(path.resolve(process.env.PRODUCT||'dist','note-links.js'));
const K=i=>i.toString(16).padStart(32,'0'), id=i=>'n-'+i;
let seed=0x1664525;
const r=n=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed%n;};
const edge=(i,key,blocked)=>({id:id(i),key:K(key),...(blocked?{blocked:true}:{})});
const row=(i,key,to)=>({id:id(i),title:'同名'+i%2,noteLinks:{v:1,key:K(key),to}});
function check(xs,c){
 const before=JSON.stringify(xs);
 const actual=m.neighborhood(c,m.inventory(xs,c));
 const code=(i,k)=>JSON.stringify([i,k]);
 const compact=n=>[n.id,n.key,n.note?.id||null,n.out,n.in,n.missing];
 const records=new Map();
 function set(i,k){const sign=code(i,k);if(!records.has(sign))records.set(sign,[i,k,null,false,false,null]);return records.get(sign)}
 const own=c.noteLinks;
 for(const e of own.to){
  const slot=set(e.id,e.key),target=xs.find(n=>n.id===e.id&&n.noteLinks.key===e.key);
  if(e.blocked)slot[5]='blocked';else if(!target)slot[5]='missing';else {slot[2]=e.id;slot[3]=true}
 }
 for(const x of xs)if(x.noteLinks.to.find(e=>!e.blocked&&e.id===c.id&&e.key===own.key)){
  const slot=set(x.id,x.noteLinks.key);slot[2]=x.id;slot[4]=true;
 }
 const loop=records.get(code(c.id,own.key))||null;records.delete(code(c.id,own.key));
 const sort=x=>x.sort((p,q)=>code(p[0],p[1]).localeCompare(code(q[0],q[1])));
 a.deepEqual(sort(actual.neighbors.map(compact)),sort([...records.values()]));a.deepEqual(actual.loop?compact(actual.loop):null,loop);
 a.equal(JSON.stringify(xs),before);return actual.neighbors.length;
}
const src=row(0,7,[edge(0,7),edge(1,7),edge(2,7),edge(3,1),edge(4,7,true),edge(1,8)]),p=row(1,7,[edge(0,7)]),q=row(2,7,[]),s=row(3,7,[]),t=row(4,7,[edge(0,7)]);
check([src,p,q,s,t],src);
let cases=1,total=0;
for(let sample=0;sample<83;sample++){
 let count=3+r(28),xs=Array.from({length:count},(_,i)=>row(i,r(4),[]));
 for(const x of xs){const refs=new Map();for(let j=0;j<14;j++){const i=r(count+2),k=xs[i]?.noteLinks.key||K(r(4)),e={id:id(i),key:r(5)===0?K(9):k,...(r(8)===0?{blocked:true}:{})};refs.set(JSON.stringify([e.id,e.key]),e)}x.noteLinks.to=[...refs.values()]}
 for(const x of xs){total+=check(xs,x);cases++;total+=check(xs.slice().reverse(),x);cases++}
}
console.log(JSON.stringify({seed:'0x1664525',projectionChecks:cases,returnedNeighbors:total,outcome:'pass'}))
