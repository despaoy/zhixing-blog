'use strict';
const path=require('node:path'),assert=require('node:assert/strict');
const {wallPixels,width,height}=require(path.resolve(process.argv[2],'tests/wall-pixels.cjs'));
assert.deepEqual([width,height],[4,128]);const ref={width,height,data:Buffer.alloc(512*4)};
for(let i=0;i<512;++i){ref.data.set([21+(i%17),140+(i%7),126,255],i*4);}
ref.data[1]=185;ref.data[4]=202;
for(const [name,set,ok] of [['identical',[],true],['owner-(0,0)-G-only',[[1,184]],true],['owner-(1,0)-R-only',[[4,203]],true],
 ['exact-two-reported-sakura-units',[[1,184],[4,203]],false],['two-units-of-one-channel',[[1,183]],false],['two-channels-at-one-location',[[1,184],[0,22]],false],['nonopaque',[[3,254]],false]]){
 const actual={width,height,data:Buffer.from(ref.data)};for(const [idx,v] of set)actual.data[idx]=v;
 const result=wallPixels(ref,actual);assert.equal(result.ok,ok);console.log(JSON.stringify({name,...result}));
}
