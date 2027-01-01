// Inspect storage-independent difference computation, and separately the editor/DOM;
// these timings do not include whole-library reads and are not a mobile latency claim.
const t=require('./audit.cjs'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
(async()=>{const d={product:t.sha(t.contents('article-compare.js')),tests:[]};await t.start();try{const s=await t.session(320),p=s.p;
 const rows=await p.evaluate(()=>{
 const text=(n,p)=>Array.from({length:n},(_,i)=>p+i+'结论'.repeat(8)+'\n').join('');
 const r=(n,start)=>Array.from({length:n},(_,i)=>((i+start)%2?'重复甲':'重复乙')+'\n').join('');
 const item=body=>({title:'',summary:'',category:'',body});
 const specs=[['1M unrelated DP cells',text(999,'甲'),text(999,'乙'),999],['1M highly repetitive shifted lines',r(999,0),r(999,1),2],
 ['4096 repeated, one anchored replacement','段\n'.repeat(2000)+'甲\n'+'段\n'.repeat(2095),'段\n'.repeat(2000)+'乙\n'+'段\n'.repeat(2095),1],
 ['UTF16 exact 131072 both sides','🌱'.repeat(65536),'🌿'.repeat(65536),1],['over 1M DP cells',text(1000,'甲'),text(1000,'乙'),'1000000'],['4097th line','\n'.repeat(4097),'','4096'],['UTF16 over','🌱'.repeat(65536)+'字','','131072'],['unpaired surrogate','\ud800','','Unicode']];
 return specs.map(([label,a,b,expect])=>{
 const times=[];let state;for(let i=0;i<9;i++){const start=performance.now();try{const v=ZXArticleCompare.compare(item(a),item(b));state=v.rows.length;}catch(e){state=e.message;}times.push(+(performance.now()-start).toFixed(2));}
 times.sort((a,b)=>a-b);return {label,beforeUnits:a.length,afterUnits:b.length,expect,state,computeMs:{n:times.length,min:times[0],median:times[4],max:times.at(-1)}};
 });});
 for(const r of rows){if(typeof r.expect==='number')assert.equal(r.state,r.expect);else assert.ok(r.state.includes(r.expect));d.tests.push(r);}d.ok=true;await t.endSession(s);}
 catch(e){d.error=e.message;process.exitCode=1;}finally{await t.stop();fs.writeFileSync(path.join(__dirname,'perf.json'),JSON.stringify(d,null,2)+'\n');console.log(d.ok,d.tests.map(r=>[r.label,r.computeMs]));}})();
