// Inject ONLY test-harness scheduling latency around delivery of the actual
// native hashchange to the unchanged application route listener, never patch
// dist or synthesize an application event. A delayed test action is meaningful
// only if the old test proves it read the OLD notebook count.
'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync,spawnSync}=require('node:child_process'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const root=process.cwd(),file='tests/excerpt-review.browser-cases.cjs',name='^excerpt review: exact same-title sources';
const base=process.env.CI_BASE_TREE?process.env.CI_BASE_TREE+':'+file:'89e14662a0b833d83439b41aa1d78cb6752b1e34';
const original=execFileSync('git',['cat-file','blob',base],{cwd:root,encoding:'utf8'});
const corrected=fs.readFileSync(path.join(root,file),'utf8');
const nativeDelay=`
   const add=window.addEventListener;
   window.addEventListener=function(type,fn,options){
    if(this!==window||type!=="hashchange"||fn.name!=="route")return add.call(this,type,fn,options);
    return add.call(this,type,function(event){
     const target=new URL(event.newURL).hash;
     if(!["#articles","#home","#archive","#later","#studio"].includes(target))return fn.call(this,event);
     const heading=document.querySelector("#content h2")?.textContent;
     window.delayedRoutes??=[];delayedRoutes.push({target,oldHeading:heading,
       oldSearch:document.querySelector("#search")?.getAttribute("aria-label")||null,
       oldCount:document.querySelector("#count")?.textContent||null,trusted:event.isTrusted});
     // Keep the same actual native event object and native URL/history.
     // Deliberately lengthen scheduling latency; no production IDB bypass.
     setTimeout(()=>fn.call(this,event),3000);
    },options);
   };
`;
const marker='window.mutations=[];';
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'zx31-route-rehearsal-'));
function digest(p){return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')}
try {
 fs.cpSync(path.join(root,'tests'),path.join(temp,'tests'),{recursive:true});
 fs.symlinkSync(path.join(root,'dist'),path.join(temp,'dist'),'dir');
 const dep=path.dirname(require.resolve('playwright/package.json'));
 const nodePath=[path.dirname(dep),process.env.NODE_PATH].filter(Boolean).join(path.delimiter);
 console.log(JSON.stringify({base,productAppSha256:digest(path.join(root,'dist/app.js')),delayMs:3000,method:'actual native hashchange deferred by test harness only',cases:2}));
 for(const [which,body] of [['exact-original',original],['corrected',corrected]]) {
  assert.ok(body.includes(marker));
  const report="t.diagnostic(JSON.stringify({delayedRoutes:await p.evaluate(()=>delayedRoutes)}));";
  const tail="assert.doesNotMatch(await p.evaluate(()=>JSON.stringify(navigation.entries().map(e=>[e.url,e.getState()]))),";
  const instrumented=body.replace(marker,marker+nativeDelay)
   .replace("assert.equal(await p.locator('#count').textContent(),'0 篇文章');",report+"\n  assert.equal(await p.locator('#count').textContent(),'0 篇文章');")
   .replace(tail,report+"\n  "+tail);
  fs.writeFileSync(path.join(temp,file),instrumented);
  const run=spawnSync(process.execPath,['--test','--test-name-pattern='+name,'tests/app.test.browser.cjs'],{cwd:temp,env:{...process.env,NODE_PATH:nodePath},encoding:'utf8',timeout:110000});
  if(run.error)throw run.error;
  const out=run.stdout+'\n'+run.stderr;
  console.log('\n'+which+' exit '+run.status+'\n'+out);
  if(which==='exact-original'){
   assert.notEqual(run.status,0);
   assert.ok(out.includes("'0 篇笔记' !== '0 篇文章'"),out);
   assert.match(out,/fail 2/);
  }else {
   assert.equal(run.status,0,out);
   assert.match(out,/pass 2/);
   assert.match(out,/"target":"#articles","oldHeading":"我的私人笔记","oldSearch":"搜索私人笔记","oldCount":"0 篇笔记","trusted":true/);
   for(const target of ['#home','#archive','#later','#studio'])assert.ok(out.includes('"target":"'+target+'"'));
  }
 }
 console.log('Result: the exact old sequence failed both widths with the same old-notebook count; both corrected target-page waits passed with unchanged product.');
}finally {fs.rmSync(temp,{recursive:true,force:true})}
