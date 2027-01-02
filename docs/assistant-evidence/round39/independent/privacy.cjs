const {assert,fs,sha,app,raw,dl,check,filepdf,mark,source,ids,rows}=require('./review-lib.cjs');
const scrub=s=>s.replace(/\s/g,''), banned=[mark,...ids];
function noSecret(value,name){for(const m of banned)assert.ok(!value.includes(m),name+': '+m)}
async function scan(p,label){
 const [html,history]=await p.evaluate(()=>[document.body.innerHTML,JSON.stringify(window.history.state)]);
 noSecret(html,label+' (including hidden choices/options)');noSecret(history,label+' history');
}
async function paper(p,kind){
 await p.evaluate(()=>{window.__reviewPaper=null;addEventListener('beforeprint',()=>{window.__reviewPaper=document.querySelector('#articlePrintSheet')?.textContent??'(no print sheet)'},{once:true})});
 const {bytes,sha:digest,text}=await filepdf(p),sheet=await p.evaluate(()=>window.__reviewPaper);
 assert.ok(bytes>1000);noSecret(scrub(text),'actual PDF');noSecret(sheet,'print DOM');
 if(kind==='private'){assert.equal(sheet,'(no print sheet)');assert.ok(!scrub(text).includes('SOURCEBODY'))}
 else {assert.ok(sheet.includes(kind),kind+': '+sheet+'; pdf: '+text.slice(0,200));assert.ok(scrub(text).includes(scrub(kind)));}
 return {bytes,digest,marker:kind,visiblePrintSheet:kind!=='private'};
}
async function privacy(h){
 const {p,go}=h,before=await raw(p),reports={};for(const n of JSON.parse(before||'[]'))if(n.noteLinks?.key)banned.push(n.noteLinks.key);const baseURL=new URL(p.url()).origin;
 await go(p,'#post/'+source.id);await check(p,'#articleBody');reports.privateCtrlP=await paper(p,'private');
 const scopes=[['#home','#search'],['#articles','#search'],['#archive','.page'],['#later','#laterHeading'],['#post/rwkv-key','#articleBody'],['#post/'+source.id+'/section/not-valid','h2'],['#studio','#articleExport']];
 for(const [hash,sel]of scopes){await go(p,hash);await check(p,sel);await scan(p,hash)}
 reports.publicScopes=scopes.map(r=>r[0].replace(source.id,'<synthetic-private-id>'));
 for(const route of ['#articles','#home']){await go(p,route);await check(p,'#search');await p.locator('#search').fill('PRIVATE3');assert.equal(await p.locator('#posts a.post').count(),0);const suggestions=await p.locator('datalist,[role=listbox],#posts,#tagFilter').allTextContents();noSecret(suggestions.join(' '),'public search suggestions/results');await scan(p,route);}
 await go(p,'#post/rwkv-key');await check(p,'[data-article-print]');reports.publicPaper=await paper(p,'RWKV');
 await go(p,'#compose');await check(p,'#articleTitle');
 const article='SYNTHETIC-D39-ARTICLE\n\nOnly article text belongs here.';await p.locator('#articleTitle').fill('Article D39');await p.locator('#articleSource').fill(article);await p.locator('#articleSave').click();await p.waitForURL('**/#compose/pub-*');await check(p,'#articleMarkdown');const md=await dl(p,'#articleMarkdown');assert.equal(md.toString(),article);noSecret(md.toString(),'Markdown');
 await p.locator('#articlePreview').click();await check(p,'#articleProof[open]');await scan(p,'article proof');reports.draftPaper=await paper(p,'SYNTHETIC-D39-ARTICLE');await p.locator('#returnToDraft').click();
 await go(p,'#studio');await check(p,'#articleExport');const exported=await dl(p,'#articleExport');const doc=JSON.parse(exported);assert.equal(doc.articles.length,1);assert.deepEqual(Object.keys(doc.articles[0]).sort(),['id','title','category','summary','body','revision','updated'].sort());assert.equal(doc.articles[0].body,article);noSecret(exported.toString(),'article JSON');
 assert.equal(await raw(p),before,'private data untouched by exports, print and reads');reports.exports={markdownBytes:md.length,markdownSha:sha(md),articleJsonBytes:exported.length,articleRecords:doc.articles.length,articleFields:Object.keys(doc.articles[0]),privateStoreUnchanged:true};
 const nonlocal=h.network.filter(([m,u,body])=>{if(u.startsWith('blob:'))return false;const parsed=new URL(u);return parsed.origin!==baseURL||m!=='GET'||body!==null||parsed.search.length>0||banned.some(x=>decodeURIComponent(parsed.pathname).includes(x))});
 assert.deepEqual(nonlocal,[]);reports.network={requests:h.network.length,outsideOrigin:0,queryOrUpload:0};assert.deepEqual(h.errors,[]);return reports;
}
module.exports={privacy};
if(require.main===module)(async()=>{const a=await app();try{const h=await a.session(320,rows,'base');console.log(JSON.stringify(await privacy(h),null,2));await h.close()}finally{await a.close()}})().catch(e=>{console.error(e);process.exitCode=1});
