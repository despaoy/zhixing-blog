// Independent instrumentation of exact historical test in a disposable tree.
// Product code is copied byte-for-byte; only synthetic test instrumentation added.
// Usage: node review-file-event-probe.cjs baseline/tests baseline/dist
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process'),A=require('node:assert/strict');
const [tests,dist]=process.argv.slice(2).map(x=>fs.realpathSync(x));
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'zx21-file-review-'));
try {
 fs.cpSync(tests,path.join(tmp,'tests'),{recursive:true});fs.cpSync(dist,path.join(tmp,'dist'),{recursive:true});
 const f=path.join(tmp,'tests/topic-filter.browser-cases.cjs');let s=fs.readFileSync(f,'utf8');
 function edit(old,next){A.equal(s.split(old).length,2);s=s.replace(old,next)}
 edit("if(local)await ctx.addInitScript(({raw,wall})=>{",`if(local)await ctx.addInitScript(({raw,wall})=>{
   window.review21={events:[],seeded:{notes:localStorage.getItem('zx-drafts'),wall:localStorage.getItem('zx-wall-state')},vis:[]};
   const snap=(e)=>({key:e.key,oldN:e.oldValue?e.oldValue.length:null,newN:e.newValue?e.newValue.length:null,newEqual:e.newValue===localStorage.getItem(e.key),actualIds:JSON.parse(localStorage.getItem('zx-drafts')||'[]').map(r=>r.id),eventURL:e.url,visible:document.visibilityState,mono:performance.now()});
   addEventListener('storage',e=>{const record=snap(e);window.review21.events.push(record);queueMicrotask(()=>{record.after={count:document.querySelector('#count')?.textContent,options:[...document.querySelectorAll('#tagFilter option:checked')].map(o=>[o.value,o.textContent])}})});
   document.addEventListener('visibilitychange',()=>window.review21.vis.push([document.visibilityState,performance.now()]));
 `);
 edit("const changed=JSON.stringify(privateRows.slice(1));await other.evaluate(value=>localStorage.setItem('zx-drafts',value),changed);\n  await p.locator('.empty').waitFor();",`const changed=JSON.stringify(privateRows.slice(1));
  const pre=await Promise.all([p,other].map(page=>page.evaluate(()=>({href:location.href,origin:location.origin,ids:JSON.parse(localStorage.getItem('zx-drafts')||'[]').map(r=>r.id),doc:document.querySelector('#count').textContent,seeded:{notes:__reviewSeedLength(),wall:window.review21.seeded.wall},lock:typeof navigator.locks?.request,focused:document.hasFocus(),vis:document.visibilityState}))));
  const writer=await other.evaluate(value=>{localStorage.setItem('zx-drafts',value);return {readback:localStorage.getItem('zx-drafts')===value,visible:document.visibilityState}},changed);
  let failure=null;try{await p.locator('.empty').waitFor({timeout:1700})}catch(err){failure=err}
  const post=await Promise.all([p,other].map(page=>page.evaluate(()=>({actualIds:JSON.parse(localStorage.getItem('zx-drafts')||'[]').map(x=>x.id),uiCount:document.getElementById('count').textContent,uiIds:[...document.querySelectorAll('#posts a.post')].map(e=>e.getAttribute('href')),selected:document.getElementById('tagFilter').value,selectedLabel:document.querySelector('#tagFilter option:checked').textContent,events:window.review21.events,vis:window.review21.vis}))));
  t.diagnostic('PROBE '+JSON.stringify({pre,writer,post,failed:!!failure}));if(failure)throw failure;`);
 s=s.replace("window.review21={events:[],seeded:","window.__reviewSeedLength=()=>window.review21.seeded.notes?.length??null;window.review21={events:[],seeded:");

 const repeat=Number(process.env.REPEAT||1);
 if(repeat>1)edit("test('topic filter: actual file entry and another tab changing the private vocabulary',async t=>{", "for(let i=0;i<"+repeat+";i++)test('topic filter: actual file entry and another tab changing the private vocabulary probe '+i,async t=>{");
 fs.writeFileSync(f,s);
 const result=cp.spawnSync(process.execPath,['--test','--test-name-pattern','topic filter: actual file',path.join(tmp,'tests/app.test.browser.cjs')],{encoding:'utf8',env:{...process.env,NODE_PATH:path.dirname(path.dirname(require.resolve('playwright')))} ,timeout:300000});
 process.stdout.write(result.stdout);process.stderr.write(result.stderr);process.exitCode=result.status;
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
