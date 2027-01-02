const {path,fs,server,boot,session,frame,changes,sha,keys,readRaw,writeRaw,assert,snap}=require('./harness.cjs'),{body}=require('./fixture.cjs');
const newDist=process.env.REVIEW_DIST||path.join(__dirname,'frozen/dist'),newOut=process.env.REVIEW_OUT||path.join(__dirname,'results');
(async()=>{let newer=false;const srv=await server(newDist,(f,b)=>{if(newer)return b;const n=path.join(__dirname,'old/dist',f==='/'?'index.html':f);return fs.existsSync(n)?fs.readFileSync(n):b;}),br=await boot();
try{const s=await session(br,srv,320),p=s.p;try{
const raw='\ufeff'+body('ARCHIVED').split('\n').map((l,i)=>l+(i%3===1?'\r\n':'\n')).join('');
await s.go('studio');const input=p.locator('#mdFile');
await input.setInputFiles({name:'真实旧版本的合成稿.md',mimeType:'text/markdown',buffer:Buffer.from(raw)});
await p.locator('#mdApply').click();await p.locator('#mdOpen').click();await p.locator('#articleSource').waitFor();const id=p.url().split('#compose/')[1];assert.ok(id);
const oldRow=JSON.parse(await readRaw(p,keys[0])).articles[0];assert.equal(oldRow.body,raw);assert.equal(oldRow.id,id);
const download=async()=>{const [d]=await Promise.all([p.waitForEvent('download'),p.locator('#articleMarkdown').click()]);return fs.readFileSync(await d.path());};
assert.deepEqual(await download(),Buffer.from(raw));await p.locator('#articlePreview').click();assert.equal(await p.locator('#articleProof .bib-cite').count(),0);await p.keyboard.press('Escape');
newer=true;await p.reload();await p.locator('#articleSource').waitFor();const before=await snap(p);await changes(p);
await p.locator('#articlePreview').click();await p.locator('#articleProof[open]').waitFor();assert.equal(await p.locator('#articleProof button.bib-cite').count(),3);
const n=p.locator('#articleProof .bib-cite').nth(1);await n.press('Enter');await p.locator('#articleProof .bib-back').waitFor();await p.keyboard.press('Tab');await p.keyboard.press('Enter');assert.ok(await n.evaluate(e=>document.activeElement===e));await p.keyboard.press('Escape');
assert.deepEqual(await download(),Buffer.from(raw));assert.deepEqual(await snap(p),before);assert.deepEqual(await p.evaluate(()=>changed38),[]);
const privateRow={id:'local-private',title:'PRIVATE-ONLY',body:raw,local:true,tags:[],summary:'',category:'生活日常',date:'2027-01-02'};await writeRaw(p,keys[2],JSON.stringify([privateRow]));await s.go('post/local-private');const notebook=p.locator('#articleBody');await notebook.waitFor();assert.ok((await notebook.innerText()).includes('OCCFIRST38 {{cite:Shared38}} AFTERFIRST38'));assert.equal(await notebook.locator('.bib-cite,.bib-ref,.bib-report,.bib-back').count(),0);
const result={sha256:sha(Buffer.from(raw)),bytes:Buffer.byteLength(raw),oldControls:0,newControls:3,oldMatchesNewNativeDownload:true,mixedEndings:true,BOM:true,unchangedStores:true,privateNotebookNoControl:true,browserErrors:s.errors,forbiddenRequests:s.bad};assert.deepEqual(s.errors,[]);assert.deepEqual(s.bad,[]);fs.writeFileSync(path.join(newOut,'legacy.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}finally{await s.ctx.close();}}finally{await br.close();await srv.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
