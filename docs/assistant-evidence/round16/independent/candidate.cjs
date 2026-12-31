const {assert,fs,path,sha,nav,row,st,dk,pk,wk,record,pText,seeds,records,title,bodyA,bodyB,dirtyA,openContext,launch}=require('./common.cjs');
const {execFileSync}=require('node:child_process');
const out=process.env.REVIEW_OUT || fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'zhixing-md-review-')), trustedSource='review';
fs.mkdirSync(out,{recursive:true});
const verifyName=file=>{
 assert(file.endsWith('.md')&&!/[<>:"/\\|?*\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(file),file);
 assert(!/[. ]$/u.test(file.slice(0,-3)),file);assert(!/^(?:con|prn|aux|nul|conin\$|conout\$|(?:com|lpt)[1-9¹²³]) *(?:\.|$)/i.test(file),file);
 assert(file.length<=255 && Buffer.byteLength(file)<=255,file);assert(!file.includes('�'),file);
};
const instrument=async p=>p.evaluate(()=>{
 if(window.__revIO)return; window.__revIO=[];
 for(const [typ,name,method] of [[Storage.prototype,'storage','getItem'],[Storage.prototype,'storage','setItem'],[Storage.prototype,'storage','removeItem'],[Storage.prototype,'storage','clear'],[IDBFactory.prototype,'idb','open'],[IDBDatabase.prototype,'idb','transaction']]){
  const orig=typ[method];typ[method]=function(...args){window.__revIO.push([name,method,args[0]]);return orig.apply(this,args);}
 }
});
const asset=p=>p.getByRole('button',{name:/导出.*Markdown/i});
const scope=async(p,cb)=>{await instrument(p);await p.evaluate(()=>{window.__revIO.length=0;});const value=await cb();const calls=await p.evaluate(()=>window.__revIO.slice());assert.deepEqual(calls,[],'Unexpected IO: '+JSON.stringify(calls));return value;};
const observed=[];
async function exportIt(s,expected,label,{keyboard=false,keep=false}={}){
 const {p,requests,downloads,width}=s,button=asset(p),before=await st(p),reqs=requests.length,n=downloads.length;
 if(keyboard)await button.focus();
 const d=await scope(p,async()=>{const event=p.waitForEvent('download');await (keyboard?p.keyboard.press('Enter'):button.click());return await event;});
 assert.equal(await d.failure(),null);const file=d.suggestedFilename();verifyName(file);
 const bytes=fs.readFileSync(await d.path());assert.deepEqual(bytes,Buffer.from(expected,'utf8'),label+' exact source');
 if(keep){const dest=path.join(out,trustedSource+'-'+width+'-'+label+'.md');await d.saveAs(dest);assert.deepEqual(fs.readFileSync(dest),bytes);}
 assert.equal(downloads.length,n+1);assert.equal(requests.length,reqs,'download requested network');
 assert.deepEqual(await st(p),before);assert.equal(await p.locator('#articleSource').inputValue(),expected.replace(/\r\n?/g,'\n'));
 const status=await p.locator('#studioStatus').innerText();assert(status.includes('未写入')); if(!status.includes(file)) console.log('BROWSER_FILENAME_ADJUSTMENT',JSON.stringify({label,file,status}));
 assert(!bytes.includes(Buffer.from(pText)));
 const result={width,label,file,bytes:bytes.length,sha256:sha(bytes)};
 observed.push(result);console.log(JSON.stringify(result)); return result;
}
const checkPandoc=(filename)=>{
 const ast=JSON.parse(execFileSync('pandoc',['-f','gfm+tex_math_dollars','-t','json',filename],{encoding:'utf8'})).blocks, coll=[];
 const walk=v=>{if(v&&typeof v==='object'){if(v.t)coll.push(v);for(const x of Object.values(v))walk(x);}};walk(ast);
 assert.deepEqual(coll.filter(x=>x.t==='Math').map(x=>[x.c[0].t,x.c[1].trim()]),[['InlineMath','L=\\beta I(Z;X)-I(Z;Y)'],['DisplayMath','\\sum_{i=1}^n x_i']]);
 const code=coll.find(x=>x.t==='CodeBlock');assert.deepEqual(code.c,[['',['python'],[]],'print("  x  ")\n']);assert.equal(coll.filter(x=>x.t==='Table').length,1);assert.equal(coll.filter(x=>x.t==='LineBreak').length,1);assert.equal(coll.find(x=>x.t==='Header'),undefined);
 console.log('PANDOC',filename,JSON.stringify({inline:1,display:1,pythonBlock:1,table:1,hardBreak:1,noAddedTitle:true}));
};
const goPage=async(p,url)=>{await p.goto(url);await p.locator('#content').waitFor();};
launch(async (browser,port)=>{
 for(const width of [1280,320]){
 const s=await openContext(browser,port,width);s.width=width;const {context,p,blocked,errors,downloads,origin}=s;
 try{
 await nav(p).click();assert.equal(await asset(p).count(),0);await p.locator('#studioQuery').fill('组');assert.equal(await p.locator('#articleDraftList a').count(),1);
 await row(p,'pub-a').click();const btn=asset(p);await btn.waitFor();assert.equal(await btn.evaluate(x=>x.type),'button');assert.equal(await p.locator('#articleTitle').inputValue(),title);
 assert(!await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth));
 const descr=await p.locator('#markdownHelp').innerText();assert(descr.includes('尚未保存')&&descr.includes('同名')&&descr.includes('文件名'));
 const first=await exportIt(s,bodyA,'saved-A',{keyboard:width===320,keep:true});
 assert(first.file.includes('点云')&&first.file.includes('同名'));checkPandoc(path.join(out,trustedSource+'-'+width+'-saved-A.md'));
 await p.locator('#articleSummary').fill('只改摘要 META-SHOULD-NOT-LEAK');await exportIt(s,bodyA,'metadata-only');
 await p.locator('#articleSource').fill(dirtyA);
 await p.locator('#articlePreview').click();assert(await p.locator('#articleProof').isVisible());await p.locator('#returnToDraft').click();
 await exportIt(s,dirtyA,'unsaved-A',{keep:true});assert.equal(await p.locator('#articleSummary').inputValue(),'只改摘要 META-SHOULD-NOT-LEAK');
 await nav(p).click();assert(await p.locator('#returnNotice').isVisible());await p.locator('#returnEdit').click();assert.equal(await p.locator('#articleSource').inputValue(),dirtyA);
 await exportIt(s,dirtyA,'history-A');await nav(p).click();await p.locator('#studioReset').click();await row(p,'pub-b').click();
 const second=await exportIt(s,bodyB,'saved-B');assert.equal(second.file,first.file);
 await p.locator('#articleSource').fill(bodyB+'标签页一'); // textarea normalizes the CRLF
 const visible=await p.locator('#articleSource').inputValue();assert(visible.endsWith('标签页一'));
 const other=await context.newPage();await goPage(other,origin+'/#compose/pub-b');
 await other.locator('#articleSource').fill('新修订，仅在其他标签页，不应导出 STALE-SAVED');await other.locator('#articleSave').click();
 await p.locator('#studioError').filter({hasText:'其他标签页'}).waitFor();const beforeConflict=await st(p);
 await exportIt(s,visible,'conflict-stale-editor');assert((await p.locator('#studioError').innerText()).includes('其他标签页'));assert.equal(JSON.parse(beforeConflict[dk]).articles.find(a=>a.id==='pub-b').revision,2);
 await other.close();
 await nav(p).click();await p.getByRole('link',{name:'新建文章草稿',exact:false}).click();await p.locator('#articleSource').fill('新建未保存\n\n  ');const untitled=await exportIt(s,'新建未保存\n\n  ','new-untitled');assert(untitled.file.length>3);
 await p.locator('#articleSource').fill('');const count=downloads.length;await btn.click();assert.equal(downloads.length,count);assert((await p.locator('#studioStatus').innerText()).includes('没有正文'));assert(!await p.locator('#studioError').innerText());
 await nav(p).click();await p.locator('a[data-nav=notebook]').click();assert.equal(await asset(p).count(),0);
 await p.locator('a[data-nav=articles]').click();assert.equal(await asset(p).count(),0);
 assert.deepEqual(blocked,[]);assert.deepEqual(errors,[]);
 console.log('VIEWPORT_PASS',width,'loopback-only',s.requests.length,'requests, 0 export reads/writes/requests');
 }finally{await context.close();}
 }
 const width=1024,s=await openContext(browser,port,width);s.width=width;const {p,context,origin,downloads,errors,blocked}=s;
 try{
 await nav(p).click();await p.locator('a[href="#compose"]').click();const t=p.locator('#articleTitle'),b=p.locator('#articleSource');
 await b.fill('安');for(const [i,name] of ['CON.md','LPT².打印','coNout$.工作','PRN .abc','?*:/\\<>|','...     ','👩🏽‍💻'.repeat(15),'École ～实验🎯','实验\u202eexe.md','AUX.txt .','NUL……不保留','COM0.log'].entries()){
 await t.fill(name);const result=await exportIt(s,'安','filename-'+i);if(name.includes('École'))assert(result.file.includes('实验'));
 }
 const edge={...record('pub-edge','保真验证','首\r裸回车\r\n二\n尾\r\n\r\n'),revision:8},bad={...record('pub-broken','错误 Unicode','坏\udc23尾')};
 const raw=JSON.stringify({version:1,articles:[edge,bad,...records]});await p.evaluate(([k,v])=>localStorage.setItem(k,v),[dk,raw]);await nav(p).click();await row(p,'pub-edge').click();await exportIt(s,edge.body,'mixed-endings');
 await nav(p).click();await row(p,'pub-broken').click();const n=downloads.length;await asset(p).click();assert((await p.locator('#studioStatus').innerText()).includes('Unicode'));assert.equal(downloads.length,n);assert.equal((await st(p))[dk],raw);
 await p.goto(origin+'/#compose/no-such-id');assert(!(await asset(p).count()));assert.equal((await st(p))[pk],seeds[pk]);assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
 console.log('EDGES_PASS','lone surrogate refused; missing ID no export');
 }finally{await context.close();}
 fs.writeFileSync(path.join(out,trustedSource+'-manifest.json'),JSON.stringify(observed,null,2));
}).catch(e=>{console.error(e);process.exitCode=1;});
