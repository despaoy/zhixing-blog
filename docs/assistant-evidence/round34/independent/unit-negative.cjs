/* Independent transaction-callback negative controls only; NOT browser/IDB or quota evidence. */
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const orig={id:'pub-original34',title:'t',category:'c',summary:'s',body:'body',revision:7,updated:'old',extra:'pre'};
const remote={...orig,body:'r',revision:8,updated:'new',extra:'observed'},twin={...orig,id:'pub-twin34'};
const fields={title:'t',category:'c',summary:'kept',body:'input'};
async function trySave(root,which){
 let db={version:1,articles:which==='deleted'?[twin]:[{...remote,extra:'changed after review'},twin]},raw=JSON.stringify(db),puts=0,gens=[],seq=['original34','twin34','free34'];const before=raw;
 const s={TextEncoder,Blob,JSON,Date,navigator:{locks:{request:async(_key,cb)=>cb()}},crypto:{randomUUID:()=>{let x=seq.shift();gens.push(x);return x}},ZXDraftStore:{create:()=>({change:async(edit,{oncommit})=>{let x=edit(raw);if(x!==undefined){raw=x;puts++;oncommit()}}})}};vm.createContext(s);
 vm.runInContext(fs.readFileSync(root+'/article-backup.js','utf8'),s);
 let js=fs.readFileSync(root+'/article-studio.js','utf8');const marker='globalThis.ZXArticleStudio = Object.freeze(';assert.equal(js.split(marker).length,2);js=js.replace(marker,'globalThis.__saveForReview = save; '+marker);vm.runInContext(js,s);
 let error=null;try{await s.__saveForReview(null,fields,()=>true,{},{id:orig.id,row:which==='deleted'?null:remote})}catch(e){error=e.message}
 const actual=JSON.parse(raw);return {check:which,puts,gens,error,unchanged:raw===before,ids:actual.articles.map(a=>a.id),passed:which==='deleted'?puts===1&&actual.articles[0].id==='pub-free34'&&!actual.articles.some(a=>a.id===orig.id):puts===0&&raw===before&&error?.includes('再次变化')===true};
}
(async()=>{let out=[];for(const [label,check]of [['absent-check','changed'],['weak-row-cas','changed'],['reuse-deleted','deleted']]){let good=await trySave('../review-candidate/dist',check),bad=await trySave('../review-mutants/'+label+'/dist',check);assert.ok(good.passed);assert.equal(bad.passed,false);out.push({mutant:label,frozen:good,defective:bad,detected:true})}fs.writeFileSync('unit-negative.json',JSON.stringify({level:'actual private transaction update callback, deterministic in-memory authority and lock double; not Chromium or IDB',cases:out},null,2));console.log('3/3 transaction callback negative controls detected (not browser)');})().catch(e=>{console.error(e);process.exitCode=1});
