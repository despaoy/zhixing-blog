// Verify this regression adjustment exactly; no wildcard, assertion, count,
// timeout, cursor, seed, test body, or production source changes.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),cp=require('node:child_process'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../../../..'),base='c46b854c7306fae8c1fa20a674098dcf7b11ca2b',owner='39fab0c';
const gid=(...a)=>cp.execFileSync('git',['-C',root,...a]);const fetch=(ref,file)=>gid('show',ref+':'+file);
const read=f=>fs.readFileSync(path.join(root,f));const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const added="'excerpt-export',",cases=['read-later','reading-appearance','search-context','topic-filter'].map(s=>'tests/'+s+'.browser-cases.cjs');
const results={againstProductCommit:base,frozenProducts:{},adjustedTests:{},docs:{},workflow:null};
for(const f of cases){
 const now=read(f),text=now.toString('utf8');
 assert.equal(text.split(added).length,2);const stripped=Buffer.from(text.replace(added,''));
 assert.deepEqual(stripped,fetch(base,f),'unapproved test change: '+f);
 assert.deepEqual(stripped,fetch(owner,f),'feature already modified original test: '+f);
 results.adjustedTests[f]={exactlyOneAddedStringLiteral:added,sha256:hash(now),allOtherBytesAndOriginalAssertionsUnchanged:true};
}
// Enumerate ALL old tests with a hardcoded complete JS asset roster; require
// those paths are exactly the reviewed four. Do not modify old pinned client.
const oldTestFiles=gid('ls-tree','-r','--name-only',base,'tests').toString().trim().split('\n');
const rosters=oldTestFiles.filter(f=>fetch(base,f).includes("'article-reference-check','article-studio','app','wall'"));
assert.deepEqual(rosters.sort(),cases.slice().sort());
let changed=gid('diff','--name-only',base,'--','dist','tests','.github','README.md').toString().trim().split('\n').sort();
assert.deepEqual(changed,[...cases,'.github/workflows/checks.yml','README.md'].sort());
const workflow='.github/workflows/checks.yml',cur=read(workflow),line='          node --check dist/excerpt-export.js\n';
assert.equal(cur.toString().split(line).length,2);
assert.deepEqual(Buffer.from(cur.toString().replace(line,'')),fetch(base,workflow));
results.workflow={sha256:hash(cur),onlyAddedSyntaxCheck:true};
const docs='README.md',doc=read(docs);let s=doc.toString();
for(const line of ['- `dist/excerpt-export.js` — 同一来源摘录的范围核对、隐私选择和本地 Markdown 下载\n','node --check dist/excerpt-export.js\n']){
 assert.equal(s.split(line).length,2);s=s.replace(line,'');
}
assert.deepEqual(Buffer.from(s),fetch(base,docs));results.docs={readmeOnlyAddedScriptDescriptionAndSyntaxCheck:true,sha256:hash(doc)};
for(const f of gid('ls-tree','-r','--name-only',base,'dist').toString().trim().split('\n')){
 const cur=read(f);assert.deepEqual(cur,fetch(base,f));results.frozenProducts[f]=hash(cur);
}
const prev=JSON.parse(read('docs/assistant-evidence/round32/independent/final.json'));
for(const [f,h] of Object.entries(prev.product))assert.equal(results.frozenProducts['dist/'+f],h,'independent freeze changed '+f);
results.sameHistoricalUpgradePin=hash(read('tests/legacy-dist.cjs'))===hash(fetch(base,'tests/legacy-dist.cjs'));
assert.ok(results.sameHistoricalUpgradePin);
const index=read('dist/index.html').toString(),parent=fetch(owner,'dist/index.html').toString();
const script='<script src="excerpt-export.js"></script>';assert.equal(index.split(script).length,2);assert.equal(index.replace(script,''),parent);
results.newStaticLoad={src:'excerpt-export.js',additionalStaticScriptRequestsPerFullDocument:1,otherIndexBytesUnchanged:true};
cp.execFileSync(process.execPath,['--check',path.join(root,'dist/excerpt-export.js')]);results.syntaxCheckPassed=true;
results.ok=true;
console.log(JSON.stringify(results,null,2));
