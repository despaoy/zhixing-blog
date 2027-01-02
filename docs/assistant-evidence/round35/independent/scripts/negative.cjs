'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process'),assert=require('node:assert/strict');
const base=path.resolve(process.argv[2]),out=path.resolve(process.argv[3]),dir=fs.mkdtempSync(path.resolve(path.dirname(base),'review-mutations-'));
fs.mkdirSync(out,{recursive:true});
const choices=[
 ['drop-capture-summary','article-versions.js','note:frozenNote,fields:source.fields','note:frozenNote,fields:{...source.fields,summary:""}','P1 captured fields'],
 ['drop-origin','article-versions.js','source:source.source,revision:source.revision','source:null,revision:null','P2 exact origin'],
 ['compare-snapshot-to-itself','article-versions.js','chosen=r;current=draft();','chosen=r;current={source:r.source,fields:r.fields};','P4 live side'],
 ['download-live-body','article-versions.js','downloadMarkdown(chosen.fields)','downloadMarkdown(draft().fields)','P5 snapshot markdown'],
 ['reuse-deleted-source','article-studio.js',' && next !== version?.source && next !== version?.editing','','P6 forbid resurrecting removed ID'],
];
for(const [label,file,from,to,expect] of choices){
 const dst=path.join(dir,label);fs.mkdirSync(dst);fs.cpSync(path.join(base,'dist'),path.join(dst,'dist'),{recursive:true});
 const f=path.join(dst,'dist',file),txt=fs.readFileSync(f,'utf8');assert.equal(txt.split(from).length,2,from);fs.writeFileSync(f,txt.replace(from,to));
 const r=cp.spawnSync(process.execPath,[path.join(__dirname,'candidate.cjs'),dst,'probes'],{encoding:'utf8',timeout:60000});const log=(r.stdout||'')+(r.stderr||'');fs.writeFileSync(path.join(out,label+'.log'),log);
 const detected=r.status===1 && log.includes(expect);console.log(JSON.stringify({label,expectedCheck:expect,detected,status:r.status}));if(!detected)process.exitCode=1;
}
