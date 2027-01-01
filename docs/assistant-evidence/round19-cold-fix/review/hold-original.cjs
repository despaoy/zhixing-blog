'use strict';
module.exports=function holdOriginalWallpaper(){
  // Prevent the default CSS consumer from satisfying the JS restore out of
  // Chromium's in-document image cache. This is a scheduling control, not a
  // change to the source of the image or an artificial second request.
  const sheet=new CSSStyleSheet();sheet.replaceSync(':root{--wall:none!important}');document.adoptedStyleSheets=[sheet];
  const descriptor=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src'),decode=HTMLImageElement.prototype.decode;
  const waiting=new WeakMap();let release;const gate=new Promise(r=>release=r);
  window.rrInputs=0;document.addEventListener('input',()=>++window.rrInputs,true);
  window.rrRelease=()=>{release()};
  Object.defineProperty(HTMLImageElement.prototype,'src',{...descriptor,set(v){
   if(v==='wallpapers/manga.webp'&&!(window.__rrStarted)){
     window.__rrStarted=true;window.review19Original({stack:new Error().stack.split('\n').slice(1,6),inputs:window.rrInputs});
     // Bind and forward the *original application's* call exactly once.
     waiting.set(this,gate.then(()=>descriptor.set.call(this,v)));
     return;
   }
   return descriptor.set.call(this,v);
  }});
  HTMLImageElement.prototype.decode=function(){const w=waiting.get(this);return w?w.then(()=>decode.call(this)):decode.call(this)};
};
