'use strict';
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const root=path.resolve(process.argv[2],'dist'),outFile=path.resolve(process.argv[3]),expected=process.env.EXPECT_FIXED==='1';
const s=http.createServer((req,res)=>{let f=path.join(root,new URL(req.url,'http://loopback').pathname.replace(/^\/$/,'/index.html'));if(!fs.existsSync(f))return res.writeHead(404).end();res.writeHead(200,{'Content-Type':{'.js':'text/javascript; charset=utf-8','.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp'}[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);});
const results=[];
(async()=>{await new Promise(r=>s.listen(0,'127.0.0.1',r));const o='http://127.0.0.1:'+s.address().port;
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||path.resolve(__dirname,'../chrome-headless-shell-linux64/chrome-headless-shell')});
try{
 const long='# 超长科研记录\n\n样本 $x$。\n\n'+'相同随机种子的比较。'.repeat(14000)+'  尾部🪴  ';
 const short='# 短稿\n\n用相同随机种子观测 $n$。🧪  ';
 assert.ok(long.length>131072);
 const report=async(name,body)=>{try{const result=await body();results.push({name,ok:true,result});console.log('PASS',name);}catch(e){results.push({name,ok:false,error:String(e.stack).slice(0,1300)});console.log('FAIL',name,String(e.message).slice(0,200));}finally{fs.writeFileSync(outFile,JSON.stringify(results,null,2)+'\n');}};
 async function profile(){const c=await b.newContext({viewport:{width:320,height:700}});await c.grantPermissions(['clipboard-read','clipboard-write'],{origin:o});const p=await c.newPage();p.setDefaultTimeout(12000);await p.goto(o+'/#compose');return {p,c};}
 async function open(p){await p.locator('#articlePreview').click();await p.locator('#articleProof').waitFor({state:'visible'});}
 async function close(p,how){if(how==='Escape')await p.keyboard.press('Escape');else await p.locator('#returnToDraft').click();await p.locator('#articleProof').waitFor({state:'hidden'});}
 const active=p=>p.evaluate(()=>document.activeElement?.id||document.activeElement?.tagName);
 async function trace(p){await p.evaluate(()=>{window.record=[];for(const type of ['click','keydown','focusin','input','close'])document.addEventListener(type,e=>{window.record.push([Math.round(performance.now()),type,e.target.id,e.inputType||e.key||'',e.isTrusted,document.activeElement?.id,document.querySelector('#articleSource').value.length]);},true);});}
 // Deterministic schedule: one genuine Return-button click dispatches the app's onclick
 // first (which invokes native dialog.close()). A later listener on the same
 // trusted click observes immediate closure and user focus movement before the
 // browser's asynchronously scheduled native close event. No synthetic close
 // or app handler invocation.
 await report('native close pending and new-editor focus (bounded schedule)',async()=>{
   const {p,c}=await profile();try{
    await p.locator('#articleSource').fill(short);await trace(p);await open(p);
    await p.evaluate(()=>{document.querySelector('#returnToDraft').addEventListener('click',e=>{if(e.isTrusted&&!document.querySelector('#articleProof').open){const field=document.querySelector('#articleSource');field.focus();field.setSelectionRange(0,field.value.length);window.record.push([Math.round(performance.now()),'test-focus-after-native-close',field.id,'',e.isTrusted,document.activeElement?.id,field.value.length]);}},{once:true});});
    await p.locator('#returnToDraft').click();
    await p.waitForFunction(()=>window.record.some(e=>e[1]==='close'));
    await p.waitForTimeout(40);
    const final=await active(p),pre=await p.evaluate(()=>window.record);
    assert.ok(pre.find(e=>e[1]==='close'&&e[4]===true),'real trusted native close event');
    assert.ok(pre.findIndex(e=>e[1]==='test-focus-after-native-close')<pre.findIndex(e=>e[1]==='close'));
    await p.evaluate(s=>navigator.clipboard.writeText(s),short+' 新增补充');
    // Use page.keyboard so the test never re-focuses a lost editor by accident.
    await p.keyboard.press('Control+v');await p.waitForTimeout(40);const v=await p.locator('#articleSource').inputValue();
    const r={final,sameAsShort:v===short,clipboardApplied:v===short+' 新增补充',trace:await p.evaluate(()=>window.record)};
    if(expected){assert.equal(final,'articleSource');assert.ok(r.clipboardApplied);}else{assert.equal(final,'articlePreview');assert.ok(r.sameAsShort);}
    return r;
   }finally{await c.close();}
 });
 // Verify Escape or Return (and keyboard Enter on Return) ordinarily restore focus.
 await report('ordinary Exit routes / no late user input',async()=>{
  const {p,c}=await profile();try{
   await p.locator('#articleSource').fill(short);const data=[];
   for(const how of ['Escape','Return','Enter']){await trace(p);await open(p);if(how==='Enter'){await p.locator('#returnToDraft').focus();await p.keyboard.press('Enter');await p.locator('#articleProof').waitFor({state:'hidden'});}else await close(p,how);
    await p.waitForFunction(()=>window.record.some(e=>e[1]==='close'));await p.waitForTimeout(40);const id=await active(p);assert.equal(id,'articlePreview');data.push([how,id]);}
   return data;
  }finally{await c.close();}
 });
 // Native Ctrl+V/Z stress: normal page action path, no delays awaiting close.
 // Every trial checks true applied paste, undo, exact preview and clear. On old
 // code, race may be rare; capture positive reproduction separately.
 for(let i=0;i<10;i++)await report('actual clipboard loop '+i,async()=>{
  const {p,c}=await profile();try{
    const field=p.locator('#articleSource');await field.fill(short);await trace(p);
    async function paste(value){await p.evaluate(s=>navigator.clipboard.writeText(s),value);await p.keyboard.press('Control+a');await p.keyboard.press('Control+v');}
    await field.focus();await paste(long);await p.keyboard.press('Control+z');assert.equal(await field.inputValue()===short,true);
    await open(p);assert.equal(await p.locator('[data-proof=body] math').count(),1);
    await (i%2? p.locator('#returnToDraft').click():p.keyboard.press('Escape'));
    await field.focus();await paste(long);
    const applied=await field.inputValue();if(applied!==long)throw Error('native paste was not delivered to source; len='+applied.length+' wanted='+long.length+'; '+JSON.stringify(await p.evaluate(()=>window.record.slice(-16))));
    await open(p);assert.equal(await p.locator('[data-proof=body].source-only').textContent()===long,true);
    await p.locator('#returnToDraft').click();
    await field.focus();await p.keyboard.press('Control+a');await p.keyboard.press('Backspace');const erased=await field.inputValue();
    if(erased!=='')throw Error('erase lost focus; '+JSON.stringify(await p.evaluate(()=>window.record.slice(-16))));
    await open(p);assert.equal(await p.locator('[data-proof=body]').innerText(),'尚未撰写正文。');
    const e=await p.evaluate(()=>window.record.filter(e=>e[1]==='input'));assert.deepEqual(e.map(x=>[x[3],x[4],x[6]]),[['insertFromPaste',true,long.length],['historyUndo',true,short.length],['insertFromPaste',true,long.length],['deleteContentBackward',true,0]]);
    return e.map(x=>[x[3],x[5],x[6]]);
  }finally{await c.close();}
 });
 // If close from previous opening is delivered after a re-open, it cannot
 // steal focus from the current modal. Again native close with a controlled
 // scheduling listener; user-driven ordinary open verified above.
 await report('native close event after re-opening proof',async()=>{
  const {p,c}=await profile();try{await p.locator('#articleSource').fill(short);await trace(p);await open(p);
   await p.evaluate(()=>{const d=document.querySelector('#articleProof'),r=document.querySelector('#returnToDraft');r.addEventListener('click',()=>{d.showModal();r.focus();},{once:true});});
   await p.locator('#returnToDraft').click();await p.waitForFunction(()=>window.record.some(e=>e[1]==='close'));await p.waitForTimeout(40);
   assert.ok(await p.locator('#articleProof').isVisible());assert.equal(await active(p),'returnToDraft');return await p.evaluate(()=>window.record.slice(-7));
  }finally{await c.close();}
 });
}finally{await b.close();s.close();fs.writeFileSync(outFile,JSON.stringify(results,null,2)+'\n');}
process.exitCode=results.some(r=>!r.ok)?1:0;
})().catch(e=>{console.error(e.stack);s.close();process.exitCode=1;});
