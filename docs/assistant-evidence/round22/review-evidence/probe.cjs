// Independent Chromium reviewer. Run from repo root; arguments: dist, output, cases (comma separated).
// Nothing is written to dist. The exact single-line blind-toggle mutant is served only in its context.
// Real app pages, Web Locks/storage/Input events; no injected "storage" event and no reload to force convergence.
'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const [distArg,out,which='natural']=process.argv.slice(2),dist=path.resolve(distArg);
const files=new Map(Object.entries({'/':'document','/manga.css':'stylesheet','/note-render.css':'stylesheet','/wallpapers/manga.webp':'image',
 ...Object.fromEntries(['vendor/markdown-it.min','vendor/katex.min','vendor/prism-notes.min','note-render','reading-chapters','article-backup','article-markdown-import','article-studio','app','wall'].map(s=>['/'+s+'.js','script']))}));
const [A,B,K]=['point-dg','rwkv-key','zx-read-later-v1'],wall=JSON.stringify({id:'manga',auto:false}),N='zx-drafts',D='zx-article-drafts-v1';
const priv=JSON.stringify([{id:'local-review22',title:'合成私人标记',body:'SYNTH-PRIVATE-R22',category:'生活日常',summary:'合成',tags:['合成'],date:'2026-12-18',local:true}]);
const draft=JSON.stringify({version:1,articles:[{id:'pub-review22',revision:1,title:'合成草稿',body:'SYNTH-UNPUBLISHED-R22',category:'技术学习',summary:'合成',updated:'2026-12-18T00:00:00.000Z'}]});
const args=[K,A,B,N,D],sleep=ms=>new Promise(r=>setTimeout(r,ms)),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const summary={node:process.version,appSHA256:sha(fs.readFileSync(path.join(dist,'app.js'))),steps:[],failures:[]};
const hashes=Object.fromEntries([...files].map(([f])=>[f,sha(fs.readFileSync(path.join(dist,f==='/'?'index.html':f.slice(1))))]));
const put=()=>fs.writeFileSync(out,JSON.stringify(summary,null,1)+'\n');
function snapshot([k,a,b,n,d]){
 const button=id=>{const el=document.querySelector('button[data-later="'+id+'"]');return el?[el.getAttribute('aria-pressed'),el.textContent,el.getAttribute('aria-label'),el.disabled]:null};
 return {raw:window.reviewRaw(k),privateOK:[window.reviewRaw(n),window.reviewRaw(d)],buttons:[button(a),button(b)],hash:location.hash,
  shelf:[...document.querySelectorAll('#laterEntries a.post')].map(e=>e.getAttribute('href')),visibility:document.visibilityState,focus:document.hasFocus()};
}
function instrument({K,A,B,mode}){
 if(!location.search.includes('tab='))return; // Ignore Playwright's initial opaque about:blank.
 const tab=new URL(location.href).searchParams.get('tab'),raw=Storage.prototype.getItem;
 window.reviewRaw=k=>raw.call(localStorage,k);
 const log=window.reviewTrace=[],time=()=>+(performance.timeOrigin+performance.now()).toFixed(2);
 const add=(what,more={})=>log.push({t:time(),what,...more});
 window.reviewMark=add;
 const dom=()=>[A,B].map(id=>document.querySelector('button[data-later="'+id+'"]')?.getAttribute('aria-pressed')??null);
 let lockDepth=0;
 for(const method of ['getItem','setItem','removeItem','clear']){
  const f=Storage.prototype[method];Storage.prototype[method]=function(k,v){
   if(this===localStorage && (k===K||method==='clear')){
    if(mode==='lose-write'&&method==='setItem'&&JSON.parse(v).length===2){add('discard-write-control',{v});return;}
    const res=f.apply(this,arguments);
    add(method,{value:method==='getItem'?res:(v??null),insideLock:lockDepth>0});return res;
   }
   if(this===localStorage && method!=='getItem')add('other-write',{key:k??null});
   return f.apply(this,arguments);
  };
 }
 const lp=Object.getPrototypeOf(navigator.locks),request=lp.request;
 lp.request=function(...ar){
  if(ar[0]!==K)return request.apply(this,ar);
  const cb=ar.pop(),gate=!!window.reviewGateCall;add('request',{gate});
  ar.push(function(...aa){add('grant',{gate});lockDepth++;try{return cb.apply(this,aa)}finally{lockDepth--;add('callback-return',{gate})}});
  return request.apply(this,ar);
 };
 window.addEventListener('storage',ev=>{
  if(ev.key!==K&&ev.key!==null)return;
  add('event',{key:ev.key,old:ev.oldValue,new:ev.newValue,source:new URL(ev.url).searchParams.get('tab'),
   trusted:ev.isTrusted,areaMatches:ev.storageArea===localStorage,dom:dom(),visibility:document.visibilityState});
  if(mode==='ignore-event'&&tab==='P')ev.stopImmediatePropagation();
 },true);
 for(const target of [['focus',window],['blur',window],['visibilitychange',document],['freeze',document],['resume',document],['pageshow',window]]){
  target[1].addEventListener(target[0],e=>add(target[0],{trusted:e.isTrusted,visibility:document.visibilityState}),true);
 }
 document.addEventListener('click',e=>{
  const ctl=e.target.closest('button[data-later]');if(!ctl)return;
  add('click',{id:ctl.dataset.later,aria:ctl.getAttribute('aria-pressed'),trusted:e.isTrusted});
  if(mode==='extra-traffic')fetch('wallpapers/manga.webp');
 },true);
 let prev;new MutationObserver(()=>{const now=dom();if(JSON.stringify(now)!==JSON.stringify(prev)){add('dom',{dom:now});prev=now}}).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-pressed']});
}
let server,browser,origin;
async function run(mode,iteration){
 const rec={mode,iteration,startup:[],events:[],observations:[]};summary.steps.push(rec);
 const ctx=await browser.newContext({storageState:{cookies:[],origins:[{origin,localStorage:[['zx-wall-state',wall],[N,priv],[D,draft]].map(([name,value])=>({name,value}))}]}});
 ctx.setDefaultTimeout(8000);
 const net=[],errors=[],pages=[];let pump=null,cdpBus=null,frameSession=null,pendingFrame=null,releasedAt=0;
 ctx.on('request',r=>net.push(r));ctx.on('page',p=>p.on('pageerror',e=>errors.push(String(e))));
 const traffic=()=>net.slice(rec.startup.reduce((a,s)=>a+s.length,0)).map(r=>[r.method(),r.url().replace(origin,''),r.resourceType()]);
 await ctx.route(u=>u.origin!==origin,r=>r.abort());
 if(mode==='blind-toggle'||mode==='bad-label'){
  await ctx.route(origin+'/app.js',async r=>{
   const res=await r.fetch(),src=await res.text();
   const [old,next]=mode==='blind-toggle'?['else if(add)ids.add(p.id);else ids.delete(p.id);','else if(ids.has(p.id))ids.delete(p.id);else ids.add(p.id);']:['b.textContent=action;','b.textContent="错误标签";'];
   assert.equal(src.split(old).length,2,'mutant source anchor');const changed=src.replace(old,next);
   rec.mutantSHA=sha(changed);await r.fulfill({response:res,body:changed});
  });
 }
 await ctx.addInitScript(instrument,{K,A,B,mode});
 const snap=async p=>{const s=await p.evaluate(snapshot,args);s.privateOK=JSON.stringify(s.privateOK)===JSON.stringify([priv,draft]);return s;};
 async function inspect(tag){
  const s=await Promise.all(pages.map(snap));rec.observations.push({tag,pages:s});return s;
 }
 const valid=(ss,ids)=>ss.every(s=>{
  const vals=JSON.parse(s.raw||'[]');return s.privateOK&&vals.length===ids.length&&ids.every(x=>vals.includes(x))&&s.buttons.every((b,i)=>{
   const expected=ids.includes([A,B][i]),label=expected?'取消收藏':'加入收藏';
   return b && b[0]===String(expected)&&b[1]===label&&b[2]?.startsWith(label+'：《')&&b[3]===false;
  });
 });
 async function converge(tag,ids){
  let start=/^(different-add|same-remove|same-add)$/.test(tag)?releasedAt:performance.now(),last,ss;
  do{
   if(/^(different-add|same-remove|same-add)$/.test(tag)){
    // Never accept an intermediate DOM state between the first and second callback.
    const outstanding=await pages[0].evaluate(async k=>{const a=await navigator.locks.query();return [...a.held,...a.pending].filter(l=>l.name===k).length},K);
    if(outstanding){await sleep(10);continue}
   }
   ss=await Promise.all(pages.map(snap));const newKey=JSON.stringify(ss);
   if(newKey!==last){rec.observations.push({tag,afterMs:Math.round(performance.now()-start),pages:ss});last=newKey}
   if(valid(ss,ids)&&performance.now()-start<=8000)return;
   if(performance.now()-start<8000)await sleep(Math.min(50,8000-(performance.now()-start)));
  }while(performance.now()-start<8000);
  throw Error('CONVERGENCE '+tag+' deadline 8000ms');
 }
 async function open(tab){
  const from=net.length;let p;
  if(mode==='frame-only'&&tab==='P'){
   const blank=await ctx.newPage(),b=await ctx.newCDPSession(blank),cid=(await b.send('Target.getTargetInfo')).targetInfo.browserContextId;await blank.close();
   cdpBus=await browser.newBrowserCDPSession();
   [p]=await Promise.all([ctx.waitForEvent('page'),cdpBus.send('Target.createTarget',{url:'about:blank',background:true,enableBeginFrameControl:true,browserContextId:cid})]);
   frameSession=await ctx.newCDPSession(p);
   pump=setInterval(()=>{if(!pendingFrame)pendingFrame=frameSession.send('HeadlessExperimental.beginFrame',{}).catch(e=>errors.push(String(e))).finally(()=>{pendingFrame=null})},16);
  }else p=await ctx.newPage();pages.push(p);
  await p.goto(origin+'/?tab='+tab+'#articles');await p.waitForLoadState('load');
  await p.waitForFunction(()=>document.querySelector('#wallStatus')?.textContent==='当前壁纸：漫画手账'&&
   getComputedStyle(document.body).backgroundImage.includes('wallpapers/manga.webp')&&
   performance.getEntriesByType('resource').some(e=>e.name.endsWith('/wallpapers/manga.webp')&&e.responseEnd>0&&e.decodedBodySize>0));
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const req=net.slice(from),seen=[];
  for(const r of req){
   const u=new URL(r.url()),type=r.resourceType(),res=await r.response();
   assert.equal(u.origin,origin);assert.equal(files.get(u.pathname),type);assert.equal(r.method(),'GET');assert.equal(r.postData(),null);
   assert.equal(u.search,u.pathname==='/'?'?tab='+tab:'');assert.ok(res?.ok());assert.equal(await res.finished(),null);seen.push(u.pathname);
   const expected=(u.pathname==='/app.js'&&rec.mutantSHA)||hashes[u.pathname];assert.equal(sha(await res.body()),expected,'asset hash '+u.pathname);
  }
  assert.deepEqual([...seen].sort(),[...files.keys()].sort(),'exact startup asset multiset');
  rec.startup.push(seen);assert.deepEqual(errors,[]);return p;
 }
 const ctl=(p,id)=>p.locator('button[data-later="'+id+'"]');
 const wait=async(p,fn,arg,options={})=>(await p.waitForFunction(fn,arg,{timeout:8000,...options})).dispose();
 async function queued(p,q,x,y,order){
  await p.evaluate(k=>new Promise(held=>{
   window.reviewGateCall=true;navigator.locks.request(k,()=>new Promise(done=>{window.reviewRelease=done;held()}));window.reviewGateCall=false;
  }),K);
  try{
   if(order==='pq'){await ctl(p,x).click();await ctl(q,y).click()}
   else if(order==='qp'){await ctl(q,y).click();await ctl(p,x).click()}
   else await Promise.all([ctl(p,x).click(),ctl(q,y).click()]);
   await wait(p,async k=>(await navigator.locks.query()).pending.filter(l=>l.name===k).length===2,K);
   const locks=await p.evaluate(async k=>{const s=await navigator.locks.query();return Object.fromEntries(['held','pending'].map(n=>[n,s[n].filter(l=>l.name===k).map(l=>l.clientId)]))},K);
   rec.events.push({phase:'both-pending',order,x,y,held:locks.held.length,pending:locks.pending.length,distinctPending:new Set(locks.pending).size});
   assert.equal(locks.held.length,1);assert.equal(locks.pending.length,2);assert.equal(new Set(locks.pending).size,2);
  }finally{releasedAt=performance.now();await p.evaluate(()=>window.reviewRelease())}
 }
 let error=null;
 try{
  const p=await open('P'),q=await open('Q');const snaps=await inspect('both-ready');assert.ok(valid(snaps,[]));
  if(mode==='blocked-receiver'||mode==='frame-only'){
   // Pause only Chromium virtual time in P. Browser/Playwright/Node wall-clock deadlines remain real.
   // Start the ORIGINAL rAF waiter while B is still false. No patched storage or forged notifications.
   const c=await ctx.newCDPSession(p);
   if(mode==='blocked-receiver')await c.send('Emulation.setVirtualTimePolicy',{policy:'pause'});
   else{clearInterval(pump);if(pendingFrame)await pendingFrame;}
   const start=performance.now(),oldWait=p.waitForFunction(id=>{
    window.reviewSamples=(window.reviewSamples||0)+1;
    return document.querySelector('button[data-later="'+id+'"]')?.getAttribute('aria-pressed')==='true';
   },B,{timeout:8000}).then(async h=>{await h.dispose();return {resolved:true,ms:Math.round(performance.now()-start)}},e=>({resolved:false,ms:Math.round(performance.now()-start),error:e.name}));
   const candidateWait=p.locator('button[data-later="'+B+'"][aria-pressed="true"]').waitFor({state:'attached',timeout:8000})
    .then(()=>({resolved:true,ms:Math.round(performance.now()-start)}),e=>({resolved:false,ms:Math.round(performance.now()-start),error:e.name}));
   for(let n=0;n<160 && !(await p.evaluate(()=>window.reviewSamples||0));n++)await sleep(15);
   assert.ok(await p.evaluate(()=>window.reviewSamples>0),'observer took its initial false sample');
   await ctl(q,B).click();
   if(mode==='frame-only'){await converge('DOM-while-P-frames-held',[B]);rec.DOMAfterMs=Math.round(performance.now()-start)}
   rec.oldWait=await oldWait;rec.candidateWait=await candidateWait;rec.oldSamples=await p.evaluate(()=>window.reviewSamples);
   const held=await inspect('at-8s-before-resume');rec.receivedWhileHeld=await p.evaluate(()=>reviewTrace.filter(e=>e.what==='event').length);
   assert.equal(rec.oldWait.resolved,false);assert.equal(rec.oldWait.error,'TimeoutError');
   assert.equal(rec.candidateWait.resolved,mode==='frame-only');
   if(mode==='blocked-receiver'){
    await c.send('Emulation.setVirtualTimePolicy',{policy:'advance'});
    assert.ok(valid([held[1]],[B]));assert.equal(rec.receivedWhileHeld,0);assert.equal(held[0].buttons[1][0],'false');
   }else{assert.ok(rec.DOMAfterMs<8000);assert.equal(rec.receivedWhileHeld,1);assert.ok(valid(held,[B]));}
   await c.detach();await converge('both-after-scheduler-control',[B]);
  }else if(mode==='async-check'){
   const h=await p.waitForFunction(async k=>(await navigator.locks.query()).pending.filter(l=>l.name===k).length===2,K,{timeout:8000});
   rec.falsePredicateReturn=await h.jsonValue();await h.dispose();assert.equal(rec.falsePredicateReturn,false);
   await ctl(q,B).click();await converge('remote-only',[B]);
  }else if(mode==='freeze'){
   const c=await ctx.newCDPSession(p);await c.send('Page.setWebLifecycleState',{state:'frozen'});
   try{
    await ctl(q,B).click();await wait(q,id=>document.querySelector('button[data-later="'+id+'"]')?.getAttribute('aria-pressed')==='true',B);
    rec.writerDuringFreeze=await snap(q);assert.equal(rec.writerDuringFreeze.raw,JSON.stringify([B]));await sleep(300);
   }finally{await c.send('Page.setWebLifecycleState',{state:'active'})}
   await converge('resume-after-real-freeze',[B]);await c.detach();
  }else if(mode==='ignore-event'){
   // Only Q writes: P cannot mask a dropped notification by processing its own click promise.
   await ctl(q,B).click();await converge('remote-only',[B]);
  }else{
   const order=mode==='natural'?'parallel':mode==='qp'?'qp':'pq';
   await queued(p,q,A,B,order);await converge('different-add',[A,B]);
   await queued(p,q,A,A,order);await converge('same-remove',[B]);
   await queued(p,q,A,A,order);await converge('same-add',[A,B]);
  }
  assert.deepEqual(errors,[]);assert.deepEqual(traffic(),[],'TRAFFIC after startup');
 }catch(e){error=String(e.message)}
 try{rec.final=await inspect('final');rec.trace=await Promise.all(pages.map(p=>p.evaluate(()=>reviewTrace)));rec.extraRequests=traffic();rec.pageErrors=errors;
  if(!error){
   for(const tr of rec.trace){
    assert.ok(tr.filter(e=>e.what==='event').every(e=>e.trusted&&e.areaMatches));
    assert.ok(tr.filter(e=>e.what==='click').every(e=>e.trusted));
    assert.deepEqual(tr.filter(e=>e.what==='other-write').map(e=>e.key),['zx-theme']);
   }
   if(['freeze','blocked-receiver','frame-only','async-check'].includes(mode)){
    const t=rec.trace[0];if(mode==='freeze'){rec.lifecycleObserved=t.filter(e=>['freeze','resume','visibilitychange'].includes(e.what));}
    assert.ok(t.some(e=>e.what==='event'&&e.source==='Q'&&e.new===JSON.stringify([B])));
   }else{
    const writes=rec.trace.flat().filter(e=>['setItem','removeItem'].includes(e.what)),ev=rec.trace.flat().filter(e=>e.what==='event');
    assert.equal(writes.length,4,'2 distinct adds + 1 removal + 1 same-ID re-add');
    assert.ok(writes.every(w=>w.insideLock));assert.equal(ev.length,4);
    for(const [i,t] of rec.trace.entries())for(const e of t.filter(e=>e.what==='event'))assert.equal(e.source,i===0?'Q':'P');
   }
  }
 }catch(e){error||=String(e.message)}finally{clearInterval(pump);await cdpBus?.detach().catch(()=>{});await ctx.close()}
 const negatives={'lose-write':'CONVERGENCE different-add','ignore-event':'CONVERGENCE remote-only','blind-toggle':'CONVERGENCE same-remove','bad-label':'CONVERGENCE different-add','extra-traffic':'TRAFFIC after startup'};
 if(negatives[mode]){rec.expectFailure=negatives[mode];rec.observed=error;rec.ok=error?.startsWith(negatives[mode])||false}
 else{rec.ok=!error;if(error)rec.observed=error}
 if(!rec.ok)summary.failures.push({mode,iteration,error});put();
 console.log(JSON.stringify({mode,iteration,ok:rec.ok,observed:error?.split('\n')[0]||null}));
}
(async()=>{server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost'),f=files.has(u.pathname)?path.join(dist,u.pathname==='/'?'index.html':u.pathname.slice(1)):null;
 if(!f)return res.writeHead(404).end();res.writeHead(200,{'Content-Type':({'.html':'text/html','.css':'text/css','.js':'application/javascript','.webp':'image/webp'})[path.extname(f)]});fs.createReadStream(f).pipe(res);
});await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:which.includes('frame-only')?['--run-all-compositor-stages-before-draw']:[]});summary.browser=browser.version();
 for(const m of which.split(',')){const [mode,nn]=m.split('*');for(let i=1;i<=Number(nn||1);i++)await run(mode,i)}
})().catch(e=>{summary.failures.push(String(e));console.error(e)}).finally(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r));put();if(summary.failures.length)process.exitCode=1});
