'use strict';
const fs=require('node:fs'),os=require('node:os'),a=require('node:assert/strict'),child=require('node:child_process'),path=require('node:path');
const txt=fs.readFileSync('./dist/note-links.js','utf8'),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'graph40-oracle-')),result={};
for(const [name,x,y] of [
 ['id-without-incarnation','meta(n)?.key===e.key','true'],
 ['deduplicate-by-key-only','JSON.stringify([e.id,e.key]);','JSON.stringify([e.key]);'],
 ['quarantined-treated-as-active','note:!e.blocked&&matches','note:matches'],
 ['lost-direction','n.note=note;n.in=true','n.note=note;n.in=false'],
 ['double-reciprocal','neighbors:[...unique.values()]','neighbors:[...unique.values(),...[...unique.values()].filter(n=>n.in&&n.out)]'],
 ['duplicate-self-loop','unique.delete(self);','/* keep self */']
]){
 a.equal(txt.split(x).length,2);fs.writeFileSync(path.join(tmp,'note-links.js'),txt.replace(x,y));const proc=child.spawnSync(process.execPath,['handoff/oracle.cjs'],{encoding:'utf8',env:{...process.env,PRODUCT:tmp}});
 a.equal(proc.status,1,name);a.match(proc.stderr,/ERR_ASSERTION|AssertionError/,name);result[name]='detected by projection oracle';
}
console.log(JSON.stringify(result));
