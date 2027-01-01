const {test} = require('node:test');
const assert = require('node:assert/strict');
require('../dist/article-backup.js');
const {encode,decode,plan} = globalThis.ZXArticleBackup;
const stamp='2026-01-01T12:00:00.000Z';
const draft = id => ({id:'pub-'+id,title:'合成',category:' 日常 ',summary:'摘要',body:' \r\n# 小记\r\n\r\n`$x$`\n ',updated:stamp,revision:1});
const wrap = a => JSON.stringify({format:'zhixing.article-drafts',version:1,articles:a});

test('portable article envelope preserves exact text and includes only article keys',()=>{
  const original=draft('portable');
  const doc=JSON.parse(encode([{...original,notebook:'secret',wallpaper:'image'}]));
  assert.deepEqual(Object.keys(doc),['format','version','articles']);
  assert.deepEqual(doc.articles,[original]);
  assert.deepEqual(decode(JSON.stringify(doc)),[original]);
  assert.deepEqual(decode(encode([])),[]);
});

test('reject mixed types, storage dumps, bad version, invalid IDs and incomplete or extra fields',()=>{
  const a=draft('strict');
  for(const file of ['{', 'null','[]',JSON.stringify({version:1,articles:[a]}),
    wrap([a,a]),wrap([{...a,id:'local-1'}]),wrap([{...a,revision:0}]),wrap([{...a,updated:null}]),
    wrap([{...a,body:undefined}]),wrap([{...a,wallpaper:'unexpected'}]),wrap([{...a,id:{}}]),
    JSON.stringify({...JSON.parse(wrap([a])),privateNotes:[]}),wrap([a]).replace('"version":1','"version":2')]){
    assert.throws(()=>decode(file));
  }
});

test('duplicate classification ignores key order but not content or record revision',()=>{
  const a=draft('dup'), b=draft('changed'), c=draft('older'), d=draft('add');
  const shuffled=Object.fromEntries(Object.entries(a).reverse());
  const before=[{...a,extension:'not portable'},b,c];
  const p=plan(before,[shuffled,{...b,body:b.body+' '},{...c,revision:2},d]);
  assert.deepEqual(p,{add:[d],duplicate:1,conflict:2,removed:0});
  assert.equal(before.length,3);
});

test('apply may add fewer but never more IDs than were presented as new',()=>{
  const [a,b,c,d,e]='abcde'.split('').map(draft);
  const preview=plan([c,d],[a,b,c,{...d,title:'file copy'}]);
  const permission=new Set(preview.add.map(x=>x.id));
  const latest=[{...a,body:'other tab won'},e];
  const p=plan(latest,[a,b,c,{...d,title:'file copy'}],permission);
  assert.deepEqual(p,{add:[b],duplicate:0,conflict:1,removed:2});
  assert.equal(latest[0].body,'other tab won');
});

test('32 MiB limit measures portable UTF-8/envelope bytes; preserves exact boundary, not private extension size',()=>{
  const {fitsBackup}=globalThis.ZXArticleBackup,limit=32*1024*1024;
  const row={...draft('cap'),body:'中文🌱\\\n\u0001'},extra=limit-Buffer.byteLength(encode([row]));
  const exact={...row,body:row.body+'x'.repeat(extra),extension:'private extra fields are not portable'};
  assert.equal(Buffer.byteLength(encode([exact])),limit);
  assert.ok(fitsBackup([exact]));assert.equal(fitsBackup([{...exact,body:exact.body+'x'}]),false);
  assert.equal(fitsBackup([exact,draft('another')]),false);
});
