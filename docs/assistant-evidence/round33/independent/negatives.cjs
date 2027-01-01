// Serve one tiny behavioral mutation from RAM into a clean browser context.
// Every assertion must PASS without mutation and FAIL for its specific reason with it.
'use strict';
const fs=require('fs'),assert=require('assert/strict'),path=require('path'),t=require('./audit.cjs');
const cf='article-compare.js',sf='article-studio.js';const spec=[
 ['count twice',cf,'counts[kind]++','counts[kind]+=2','count','DIFF-COUNT'],
 ['wrong occurrence',cf,'line:out.length+1','line:out.length+2','address','DIFF-ADDRESS'],
 ['invisible blank',cf,'x.line?"空行":"空值"','x.line?"":"空值"','blank','DIFF-BLANK'],
 ['lost backward selection',cf,'setSelectionRange(pos.start,pos.end,pos.direction)','setSelectionRange(pos.start,pos.start,"forward")','cursor','DIFF-SELECTION'],
 ['discard on cancel',cf,'dialog.close();document.dispatchEvent', 'dialog.close();fields.body.value="";document.dispatchEvent','value','DIFF-BUFFER'],
 ['suppress delimiter changes',cf,'if(x.eol!==y.eol)change','if(false)change','eol','DIFF-EOL'],
 ['omit hard work limit',cf,'cells>MAX_CELLS','cells>MAX_CELLS*2','cap','DIFF-LIMIT'],
 ['adopt concurrent baseline',sf,'if(stale)return {readable:true','if(stale && row)base=row; if(stale)return {readable:true','base','DIFF-CAS'],
 ['pretend failed read succeeded',sf,'db=await readStore();}catch(e){reason=e.message;}','db={articles:base?[base]:[]};}catch(e){reason=e.message;}','refuse','DIFF-UNREADABLE'],
 ['side effect on rendering',cf,'list.replaceChildren(frag);','localStorage.setItem("synthetic-negative","changed");list.replaceChildren(frag);','write','DIFF-WRITE']
];
async function runTest(k){const cap=k==='cap';const old=k==='eol'?'A\r\nB':cap?Array.from({length:1001},(_,i)=>'旧'+i).join('\n'):t.original;
 const changed=k==='eol'?'A\nBC':cap?Array.from({length:1001},(_,i)=>'新'+i).join('\n'):t.revised;
 const s=await t.session(320,[t.make(t.record.id,old),t.other],true),p=s.p;try{
 await t.realEdit(p,changed);await t.source(p).evaluate(e=>{e.setSelectionRange(6,14,'backward')});await t.meter(p);
 if(k==='base'){const row={...t.record,body:'本次外部并发保存，不允许静默覆盖'};await t.rawPut(p,JSON.stringify({version:1,articles:[row,t.other]}),false);}
 if(k==='refuse')await p.evaluate(()=>window.__aud.deniedReads=true);
 await t.preloadDiff(p);const d=await t.vis(p);
 if(k==='count'){assert.deepEqual(t.parseCounts(d.status),{add:3,del:2,edit:2},'DIFF-COUNT');}
 if(k==='address'){const rows=await t.extractRows(p);const r=rows.find(r=>r.before?.value==='仅旧行');assert.equal(r.before.line,t.original.split('\n').indexOf('仅旧行')+1,'DIFF-ADDRESS');}
 if(k==='blank'){const marks=await p.locator(t.R+' small').allTextContents();assert.ok(marks.some(v=>v.includes('空行')),'DIFF-BLANK');}
 if(k==='eol'){const text=await p.locator(t.R).innerText();assert.ok(text.includes('CRLF'),'DIFF-EOL');}
 if(k==='cap'){assert.match(d.status,/无法完整对照.*1000000/, 'DIFF-LIMIT');assert.equal(await p.locator(t.R+' li').count(),0,'DIFF-LIMIT');}
 if(k==='refuse')assert.match(d.status,/不能判断|未完成/,'DIFF-UNREADABLE');
 await t.close(p);
 if(k==='cursor')assert.deepEqual(await t.source(p).evaluate(e=>[e.selectionStart,e.selectionEnd,e.selectionDirection]),[6,14,'backward'],'DIFF-SELECTION');
 if(k==='value')assert.equal(await t.source(p).inputValue(),changed,'DIFF-BUFFER');
 if(k==='base'){await p.locator('#articleSave').click();await p.locator('#articleSave:not([disabled])').waitFor();assert.ok((await p.locator('#studioError').innerText()).includes('请先复制'),'DIFF-CAS');}
 if(k==='write')assert.deepEqual(await p.evaluate(()=>window.__aud.writes),[],'DIFF-WRITE');
 }finally{await t.endSession(s);}
}
(async()=>{const r={syntheticOnly:true,results:[]};await t.start();try{
 for(const [label,file,from,to,k,expect] of spec){
 const src=t.contents(file).toString();assert.equal(src.split(from).length,2,file+' unique source target');t.files.clear();
 try{await runTest(k);}catch(e){throw Error('pristine predicate failed: '+label+' '+e.message,{cause:e});}
 t.files.clear();t.files.set(file,Buffer.from(src.replace(from,to)));let reason='';try{await runTest(k);}catch(e){if(e.code!=='ERR_ASSERTION'||!e.message.includes(expect))throw e;reason=expect;}
 assert.equal(reason,expect,'mutation survived: '+label);r.results.push({label,asset:file,pristinePassed:true,mutantRejectedBy:reason});console.log('KILL',label,reason);
 }}catch(e){r.error=e.stack;process.exitCode=1;}finally{await t.stop();r.ok=r.results.length===spec.length&&!r.error;fs.writeFileSync(path.join(__dirname,'negative.json'),JSON.stringify(r,null,2)+'\n');}})().catch(e=>{console.error(e);process.exitCode=1;});
