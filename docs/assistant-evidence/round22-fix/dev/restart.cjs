// Actual persistent Chromium profile and static app; never uses application
// globals for reads. Fixed synthetic loopback origin, real keyboard/clicks.
'use strict';
const fs=require('node:fs'),http=require('node:http'),os=require('node:os'),path=require('node:path');
const assert=require('node:assert/strict'),{chromium}=require('playwright');
const root=path.resolve(process.argv[2]||'dist'),profile=fs.mkdtempSync(path.join(os.tmpdir(),'zx-later-restart-'));
const server=http.createServer((req,res)=>{
 if(req.url==='/seed'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><title>synthetic seed</title>')}
 const f=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html'));
 if(!f.startsWith(root+path.sep)||!fs.existsSync(f))return res.writeHead(404).end();
 const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp'};
 res.setHeader('Content-Type',types[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(res);
});
let ctx,origin,journal=[];
const legacy='zx-read-later-v1',k='zx-read-later-v2',ids=['rwkv-key','point-dg','lora'];
const privateRaw='[{"id":"local-synthetic","title":"synthetic","body":"private-fixture","category":"生活日常","summary":"","tags":[],"date":"2026-01-02","local":true}]';
const draftRaw='{"version":1,"articles":[]}';
async function inspect(p){return p.evaluate(()=>new Promise((resolve,reject)=>{
 const r=indexedDB.open('zx-read-later-v2',1);r.onupgradeneeded=()=>r.transaction.abort();r.onerror=()=>reject(r.error);
 r.onsuccess=()=>{const db=r.result,tx=db.transaction('shelf','readonly'),get=tx.objectStore('shelf').get('ids');
  tx.oncomplete=()=>{db.close();resolve(get.result)};tx.onabort=()=>{db.close();reject(tx.error)};
 };
}))}
async function launch(){
 ctx=await chromium.launchPersistentContext(profile,{executablePath:process.env.CHROMIUM_PATH,headless:true});
 ctx.setDefaultTimeout(8000);journal=[];
 ctx.on('request',r=>journal.push([r.method(),r.url(),r.postData()]));
 await ctx.route(u=>u.origin!==origin,r=>r.abort());
 return ctx.pages()[0]||ctx.newPage();
}
async function load(p,hash){
 await p.goto(origin+'/#'+hash);await p.waitForFunction(()=>document.querySelector('#wallStatus')?.textContent.includes('漫画手账')&&
  !document.querySelector('#laterStatus')?.textContent.includes('正在核对'),null,{polling:40});
 await p.waitForFunction(u=>performance.getEntriesByName(u).some(e=>e.responseEnd>0),origin+'/wallpapers/manga.webp',{polling:40});
}
async function noOtherWrites(p){assert.deepEqual(await p.evaluate(()=>[localStorage.getItem('zx-read-later-v1'),localStorage.getItem('zx-drafts'),localStorage.getItem('zx-article-drafts-v1')]),[null,privateRaw,draftRaw])}
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));origin='http://127.0.0.1:'+server.address().port;
 let p=await launch();await p.goto(origin+'/seed');await p.evaluate(([raw,draft,first])=>{
  localStorage.setItem('zx-read-later-v1',JSON.stringify([first]));
  localStorage.setItem('zx-drafts',raw);localStorage.setItem('zx-article-drafts-v1',draft);
  localStorage.setItem('zx-wall-state','{"id":"manga","auto":false}');
 },[privateRaw,draftRaw,ids[0]]);
 await load(p,'articles');const q=await ctx.newPage();await load(q,'articles');journal=[];
 const b=(page,id)=>page.locator('button[data-later="'+id+'"]');
 await Promise.all([b(p,ids[1]).click(),b(q,ids[2]).click()]);
 for(const page of [p,q])for(const id of ids)await page.locator('button[data-later="'+id+'"][aria-pressed=true]').waitFor({state:'attached'});
 const before=await inspect(p);assert.deepEqual(before.slice().sort(),ids.slice().sort());assert.deepEqual(await inspect(q),before);await noOtherWrites(p);assert.deepEqual(journal,[]);
 await ctx.close();ctx=null;
 p=await launch();await load(p,'later');for(const id of ids)await p.locator('#laterEntries a[href="#post/'+id+'"]').waitFor();
 assert.deepEqual(await inspect(p),before);assert.equal(await p.locator('#laterCount').textContent(),'3 篇文章');await noOtherWrites(p);journal=[];
 await b(p,ids[1]).click();await p.locator('#laterEntries a[href="#post/'+ids[1]+'"]').waitFor({state:'detached'});
 const after=await inspect(p);assert.deepEqual(after,before.filter(id=>id!==ids[1]));assert.deepEqual(journal,[]);
 await ctx.close();ctx=null;
 p=await launch();await load(p,'later');assert.deepEqual(await inspect(p),after);
 assert.equal(await p.locator('#laterCount').textContent(),'2 篇文章');assert.equal(await p.locator('#laterEntries a[href="#post/'+ids[1]+'"]').count(),0);
 await noOtherWrites(p);console.log(JSON.stringify({browser:'native persistent Chromium',firstCommit:before,reopened:before,afterRemove:after,reopenedAgain:await inspect(p),legacyRetired:true,privateBytesUnchanged:true,interactionRequests:0,normalCloseNotCrash:true}));
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await ctx?.close();await new Promise(resolve=>server.close(resolve));fs.rmSync(profile,{recursive:true,force:true})});
