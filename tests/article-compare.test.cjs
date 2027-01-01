'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('../dist/article-compare.js');
const run=(a,b)=>globalThis.ZXArticleCompare.compare({title:'',category:'',summary:'',body:a},{title:'',category:'',summary:'',body:b});
const parts=s=>(s.match(/[^\r\n]*(?:\r\n|\n|\r)|[^\r\n]+$/g)||[]);
test('source comparison: ordered line operations reconstruct every literal byte across repeated/empty lines and endings',()=>{
  const samples=['','\n','\r\n','\r','🪴','标点。\n','标点。\r\n','  \n','x\nx\n','x\n\n\nx','\tx\r\nx\r\n','\ufeff','    code;\r','$$\n\\pi\n$$','<img src=x>','y\ny\nx\n','x\ny\ny\n'];
  for(const old of samples)for(const now of samples){
    const {rows}=run(old,now),left=parts(old),right=parts(now);
    const removed=new Set(),added=new Map();let x=0,y=0;
    for(const {before,after} of rows){
      if(before){assert.ok(x<before.line);x=before.line;assert.equal(left[x-1],before.value+before.eol);removed.add(x);}
      if(after){assert.ok(y<after.line);y=after.line;assert.equal(right[y-1],after.value+after.eol);added.set(y,after.value+after.eol);}
    }
    const unchanged=left.filter((_,i)=>!removed.has(i+1));let index=0;
    assert.equal(right.map((_,i)=>added.has(i+1)?added.get(i+1):unchanged[index++]).join(''),now);
    assert.equal(index,unchanged.length);assert.equal(rows.length===0,old===now);
  }
});
test('source comparison: exact/over UTF-16, line and LCS table bounds, common-end trimming, no partial success',()=>{
  assert.equal(run('','x'.repeat(131072)).counts.add,1);
  assert.throws(()=>run('','x'.repeat(131073)),/131072/);
  assert.equal(run('','\n'.repeat(4096)).counts.add,4096);
  assert.throws(()=>run('\n'.repeat(4097),''),/4096/);
  assert.equal(run('x\n'.repeat(999),'y\n'.repeat(999)).counts.edit,999);
  assert.throws(()=>run('x\n'.repeat(1000),'y\n'.repeat(999)),/1000000/);
  const shared='重复的段落\n'.repeat(2000);
  assert.equal(run(shared+'旧\n'+shared,shared+'新\n'+shared).counts.edit,1);
  assert.throws(()=>run('x\ud800','y'),/Unicode/);
});
