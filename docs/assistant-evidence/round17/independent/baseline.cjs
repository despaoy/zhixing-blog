const {assert,initial,raw,old,runtime}=require('./common.cjs');
(async()=>{const r=await runtime(process.argv[2]);try{for(const w of [1280,320]){const f=await r.setup(w),{p}=f;try{
 const controls=()=>p.locator('input[type=file]').evaluateAll(xs=>xs.filter(x=>x.getClientRects().length>0).map(x=>({id:x.id,accept:x.accept})));const list=await controls();assert.deepEqual(list,[{id:'articleImport',accept:'.json,application/json'}]);
 await p.locator('#articleDraftList a').click();await p.locator('#articleSource').waitFor();assert.equal(await p.locator('#articleSource').inputValue(),old.body);const edit=await controls();assert.deepEqual(list,edit);await p.locator('#articleSource').fill('原有编辑保持未保存。');
 await p.getByRole('link',{name:'← 返回文章草稿箱'}).click();await p.locator('#articleDraftList').waitFor();await p.goBack();await p.locator('#articleSource').waitFor();assert.equal(await p.locator('#articleSource').inputValue(),'原有编辑保持未保存。');
 assert.deepEqual(await raw(p),initial);console.log('PASS',w,'original: no .md import on refreshed list/editor; existing JSON only; back retained typed text; stores exact;',JSON.stringify(list));
 }finally{await f.finish();}}}finally{await r.close();}})().catch(e=>{console.error(e);process.exitCode=1;})
