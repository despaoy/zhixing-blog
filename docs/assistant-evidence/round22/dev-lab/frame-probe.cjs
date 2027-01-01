// Instrument a disposable copy of the *actual* old/candidate test; no production
// JS replacement. In controlled mode only: hold the second renderer's first
// real lock callback and pause frame delivery to the first renderer, leaving
// JavaScript tasks, real storage and real trusted event delivery enabled.
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process');
const root=path.resolve(process.argv[2]||'.'),mode=process.argv[3]||'natural',N=Number(process.argv[4]||1);
if (!['frames','natural','queue'].includes(mode)||!Number.isInteger(N)||N<1) throw Error('arguments: <root with dist/tests> natural|queue|frames <count>');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'zx22-frames-'));
try{
 for(const dir of ['dist','tests'])fs.cpSync(path.join(root,dir),path.join(tmp,dir),{recursive:true});
 const file=path.join(tmp,'tests/read-later.browser-cases.cjs');
 let src=fs.readFileSync(file,'utf8');
 function rep(from,to){if(src.split(from).length!==2)throw Error('missing/ambiguous test anchor '+from);src=src.replace(from,to)}
 rep("ctx.setDefaultTimeout(8000);","const probe=await require("+JSON.stringify(path.join(__dirname,'frame-session.cjs'))+")(ctx,"+JSON.stringify(mode)+");ctx.setDefaultTimeout(8000);");
 rep("return {open,load,quiet,sameStores,writes,fileWrites};","return {open,load,quiet,sameStores,writes,fileWrites,probe};");
 if(mode==='frames')rep('assert.deepEqual(JSON.parse(await stored(p)).sort(),[a,b]);','assert.deepEqual(JSON.parse(await stored(p)).sort(),[a,b]); await f.sameStores(p);await f.sameStores(q);f.quiet();return; // diagnostic ends at the original competing-add stage\n');
 rep('await queued(a,b);','await queued(a,b); await f.probe.beforeWait();');
 // Old or candidate test may put other assertions at this boundary.
 rep('await state(p,b,true);await state(q,a,true);','try{await state(p,b,true);await state(q,a,true)}finally{await f.probe.resume()}');
 rep("async function gate(){","t.after(()=>f.probe.stop()); async function gate(){");
 fs.writeFileSync(file,src);
 const main=path.join(tmp,'tests/app.test.browser.cjs');
 src=fs.readFileSync(main,'utf8');
 if(mode==='frames')rep('headless: true','headless: true, args:["--run-all-compositor-stages-before-draw"]');
 rep("require('./read-later.browser-cases.cjs')({test,assert", "for(let i=0;i<"+N+";i++)require('./read-later.browser-cases.cjs')({test:(name,fn)=>{if(name.includes('real two-tab queued'))test(name+' '+i,fn)},assert");
 fs.writeFileSync(main,src);
 const r=spawnSync(process.execPath,['--test','--test-name-pattern=real two-tab queued',main],{stdio:'inherit',
 env:{...process.env,NODE_PATH:path.dirname(path.dirname(require.resolve('playwright/package.json')))}});
 process.exitCode=r.status??1;
}finally{fs.rmSync(tmp,{force:true,recursive:true})}
