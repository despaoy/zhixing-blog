// Run from repository root. Inject one regression per disposable, synthetic copy.
// A nonzero exit is accepted only when the named assertion failed (not a crash).
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const src=fs.readFileSync('dist/note-links.js','utf8'),unit=fs.readFileSync('tests/note-links.test.cjs','utf8');
const probes=[
 ['ignore incarnation','n.id===e.id&&meta(n)?.key===e.key','n.id===e.id','exact ID AND incarnation'],
 ['ignore backlink identity','e.id===source.id&&e.key===m.key','e.id===source.id','exact ID AND incarnation'],
 ['open quarantined edge','!e.blocked&&matches(byId.get(e.id),e)','matches(byId.get(e.id),e)','blocked edges remain inert'],
 ['trust stale source','if(!same(source,src)||sm===false)','if(sm===false)','stale endpoints refused'],
 ['trust stale target','||!same(target,dst)||tm===false','||tm===false','stale endpoints refused'],
 ['discard preview quarantine','new Set(approved?.rejected||[])','new Set()','commit-time collisions'],
 ['ignore newly divergent target','if(local?!same(local,n):approved','if(local?false:approved','commit-time collisions'],
 ['restore unapproved deleted row','else if(!approved||approved.addedIds.has(n.id))','else if(true)','commit-time collisions'],
];
let detected=0;
for(const [name,from,to,assertion] of probes){
 if(src.split(from).length!==2)throw Error('Mutation anchor not unique: '+name);
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'zx39-mut-'));fs.mkdirSync(tmp+'/dist');fs.mkdirSync(tmp+'/tests');
 fs.writeFileSync(tmp+'/dist/note-links.js',src.replace(from,to));fs.writeFileSync(tmp+'/tests/note-links.test.cjs',unit);
 const r=cp.spawnSync(process.execPath,['--test','--test-reporter=tap',tmp+'/tests/note-links.test.cjs'],{encoding:'utf8'});
 const check=r.status===1&&r.stdout.split('\n').some(l=>l.startsWith('not ok ')&&l.includes(assertion));
 console.log((check?'detected':'MISSED')+' | '+name+' | '+assertion);if(check)detected++;
}
console.log('detected '+detected+'/'+probes.length);if(detected!==probes.length)process.exitCode=1;
