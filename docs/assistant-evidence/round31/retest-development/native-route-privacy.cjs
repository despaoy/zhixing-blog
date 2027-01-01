// Independent of the delayed test harness. Hold REAL IndexedDB transactions;
// exact deployed product bytes, real clicks/hashchange and async storage reads.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{chromium}=require('playwright');
const {readRaw,writeRaw}=require('../../../../tests/draft-idb-probe.cjs');
const root=path.resolve('dist'),secret='ZX31_ROUTE_BOUNDARY_QUOTE_SECRET',thought='ZX31_PRIVATE_THOUGHT',local='local-zx31-boundary';
const records=JSON.stringify([{id:local,title:'仅本机合成摘录',date:'2027-01-01',category:'科研笔记',summary:'合成',tags:[],local:true,body:thought,excerpt:{v:1,articleId:'point-dg',title:'已保存旧标题',text:secret}}]);
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp'};
async function hold(holder,key){
 await holder.evaluate(key=>new Promise((resolve,reject)=>{
  const req=indexedDB.open(key+'-tx-v1',1);req.onerror=()=>reject(req.error);
  req.onsuccess=()=>{
   const db=req.result,tx=db.transaction('data','readwrite'),store=tx.objectStore('data');window.txHold={cycles:0,ended:false,release:false};
   tx.oncomplete=()=>{txHold.ended=true;db.close()};
   tx.onabort=()=>{db.close();reject(tx.error)};
   function keep(){const g=store.get('raw');g.onsuccess=()=>{txHold.cycles++;resolve();if(!txHold.release)keep()}}
   keep();
  };
 }),key);
}
async function release(holder){
 await holder.evaluate(()=>{txHold.release=true});await holder.waitForFunction(()=>txHold.ended);
}
async function observe(p,expectedRoute){
 return p.evaluate(([secret,thought,local,expectedRoute])=>({
  hash:location.hash,heading:document.querySelector('#content h2')?.textContent||null,
  status:document.querySelector('#content>[role=status]')?.textContent||null,
  searchLabel:document.querySelector('#search')?.getAttribute('aria-label')||null,
  count:document.querySelector('#count')?.textContent||null,
  excerptControls:document.querySelectorAll('#excerptReview,#excerptReviewRows,.excerpt-review-row,#excerptGroupStatus').length,
  privateMarkers:[secret,thought,local].some(m=>document.querySelector('#content').innerHTML.includes(m)),
  readProbe:window.routeProbe[expectedRoute]||null
 }),[secret,thought,local,expectedRoute]);
}
async function at(p,hash,title){await p.waitForURL(u=>u.hash===hash);await p.locator('#content').getByRole('heading',{name:title,level:2,exact:true}).waitFor()}
(async()=>{
 const server=http.createServer((req,res)=>{
  const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html'));
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return res.writeHead(404).end();
  res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res)
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  const origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  const ctx=await browser.newContext({viewport:{width:320,height:780},storageState:{cookies:[],origins:[{origin,localStorage:[{name:'zx-wall-state',value:JSON.stringify({id:'manga',auto:false})}]}]}});
  const errors=[],requests=[],p=await ctx.newPage(),holder=await ctx.newPage();
  p.on('request',r=>requests.push({method:r.method(),url:r.url(),body:r.postData()}));p.on('pageerror',e=>errors.push(e.message));
  await holder.goto(origin+'/#home');await writeRaw(holder,'zx-drafts',records);await writeRaw(holder,'zx-article-drafts-v1','[]');
  await p.addInitScript(()=>{
   window.routeProbe={};const original=IDBDatabase.prototype.transaction;
   IDBDatabase.prototype.transaction=function(...args){
    const tx=original.apply(this,args),hash=location.hash;
    const expected=hash==='#articles'?'zx-drafts-tx-v1':hash==='#studio'?'zx-article-drafts-v1-tx-v1':null;
    if(expected===this.name&&tx.mode==='readonly'){
     const entry=routeProbe[hash]??=( {began:0,completed:0} );entry.began++;
     tx.addEventListener('complete',()=>entry.completed++);
    }
    return tx;
   };
  });
  await p.goto(origin+'/#notebook');await at(p,'#notebook','我的私人笔记');
  await p.waitForFunction(()=>document.querySelector('#wallStatus').textContent==='当前壁纸：漫画手账'&&performance.getEntriesByType('resource').some(e=>e.name.endsWith('/wallpapers/manga.webp')&&e.responseEnd>0));
  await p.locator('#excerptReview summary').press('Enter');await p.locator('#excerptSource option').nth(1).waitFor({state:'attached'});
  await p.locator('#excerptSource').selectOption('0');assert.equal(await p.locator('#excerptReviewRows blockquote').textContent(),secret);
  const cut=requests.length;
  const output={browser:browser.version(),exactPrivateBytesBefore:records.length};
  await hold(holder,'zx-drafts');
  try{
   await p.locator('[data-nav=articles]').click();await at(p,'#articles','全部文章');
   await p.waitForFunction(()=>routeProbe['#articles']?.began>0);
   output.publicWhilePrivateTransactionHeld=await observe(p,'#articles');
   const pre=output.publicWhilePrivateTransactionHeld;
   assert.equal(pre.heading,'全部文章');assert.equal(pre.searchLabel,'搜索文章');assert.equal(pre.count,'6 篇文章');
   assert.equal(pre.excerptControls,0);assert.equal(pre.privateMarkers,false);assert.equal(pre.readProbe.completed,0);
   const held=await holder.evaluate(()=>({...txHold}));assert.ok(held.cycles>0&&!held.ended&&!held.release);
   await p.getByRole('searchbox',{name:'搜索文章',exact:true}).fill(secret);
   assert.equal(await p.locator('#count').textContent(),'0 篇文章');assert.equal(await p.locator('#posts .post').count(),0);
  }finally{await release(holder)}
  await p.waitForFunction(()=>routeProbe['#articles'].completed===routeProbe['#articles'].began);
  await p.goBack();await at(p,'#notebook','我的私人笔记');assert.equal(await p.locator('#excerptReviewRows blockquote').textContent(),secret);
  await hold(holder,'zx-article-drafts-v1');
  try{
   await p.locator('[data-nav=studio]').click();await p.waitForURL(u=>u.hash==='#studio');
   await p.waitForFunction(()=>routeProbe['#studio']?.began>0);
   output.loadingWhileStudioTransactionHeld=await observe(p,'#studio');const pending=output.loadingWhileStudioTransactionHeld;
   assert.equal(pending.status,'正在打开…');assert.equal(pending.excerptControls,0);assert.equal(pending.privateMarkers,false);
   assert.equal(pending.readProbe.completed,0);assert.equal(pending.heading,null);
  }finally{await release(holder)}
  await at(p,'#studio','文章草稿箱');output.studioCommitted=await observe(p,'#studio');assert.equal(output.studioCommitted.privateMarkers,false);assert.equal(output.studioCommitted.excerptControls,0);
  assert.equal(await readRaw(p,'zx-drafts'),records);assert.equal(await readRaw(p,'zx-article-drafts-v1'),'[]');
  output.noteBytesIdentical=true;output.articleDraftBytesIdentical=true;output.requestDelta=requests.length-cut;output.pageErrors=errors;
  assert.equal(output.requestDelta,0);assert.deepEqual(errors,[]);
  console.log(JSON.stringify(output,null,2));await ctx.close()
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1});
