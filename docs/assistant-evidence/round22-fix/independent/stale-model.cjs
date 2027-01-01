// Controlled renderer-cache model in the actual Chromium browser. It makes the
// SECOND writer's storage read stale while retaining real user clicks, lock
// manager, storage setItem/removeItem and native cross-document events.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),http=require('node:http'),{chromium}=require('playwright'),sha=x=>require('node:crypto').createHash('sha256').update(x).digest('hex');
const [distArg,out]=process.argv.slice(2),dist=path.resolve(distArg),key='zx-read-later-v1',A='point-dg',B='rwkv-key',wall='{"id":"manga","auto":false}';
const allowed=new Map([['/','document'],['/manga.css','stylesheet'],['/note-render.css','stylesheet'],['/wallpapers/manga.webp','image'],...fs.readdirSync(dist).filter(f=>f.endsWith('.js')).map(x=>['/'+x,'script']),...fs.readdirSync(path.join(dist,'vendor')).filter(s=>s.endsWith('.js')).map(x=>['/vendor/'+x,'script'])]);
const log={appHash:sha(fs.readFileSync(path.join(dist,'app.js'))),cases:[]};let browser,origin;
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost'),f=path.join(dist,u.pathname==='/'?'index.html':'.'+u.pathname);
 if(!f.startsWith(dist+path.sep)||!fs.existsSync(f)||!allowed.has(u.pathname))return res.writeHead(404).end();res.writeHead(200,{'Content-Type':{'.js':'application/javascript','.html':'text/html','.css':'text/css','.webp':'image/webp'}[path.extname(f)]});fs.createReadStream(f).pipe(res)});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function run(mode,reverse){
 const target=[A,...mode==='different'?[B]:[]],old=mode==='same-remove'?JSON.stringify([A,B]):null,wanted=mode==='same-remove'?[B]:target;
 const r={mode,reverse,old,wanted,boot:[],trace:[]};log.cases.push(r);
 const c=await browser.newContext({storageState:{cookies:[],origins:[{origin,localStorage:[{name:'zx-wall-state',value:wall},...old===null?[]:[{name:key,value:old}]]}]}});
 c.setDefaultTimeout(8000);let from=0;const net=[],errors=[];c.on('request',q=>net.push(q));c.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));await c.route(u=>u.origin!==origin,q=>q.abort());
 await c.addInitScript(({key,old})=>{
  if(location.protocol!=='http:')return;
  const raw=Storage.prototype.getItem,append=(what,meta)=>trace.push({what,t:performance.timeOrigin+performance.now(),meta});
  window.trace=[];window.reviewNative=()=>raw.call(localStorage,key);window.reviewArm=false;
  Storage.prototype.getItem=function(k){if(k===key&&window.reviewArm&&this===localStorage){const actual=raw.call(this,k);append('FORCED_STALE',{override:old,actual});return old}return raw.apply(this,arguments)};
  for(const op of ['setItem','removeItem']){
   const f=Storage.prototype[op];Storage.prototype[op]=function(k,v){if(k===key&&this===localStorage){const before=reviewNative(),res=f.apply(this,arguments);append(op,{before,after:reviewNative(),arg:v??null});return res}return f.apply(this,arguments)}
  }
  addEventListener('storage',e=>{if(e.key===key)append('event',{old:e.oldValue,value:e.newValue,trusted:e.isTrusted,source:e.url})});
  const proto=Object.getPrototypeOf(navigator.locks),request=proto.request;
  proto.request=function(...args){if(args[0]!==key)return request.apply(this,args);const cb=args.pop();args.push(function(...aa){const force=window.reviewForceNext;window.reviewForceNext=false;window.reviewArm=!!force;append('lock-grant',{forced:!!force});try{return cb.apply(this,aa)}finally{window.reviewArm=false}});return request.apply(this,args)};
 },{key,old});
 async function open(name){
  assert.equal(net.length,from);const p=await c.newPage();const start=origin+'/?'+name;await p.goto(start+'#articles');await p.waitForLoadState('load');
  await p.waitForFunction(()=>document.querySelector('#wallStatus')?.textContent==='当前壁纸：漫画手账'&&getComputedStyle(document.body).backgroundImage.includes('wallpapers/manga.webp')&&performance.getEntriesByType('resource').some(e=>e.name.endsWith('/wallpapers/manga.webp')&&e.decodedBodySize>0&&e.responseEnd>0));
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const req=net.slice(from);for(const q of req){const u=new URL(q.url()),res=await q.response();assert.equal(allowed.get(u.pathname),q.resourceType());assert.equal(q.method(),'GET');assert.equal(q.postData(),null);assert.ok(res?.ok());assert.equal(await res.finished(),null)}
  assert.equal(req.filter(q=>q.url().endsWith('/wallpapers/manga.webp')).length,1);r.boot.push(req.map(q=>q.url().replace(origin,'')));from=net.length;
  return p;
 }
 try{
  const P=await open('P'),Q=await open('Q'),pages=[P,Q],first=reverse?Q:P,second=reverse?P:Q;
  const id=p=>mode==='different'?(p===P?A:B):A;
  await P.evaluate(k=>new Promise(ready=>navigator.locks.request(k,()=>new Promise(release=>{window.gate=release;ready()}))),key);
  await second.evaluate(()=>window.reviewForceNext=true);
  try{
   for(const p of [first,second])await p.locator('button[data-later="'+id(p)+'"]').click();
   let locks,start=Date.now();do{locks=await P.evaluate(async k=>{const l=await navigator.locks.query();return [l.held.filter(x=>x.name===k).length,l.pending.filter(x=>x.name===k).length,new Set(l.pending.filter(x=>x.name===k).map(x=>x.clientId)).size]},key);if(locks.join(',')==='1,2,2')break;await delay(15)}while(Date.now()-start<8000);
   assert.deepEqual(locks,[1,2,2]);r.queued=locks;
  }finally{await P.evaluate(()=>window.gate())}
  const deadline=Date.now()+8000;
  while(Date.now()<deadline){
   const n=await P.evaluate(async k=>{let x=await navigator.locks.query();return [...x.held,...x.pending].filter(x=>x.name===k).length},key);if(n===0)break;await delay(20);
  }
  await delay(300);r.after=await Promise.all(pages.map(p=>p.evaluate(([A,B])=>({raw:reviewNative(),aria:[A,B].map(id=>document.querySelector('button[data-later="'+id+'"]').getAttribute('aria-pressed')),trace}),[A,B])));
  r.network=net.slice(from).map(q=>q.url());r.errors=errors;assert.deepEqual(r.network,[]);assert.deepEqual(errors,[]);
  r.writes=r.after.flatMap(p=>p.trace.filter(x=>x.what==='setItem'||x.what==='removeItem'));r.forced=r.after.flatMap(p=>p.trace.filter(x=>x.what==='FORCED_STALE'));
  assert.equal(r.forced.length,1);assert.notEqual(r.forced[0].meta.actual,old,'proven genuinely newer bytes overridden only for forced model');
  assert.ok(r.after.flatMap(p=>p.trace.filter(x=>x.what==='event')).every(e=>e.meta.trusted));
  if(mode==='different'){
   assert.equal(r.writes.length,2);assert.ok(r.writes.every(x=>JSON.parse(x.meta.arg).length===1));
   assert.equal(r.after[0].raw,r.after[1].raw);assert.equal(JSON.parse(r.after[0].raw).length,1);
   assert.equal(JSON.parse(r.after[0].raw)[0],id(second));assert.equal(r.after.flatMap(p=>p.trace.filter(x=>x.what==='event')).length,2);
  }else{
   assert.equal(r.writes.length,2,'same intent called setItem twice under one stale second read');
   assert.deepEqual(JSON.parse(r.after[0].raw).sort(),wanted.sort());
   assert.equal(r.after.flatMap(p=>p.trace.filter(x=>x.what==='event')).length,1,'second identical write does not produce a native event');
  }
  r.ok=true;
 }catch(e){r.ok=false;r.error=String(e.stack)}finally{await c.close()}
 fs.writeFileSync(out,JSON.stringify(log,null,1)+'\n');console.log(mode,reverse,r.ok,r.error?.split('\n')[0]);
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true});log.browser=browser.version();
 for(const m of ['different','same-add','same-remove'])for(const rev of [false,true])await run(m,rev);
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();await new Promise(r=>server.close(r));if(log.cases.length!==6||log.cases.some(x=>!x.ok))process.exitCode=1;fs.writeFileSync(out,JSON.stringify(log,null,1)+'\n')});
