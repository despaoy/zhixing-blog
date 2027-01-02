// Verify the recorded controlled outcomes, distinct from the developer's suites.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=n=>fs.readFileSync(path.join(__dirname,n+'.log'),'utf8').trim().split('\n').map(JSON.parse);
let checks=0;
function check(name,pass,pred){
 const events=read(name),end=events.at(-1);assert.equal(end.type,pass?'PASS':'FAIL',name);assert.equal(end.serverHits,0,name+' reference fixture must remain offline');pred(end,events);checks++;
}
check('68bc036-mask-css',false,(r,e)=>{assert.match(r.error,/Timeout 3000ms exceeded/);assert.ok(r.stack.some(x=>x.includes(':93:')));assert.deepEqual(e.filter(x=>x.type==='finished'&&x.asset.endsWith('/night.webp')).map(x=>x.source),['/','/manga.css'])});
check('normal',true,r=>assert.equal(r.css,1));
check('missingAll',true,(r,e)=>{
 assert.equal(r.css,1);const timing=e.findLast(x=>x.type==='waitForLoadState-exit')?.timing;assert.ok(timing);
 assert.ok(timing.masked.length>=3);assert.ok(timing.masked.every(x=>x.at(-1)===0));assert.ok(timing.resources.filter(x=>x[0].includes('/wallpapers/')).every(x=>x.at(-1)>0));
});
check('holdDefault',true,(r,e)=>assert.ok(e.find(x=>x.type==='independent hold first default response')&&e.find(x=>x.type==='independent release first default response')));
for(const [name,phase,cause] of [
 ['abortCSS','release stylesheet and verify both real responses',/return its own 200/],
 ['response503','release stylesheet and verify both real responses',/return its own 200/],
 ['wrongCSS','release stylesheet and verify both real responses',/bytes differ from known wallpaper/],
 ['absentCSS','await real stylesheet request with response held',/missing independent stylesheet request/],
 ['abortImg','detached decode',/Timeout 3000ms exceeded/],
 ['wrongImg','detached decode',/bytes differ from known wallpaper/],
 ['wrongDefault','reject empty and default reference controls',/bytes differ from known wallpaper/],
]){
 check(name,false,r=>{
  const d=JSON.parse(r.error.slice('independent split reference: '.length));assert.equal(d.phase,phase,name);assert.match(r.cause,cause,name);
  if(name==='abortCSS')assert.equal(d.requests[1].end,'requestfailed');
  if(name==='response503')assert.equal(d.requests[1].status,503);
  if(name==='absentCSS')assert.equal(r.css,0);
 });
}
const matrix=read('browser-matrix').at(-1);assert.deepEqual(matrix,{checks:13,result:'PASS'});
console.log(JSON.stringify({oldTimingFault:1,finalLifecycleControls:checks-1,finalBrowserMatrix:matrix.checks,totalControlledDecisions:checks+matrix.checks,result:'PASS'}));
