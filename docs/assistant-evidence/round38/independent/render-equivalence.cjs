'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{body,pubs}=require('./fixture.cjs');
function vmRenderer(dir){
 const sandbox=vm.createContext({CSS:{supports:()=>true},document:{}});
 for(const script of ['vendor/markdown-it.min.js','vendor/katex.min.js','vendor/prism-notes.min.js','article-bibliography.js','note-render.js']){
  if(fs.existsSync(path.join(dir,script)))vm.runInContext(fs.readFileSync(path.join(dir,script),'utf8'),sandbox,{filename:script});
 }
 return sandbox;
}
const previous=vmRenderer(process.env.REVIEW_BEFORE||path.join(__dirname,'fixed/dist')),current=vmRenderer(process.env.REVIEW_DIST||path.join(__dirname,'final4-dist/dist'));
const specimens=[
 ...pubs.map(p=>({name:p.id,text:p.body})),{name:'dirty-current',text:body('DRAFT')},
 {name:'archived mixed newline and BOM',text:'\ufeff'+body('ARCHIVED').split('\n').map((l,i)=>l+(i%3===1?'\r\n':'\n')).join('')},
 {name:'overflow no incomplete report',text:'{{ref:R}}'+'{{cite:R}}'.repeat(1024)},
 {name:'rejected URI variants',text:['{{cite:Yes38}} should resolve, {{cite:SoleMissing38}} should not.','[{{ref:RejectLabel}}]: <./{{cite:RelativeDestination}}> "{{ref:Title38}}"','','[refuri]:','  <file:///tmp/synthetic/{{ref:MultiDest}}> "synthetic {{cite:MultiTitle}}"','','<file:///tmp/synthetic/{{ref:Angle}}> bare https://synthetic.invalid/{{cite:Address}}.','','[{{cite:RejectedLinkLabel}}](./{{ref:RejectedDestination}}) 。普通 {{ref:Yes38}} TARGET38'].join('\n')}
];
const digest=t=>require('node:crypto').createHash('sha256').update(t).digest('hex');
const rows=[];
for(const s of specimens)for(const mode of ['interactive','paper','private']){
 function render(v){
  const meta=mode==='private'?undefined:{paper:mode==='paper'},headings=[],code=[],feedback={};
  const html=v.ZXNote.render(s.text,feedback,headings,code,meta);
  return JSON.stringify({html,headings,code,feedback,meta:meta?{count:meta.count,limited:meta.limited,ids:meta.ids?[...meta.ids]:undefined}:null});
 }
 const a=render(previous),b=render(current);assert.equal(a,b,s.name+' '+mode);
 rows.push({specimen:s.name,mode,bytes:Buffer.byteLength(b),digest:digest(b)});
}
fs.writeFileSync(path.join(process.env.REVIEW_OUT||path.join(__dirname,'final4-results'),'render-equivalence.json'),JSON.stringify(rows,null,2));
console.log('Matched '+rows.length+' exact render payloads, metadata, heading starts and code payloads');
