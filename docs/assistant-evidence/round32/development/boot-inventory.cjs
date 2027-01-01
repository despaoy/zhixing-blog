// Check the exact app script inventory and enumerate all registered consumers
// of the four startup traffic guards, including the two delegated reader suites.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const scripts=[...fs.readFileSync('dist/index.html','utf8').matchAll(/<script src="([^"]+\.js)"/g)].map(m=>m[1]);
assert.equal(new Set(scripts).size,scripts.length);let n=0;
for(const name of ['reading-appearance','search-context','topic-filter','read-later']){
 const filename=path.resolve('tests',name+'.browser-cases.cjs'),src=fs.readFileSync(filename,'utf8');
 const arrays=[...src.matchAll(/\['vendor\/markdown-it\.min',[^\]]*'wall'\]/g)];assert.equal(arrays.length,1);
 const allow=[...arrays[0][0].matchAll(/'([^']+)'/g)].map(m=>m[1]+'.js');assert.deepEqual(allow,scripts);
 const cases=[];require(filename)({test:s=>cases.push(s),assert,getBrowser:()=>{},getOrigin:()=>{},note:(id,title)=>({id,title}),root:path.resolve('dist')});
 console.log(JSON.stringify({file:name,exactOrderedScripts:scripts.length,registered:cases.length,prefixes:[...new Set(cases.map(s=>s.split(':')[0]))]}));n+=cases.length;
}
console.log('Total guarded browser scenarios: '+n+'.');assert.equal(n,51);
