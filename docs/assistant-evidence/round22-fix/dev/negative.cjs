'use strict';
// Disposable real-product faults. Run against the frozen candidate, never
// against the user's live profile. Expected failure is itself verified.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process');
const root=path.resolve(process.argv[2]||'.');
const variants=[
 ['legacy-authority-instead-of-transaction','real two-tab.*p first','result=req.result===undefined?legacyLater():{ids:laterIds(req.result)};','result=legacyLater();',/aria-pressed|deep-equal|one committed put/],
 ['write-no-op','real two-tab.*p first','if(changed){\n       store.put','if(true){\n       store.put',/one committed put|no aborted\/extra put/],
 ['delete-authoritative-empty','migration commit-or-abort','store.put([...result.ids],LATER_RECORD);','if(result.ids.size)store.put([...result.ids],LATER_RECORD);else store.delete(LATER_RECORD);',/deep-equal|Timeout 8000ms/],
];
for(const [label,pattern,from,to,expected] of variants){
 if(process.argv[3]&&label!==process.argv[3])continue;
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'zx22-negative-'));
 try{
  for(const dir of ['dist','tests'])fs.cpSync(path.join(root,dir),path.join(tmp,dir),{recursive:true});
  const file=path.join(tmp,'dist/app.js');const src=fs.readFileSync(file,'utf8');if(src.split(from).length!==2)throw Error('ambiguous mutation');
  fs.writeFileSync(file,src.replace(from,to));
  const r=spawnSync(process.execPath,['--test','--test-name-pattern='+pattern,path.join(tmp,'tests/app.test.browser.cjs')],{
   encoding:'utf8',timeout:70000,env:{...process.env,NODE_PATH:path.dirname(path.dirname(require.resolve('playwright/package.json')))}});
  const output=r.stdout+r.stderr;console.log(label+'\n'+output);
  if(r.status!==1||!output.includes('ℹ fail 1')||!expected.test(output))throw Error('negative control did not exercise expected failure: '+label);
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}
}
