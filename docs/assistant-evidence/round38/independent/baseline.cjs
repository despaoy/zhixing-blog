const {path,server,boot,session,snap,frame,assert,fs}=require('./harness.cjs'),{body}=require('./fixture.cjs');
(async()=>{
 const srv=await server(path.resolve(__dirname,'old/dist')),br=await boot(), s=await session(br,srv,320),p=s.p;
 try{await s.go('post/scope-a');const b=p.locator('#articleBody');await b.waitFor();await frame(p);
 const text=await b.innerText(),buttons=await b.locator('.bib-cite,.bib-back,.bib-ref').count();
 assert.ok(text.includes('OCCFIRST38 {{cite:Shared38}} AFTERFIRST38'));assert.equal(buttons,0);
 await s.go('compose');await p.locator('#articleTitle').fill('合成草稿');await p.locator('#articleSource').fill(body('DIRTY'));await p.locator('#articlePreview').click();
 const proof=await p.locator('#articleProof').innerText();assert.ok(proof.includes('OCCMISSING38 {{cite:Missing38}}'));assert.equal(await p.locator('.bib-report').count(),0);assert.deepEqual(s.bad,[]);assert.deepEqual(s.errors,[]);
 console.log(JSON.stringify({browser:br.version(),width:320,baselineReaderVerbatim:text.includes('OCCFIRST38 {{cite:Shared38}} AFTERFIRST38'),activeControls:buttons,unpublishedLiteral:true,diagnostics:0,badRequests:s.bad,errors:s.errors}));
 }finally{await br.close();await srv.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
