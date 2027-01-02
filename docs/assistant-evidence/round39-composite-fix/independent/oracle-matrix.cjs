// Exhaust the *positions* for a few defined perturbation families on a synthetic opaque 4×128 RGBA tile.
// This is not an exhaustive enumeration of all RGBA images or actual rendered wallpapers.
'use strict';
const path=require('node:path'),assert=require('node:assert/strict');
const {width:w,height:h,wallPixels:test}=require(path.resolve(process.argv[2],'tests/wall-pixels.cjs'));
const a={width:w,height:h,data:Buffer.alloc(w*h*4,127)};for(let i=3;i<a.data.length;i+=4)a.data[i]=255;
const b={...a,data:Buffer.from(a.data)},counts={exact:0,single:0,adjacentPixels:0,secondChannelSamePixel:0,twoLevels:0,alpha:0};
function probe(name,pass,changes){
 for(const [idx,n] of changes)b.data[idx]+=n;
 assert.equal(test(a,b).ok,pass,name+': '+changes);
 for(const [idx,n] of changes)b.data[idx]-=n;
 counts[name]++;
}
probe('exact',true,[]);
for(let p=0;p<w*h;p++){
 probe('alpha',false,[[p*4+3,-1]]);
 for(let c=0;c<3;c++)for(const n of [-1,1]){
  const i=p*4+c,j=((p+1)%(w*h))*4+c,k=p*4+((c+1)%3);
  probe('single',true,[[i,n]]);probe('adjacentPixels',false,[[i,n],[j,n]]);
  probe('secondChannelSamePixel',false,[[i,n],[k,-n]]);probe('twoLevels',false,[[i,2*n]]);
 }
}
console.log(JSON.stringify({width:w,height:h,counts,comparisons:Object.values(counts).reduce((a,b)=>a+b,0),result:'PASS'}));
