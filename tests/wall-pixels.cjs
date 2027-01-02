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
module.exports={width,height,wallPixels};
