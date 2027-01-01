// Optional stronger evidence than live renderer reads: graceful Chromium process restart with same private temporary profile.
'use strict';
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),assert=require('node:assert/strict');
const [dist,out]=process.argv.slice(2),k='zx-read-later-v1',ids=['point-dg','rwkv-key'],wall='{"id":"manga","auto":false}',wallKey='zx-wall-state';
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'zx22-syntheticprofile-')),log={appHash:require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(dist,'app.js'))).digest('hex'),boots:[]};
const assets=new Map([['/','document'],['/manga.css','stylesheet'],['/note-render.css','stylesheet'],['/wallpapers/manga.webp','image'],...['vendor/markdown-it.min','vendor/katex.min','vendor/prism-notes.min','note-render','reading-chapters','article-backup','article-markdown-import','article-studio','app','wall'].map(s=>['/'+s+'.js','script'])]);
const server=http.createServer((req,res)=>{const p=new URL(req.url,'http://localhost').pathname;if(!assets.has(p))return res.writeHead(404).end();
 const f=path.join(dist,p==='/'?'index.html':p.slice(1));res.writeHead(200,{'Content-Type':{'.js':'application/javascript','.html':'text/html','.css':'text/css','.webp':'image/webp'}[path.extname(f)]});fs.createReadStream(f).pipe(res)});
const delay=ms=>new Promise(r=>setTimeout(r,ms));let origin,ctx;
async function run(phase){
 ctx=await chromium.launchPersistentContext(profile,{headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--no-first-run']});const net=[],errors=[];
 // Assert no app document already restored before monitors are attached.
 assert.ok(ctx.pages().every(p=>p.url()==='about:blank'));ctx.on('request',r=>net.push(r));ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));ctx.setDefaultTimeout(8000);
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const cdp=await ctx.browser().newBrowserCDPSession();const pid=(await cdp.send('SystemInfo.getProcessInfo')).processInfo.find(x=>x.type==='browser')?.id;assert.ok(pid);await cdp.detach();
 const b={phase,pid,loads:[]};log.boots.push(b);
 await ctx.addInitScript(({phase,k,wall,wallKey})=>{
  if(location.protocol!=='http:')return;
  window.reviewPre={raw:localStorage.getItem(k),wall:localStorage.getItem(wallKey)};
  if(phase===1&&location.search==='?P'&&reviewPre.wall===null)localStorage.setItem(wallKey,wall);
  window.reviewE=[];addEventListener('storage',e=>{if(e.key===k)reviewE.push({old:e.oldValue,value:e.newValue,trusted:e.isTrusted,area:e.storageArea===localStorage})});
 },{phase,k,wall,wallKey});
 let cursor=0;
 async function open(name,route){
  assert.equal(net.length,cursor);const p=await ctx.newPage(),url=origin+'/?'+name+'#'+route;await p.goto(url);await p.waitForLoadState('load');
  await p.waitForFunction(()=>document.querySelector('#wallStatus')?.textContent==='当前壁纸：漫画手账'&&getComputedStyle(document.body).backgroundImage.includes('wallpapers/manga.webp')&&performance.getEntriesByType('resource').some(e=>e.name.endsWith('/wallpapers/manga.webp')&&e.responseEnd>0&&e.decodedBodySize>0));
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const initial=net.slice(cursor),all=[];
  for(const r of initial){const u=new URL(r.url());assert.equal(u.origin,origin);assert.equal(assets.get(u.pathname),r.resourceType());assert.equal(u.search,u.pathname==='/'?'?'+name:'');assert.equal(r.method(),'GET');assert.equal(r.postData(),null);
   const res=await r.response();assert.ok(res.ok());assert.equal(await res.finished(),null);all.push(u.pathname)}
  assert.deepEqual(all.sort(),[...assets.keys()].sort());cursor=net.length;
  b.loads.push({name,rawBeforeApp:await p.evaluate(()=>reviewPre),startupGET:all.length});return p;
 }
 if(phase===1){
  const [a,z]=ids,p=await open('P','articles'),q=await open('Q','articles');assert.equal(b.loads[0].rawBeforeApp.raw,null);assert.equal(b.loads[0].rawBeforeApp.wall,null);assert.equal(b.loads[1].rawBeforeApp.wall,wall);
  await p.evaluate(k=>new Promise(held=>navigator.locks.request(k,()=>new Promise(release=>{window.reviewRelease=release;held()}))),k);
  try{
   await Promise.all([p.locator('button[data-later="'+a+'"]').click(),q.locator('button[data-later="'+z+'"]').click()]);
   const t=performance.now();let locks;
   do{locks=await p.evaluate(async k=>{const s=await navigator.locks.query();return [s.held.filter(l=>l.name===k).length,s.pending.filter(l=>l.name===k).length,new Set(s.pending.filter(l=>l.name===k).map(l=>l.clientId)).size]},k);
    if(locks.join(',')==='1,2,2')break;await delay(20)}while(performance.now()-t<8000);
   assert.deepEqual(locks,[1,2,2]);b.locks=locks;
  }finally{await p.evaluate(()=>window.reviewRelease())}
  for(const pg of [p,q])for(const id of ids)await pg.locator('button[data-later="'+id+'"][aria-pressed="true"]').waitFor({state:'attached'});
  b.final=await Promise.all([p,q].map(pg=>pg.evaluate(k=>({raw:localStorage.getItem(k),events:reviewE}),k)));
  assert.equal(b.final[0].raw,b.final[1].raw);assert.deepEqual(JSON.parse(b.final[0].raw).sort(),ids);
  assert.ok(b.final.every(s=>s.events.length===1&&s.events.every(e=>e.trusted&&e.area)));
 }else{
  const p=await open('R','later');const item=b.loads[0].rawBeforeApp;
  assert.equal(item.raw,log.boots[0].final[0].raw);assert.equal(item.wall,wall);
  for(const id of ids)await p.locator('#laterEntries button[data-later="'+id+'"][aria-pressed="true"]').waitFor({state:'attached'});
  b.shelf=await p.locator('#laterEntries a.post').evaluateAll(xs=>xs.map(x=>x.getAttribute('href')).sort());
  assert.deepEqual(b.shelf,ids.map(x=>'#post/'+x));assert.equal(await p.locator('#laterCount').innerText(),'2 篇文章');
 }
 b.extraRequests=net.slice(cursor).map(r=>r.url());assert.deepEqual(b.extraRequests,[]);assert.deepEqual(errors,[]);await ctx.close();ctx=null;
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;await run(1);await run(2);assert.notEqual(log.boots[0].pid,log.boots[1].pid);log.ok=true})().catch(e=>{log.error=String(e.stack);console.error(e);process.exitCode=1}).finally(async()=>{await ctx?.close();await new Promise(r=>server.close(r));fs.rmSync(profile,{recursive:true,force:true});fs.writeFileSync(out,JSON.stringify(log,null,1)+'\n')});
