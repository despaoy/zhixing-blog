'use strict';
const fs=require('node:fs'),crypto=require('node:crypto'),cp=require('node:child_process'),a=require('node:assert/strict');
const known=['loose','reciprocal','stale','deleted','dirty','public','export','history','network','scroll'];
const expected={loose:'no wrong-incarnation neighbor',reciprocal:'one node per identity, reciprocal collapsed',stale:'中心已删除或身份已变',deleted:'中心已删除或身份已变',dirty:'尚有未保存的编辑',public:'no graph controls on a public article',export:'article export excludes private graph fields',history:'history opaque',network:'graph interaction generates zero request starts',scroll:'mid-paragraph return'};
const sha=crypto.createHash('sha256').update(fs.readFileSync('dist/app.js')).digest('hex');
function has(k){try{const evidence=fs.readFileSync('handoff/negative/'+k+'.txt','utf8'),tail=evidence.trim().split('\n').at(-1),x=JSON.parse(tail);return evidence.includes(expected[k])&&x.appSHA===sha&&x.mutant===k&&x.result==='fail'}catch{return false}}
const missing=known.filter(k=>!has(k));
if(missing.length){const proc=cp.spawnSync(process.execPath,['handoff/controls.cjs'],{stdio:'inherit',env:{...process.env,ONLY:missing.join(',')}});a.equal(proc.status,0)}
a.deepEqual(known.filter(k=>!has(k)),[]);console.log(JSON.stringify({baseAppSHA256:sha,expectedRejections:known,detected:known.length}));
