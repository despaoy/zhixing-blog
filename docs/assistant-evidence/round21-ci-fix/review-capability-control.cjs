// Controlled branch coverage using actual writer localStorage and browser-native events.
// Only in a disposable test copy, prevent observation of the event before both
// app and test handlers; this is NOT a claim of naturally missing file events.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process'),A=require('node:assert/strict');
const src=fs.realpathSync(process.argv[2]),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'zx21-capability-review-'));
try{
 fs.cpSync(path.join(src,'tests'),path.join(tmp,'tests'),{recursive:true});fs.cpSync(path.join(src,'dist'),path.join(tmp,'dist'),{recursive:true});
 const f=path.join(tmp,'tests/topic-filter.browser-cases.cjs');let s=fs.readFileSync(f,'utf8');
 function change(old,next){A.equal(s.split(old).length,2);s=s.replace(old,next)}
 const marker="window.topicStorageEvents=[];window.topicStorageBefore=[];";
 change(marker,marker+`
   window.reviewIntercepted=[];
   window.addEventListener('storage',event=>{
    if(location.protocol==='file:'&&event.key==='zx-drafts'){
     reviewIntercepted.push({trusted:event.isTrusted,shared:event.storageArea===localStorage,key:event.key});
     event.stopImmediatePropagation();
    }
   },{capture:true});
 `);
 // Repeat only the measured file test in fresh browser contexts, never retry
 // a failed native test; report every branch. All candidate UI assertions remain.
 change("for(const entry of ['file','http'])test('topic filter: '","for(let reviewRun=0;reviewRun<6;reviewRun++)for(const entry of ['file'])test('topic filter: '");
 const record="lateNativeEvents:(await events(p)).length,verifiedExplicitReturn:true,postStartupRequests:0";
 change(record,record+",controlledInterceptedEvents:await p.evaluate(()=>reviewIntercepted)");
 fs.writeFileSync(f,s);
 const result=cp.spawnSync(process.execPath,['--test','--test-name-pattern','topic filter: actual file entry and another tab',path.join(tmp,'tests/app.test.browser.cjs')],{encoding:'utf8',env:{...process.env,NODE_PATH:path.dirname(path.dirname(require.resolve('playwright')))} ,timeout:180000});
 process.stdout.write(result.stdout);process.stderr.write(result.stderr);
 A.equal(result.status,0);const lines=result.stdout.split('\n').filter(x=>x.startsWith('ℹ {')).map(x=>JSON.parse(x.slice(2)));
 A.equal(lines.length,6);const simulated=lines.filter(x=>x.scope==='shared-bytes-event-not-observed-in-window');A.ok(simulated.length>0,'no actually shared file area was available in the six controlled contexts');
 for(const r of simulated){A.deepEqual(r.controlledInterceptedEvents,[{trusted:true,shared:true,key:'zx-drafts'}]);A.equal(r.lateNativeEvents,0);A.equal(r.verifiedExplicitReturn,true);A.equal(r.postStartupRequests,0)}
 console.log(JSON.stringify({epistemic:'controlled suppression, not naturally missing event',contexts:lines.length,sharedNativeEventIntercepted:simulated.length,actualIsolated:lines.filter(x=>x.scope==='isolated').length,status:'PASS'}));
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
