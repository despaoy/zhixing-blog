'use strict';
const filler=(label,num)=>Array.from({length:num},(_,i)=>label+'-'+String(i).padStart(2,'0')+' 此处是独立复核的长文段落，填入的是合成材料，用来测量跨章节往返前后的阅读位置。研究记录逐段保留，不应互相替换。').join('\n\n');
function body(identity){
 return [
 '# Alpha synthetic '+identity,'',
 'OCCFIRST38 {{cite:Shared38}} AFTERFIRST38','',
 filler('FILLER-A',17),'',
 '## Methods synthetic','','OCCSECOND38 {{cite:Shared38}} AFTERSECOND38 and OCCTHIRD38 {{cite:次-2}} AFTERTHIRD38','',
 '\`{{cite:Code38}}\` and $\\text{ {{cite:Math38}} }$','','~~~txt','{{ref:Shared38}} FAKEFENCED38','{{cite:Fence38}}','~~~','',
 '    {{cite:Indent38}}','','$$','\\text{ {{ref:Shared38}} }','$$','',
 '\\{{cite:Esc38}}. [{{cite:Link38}}](https://synthetic.invalid/p) ![{{cite:Alt38}}](https://synthetic.invalid/asset.jpg)','',
 'OCCMISSING38 {{cite:Missing38}}. OCCDUP38 {{cite:Dup38}}. OCCCASE38 {{cite:shared38}}.','',
 filler('FILLER-B',19),'','## References synthetic','',
 '{{ref:Shared38}} '+identity+'DEF38 shared synthetic study.','',
 '{{ref:次-2}} '+identity+'SECONDTARGET38.','',
 '{{ref:Dup38}} DUPONE38.','','{{ref:Dup38}} DUPTWO38.','',
 '## End synthetic','',filler('FILLER-C',14),'','END'+identity+'38'
 ].join('\n');
}
const note=(id,title,body)=>({id,title,body,category:'研究记录',summary:'independent synthetic',tags:['合成'],date:'2027-01-02'});
const pubs=[note('scope-a','SCOPE A',body('PUBLICA')),note('scope-b','SCOPE B',body('PUBLICB')+'\n\n{{ref:Missing38}} SCOPEBONLYTARGET38.'),note('legacy38','旧文章','## 旧文\n\n普通 [1] 标注。参考文献：\n\n[1] Example author.')];
const draft=(id,body)=>({id,title:'相同合成标题',category:'研究记录',summary:'',body,revision:1,updated:'2027-01-02'});
module.exports={body,pubs,draft};
