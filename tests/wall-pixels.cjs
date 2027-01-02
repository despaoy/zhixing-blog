// Development oracle for the fixed, opaque gutter only. Not a perceptual
// matcher: 511/512 pixels must be byte-identical, including alpha.
'use strict';
const width=4,height=128;
function wallPixels(expected,actual){
 for(const image of [expected,actual]){
  if(image?.width!==width || image.height!==height || image.data?.length!==width*height*4)
   return {ok:false,reason:'expected a 4×128 RGBA gutter'};
 }
 let changed=null;
 for(let i=0;i<width*height*4;++i){
  const a=expected.data[i],b=actual.data[i],channel=i%4;
  if(channel===3 && (a!==255 || b!==255))return {ok:false,reason:'nonopaque gutter'};
  if(a===b)continue;
  const at={x:(i>>2)%width,y:Math.floor((i>>2)/width),channel,expected:a,actual:b};
  if(Math.abs(a-b)!==1 || changed)return {ok:false,reason:'exceeded a single RGB level in the entire gutter',first:changed,at};
  changed=at;
 }
 return {ok:true,changed};
}
// Diagnostics for the *entire* fixed sample, never a matching criterion. The
// strict comparator above stops at its first disqualifying byte; two reported
// locations do not mean that exactly two locations in the frame differ.
function differenceStats(expected,actual){
 for(const image of [expected,actual])assertShape(image);
 const channels=[0,0,0,0];let pixels=0,max=0,left=width,right=-1,top=height,bottom=-1;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  let changed=false;
  for(let c=0;c<4;c++){const k=(y*width+x)*4+c,d=Math.abs(actual.data[k]-expected.data[k]);
   if(d){changed=true;channels[c]++;max=Math.max(max,d)}
  }
  if(changed){pixels++;left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y)}
 }
 return {pixels,channels,max,bounds:pixels?[left,top,right,bottom]:null};
}
function assertShape(image){
 if(image?.width!==width||image.height!==height||image.data?.length!==width*height*4)throw Error('expected a 4×128 RGBA gutter');
}
module.exports={width,height,wallPixels,differenceStats};
