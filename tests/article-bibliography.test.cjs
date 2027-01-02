'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
globalThis.markdownit=require('../dist/vendor/markdown-it.min.js');
globalThis.katex=require('../dist/vendor/katex.min.js');
require('../dist/article-bibliography.js');require('../dist/note-render.js');
const render=(s,b)=>ZXNote.render(s,{},undefined,undefined,b);
test('bibliography: exact article scope, grammar and duplicates, including forward and backward edges',()=>{
  const s='{{cite:中.1_A-z}} {{ref:P}} {{cite:P}} {{cite:Missing}} {{cite:p}} {{ref:p}} {{ref:p}} {{ref:constructor}} {{cite:constructor}} {{ref:中.1_A-z}}';
  const b={},html=render(s,b);
  assert.deepEqual([...b.ids],[['中.1_A-z',{cite:1,ref:1}],['P',{cite:1,ref:1}],['Missing',{cite:1,ref:0}],['p',{cite:1,ref:2}],['constructor',{cite:1,ref:1}]]);
  assert.equal((html.match(/class="bib-cite"/g)||[]).length,3);
  assert.equal((html.match(/缺少条目/g)||[]).length,1);assert.equal((html.match(/条目重复/g)||[]).length,3);
  const other={};assert.match(render('{{cite:P}}',other),/缺少条目/);assert.deepEqual([...other.ids],[['P',{cite:1,ref:0}]]);
  const raw='{{cite:}} {{ref:-bad}} {{cite:x y}} {{CITE:a}} {{cite:'+'k'.repeat(65)+'}} '+String.raw`\{{cite:escaped}}`+' [1] [@key]';
  const bad={};assert.doesNotMatch(render(raw,bad),/class="bib-/);assert.equal(bad.count,0);
  const max='𠀀'.repeat(64),ok={};render('{{cite:'+max+'}}',ok);assert.ok(ok.ids.has(max));
  assert.doesNotMatch(render(s,undefined),/<button|bib-/); // private notebook and non-article uses
});
test('bibliography: real token boundaries, containers, and inert link policy',()=>{
  const s=['`{{cite:Code}}` + `multi','{{ref:Multi}}`','',
    '    {{cite:Indent}}','','~~~md','{{ref:Fence}}','~~~','',
    '$\\text{{{cite:InlineMath}}}$','','$$','\\text{{{ref:DisplayMath}}}','$$','',
    '[{{cite:Label}}](https://test.invalid/{{ref:URL}} "{{cite:Title}}")',
    '![{{ref:Img}}](https://test.invalid/{{cite:ImgURL}})',
    '[{{ref:BadLabel}}](file:///{{cite:Rejected}} "{{ref:BadTitle}}")',
    '[{{cite:RefLabel}}][link]','','[relative]: ../{{ref:RelativeDef}} "{{cite:RejectedTitle}}"','',
    '[local]:','  file:///{{ref:FileDef}}','','<file:///{{ref:Auto}}> https://x.test/{{cite:Bare}}?x={{ref:Q}}。','',
    '[link]: https://test.invalid/{{ref:RefURL}}','',
    '## 核对 {{cite:甲}}','','> - **{{cite:甲}}**','','|c|k|','|---|---|','|{{ref:甲}}|{{cite:甲}}|'].join('\n');
  const b={},html=render(s,b);assert.deepEqual([...b.ids],[['甲',{cite:3,ref:1}]]);
  assert.match(html,/<strong><button[^>]+class="bib-cite"/);
  assert.doesNotMatch(html,/<a\b[^>]*href="file:|<a\b[^>]*>[^<]*<button|<img\b/);
  const adjacent={};render('`https://one.test/{{ref:No}}`见{{cite:X}} **https://two.test**{{cite:X}} [URL](https://x.test){{cite:X}} https://plain.test/{{ref:No}}?again={{cite:No}}',adjacent);
  assert.deepEqual([...adjacent.ids],[['X',{cite:3,ref:0}]]);
  assert.match(html,/\{\{ref:BadLabel\}\}.*\{\{cite:Rejected\}\}/);
});
test('bibliography: 1024 inclusive, overflow whole-render fallback, no contamination of next paper',()=>{
  const r='{{ref:R}}';const b={};
  render(r+'{{cite:R}}'.repeat(1023),b);assert.equal(b.count,1024);assert.equal(b.limited,undefined);
  const big=r+'{{cite:R}}'.repeat(1024),full={paper:true};
  assert.equal(render(big,full),'<p>'+big+'</p>\n');assert.equal(full.limited,true);
  const later={paper:true},paper=render('{{cite:R}} {{ref:R}} author; {{cite:Q}}',later);
  assert.equal((paper.match(/\[R\]/g)||[]).length,2);assert.match(paper,/\[Q\]（缺少条目）/);
  assert.doesNotMatch(paper,/<button|tabindex|data-bib|返回刚才/);
});
