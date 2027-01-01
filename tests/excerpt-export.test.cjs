'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),md=require('../dist/vendor/markdown-it.min.js')({html:true,linkify:true});
const {snapshot,matches,file}=require('../dist/excerpt-export.js');
const make=(rows,current='现在的篇名')=>snapshot({key:'source:PRIVATE-ID',article:current===null?null:{title:current},notes:rows.map(([captured,text,body],i)=>({note:{id:'local-PRIVATE-'+i,title:'PRIVATE-NOTE',date:'PRIVATE-DATE',body,summary:'PRIVATE-SUMMARY'},x:{title:captured,text}}))});
test('excerpt export: byte-exact fenced Unicode, CR, CRLF, long mixed runs and inactive inline/link/HTML',async()=>{
 const fields=['# 旧标题\r\n<img src="https://never.invalid/t">','\r\n  '+ '`'.repeat(999)+'\n  '+'~'.repeat(9999)+'\r[点](https://never.invalid/q)\n😀文\t\r\n','链接 https://never.invalid/b\r\n\n<script>0</script>\r','~~~\n```\n新标题'];
 const data=make([[fields[0],fields[1],fields[2]]],fields[3]);
 const source=Buffer.from(await file(data,true).arrayBuffer());
 for(const s of fields)assert.notEqual(source.indexOf(Buffer.from('\n'+s+'\n')),-1);
 const html=md.render(source.toString());assert.equal((html.match(/<pre><code>/g)||[]).length,4);
 assert.doesNotMatch(html,/<(?:img|a |script)\b|PRIVATE/);
 const plain=Buffer.from(await file(data,false).arrayBuffer()).toString();assert.doesNotMatch(plain,/PRIVATE|我的想法|never.invalid\/b/);
});
test('excerpt export: unknown titles and empty thoughts do not fabricate provenance; malformed UTF-16 fails only for emitted fields',async()=>{
 const data=make([['','引文','\ud800']],null);
 assert.match(await file(data,false).text(),/未能在当前目录核对/);assert.match(await file(data,false).text(),/摘录时篇名：未记录/);
 assert.throws(()=>file(data,true),/incomplete-unicode/);
 for(const mutate of [d=>d.current='\ud800',d=>d.rows[0].captured='\udfff',d=>d.rows[0].quote='\ud800']){const d=structuredClone(data);mutate(d);assert.throws(()=>file(d,false),/incomplete-unicode/)}
 assert.match(await file(make([['甲','引文','']]),true).text(),/我的想法：\n\n~~~\n\n~~~/);
});
test('excerpt export: scope compares stable source, ordered record identity, quote, thought, old/current title and review metadata, not object references',()=>{
 const data=make([['甲','引文','原想法'],['乙','同文','']]);
 assert.ok(matches(data,structuredClone(data)));
 for(const patch of [d=>d.rows.reverse(),d=>d.rows.pop(),d=>d.key+='x',d=>d.current='变',...['id','quote','thought','captured','caption','date'].map(k=>d=>d.rows[0][k]+='x')]){
  const changed=structuredClone(data);patch(changed);assert.ok(!matches(data,changed))
 }
 assert.equal(snapshot(null),null);assert.equal(matches(data,null),false);
});
