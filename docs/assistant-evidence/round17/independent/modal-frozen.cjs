const {assert,raw,initial,runtime,A}=require('./common.cjs'),fs=require('node:fs'),path=require('node:path');
(async()=>{const rr=await runtime(process.argv[2]);try{
for(const mode of ['reload','close'])for(const stay of [false,true]){
const f=await rr.setup(),{ctx,p,origin}=f;try{
 // Park an unsaved editor so Chromium supplies its ordinary beforeunload prompt on the list.
 await p.getByRole('link',{name:'＋ 新建文章草稿'}).click();await p.locator('#articleSource').fill('这里是尚未保存的合成文稿');await p.getByRole('link',{name:'← 返回文章草稿箱'}).click();await p.locator('#returnEdit').waitFor();
 const observer=await ctx.newPage();await observer.goto(origin+'/#studio');await observer.locator('#mdFile').waitFor();await observer.evaluate(k=>new Promise(ready=>navigator.locks.request(k,()=>new Promise(done=>{window.letGo=done;ready();}))),A);
 const d=path.join(__dirname,'files','modal.md');fs.mkdirSync(path.dirname(d),{recursive:true});fs.writeFileSync(d,'排队中的正文。\n');const [fc]=await Promise.all([p.waitForEvent('filechooser'),p.locator('#mdFile').click()]);await fc.setFiles(d);await p.locator('#mdApply').click();await observer.waitForFunction(async k=>(await navigator.locks.query()).pending.some(x=>x.name===k),A);
 const cdp=mode==='reload'?await ctx.newCDPSession(p):null;const finish=stay?null:p.waitForEvent(mode==='reload'?'domcontentloaded':'close',{timeout:5000});
 const answer=p.waitForEvent('dialog',{timeout:5000}).then(async d=>{assert.equal(d.type(),'beforeunload');await observer.evaluate(()=>window.letGo());if(stay)await d.dismiss();else await d.accept();});
 try{await Promise.all([finish,answer,cdp?cdp.send('Page.reload'):p.close({runBeforeUnload:true})]);}finally{await cdp?.detach();}
 await observer.evaluate(k=>navigator.locks.request(k,()=>{}),A);const state=await raw(observer);assert.deepEqual(state.slice(1),initial.slice(1));const inserted=JSON.parse(state[0]).articles.map(a=>({id:a.id,title:a.title}));console.log('MODAL',mode,stay?'stay':'leave','rows',JSON.stringify(inserted));
 if(state[0]!==initial[0])process.exitCode=2;else if(stay){assert.ok(await p.locator('#mdApply').isEnabled());assert.equal(await p.locator('#mdSource').inputValue(),'排队中的正文。\n');assert.equal(await p.locator('#mdName').innerText(),'modal.md');assert.match(await p.locator('#mdStatus').innerText(),/再次确认/);await p.locator('#mdApply').click();await p.locator('#mdOpen').waitFor();const after=await raw(observer);const added=JSON.parse(after[0]).articles;assert.equal(added.length,2);assert.equal(added[0].body,'排队中的正文。\n');assert.deepEqual(after.slice(1),initial.slice(1));await p.locator('#returnEdit').click();assert.equal(await p.locator('#articleSource').inputValue(),'这里是尚未保存的合成文稿');console.log('STAY preserved exact source and filename, appended only after manual retry; original dirty editor recovered');}
 }finally{await f.finish();}}
}finally{await rr.close();}})().catch(e=>{console.error(e);process.exitCode=1});
