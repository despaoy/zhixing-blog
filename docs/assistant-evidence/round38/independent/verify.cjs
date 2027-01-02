'use strict';
const {assert,path,fs,server,boot,session,snap,url,sha,frame,changes,keys,readRaw,writeRaw}=require('./harness.cjs');
const {body,draft}=require('./fixture.cjs');
const dest=process.env.REVIEW_OUT||path.join(__dirname,'results');fs.mkdirSync(dest,{recursive:true});
const dir=process.env.REVIEW_DIST||path.resolve(__dirname,'../zhixing-blog/dist');
const checks=[];function ok(test,detail){checks.push({test,...detail});console.log('PASS '+test,JSON.stringify(detail||{}));}
const y=p=>p.evaluate(()=>document.querySelector('#articleProof[open]')?.scrollTop??scrollY);
const loc=(p,proof)=>p.locator(proof?'#articleProof [data-proof="body"]':'#articleBody');
const sleep=p=>frame(p).then(()=>frame(p));
const tracked=()=>['OCCFIRST38','OCCSECOND38','OCCTHIRD38'];
async function assertsMarkers(root,name,expectedN=3){
 const good=root.locator('button.bib-cite');
 assert.equal(await good.count(),expectedN);
 const actual=await good.evaluateAll(nodes=>nodes.map(n=>[n.textContent,n.closest('p,li,td,h1,h2,h3,blockquote')?.textContent]));
 for(const [i,k]of tracked().entries())assert.ok(actual[i][1].includes(k),'active jumps '+JSON.stringify(actual));
 for(const f of ['Code38','Math38','Fence38','Indent38','Esc38','Link38','Alt38']){
   assert.ok(!actual.some(a=>a[0].includes(f)),'fake ref enabled '+f);
 }
 assert.equal(await root.locator('pre .bib-cite,code .bib-cite,math .bib-cite,.math-source .bib-cite,a .bib-cite,.note-image .bib-cite').count(),0);
 const inv=await root.locator('.bib-unresolved').allTextContents();
 assert.ok(inv.some(x=>x.includes('Dup38')),'ambiguous pairs non-jumping');
 assert.ok(inv.some(x=>x.includes('shared38')),'case-distinct not conflated');
 if(expectedN===3)assert.ok(inv.some(x=>x.includes('Missing38')));
 const defs=await root.locator('.bib-ref').evaluateAll(ns=>ns.map(n=>n.parentElement.textContent));
 assert.ok(defs.some(s=>s.includes(name+'DEF38'))&&defs.some(s=>s.includes(name+'SECONDTARGET38')),'real current scope definition '+defs);
 ok('token-scope-'+name,{valid:expectedN,unresolved:inv.length,ignored:['inline/fenced/indented code','math','escape','link/alt'],report:'actual rendered DOM'});
}
async function jump(s,proof,which,name,side){
 const p=s.p,root=loc(p,proof),src=root.locator('button.bib-cite').nth(which);
 await src.evaluate(e=>{e.scrollIntoView({block:'center',inline:'nearest'});e.focus({preventScroll:true})}); await sleep(p);
 const old=await y(p),route=await url(p),shot=await snap(p),requests=s.requests.length;
 const orig=await src.evaluate(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,height:r.height};});
 await p.keyboard.press('Enter');await sleep(p);
 const back=root.locator('.bib-back:visible');await back.waitFor();const end=await y(p),target=await p.evaluate(()=>({focus:document.activeElement?.className,tag:document.activeElement?.tagName,parent:document.activeElement?.parentElement?.innerText?.slice(0,280)}));
 const ref=await root.locator('.bib-ref').evaluateAll((ns,marker)=>{const e=ns.find(n=>n.parentElement.textContent.includes(marker));if(!e)return null;const r=e.getBoundingClientRect();
 const probe=document.elementFromPoint(r.left+Math.min(Math.max(1,r.width/2),8),r.top+Math.min(Math.max(1,r.height/2),6));
 return {y:r.top,bottom:r.bottom,visible:probe===e||e.contains(probe),hit:probe?.className,over:document.documentElement.scrollWidth-innerWidth};},which===2?name+'SECONDTARGET38':name+'DEF38');
 assert.ok(ref&&ref.visible&&ref.over<=1,'visible definition not behind sticky UI '+JSON.stringify({ref,target}));assert.ok(Math.abs(old-end)>250,'moved to real definition');
 let tabs=0;while(!(await back.evaluate(e=>e===document.activeElement))&&tabs<4){await p.keyboard.press('Tab');tabs++;}
 assert.ok(await back.evaluate(e=>e===document.activeElement),'return not keyboard reachable at target: '+JSON.stringify(target));
 await p.keyboard.press('Enter');await sleep(p);
 assert.equal(await src.evaluate(e=>document.activeElement===e),true,'restored precise occurrence '+which);assert.ok(Math.abs(old-(await y(p)))<=2,'position old '+old+' new '+await y(p));
 const newRect=await src.boundingBox();assert.ok(Math.abs(newRect.y-orig.y)<=2,'viewport anchor moved');
 assert.deepEqual(await url(p),route);assert.deepEqual(await snap(p),shot);assert.deepEqual(s.requests.slice(requests),[]);assert.deepEqual(await p.evaluate(()=>changed38),[]);
 ok('roundtrip-'+side+'-'+which,{from:old,to:end,back:await y(p),deltaPx:Math.round(100*(newRect.y-orig.y))/100,returnTabs:tabs,landedFocus:target.focus});
}
async function pdf(p,name,proof){
 const before=await snap(p),route=await url(p),wasY=await y(p);
 await p.evaluate(()=>window.addEventListener('beforeprint',()=>{
   const root=document.querySelector('#articlePrintSheet');window.reviewPaper={text:root?.textContent,interactives:root?.querySelectorAll('button,nav,textarea,input,dialog').length,blurb:root?.querySelector('h1')?.textContent};
 },{once:true}));
 const file=path.join(dest,'paper-'+name+'.pdf');const bytes=await p.pdf({path:file,preferCSSPageSize:true,displayHeaderFooter:false,printBackground:true});
 const paper=await p.evaluate(()=>reviewPaper);assert.equal(paper.interactives,0);assert.ok(paper.text.includes(name+'DEF38'),name);assert.ok(paper.text.includes(proof?'未发布':'公开文章'));
 assert.deepEqual(await snap(p),before);assert.deepEqual(await url(p),route);assert.ok(Math.abs((await y(p))-wasY)<=1);
 assert.equal(await p.locator('#articlePrintSheet').count(),0);ok('print-'+name,{bytes:bytes.length,sha256:sha(bytes),scroll:wasY});
}
async function legacyChapter(br){
 const s0=await server(path.join(__dirname,'old/dist')),s=await session(br,s0,320);try{
 await s.go('post/scope-a');const p=s.p;await p.locator('#articleBody h2').first().waitFor();await p.locator('.chapter-nav summary').press('Enter');
 await p.locator('.chapter-copy').nth(1).press('Enter');const fragment=await p.locator('.chapter-share input').inputValue();assert.match(fragment,/#post\/scope-a\/s1-[a-f0-9]{16}$/);return fragment.split('#')[1];
 }finally{await s.ctx.close();await s0.close();}
}
async function publicTests(br,srv,width,fragment){
 const s=await session(br,srv,width),p=s.p;try{
 await s.go(fragment);await p.locator('#articleBody h2').first().waitFor();await sleep(p);
 assert.equal(await p.evaluate(()=>document.activeElement?.textContent),'Methods synthetic');ok('old-chapter-link-'+width,{fragment});
 await changes(p);await assertsMarkers(loc(p,false),'PUBLICA');const panel=p.locator('#articleBody');assert.equal(await panel.getByRole('button',{name:/Missing38|Dup38|shared38|Code38|Esc38/}).count(),0);
 for(const i of [0,1,2])await jump(s,false,i,'PUBLICA','public'+width);
 const old=await y(p);await p.evaluate(()=>location.hash='#archive');await p.getByRole('heading',{name:'文章归档',exact:true}).waitFor();await p.goBack();await loc(p,false).waitFor();await sleep(p);
 assert.ok(Math.abs((await y(p))-old)<=2,'public Back restores '+old+' vs '+await y(p));ok('back-progress-'+width,{old,restored:await y(p)});
 if(width===320)await pdf(p,'PUBLICA',false);
 await s.go('post/scope-b');await p.getByRole('heading',{name:'SCOPE B'}).waitFor();await changes(p);await assertsMarkers(loc(p,false),'PUBLICB',4);await jump(s,false,1,'PUBLICB','second-article'+width);
 assert.ok(!(await panel.innerText()).includes('PUBLICADEF38'));
 await s.go('post/legacy38');await loc(p,false).waitFor();const text=await loc(p,false).innerText();
 assert.ok(text.includes('普通 [1] 标注')&&text.includes('[1] Example author'));assert.equal(await loc(p,false).locator('.bib-cite,.bib-ref,.bib-unresolved,.bib-back').count(),0);ok('unmarked-legacy-'+width);
 }finally{await s.ctx.close();assert.deepEqual(s.bad,[]);assert.deepEqual(s.errors,[]);}
}
async function getMd(p){const [d]=await Promise.all([p.waitForEvent('download'),p.locator('#articleMarkdown').click()]);return fs.readFileSync(await d.path());}
async function draftTests(br,srv,width){
 const s=await session(br,srv,width),p=s.p;try{
 await s.go('articles');const rows=[draft('pub-fixture','SAVED38 {{ref:Missing38}}.'),draft('pub-same','OTHERDRAFT38 {{ref:Missing38}}. {{ref:Shared38}}. OTHERDEF38.')];
 await writeRaw(p,keys[0],JSON.stringify({version:1,articles:rows}));
 await writeRaw(p,keys[2],JSON.stringify([{id:'local-38',title:'PRIVATE38',category:'研究记录',summary:'',body:'PRIVATE38 {{ref:Missing38}}.',tags:[],date:'2027-01-02',local:true}]));
 const v={id:'v-38',source:'pub-fixture',revision:1,created:'2027-01-02T00:00:00Z',note:'HISTORY38',fields:{title:'HISTORY38',category:'',summary:'',body:'HISTORY38'}};
 await writeRaw(p,keys[1],JSON.stringify({version:1,rows:[v]}));
 await s.go('compose/pub-fixture');const field=p.locator('#articleSource');await field.waitFor();const before=await snap(p);const dirty=body('DRAFT');
 await field.fill(dirty);await field.evaluate(e=>{e.setSelectionRange(400,425,'backward');e.scrollTop=180;});
 const selection=()=>field.evaluate(e=>[e.selectionStart,e.selectionEnd,e.selectionDirection,e.scrollTop]);const sel=await selection();await changes(p);
 await p.locator('#articlePreview').press('Enter');await p.locator('#articleProof[open]').waitFor();
 await p.locator('#articleProof .bib-report summary').press('Enter');const report=await p.locator('#articleProof .bib-report').innerText();for(const id of ['Missing38','Dup38','shared38'])assert.ok(report.includes(id),'missing proof diagnostic '+id+' '+report);
 for(const key of ['PRIVATE38','HISTORY38','OTHERDRAFT38','PUBLICADEF38','SAVED38','Code38','Math38','Esc38','Fence38','Link38'])assert.ok(!report.includes(key),'misclassified or mixed '+key);
 await assertsMarkers(loc(p,true),'DRAFT');for(const i of [0,1,2])await jump(s,true,i,'DRAFT','proof'+width);
 if(width===320)await pdf(p,'DRAFT',true);
 await p.keyboard.press('Escape');await p.locator('#articleProof').waitFor({state:'hidden'});
 assert.equal(await field.inputValue(),dirty);assert.deepEqual(await selection(),sel);assert.deepEqual(await snap(p),before);assert.deepEqual(await p.evaluate(()=>changed38),[]);
 const data=await getMd(p);assert.deepEqual(data,Buffer.from(dirty));assert.deepEqual(await snap(p),before);ok('unpublished-md-'+width,{bytes:data.length,sha256:sha(data),rawUntouched:true,editorSelection:sel});
 // Repair only a synthetic draft edit, reopen; old diagnostics must not survive rerender.
 await field.fill(dirty.replace('{{ref:Dup38}} DUPTWO38','{{ref:Backup38}} DUPTWO38')+'\n\n{{ref:Missing38}} REPAIREDTARGET38.\n\n{{ref:shared38}} CASEFIX38.');
 await p.locator('#articlePreview').click();await p.locator('#articleProof[open]').waitFor();
 assert.equal(await loc(p,true).locator('button.bib-cite').count(),6);assert.equal(await loc(p,true).locator('.bib-unresolved').count(),0);assert.deepEqual(await snap(p),before);
 await p.keyboard.press('Escape');ok('recompute-after-fix-'+width);
 // The connection only ever saw allow-listed local static requests. A new context imports only this exported Markdown.
 const iso=await session(br,srv,width);try{const q=iso.p;await iso.go('studio');await q.locator('#mdFile').setInputFiles({name:'review.md',mimeType:'text/markdown',buffer:data});await q.locator('#mdApply').click();await q.locator('#mdOpen').click();await q.locator('#articleSource').waitFor();const row=JSON.parse(await readRaw(q,keys[0])).articles;
 assert.equal(row.length,1);assert.equal(row[0].body,dirty);assert.deepEqual(await getMd(q),data);
 await q.locator('#articlePreview').click();await q.locator('#articleProof[open]').waitFor();await changes(q);await jump(iso,true,1,'DRAFT','reimport'+width);assert.equal(await readRaw(q,keys[2]),null);assert.equal(await readRaw(q,keys[1]),null);
 ok('independent-profile-import-'+width,{rows:row.length,roundtripHash:sha(data)});assert.deepEqual(iso.bad,[]);assert.deepEqual(iso.errors,[]);
 }finally{await iso.ctx.close();}
 }finally{await s.ctx.close();assert.deepEqual(s.bad,[]);assert.deepEqual(s.errors,[]);}
}
(async()=>{const b=await boot(),srv=await server(dir);try{const frag=await legacyChapter(b);for(const width of (process.env.WIDTHS||'320,1280').split(',').map(Number)){await publicTests(b,srv,width,frag);await draftTests(b,srv,width);}console.log('COMPLETE',checks.length);}finally{fs.writeFileSync(path.join(dest,'ui.json'),JSON.stringify({version:b.version(),product:'9939f90101574c612279fdf3a8e771ee18e8c409',checks},null,2));await b.close();await srv.close();}})().catch(e=>{console.error(e);process.exitCode=1});
