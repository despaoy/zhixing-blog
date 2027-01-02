'use strict';
const fs=require('node:fs'),p=require('node:path'),assert=require('node:assert/strict');
function read(label){const data=JSON.parse(fs.readFileSync(p.join(__dirname,label+'.json')));assert.equal(data.platform,'linux');return data.results}
const out={};
for(const phase of ['baseline','final']){
 const pass=phase==='final',pixels=read(phase+'-paint'),overlay=read(phase+'-overlay'),type=read(phase+'-type'),snap=read(phase+'-snapshot')[0];
 assert.equal(pixels.length,16);assert.equal(overlay.length,4);assert.equal(type.length,10);
 for(const w of [320,1280]){
  for(const key of ['unchanged','encoding','one','two','many','large','alpha','wrong-bytes']){
   const r=pixels.find(r=>r.width===w&&r.caseName===key);assert.equal(r.result,(key==='unchanged'||pass&&['encoding','one'].includes(key))?'accepted':'rejected',key);
   if(key==='wrong-bytes'){assert.ok(r.realDiff.changedPixels>500,JSON.stringify(r));assert.ok(r.mismatches>=1);}
   else assert.equal(r.realDiff.changedPixels,0);
   const exp={encoding:[0,0],one:[1,1],two:[2,2],many:[32,32],large:[1,3],alpha:[1,1]}[key];
   if(exp){assert.deepEqual([r.modelDiff.changedPixels,r.modelDiff.channelUnits],exp);if(key==='one')assert.deepEqual(r.modelDiff.firstDifferences,[[3,79]]);}
  }
  for(const [k,n] of [['overlay-one',1],['overlay-two',2]]){
   const r=overlay.find(r=>r.width===w&&r.caseName===k);assert.equal(r.result,pass&&n===1?'accepted':'rejected');assert.deepEqual([r.modelDiff.changedPixels,r.modelDiff.channelUnits],[n,n]);
  }
 }
 const clean=type.filter(r=>r.caseName==='clean');assert.equal(clean.length,8);assert.equal(clean.filter(r=>r.result==='pass').length,8);
 for(const r of clean)assert.equal(r.startsAtOrAfterReaderInput.length,0);
 for(const r of type.filter(r=>r.caseName!=='clean')){
  const k=r.caseName.replace('action-','');assert.equal(r.result,'fail');assert.deepEqual(r.startsAtOrAfterReaderInput.map(x=>[x.method,x.path,x.resource]),[['GET','/wallpapers/sakura.webp',k]]);
  if(pass){const report=JSON.parse(r.diagnostics.find(x=>x.startsWith('request trace ')).slice(14));
    assert.deepEqual(report.extra,[{method:'GET',type:k,path:'/wallpapers/sakura.webp',observed:'open typography',owner:'reader page'}]);
    assert.ok(report.starts.some(s=>s.url==='/wallpapers/sakura.webp'&&s.phase==='open typography'));assert.ok(report.resources.some(s=>s.url==='/wallpapers/sakura.webp'&&s.phase==='open typography'));}
 }
 assert.equal(snap.result,pass?'fail':'pass');assert.equal(snap.startsAtOrAfterReaderInput.length,0);
 assert.deepEqual(snap.wallRequests.filter(r=>r.resource==='fetch').map(r=>r.path),['/wallpapers/sakura.webp']);
 if(pass){const report=JSON.parse(snap.diagnostics.find(x=>x.startsWith('request trace ')).slice(14));assert.deepEqual(report.extra,[{method:'GET',type:'fetch',path:'/wallpapers/sakura.webp',observed:'initial snapshots',owner:'reader page'}]);}
 out[phase]={clean320light:clean.length,cleanTotalStarts:clean.map(r=>r.httpStarts),wallDifferencesAtBothWidths:pixels.filter(r=>r.caseName==='wrong-bytes').map(r=>r.realDiff.changedPixels),initialSnapshotInjectedGet:snap.result,mutatedTypeControls:type.filter(r=>r.caseName!=='clean').map(r=>[r.caseName,r.result])};
}
const controls=read('final-controls');assert.equal(controls.length,4);for(const r of controls)assert.equal(r.result,'pass',r.err);out.gatedControls=controls.map(r=>r.caseName);
const toggled=read('final-image-controls');assert.equal(toggled.length,3);for(const r of toggled){
 assert.equal(r.result,'fail');assert.ok(r.err.startsWith('no new request starts'));
 assert.deepEqual(r.startsAtOrAfterReaderInput.map(x=>[x.method,x.resource,x.path]),[['GET','image','/wallpapers/night.webp']]);
}
out.additionalImageControls=toggled.map(r=>[r.caseName,r.result]);
console.log(JSON.stringify(out,null,2));
