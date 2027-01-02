'use strict';
// Synthetic 4×128 opaque gutter; only (3,79) is from the owner's written RGB observation.
const assert=require('node:assert/strict');
const {PNG}=require('playwright-core/lib/utilsBundle');
const {width,height,wallPixels}=require('../../../../tests/wall-pixels.cjs');
const ref=new PNG({width,height});
for(let y=0;y<height;y++)for(let x=0;x<width;x++)ref.data.set([30+x,33+y%7,60+(x+y)%8,255],(y*width+x)*4);
const i=(79*width+3)*4;
ref.data.set([32,34,63,255],i);
const encoded=PNG.sync.write(ref,{filterType:0,deflateLevel:0});
const repacked=PNG.sync.write(ref,{filterType:4,deflateLevel:9});
ref.data[i]++;
const winLike=PNG.sync.write(ref,{filterType:4,deflateLevel:9});
ref.data[i]++;
const bigger=PNG.sync.write(ref);
const a=PNG.sync.read(encoded);
for(const [label,png,ok] of [['re-encoded',repacked,true],['one red level',winLike,true],['two red levels',bigger,false]]){
 const bytesEqual=png.equals(encoded),pixels=wallPixels(a,PNG.sync.read(png));
 assert.equal(bytesEqual,false);assert.equal(pixels.ok,ok);console.log(JSON.stringify({label,bytesEqual,pixels}));
}
