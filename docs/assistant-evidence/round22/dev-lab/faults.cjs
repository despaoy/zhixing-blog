// Synthetic negative controls only; the served application lives in an isolated
// temporary copy. Do NOT use these substitutions on the working product.
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process');
const root=path.resolve(process.argv[2]||'.');
const variants={
 'lost-different-id':[
  ['  const message=await navigator.locks.request(LATER_KEY,()=>{','  const snapshot=readLater();const message=await navigator.locks.request(LATER_KEY,()=>{'],
  ['   const current=readLater();if(current.error)return current.error;','   const current=snapshot;if(current.error)return current.error;']],
 'redundant-write-on-equal-id':[
  ['   if(ids.size!==oldSize){if(ids.size)localStorage.setItem(LATER_KEY','   if(true){if(ids.size)localStorage.setItem(LATER_KEY']]
};
for(const [label,changes] of Object.entries(variants)){
 if(process.argv[3]&&label!==process.argv[3])continue;
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'zx22-fault-'));
 try{
  for(const dir of ['dist','tests'])fs.cpSync(path.join(root,dir),path.join(tmp,dir),{recursive:true});
  const app=path.join(tmp,'dist/app.js');let src=fs.readFileSync(app,'utf8');
  for(const [from,to] of changes){if(src.split(from).length!==2)throw Error('invalid replacement');src=src.replace(from,to)}
  fs.writeFileSync(app,src);
  const result=spawnSync(process.execPath,['--test','--test-name-pattern=real two-tab queued',path.join(tmp,'tests/app.test.browser.cjs')],{
   timeout:60000,encoding:'utf8',env:{...process.env,NODE_PATH:path.dirname(path.dirname(require.resolve('playwright/package.json')))}});
  const out=result.stdout+result.stderr;console.log(label+'\n'+out);
  const expected=label==='lost-different-id'?/Timeout 8000ms|Expected values to be strictly deep-equal/:/one real write per changed intent/;
  if(result.status!==1||!out.includes('fail 1')||!expected.test(out)||!out.includes('"events":'))throw Error('incorrect rejection: '+label);
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}
}
