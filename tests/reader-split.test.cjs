'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises'),path=require('node:path');
const {verifySplitBytes}=require('./reader-split.cjs');
test('split wall: both exact finished requests must independently contain pinned shipped bytes',async()=>{
 const origin='http://127.0.0.1:19000',wall='sakura',bytes=await readFile(path.join(__dirname,'../dist/wallpapers/sakura.webp'));
 const altered=Buffer.concat([bytes,Buffer.from([0])]);
 function request(referer,body=bytes,status=200){
  const r={url:()=>origin+'/wallpapers/sakura.webp',headers:()=>({referer:origin+referer}),
   response:async()=>({request:()=>r,status:()=>status,finished:async()=>null,body:async()=>body})};
  return r;
 }
 const doc=request('/'),css=request('/manga.css'),check=rs=>verifySplitBytes(rs,origin,wall);
 await check([doc,css]);
 for(const rs of [[request('/',altered),css],[doc,request('/manga.css',altered)]])
  await assert.rejects(check(rs),/differs from pinned shipped sakura bytes/);
 await assert.rejects(check([doc,request('/manga.css',bytes,503)]),/own 200/);
 for(const rs of [[doc],[css],[css,doc],[doc,doc],[doc,css,css]])
  await assert.rejects(check(rs),/distinct real stylesheet request/);
});
