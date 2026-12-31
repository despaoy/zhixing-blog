'use strict';
// Usage: CHROMIUM_PATH=... node race-probe.cjs BASELINE_DIST CANDIDATE_DIST [trials=3]
// Native loopback tabs, ephemeral profiles, no live data. Natural cases only
// mask Web Locks. Controlled cases additionally pause tab A just before its
// notebook setItem, then run tab B to completion; NEVER count these as natural.
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const {createHash}=require('node:crypto'),{chromium}=require('playwright');
const H=b=>createHash('sha256').update(b).digest('hex');
const base=(id,body=id)=>({id,title:id,body,category:'生活日常',summary:'仅合成',tags:[],date:'2026-12-20',local:true});
const incoming=base('imported','测'.repeat(1_800_000)+'\r\n🪴'),file=Buffer.from(JSON.stringify([incoming]));
async function serve(dir){
 const s=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost'),item=path.resolve(dir,'.'+(url.pathname==='/'?'/index.html':url.pathname));
  if(!item.startsWith(dir+path.sep)||!fs.existsSync(item)||!fs.statSync(item).isFile())return res.writeHead(404).end();
  res.setHeader('Content-Type',({'.html':'text/html;charset=utf-8','.js':'text/javascript','.css':'text/css','.webp':'image/webp'})[path.extname(item)]||'application/octet-stream');fs.createReadStream(item).pipe(res);
 });
 await new Promise(r=>s.listen(0,'127.0.0.1',r));return [s,'http://127.0.0.1:'+s.address().port+'/'];
}
async function run(browser,url,flavor,mode,scenario,trial){
 const c=await browser.newContext();let session;
 try{
  await c.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined}));
  const observer=await c.newPage();await observer.goto(url+'#notebook');
  const seed=[base('editable'),base('padding','底'.repeat(1_050_000))];
  await observer.evaluate(x=>localStorage.setItem('zx-drafts',JSON.stringify(x)),seed);
  const [a,b]=await Promise.all([c.newPage(),c.newPage()]);
  for(const [p,index] of [[a,0],[b,1]]){p.setDefaultTimeout(10000);await p.goto(url+(scenario==='different'||(!index&&scenario==='import')?'#write':'#write/editable'));}
  async function fill(p,v){await p.locator('#title').fill(v);await p.locator('#body').fill(v);}
  await Promise.all([fill(a,'A'),fill(b,'B')]);
  assert.equal(await a.evaluate(()=>Boolean(navigator.locks)),false);
  const warnings=[[],[]];
  let importPreview,enterPreview;
  if(mode==='natural'&&scenario==='import')importPreview=new Promise(r=>enterPreview=r);
  for(const [p,i] of [[a,0],[b,1]])p.on('dialog',d=>{
   warnings[i].push(/缺少 Web Locks/.test(d.message()));
   if(i===0&&enterPreview){const r=enterPreview;enterPreview=null;r(d);}else d.accept().catch(()=>{});
  });
  const save=p=>p.evaluate(()=>document.querySelector('#editor').requestSubmit());
  const writeA=()=>scenario==='import'?
   a.locator('#draftImport').setInputFiles({name:'synthetic-large.json',mimeType:'application/json',buffer:file}):save(a);
  const outcome=async(p,isImport)=>{
   await p.waitForFunction(isImport?()=>/已提交导入|导入完成|导入失败/.test(document.querySelector('#draftImportStatus')?.textContent):
    ()=>location.hash.startsWith('#post/')||/本页已提交保存|未保存，输入仍保留/.test(document.querySelector('#saveStatus')?.textContent),undefined,{timeout:10000});
   return p.evaluate(isImport=>({
    outcome:isImport?document.querySelector('#draftImportStatus')?.textContent:location.hash.startsWith('#post/')?'navigated-to-reader':document.querySelector('#saveStatus')?.textContent,
    retained:document.querySelector('#body')?.value??null
   }),isImport);
  };
  let pendingA;
  if(mode==='controlled'){
   session=await c.newCDPSession(a);await session.send('Debugger.enable');
   await a.evaluate(()=>{const set=Storage.prototype.setItem;let once=true;
    Storage.prototype.setItem=function(k,v){if(k==='zx-drafts'&&once){once=false;debugger;}return set.call(this,k,v);};});
   const stopped=new Promise((res,rej)=>{const timer=setTimeout(()=>rej(Error('controlled stop not reached')),9000);session.once('Debugger.paused',m=>{clearTimeout(timer);res(m);});});
   pendingA=writeA();await stopped;await save(b);await outcome(b,false);
   await session.send('Debugger.resume');await pendingA;
  }else if(scenario==='import'){
   pendingA=writeA();const d=await importPreview;await Promise.all([d.accept(),save(b),pendingA]);
  }else{
   const when=Date.now()+350;
   await Promise.all([a,b].map(p=>p.evaluate(t=>{setTimeout(()=>document.querySelector('#editor').requestSubmit(),Math.max(0,t-Date.now()));},when)));
  }
  const [left,right]=await Promise.all([outcome(a,scenario==='import'),outcome(b,false)]);
  await observer.reload();await observer.locator('#posts').waitFor();
  const raw=await observer.evaluate(()=>localStorage.getItem('zx-drafts')),notes=JSON.parse(raw),e=notes.find(x=>x.id==='editable');
  assert.equal(notes.find(x=>x.id==='padding')?.body,seed[1].body,'unrelated padding survived');
  const visible={A:notes.some(n=>n.body==='A'),B:notes.some(n=>n.body==='B'),imported:notes.find(n=>n.id==='imported')?.body===incoming.body};
  const ack=x=>x==='navigated-to-reader'||/导入完成|本页已提交/.test(x||'');
  const bothReported=ack(left.outcome)&&ack(right.outcome),missingAfterBoth=bothReported&&(!visible.B||!(scenario==='import'?visible.imported:visible.A));
  // For same-id, only one version belongs on disk; both reporting an apparent
  // success rather than one rejected conflict is the observation of interest.
  if(mode==='controlled'){assert.ok(missingAfterBoth);assert.ok(scenario==='import'?visible.imported:visible.A);assert.equal(visible.B,false);}
  if(flavor==='candidate'){
   assert.deepEqual(warnings,[[true],[true]]);
   assert.equal(left.retained,'A');assert.equal(right.retained,'B');
  }
  console.log(JSON.stringify({flavor,mode,scenario,trial,backupBytes:scenario==='import'?file.length:undefined,left,right,warnings,visible,bothReported,missingAfterBoth,refreshedRecords:notes.length,refreshedBytes:Buffer.byteLength(raw),refreshedSHA256:H(raw)}));
 }finally{await session?.detach().catch(()=>{});await c.close();}
}
(async()=>{
 const [before,after,count='3']=process.argv.slice(2);if(!before||!after)throw Error('need BASELINE_DIST CANDIDATE_DIST');
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 try{
  console.log(JSON.stringify({version:browser.version(),playwright:require('playwright/package.json').version,backupBytes:file.length,backupSHA256:H(file)}));
  for(const [flavor,dir] of [['baseline',before],['candidate',after]]){
   const root=path.resolve(dir);console.log(JSON.stringify({flavor,appSHA256:H(fs.readFileSync(path.join(root,'app.js')))}));
   const [server,url]=await serve(root);
   try{for(const mode of ['natural','controlled'])for(const scenario of ['different','same','import']){
    for(let i=1;i<=(mode==='natural'?Number(count):1);i++)await run(browser,url,flavor,mode,scenario,i);
   }}finally{await new Promise(r=>server.close(r));}
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
