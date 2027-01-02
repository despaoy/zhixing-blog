'use strict';
const cp=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const all=[
 ['loose','geometry320','no wrong-incarnation neighbor'],
 ['reciprocal','geometry320','one node per identity, reciprocal collapsed'],
 ['stale','live','中心已删除或身份已变'],
 ['deleted','deleted','中心已删除或身份已变'],
 ['dirty','dirty','尚有未保存的编辑'],
 ['public','surface','no graph controls on a public article'],
 ['export','surface','article export excludes private graph fields'],
 ['history','geometry320','history opaque'],
 ['network','geometry320','graph interaction generates zero request starts'],
 ['scroll','geometry320','mid-paragraph return']
],out=[];
for(const [mut,tag,reason] of all.filter(([m])=>!process.env.ONLY||process.env.ONLY.split(',').includes(m))){
 const proc=cp.spawnSync(process.execPath,['handoff/review.cjs'],{encoding:'utf8',env:{...process.env,MUTANT:mut,CASES:tag}});
 const detected=proc.status===1&&proc.stderr.includes(reason)&&proc.stdout.includes('"result":"fail"');
 out.push({control:mut,scenario:tag,exit:proc.status,detected,assertion:reason});
 fs.mkdirSync('handoff/negative',{recursive:true});fs.writeFileSync(path.join('handoff/negative',mut+'.txt'),proc.stderr.split('\n').filter(l=>!l.startsWith('    at ')).join('\n')+'\n'+proc.stdout);
 console.log(JSON.stringify(out.at(-1)));if(!detected){console.error(proc.stderr);process.exitCode=1;break}
}
