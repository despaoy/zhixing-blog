// Mutants are applied only to disposable copies of the frozen candidate.
// Re-run the actual candidate test(s), not the developer's custom probes.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process'),A=require('node:assert/strict');
const source=fs.realpathSync(process.argv[2]);
const cases=[
 {name:'lost-private-storage-handler',old:'if(event.key!==DRAFT_KEY&&event.key!==null)return;',next:'if(event.key===DRAFT_KEY)return;if(event.key!==DRAFT_KEY&&event.key!==null)return;',pattern:'topic filter: (actual file entry and related tab|same HTTP origin and independent tab)',expected:/locator\.waitFor: Timeout 30000ms exceeded[\s\S]*?\.empty/,failCount:2},
 {name:'forget-selected-obsolete-tag',old:'if(tag&&!options.has(tag))append(tag,"已无记录：#"+tag);',next:'/* mutation drops stale selection */',pattern:'topic filter: (actual file entry and related tab|same HTTP origin and independent tab)',expected:/ZX_PRIVATE_TOPIC_20/,failCount:2},
 {name:'public-tag-mixes-private',old:'options=recordTags(listRecords());',next:'options=recordTags([...initial,...drafts]);',pattern:'topic filter: scoped exact tags',expected:/Expected values to be strictly equal|actual.*expected/,failCount:2},
 {name:'unexpected-network-on-private-change',old:'if(event.key!==DRAFT_KEY&&event.key!==null)return;',next:'if(event.key===DRAFT_KEY)void fetch("manga.css",{cache:"no-store"});if(event.key!==DRAFT_KEY&&event.key!==null)return;',pattern:'topic filter: same HTTP origin and independent tab',expected:/no requests from filter or in-document navigation/,failCount:1}
];
(async()=>{await Promise.all(cases.map(async c=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'zx21-fixture-control-'));
 try{fs.cpSync(path.join(source,'tests'),path.join(tmp,'tests'),{recursive:true});fs.cpSync(path.join(source,'dist'),path.join(tmp,'dist'),{recursive:true});const js=path.join(tmp,'dist/app.js'),s=fs.readFileSync(js,'utf8');A.equal(s.split(c.old).length,2);fs.writeFileSync(js,s.replace(c.old,c.next));
 const result=await new Promise((resolve,reject)=>{const proc=cp.spawn(process.execPath,['--test','--test-name-pattern',c.pattern,path.join(tmp,'tests/app.test.browser.cjs')],{env:{...process.env,NODE_PATH:path.dirname(path.dirname(require.resolve('playwright')))}});let out='';proc.stdout.on('data',b=>out+=b);proc.stderr.on('data',b=>out+=b);proc.on('error',reject);const timer=setTimeout(()=>proc.kill(),140000);proc.on('close',status=>{clearTimeout(timer);resolve({status,out})})});
 A.equal(result.status,1,'mutation unexpectedly accepted: '+c.name+'\n'+result.out);A.ok(result.out.includes('ℹ fail '+c.failCount));A.match(result.out,c.expected,c.name+' mismatch\n'+result.out);console.log(JSON.stringify({control:c.name,result:'REJECTED_AS_EXPECTED',failCount:c.failCount,assertion:String(result.out.match(c.expected)?.[0]).slice(0,320)}));
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}
}))})().catch(err=>{console.error(err);process.exitCode=1});
