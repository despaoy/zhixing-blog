const {assert,app,source,n1,n2,rows,raw,dl,check,save,sha,fs,path}=require('./review-lib.cjs');
(async()=>{const a=await app();try {
 const f=JSON.stringify(rows,null,2)+'\n',h=await a.session(320,f,'base'),{p,go}=h;
 await go(p,'#write/'+source.id);await check(p,'#editor');assert.equal(await raw(p),f);
 const e=await p.locator('#editor button,#editor select').allTextContents();
 assert.equal(e.some(t=>t.includes('关联')),false);
 await go(p,'#post/'+n1.id);await check(p,'#articleBody');
 const outward=await p.locator('.reading-sheet a').evaluateAll(as=>as.filter(a=>a.hash.startsWith('#post/')).map(a=>a.hash));
 assert.deepEqual(outward,[]);assert.equal(await raw(p),f);
 await go(p,'#write');await check(p,'#export');const exported=await dl(p,'#export');assert.deepEqual(JSON.parse(exported),rows);
 assert.equal(await raw(p),f);assert.deepEqual(h.errors,[]);
 const out={commit:'9861b55e3314dcffd325a60bd3f68bdb983ae4fc',browser:a.version,viewport:320,rows:rows.length,sameTitleCount:3,distinctPicker:false,readerOutgoingTargets:outward,initialRaw:sha(f),afterReadingAndExport:sha(await raw(p)),export:sha(exported),hasLosslessJsonContent:true};console.log(JSON.stringify(out,null,2));await h.close();
 }finally{await a.close()}})().catch(e=>{console.error(e);process.exitCode=1});
