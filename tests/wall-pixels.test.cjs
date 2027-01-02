'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {width,height,wallPixels,differenceStats}=require('./wall-pixels.cjs');
function sample(){return {width,height,data:Buffer.from(Array.from({length:width*height},(_,i)=>[(i*13)%255,(i*17)%255,(i*19)%255,255]).flat())}}
const at=(79*4+3)*4;
test('wall gutter: exact Windows local pixel (3,79) 32/34/63 → 33/34/63 is accepted, as is exact equality',()=>{
 const expected=sample();expected.data.set([32,34,63,255],at);
 const actual={...expected,data:Buffer.from(expected.data)};actual.data[at]=33;
 assert.deepEqual(wallPixels(expected,actual),{ok:true,changed:{x:3,y:79,channel:0,expected:32,actual:33}});
 assert.ok(wallPixels(actual,expected).ok);assert.deepEqual(wallPixels(expected,expected),{ok:true,changed:null});
});
test('wall gutter: multiple locations, multiple channels, two levels, alpha, blank/wrong content and size all fail',()=>{
 const ref=sample();
 for(const change of [x=>{x.data[0]++;x.data[4]++},x=>{x.data[0]++;x.data[1]++},x=>{x.data[0]+=2},
  x=>{x.data[3]--},x=>{x.data.fill(0)},x=>{x.data.reverse()},x=>{x.width=128;x.height=4},x=>{x.data=x.data.subarray(4)}]){
  const x={...ref,data:Buffer.from(ref.data)};change(x);assert.equal(wallPixels(ref,x).ok,false);
 }
});

test('wall gutter: both delayed-sakura Windows deviations together still fail',()=>{
 const ref=sample();ref.data[1]=185;ref.data[4]=202;
 const actual={...ref,data:Buffer.from(ref.data)};actual.data[1]=184;actual.data[4]=203;
 assert.deepEqual(wallPixels(ref,actual),{ok:false,reason:'exceeded a single RGB level in the entire gutter',
  first:{x:0,y:0,channel:1,expected:185,actual:184},at:{x:1,y:0,channel:0,expected:202,actual:203}});
});

test('wall gutter: both decoded-night Windows green deviations together still fail',()=>{
 const ref=sample(),g1=(1*width+0)*4+1,g2=(2*width+0)*4+1;
 ref.data[g1]=42;ref.data[g2]=41;
 const actual={...ref,data:Buffer.from(ref.data)};actual.data[g1]=41;actual.data[g2]=40;
 assert.deepEqual(wallPixels(ref,actual),{ok:false,reason:'exceeded a single RGB level in the entire gutter',
  first:{x:0,y:1,channel:1,expected:42,actual:41},at:{x:0,y:2,channel:1,expected:41,actual:40}});
});

test('wall gutter diagnostics count all deviations, not just the first two in the strict failure',()=>{
 const ref=sample(),actual={...ref,data:Buffer.from(ref.data)};actual.data[1]++;actual.data[5]++;actual.data[6]+=2;
 actual.data[actual.data.length-1]=254;
 assert.equal(wallPixels(ref,actual).ok,false);
 assert.deepEqual(differenceStats(ref,actual),{pixels:3,channels:[0,2,1,1],max:2,bounds:[0,0,3,127]});
 assert.deepEqual(differenceStats(ref,ref),{pixels:0,channels:[0,0,0,0],max:0,bounds:null});
});
