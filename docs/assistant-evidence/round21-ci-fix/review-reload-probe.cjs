// Independently instrument exact historical file-reload test in disposable copies.
// Pre-seed storage read occurs before any fixture or app write; preserve old expectations.
// Usage: CHROMIUM_PATH=... REPEAT=24 node review-reload-probe.cjs baseline/tests baseline/dist
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process'),A=require('node:assert/strict');
const [tests,dist]=process.argv.slice(2).map(x=>fs.realpathSync(x));const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'zx21-reload-review-'));
try{
 fs.cpSync(tests,path.join(tmp,'tests'),{recursive:true});fs.cpSync(dist,path.join(tmp,'dist'),{recursive:true});
 const f=path.join(tmp,'tests/read-later.browser-cases.cjs');let js=fs.readFileSync(f,'utf8');
 function change(old,next){A.equal(js.split(old).length,2);js=js.replace(old,next)}
 change("await ctx.addInitScript(({entries,file})=>{",`await ctx.addInitScript(({entries,file})=>{
   const keys=['zx-drafts','zx-article-drafts-v1','zx-wall-state','zx-read-later-v1','zx-theme'];
   const read=()=>Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)]));
   window.reviewReload={before:location.protocol==='file:'?read():null,fixtureWrites:[]};
 `);
 change("if(file&&location.protocol==='file:'&&localStorage.getItem('zx-wall-state')===null)for(const [k,v]of entries)localStorage.setItem(k,v);",
 "if(file&&location.protocol==='file:'&&localStorage.getItem('zx-wall-state')===null)for(const [k,v]of entries){localStorage.setItem(k,v);reviewReload.fixtureWrites.push(k)}\n   if(file&&location.protocol==='file:')reviewReload.after=read();");
 const count=Number(process.env.REPEAT||24);
 change("test('read later: local file keyboard save, reload, restore and remove at 320px',async t=>{","for(let ix=0;ix<"+count+";ix++)test('read later: local file keyboard save, reload, restore and remove at 320px probe '+ix,async t=>{");
 change("await link(p,id).waitFor();await f.load(p,()=>p.reload());await link(p,id).waitFor();await state(p,id,true);",`await link(p,id).waitFor();
  const snapshot=()=>p.evaluate(()=>({preSeed:reviewReload.before,fixtureWrites:reviewReload.fixtureWrites,postSeed:reviewReload.after,
   actual:Object.fromEntries(['zx-drafts','zx-article-drafts-v1','zx-wall-state','zx-read-later-v1','zx-theme'].map(k=>[k,localStorage.getItem(k)])),
   shelfIds:[...document.querySelectorAll('#laterEntries a.post')].map(x=>x.hash),url:location.href}));
  const before=await snapshot();await f.load(p,()=>p.reload());const after=await snapshot();
  let failure;try{await link(p,id).waitFor({timeout:1500})}catch(error){failure=error}
  t.diagnostic('RELOAD '+JSON.stringify({before,after,failed:!!failure}));if(failure)throw failure;await state(p,id,true);`);
 fs.writeFileSync(f,js);
 const result=cp.spawnSync(process.execPath,['--test','--test-name-pattern','read later: local file keyboard save, reload',path.join(tmp,'tests/app.test.browser.cjs')],{encoding:'utf8',env:{...process.env,NODE_PATH:path.dirname(path.dirname(require.resolve('playwright')))},timeout:300000});
 process.stdout.write(result.stdout);process.stderr.write(result.stderr);process.exitCode=result.status;
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
