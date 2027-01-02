'use strict';
// Exercise a broad set of invalids against both versions. No browser, no
// expected bytes from a user page. Run: node oracle-audit.cjs <base> <candidate>
const path=require('node:path'),assert=require('node:assert/strict');
const [old,now]=process.argv.slice(2).map(s=>require(path.resolve(s,'tests/wall-pixels.cjs')));
const {width,height}=now;assert.equal(width*height,512);const body=Buffer.from(Array.from({length:512},(_,i)=>[(i*5)%251,(i*11)%251,(i*31)%251,255]).flat());
let admitted=0,refused=0,fullmap=0;
function check(changes,accept){
 const expected={width,height,data:body},actual={width,height,data:Buffer.from(body)};
 for(const [index,delta] of changes)actual.data[index]+=delta;
 const a=old.wallPixels(expected,actual),b=now.wallPixels(expected,actual),stats=now.differenceStats(expected,actual);
 assert.deepEqual(a,b);assert.equal(b.ok,accept);
 const pos=new Set(changes.map(([i])=>i>>>2));assert.equal(stats.pixels,pos.size);
 let channels=[0,0,0,0];for(const [i] of changes)channels[i%4]++;
 assert.deepEqual(stats.channels,channels);const ix=[...pos];assert.deepEqual(stats.bounds,ix.length?[Math.min(...ix.map(i=>i%4)),Math.min(...ix.map(i=>i>>>2)),Math.max(...ix.map(i=>i%4)),Math.max(...ix.map(i=>i>>>2))]:null);
 assert.equal(stats.max,changes.reduce((m,[i])=>Math.max(m,Math.abs(body[i]-actual.data[i])),0));
 if(accept)admitted++;else refused++;fullmap++;
}
check([],true);
for(let p=0;p<512;p++)for(let c=0;c<3;c++){
 const n=p*4+c;check([[n,1]],true);check([[n,2]],false);check([[n,1],[4*((p+1)%512)+c,1]],false);
}
for(let p=0;p<512;p++)check([[p*4+3,-1]],false);
check([[17,1],[33,1]],false);check([[1,1],[4,1]],false);
console.log(JSON.stringify({fixed:[width,height],admitted,refused,fullmap,oldAndNewVerdictsIdentical:true}));
