'use strict';
const {assert,path,fs,server,boot,session,frame,changes,keys,snap}=require('./harness.cjs'),{body}=require('./fixture.cjs');
const dir=process.env.REVIEW_DIST||path.join(__dirname,'frozen/dist');const records=[];
const kind='/article-bibliography.js';
const defs=[
 ['wrong-occurrence',kind,'cite.focus({preventScroll:true});','body.querySelector(".bib-cite").focus({preventScroll:true});'],
 ['silent-last-duplicate',kind,'if(warning) return','if(warning&&!n) return'],
 ['across-articles',kind,'b.ids=new Map(); b.count=0;','b.ids=(window.fixturePersistedIndex ||= new Map()); b.count=0;'],
 ['process-code-and-formula','/note-render.js','return parser.render(source,','const h=parser.render(source,'],
 ['history-entry',kind,'ref.focus({preventScroll:true});','history.pushState({fixtureUnexpected:true},"",location.href); ref.focus({preventScroll:true});'],
 ['draft-storage-write',kind,'ref.focus({preventScroll:true});','localStorage.setItem("fixture-manuscript-return",cite.dataset.bib);ref.focus({preventScroll:true});'],
];
(async()=>{const br=await boot();try{for(const [name,asset,from,to]of defs){
 let used=false;const srv=await server(dir,(file,b)=>{if(file!==asset)return b;const t=b.toString();assert.equal(t.split(from).length,2,name+' must isolate one code path');
 let out=t.replace(from,to);if(name==='process-code-and-formula')out=out.replace('bibliography:source.includes("{{")?bibliography:undefined });','bibliography:source.includes("{{")?bibliography:undefined }); return bibliography ? h.replace(/\\{\\{cite:(\\w+)\\}\\}/g,\'<button class="bib-cite" data-bib="$1">[$1]</button>\') : h;');
 used=true;return Buffer.from(out);});
 let detected=null;const s=await session(br,srv,320),p=s.p;
 try{
 await s.go(name==='draft-storage-write'?'compose':'post/scope-a');
 if(name==='draft-storage-write'){await p.locator('#articleSource').fill(body('DRAFT'));await p.locator('#articlePreview').click();}
 const b=p.locator('#articleProof[open] [data-proof="body"],#articleBody');await b.waitFor();await frame(p);assert.ok(used);
 let actual,expected,observation;
 if(name==='across-articles'){
 await p.evaluate(()=>{location.hash='#post/scope-b'});await p.getByRole('heading',{name:'SCOPE B'}).waitFor();actual=await b.locator('button.bib-cite').count();expected=4;observation='usable links expected in B after A';
 }else if(name==='silent-last-duplicate'){actual=await b.locator('button.bib-cite[data-bib="Dup38"]').count();expected=0;observation='ambiguous IDs must not jump';}
 else if(name==='process-code-and-formula'){actual=await b.locator('code button.bib-cite,.math-source button.bib-cite,math button.bib-cite').count();expected=0;observation='no active controls in literal contexts';}
 else{
 const src=b.locator('button.bib-cite').nth(1),h0=await p.evaluate(()=>history.length),before=await snap(p);await changes(p);
 await src.press('Enter');await b.locator('.bib-back').waitFor();await p.keyboard.press('Tab');await p.keyboard.press('Enter');await frame(p);
 if(name==='wrong-occurrence'){actual=await src.evaluate(e=>Array.from(e.parentElement.closest('.article-body').querySelectorAll('.bib-cite')).indexOf(document.activeElement));expected=1;observation='focus must return to second use, not first'}
 if(name==='history-entry'){actual=await p.evaluate(()=>history.length)-h0;expected=0;observation='extra history entries on jump'}
 if(name==='draft-storage-write'){actual=await p.evaluate(()=>changed38.length);expected=0;observation='storage writes on dirty draft jump';assert.notDeepEqual(await snap(p),before)}
 }
 try{assert.deepEqual(actual,expected,observation);}catch(e){if(e.code!=='ERR_ASSERTION')throw e;detected={mutation:name,observed:actual,expected,observation};}
 assert.ok(detected,'oracle failed to catch '+name);assert.deepEqual(s.bad,[]);assert.deepEqual(s.errors,[]);records.push(detected);console.log(JSON.stringify(detected));
 }finally{await s.ctx.close();await srv.close();}
 }}finally{await br.close();fs.writeFileSync(path.join(process.env.REVIEW_OUT||path.join(__dirname,'results'),'mutations.json'),JSON.stringify(records,null,2));}})().catch(e=>{console.error(e);process.exitCode=1;});
