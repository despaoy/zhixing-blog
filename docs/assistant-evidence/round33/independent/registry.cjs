// Byte-compare against the verified parent rather than infer privacy from a green CI.
'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),h=require('node:crypto'),assert=require('node:assert/strict');
const base='ccf9b392780b3ecc49884d08303d92cd3823b02a',root=path.resolve(__dirname,'../../../..'),git=(...p)=>cp.execFileSync('git',['-C',root,...p]),read=f=>fs.readFileSync(path.join(root,f));
const sha=b=>h.createHash('sha256').update(b).digest('hex'),old=f=>git('show',base+':'+f);
const tests=git('ls-tree','-r','--name-only',base,'tests').toString().trim().split('\n'),same=[],allowed=[],changes={};
const rosters=tests.filter(f=>old(f).includes("'article-studio','excerpt-export','app','wall'"));
assert.deepEqual(rosters, ['read-later','reading-appearance','search-context','topic-filter'].map(s=>'tests/'+s+'.browser-cases.cjs'));
function literal(f,line){const cur=read(f);assert.equal(cur.toString().split(line).length,2,'expected single added literal '+f);assert.deepEqual(Buffer.from(cur.toString().replace(line,'')),old(f),'old bytes or assertions changed '+f);changes[f]={exactSingleAddedLiteral:line,sha256:sha(cur)};}
for(const f of tests){if(rosters.includes(f))literal(f,"'article-compare',");else if(f==='tests/app.test.browser.cjs')literal(f,"require('./article-compare.browser-cases.cjs')({test,assert,getBrowser:()=>browser,getOrigin:()=>origin});\n");else if(f==='tests/wall.test.cjs'){
 const hook='    review(value) { elements.set("articleDiffDialog",{open:value}); listeners.get("zx-article-review")?.(); },\n',cur=read(f).toString();
 assert.equal(cur.split(hook).length,2);const split=cur.replace(hook,'').split('\nfor(const rapidExit of [false,true])test("article source review invalidates a rotation already decoding; rapid exit "');
 assert.equal(split.length,2);assert.deepEqual(Buffer.from(split[0]),old(f));assert.equal(sha(split[1]),'e637af0a0ecd00d5610ca20db4b406cc1be3bd024f30ed17a3cdd7b886461c63');
 changes[f]={unchangedHistoricalCases:true,newFixtureHook:hook,appendedTwoTimerCases:true,sha256:sha(read(f))};
 }else {assert.deepEqual(read(f),old(f),'changed historical test: '+f);same.push(f);}}
literal('.github/workflows/checks.yml','          node --check dist/article-compare.js\n');
literal('dist/index.html','<script src="article-compare.js"></script>\n');
const dist=git('ls-tree','-r','--name-only',base,'dist').toString().trim().split('\n'),frozen={};
for(const f of dist){if(!['dist/index.html','dist/article-studio.js','dist/manga.css','dist/wall.js'].includes(f))assert.deepEqual(read(f),old(f),'changed unrelated old asset '+f);frozen[f]=sha(read(f));}
const newF='dist/article-compare.js';frozen[newF]=sha(read(newF));assert.ok(read('dist/manga.css').subarray(0,old('dist/manga.css').length).equals(old('dist/manga.css')));
const reviewed='d5fc160867d1265049519947d71fadff92878a63',registeredNewFiles={};for(const f of [...Object.keys(frozen),...tests,'tests/article-compare.test.cjs','tests/article-compare.browser-cases.cjs','.github/workflows/checks.yml','README.md']){
 assert.deepEqual(read(f),git('show',reviewed+':'+f),'changed since freeze '+f);if(f.includes('article-compare.test.')||f.includes('article-compare.browser-'))registeredNewFiles[f]=sha(read(f));}
const res={ok:true,base,reviewed,registeredNewFiles,tree:git('rev-parse',base+'^{tree}').toString().trim(),unchangedOldTestFiles:same,exactlyAdjusted:changes,pinnedUpgradeReaderUntouched:true,product:frozen};
fs.writeFileSync(path.join(__dirname,'registration.json'),JSON.stringify(res,null,2)+'\n');console.log('PASS '+same.length+' unchanged legacy test files; 4 exact same-origin static-only roster additions, single runner/CI line and static script tag; '+Object.keys(frozen).length+' product assets fingerprinted.');
