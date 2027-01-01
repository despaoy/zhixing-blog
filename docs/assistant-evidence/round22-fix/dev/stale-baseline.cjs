// Controlled stale-localStorage read model. Run only on a disposable copy of
// the exact #22 test-only revision; uses real clicks, locks, writes and events.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process');
const root=path.resolve(process.argv[2]||'.'),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'zx22-stale-'));
try{
 for(const dir of ['dist','tests'])fs.cpSync(path.join(root,dir),path.join(tmp,dir),{recursive:true});
 const f=path.join(tmp,'tests/read-later.browser-cases.cjs');let src=fs.readFileSync(f,'utf8');
 const replace=(a,b)=>{if(src.split(a).length!==2)throw Error('bad anchor');src=src.replace(a,b)};
 replace(" test('read later: real two-tab queued", " for(const first of ['p','q'])test('read later: real two-tab queued");
 replace("keeps focus',async t=>{","keeps focus; '+first+' forced first',async t=>{");
 replace("  async function gate(){",`  for(const page of pages)await page.evaluate(k=>{
   const get=Storage.prototype.getItem,request=navigator.locks.request.bind(navigator.locks);
   let active=false;window.beforeGrant=null;window.stale22=[];
   Storage.prototype.getItem=function(name){if(active&&name===k){stale22.push(beforeGrant);return beforeGrant}return get.call(this,name)};
   navigator.locks.request=function(name,...args){
    const callback=args.pop();
    if(name!==k||window.fixtureGate)return request(name,...args,callback);
    return request(name,...args,lock=>{active=true;try{return callback(lock)}finally{active=false}});
   };
  },key);
  async function gate(){`);
 replace("await p.evaluate(k=>new Promise(held=>{navigator.locks.request(k,()=>new Promise(done=>{window.unlockLater=done;held()}))}),key);",
 `await p.evaluate(k=>new Promise(held=>{window.fixtureGate=true;try{navigator.locks.request(k,()=>new Promise(done=>{window.unlockLater=done;held()}))}finally{window.fixtureGate=false}}),key);`);
 replace("   await gate();",`   const before=await stored(p);for(const page of pages)await page.evaluate(v=>window.beforeGrant=v,before);
   await gate();`);
 replace("await Promise.all([button(p,x).click(),button(q,y).click()]);",`const controls=first==='p'?[button(p,x),button(q,y)]:[button(q,y),button(p,x)];
    await controls[0].click();await t.waitFor(async()=>assert.equal(await p.evaluate(async k=>(await navigator.locks.query()).pending.filter(l=>l.name===k).length,key),1),{timeout:8000,interval:40});await controls[1].click();`);
 replace("pages:await snapshots()", "pages:await snapshots(),staleReads:await Promise.all(pages.map(page=>page.evaluate(()=>stale22)))");
 fs.writeFileSync(f,src);
 const r=spawnSync(process.execPath,['--test','--test-name-pattern=real two-tab queued',path.join(tmp,'tests/app.test.browser.cjs')],{
  stdio:'inherit',env:{...process.env,NODE_PATH:path.dirname(path.dirname(require.resolve('playwright/package.json')))}});
 process.exitCode=r.status??1;
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
