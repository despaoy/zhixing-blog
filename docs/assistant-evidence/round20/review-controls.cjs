// Assert that the independent acceptance rejects four plausible regressions. Each is applied only
// to a disposable copy of the supplied dist, one at a time. No changes to the served original.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict');
const root=fs.realpathSync(process.argv[2]||'dist'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'zx20-review-'));
const cases=[
 ['substring','scope-and-intersections','if(tag&&!p.tags.includes(tag))continue;','if(tag&&!p.tags.some(label=>label.includes(tag)))continue;',/s20-03/],
 ['scope-mixed-vocabulary','scope-and-intersections','options=recordTags(listRecords())','options=recordTags([...initial,...drafts])',/private text in public DOM/],
 ['extra-static-request','scope-and-intersections','select.onchange=()=>{tag=select.value;renderList()}','select.onchange=()=>{void fetch("manga.css",{cache:"no-store"});tag=select.value;renderList()}',/manga.css|should have no new requests/],
 ['lost-visit-topic','per-visit-history','tag=view.tag??tag','tag=""',/expected|one exact/i],
];
(async()=>{
 try{for(const [name,only,old,alt,expected] of cases){
  fs.cpSync(root,dir,{recursive:true});const file=path.join(dir,'app.js'),src=fs.readFileSync(file,'utf8');assert.equal(src.split(old).length,2,'negative-control anchor: '+name);
  fs.writeFileSync(file,src.replace(old,alt));const res=cp.spawnSync(process.execPath,[path.join(__dirname,'review-acceptance.cjs'),dir,'candidate'],{encoding:'utf8',env:{...process.env,ONLY:only},timeout:120000});
  if(res.status!==1)throw Error(name+' acceptance did not reject: '+String(res.stdout).slice(-700));
  const rows=res.stdout.trim().split('\n').filter(x=>x.startsWith('{')).map(x=>JSON.parse(x));
  assert.equal(rows.length,2);for(const r of rows){assert.equal(r.status,'FAIL');assert.match(r.error,expected)}
  console.log(JSON.stringify({control:name,domains:'isolated loopback test copy',widths:rows.map(r=>r.width),result:'REJECTED_AS_EXPECTED',signal:rows[0].error.slice(0,360)}));
 }}finally{fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
