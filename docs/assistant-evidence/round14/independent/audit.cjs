'use strict';
// Run: node audit.cjs <candidate site directory> <result.json>. Requires Playwright and CHROMIUM_PATH.
// Only synthetic UI inputs, ephemeral browser profiles, 127.0.0.1:random, and report files outside site.
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2],'dist'),out=path.resolve(process.argv[3]);
const noteKey='zx-drafts',articleKey='zx-article-drafts-v1';
const external=[],errors=[],report={root,groups:[],measurements:[],copy:[],timing:[],external,errors};
const put=()=>fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');
async function group(name,f){try{await f();report.groups.push({name,ok:true});console.log('PASS',name);}catch(err){report.groups.push({name,ok:false,error:err.stack.slice(0,1800)});console.error('FAIL',name,err.message.slice(0,300));}finally{put();}}
const site=http.createServer((req,res)=>{const f=path.join(root,new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html'));if(!fs.existsSync(f)||!fs.statSync(f).isFile())return res.writeHead(404).end();res.writeHead(200,{'Content-Type':{'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp'}[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);});
const fence=String.fromCharCode(96).repeat(3);
const mixed='# 边界笔记\n\n三维点云 🧪 仅为合成样例。\n\n独立样本的均值 $m$。\n\n'+fence+'python\nprint("结束")\n'+fence+'\n\n';
const pad='为比较不同采样密度下的分类结果，固定相同的随机种子，分别记录每组的均值与样本数。本节只使用合成数据，不代表实际结论。'.repeat(4)+'\n\n';
const body=n=>{const suffix='\n\n 核对末尾𠮷  ';let remaining=n-mixed.length-suffix.length;return mixed+pad.repeat(Math.ceil(remaining/pad.length)).slice(0,remaining)+suffix;};
const code=n=>{const a='x = 37  # 合成观测值：',z='🧪\n';return a+'甲'.repeat(n-a.length-z.length)+z;};
const tex=Array.from({length:88},(_,i)=>'x_{'+i+'}').join('+');
const tests=[];
for(const n of [131071,131072,131073])tests.push({name:'body '+n,s:body(n),whole:n>131072,math:n<=131072?1:0,highlight:n<=131072});
for(const n of [127,128,129])tests.push({name:'formulas '+n,s:'# 公式审计\n\n'+Array.from({length:n},(_,i)=>i===0?'$$'+tex+'$$':'样本 $x_{'+i+'}$。').join('\n\n')+'\n\n'+fence+'python\nprint("尾部")\n'+fence+'\n尾部仍为正文  ',math:Math.min(n,128),raw:n>128?'$x_{128}$':null,highlight:true,wide:['.math-block']});
for(const n of [11999,12000,12001])tests.push({name:'code '+n,s:'# 代码审计\n\n'+fence+'python\n'+code(n)+fence+'\n\n后续公式 $z$ 以及短代码块：\n\n'+fence+'js\nconst end = 4;\n'+fence,code:code(n),math:1,highlight:n<=12000,wide:['pre']});
const wideCode='print("'+ 'j'.repeat(488) +'")\n';tests.push({name:'320 local scrolling',s:'# 窄屏核运算\n\n$$'+tex+'$$\n\n样本均值 $'+tex+'$。\n\n'+fence+'py\n'+wideCode+fence,math:2,code:wideCode,highlight:true,wide:['.math-block','.math-inline','pre']});
tests.push({name:'large single formula fallback',s:'# 单式过长\n\n$$'+'x+'.repeat(2048)+'y$$\n\n尾部正常 $z$。',math:1,raw:'$$'+'x+'.repeat(2048)+'y$$',highlight:false});
const stats=el=>{const k=el.matches('.source-only'),m=el.querySelectorAll('math'),r=el.querySelectorAll('.math-source'),codes=el.querySelectorAll('pre code');
 const visible=Array.from(el.parentElement.querySelectorAll('[role=status],[class*=notice],[class*=hint],[class*=budget],[class*=fallback],[class*=status]')).filter(x=>x.offsetWidth&&x.offsetHeight&&x.innerText?.trim().length).map(x=>[x.className,x.getAttribute('role'),x.innerText?.slice(0,280)]);
 return {whole:k,hint:el.previousElementSibling?.matches('.render-status:not([hidden])')?el.previousElementSibling.innerText:null,pseudo:getComputedStyle(el,'::before').content,h1:el.querySelector('h1')?.innerText||null,math:m.length,raw:Array.from(r,x=>x.textContent),tokens:Array.from(codes,x=>x.querySelectorAll('.token').length),code:Array.from(codes,x=>x.textContent),pageWidth:document.documentElement.scrollWidth,windowWidth:innerWidth,visible,first:el.previousElementSibling?.innerText?.slice(0,250),rawTitle:r[0]?.title||null};};
const saveElapsed=(name,at)=>report.timing.push([name,Date.now()-at]);
(async()=>{await new Promise(r=>site.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+site.address().port;
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||path.resolve(__dirname,'../chrome-headless-shell-linux64/chrome-headless-shell')});report.browser=await b.version();report.node=process.version;
 async function profile(){const c=await b.newContext({viewport:{width:320,height:700},locale:'zh-CN',reducedMotion:'reduce'});await c.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===origin)return r.continue();external.push(u.href);return r.abort();});await c.grantPermissions(['clipboard-read','clipboard-write'],{origin});const p=await c.newPage();p.setDefaultTimeout(45000);p.on('pageerror',e=>errors.push(e.message));return {c,p};}
 const go=(p,h)=>p.goto(origin+'/'+h);
 const read=(p,k)=>p.evaluate(k=>localStorage.getItem(k),k);
 async function inspect(p,sel,c,surface){const el=p.locator(sel);
  await p.waitForFunction(({sel,c})=>{const e=document.querySelector(sel);return e&&(c.whole?e.classList.contains('source-only')&&e.textContent===c.s:!e.classList.contains('source-only')&&e.querySelector('h1')?.textContent===c.s.split('\n')[0].slice(2)&&e.querySelectorAll('math').length===c.math&&(c.code?e.querySelector('pre code')?.textContent===c.code:true)&&e.querySelectorAll('.math-source').length===(c.raw?1:0));},{sel,c},{timeout:25000});
  const x=await el.evaluate(stats);
  if(process.env.EXPECT_STATUS){if(c.whole)assert.match(x.hint||'',/131072.*整篇|整篇.*131072/);else if(c.name==='formulas 129')assert.match(x.hint||'',/128.*公式|公式.*128/);else if(c.name==='code 12001')assert.match(x.hint||'',/12000.*高亮|高亮.*12000/);else if(c.name==='large single formula fallback')assert.match(x.hint||'',/4096.*公式|公式.*4096/);else if(!c.raw)assert.equal(x.hint,null);}
  assert.equal(x.pageWidth,320);assert.equal(x.windowWidth,320);assert.equal(x.whole,!!c.whole);assert.equal(x.math,c.math);
  if(c.raw)assert.equal(x.raw.at(-1),c.raw);else assert.equal(x.raw.length,0);
  if(c.code)assert.equal(x.code[0],c.code);
  if(c.name.startsWith('code '))assert.ok(x.tokens[1]>0,'short block after long block still highlighted');
  if(!c.whole)assert.equal((x.tokens[0]||0)>0,c.highlight);
  if(c.whole)assert.equal(await el.textContent(),c.s);
  let g=[];for(const selector of c.wide||[]){const v=await el.locator(selector).first().evaluate(el=>{el.scrollLeft=0;let start=el.scrollLeft;el.scrollLeft=el.scrollWidth;return {selector:el.tagName,client:el.clientWidth,scroll:el.scrollWidth,before:start,after:el.scrollLeft,overflow:getComputedStyle(el).overflowX};});
   assert.ok(v.client>0&&v.scroll>v.client&&v.after>0&&v.overflow==='auto',JSON.stringify(v));g.push([selector,v]);}
  if(g.length)report.measurements.push([surface,c.name,g]);
  report.copy.push([surface,c.name,{...x,raw:x.raw.map(s=>s.length),code:x.code.map(s=>s.length)}]);
  return await el.innerHTML();}
 const files={};
 try{
 for(const tc of tests.filter(tc=>!process.env.ONLY||new RegExp(process.env.ONLY).test(tc.name)))await group(tc.name+' / three entry points',async()=>{
  const {c,p}=await profile();try{
   await go(p,'#write');await p.locator('#title').fill('合成笔记 '+tc.name);await p.locator('#body').fill(tc.s);
   const a=await inspect(p,'#bodyPreview',tc,'私人笔记');
   await p.locator('#editor button[type=submit]').click();await p.waitForURL('**/#post/*');
   const r=await inspect(p,'#articleBody',tc,'阅读页');assert.equal(a===r,true,'private and reading HTML must agree');
   assert.equal(JSON.parse(await read(p,noteKey))[0].body===tc.s,true);assert.equal(await read(p,articleKey),null);
   await go(p,'#studio');await p.locator('a[href="#compose"]').first().click();await p.locator('#articleTitle').fill('合成稿件 '+tc.name);await p.locator('#articleSource').fill(tc.s);await p.locator('#articlePreview').click();
   const d=await inspect(p,'#articleProof [data-proof=body]',tc,'文章校样');assert.equal(a===d,true,'article proof agrees');assert.equal(await read(p,articleKey),null);
   await p.keyboard.press('Escape');await p.locator('#articleProof').waitFor({state:'hidden'});
   await p.locator('#articleSave').click();await p.waitForURL(/#compose\/pub-/);assert.equal(JSON.parse(await read(p,articleKey)).articles[0].body===tc.s,true);
   if(tc.name==='body 131073'){
    async function dl(sel){const dl=p.waitForEvent('download');await p.locator(sel).click();return fs.readFileSync(await (await dl).path());}
    // Save different exact strings to ensure neither export can satisfy the other by accident.
    const changed=tc.s+'\n  文章区独有：尾部🧪  ';await p.locator('#articleSource').fill(changed);await p.locator('#articleSave').click();await p.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).articles[0].revision>1,articleKey);
    await go(p,'#studio');const art=await dl('#articleExport');assert.equal(JSON.parse(art).articles[0].body===changed,true);
    await go(p,'#write');const note=await dl('#export');assert.equal(JSON.parse(note)[0].body===tc.s,true);
    Object.assign(files,{note,art,changed,source:tc.s});
   }
  }finally{await c.close();}});
 await group('real clipboard & native Undo / immediate proof then settled latest',async()=>{
  const {p,c}=await profile();try{
   for(const kind of ['note','article']){
    await go(p,kind==='note'?'#write':'#compose');const field=p.locator(kind==='note'?'#body':'#articleSource');const before='# 最新短稿 🧪\n\n样本 $z_1$。',after=body(131073);
    await field.fill(before);await field.focus();await p.bringToFront();
    await field.evaluate(e=>{window.nativeEvents=[];e.addEventListener('input',v=>window.nativeEvents.push([v.isTrusted,v.inputType,e.value.length,performance.now()]));});
    async function pasteUndo(waitFallback){
     await p.evaluate(txt=>navigator.clipboard.writeText(txt),after);await p.keyboard.press('Control+a');await p.keyboard.press('Control+v');
     if(waitFallback){if(kind==='note')await p.waitForFunction(()=>document.querySelector('#bodyPreview').classList.contains('source-only'));else{await p.locator('#articlePreview').click();await p.locator('#articleProof [data-proof=body].source-only').waitFor();await p.keyboard.press('Escape');await field.focus();}}
     await p.keyboard.press('Control+z');}
    // Confirm at least one crossing is actually painted; then rapid pairs with no intermediate paint required.
    await pasteUndo(true);await pasteUndo(false);await pasteUndo(false);
    if(kind==='article')await p.locator('#articlePreview').click();
    const t=kind==='note'?'#bodyPreview':'#articleProof [data-proof=body]';
    await p.waitForFunction(t=>document.querySelector(t+' h1')?.textContent==='最新短稿 🧪'&&document.querySelector(t+' math annotation')?.textContent==='z_1',t);
    await p.waitForTimeout(300);assert.ok((await field.inputValue())===before);
    assert.equal(await p.locator(t+' h1').innerText(),'最新短稿 🧪');assert.equal(await p.locator(t+' math').count(),1);
    assert.equal(await p.locator(t).evaluate(e=>e.classList.contains('source-only')),false);const e=await p.evaluate(()=>window.nativeEvents);
    assert.equal(e.length,6);assert.deepEqual(e.map(x=>[x[0],x[1],x[2]]),Array.from({length:3},()=>[[true,'insertFromPaste',after.length],[true,'historyUndo',before.length]]).flat());
    report.timing.push([kind+' input-to-undo (ms)',[0,2,4].map(i=>Math.round(e[i+1][3]-e[i][3]))]);assert.equal(await read(p,articleKey),null);assert.equal(await read(p,noteKey),null);
    if(kind==='article')await p.keyboard.press('Escape');
   }
  }finally{await c.close();}});
 await group('real UTF-8 JSON downloads -> clean browser restore -> metadata-only CRLF roundtrip / isolated stores',async()=>{
  assert.ok(files.art?.length&&files.note?.length,'expected both exported files');const {p,c}=await profile();try{
   const upload=(sel,data)=>p.locator(sel).setInputFiles({name:'人工合成.json',mimeType:'application/json',buffer:data});
   const data=JSON.parse(files.note),arts=JSON.parse(files.art);await go(p,'#studio');assert.equal(await read(p,noteKey),null);assert.equal(await read(p,articleKey),null);
   // Crossed format must reject before data is written.
   await upload('#articleImport',files.note);await p.waitForFunction(()=>document.querySelector('#articleBackupError').textContent.includes('导入失败'));
   assert.equal(await read(p,articleKey),null);await upload('#articleImport',files.art);await p.locator('#articleImportApply').click();await p.waitForFunction(()=>document.querySelector('#articleBackupStatus').textContent.includes('导入完成'));
   assert.deepEqual(JSON.parse(await read(p,articleKey)).articles,arts.articles);assert.equal(await read(p,noteKey),null);
   const artRaw=await read(p,articleKey);await go(p,'#write');await upload('#draftImport',files.art);
   await p.waitForFunction(()=>document.querySelector('#draftImportStatus')?.textContent.includes('文章草稿')||document.body.innerText.includes('不是笔记备份'));assert.equal(await read(p,noteKey),null);
   p.once('dialog',d=>d.accept());await upload('#draftImport',files.note);await p.waitForFunction(k=>localStorage.getItem(k)!==null,noteKey);assert.deepEqual(JSON.parse(await read(p,noteKey)),data);assert.equal(await read(p,articleKey),artRaw);
   await p.locator('#draftManager a').filter({hasText:data[0].title}).click();assert.equal(await p.locator('#articleBody').textContent()===files.source,true);
   const noteRaw=await read(p,noteKey);await go(p,'#compose/'+arts.articles[0].id);assert.equal(await p.locator('#articleSource').inputValue()===files.changed,true);await p.locator('#articlePreview').click();assert.equal(await p.locator('#articleProof [data-proof=body]').textContent()===files.changed,true);await p.keyboard.press('Escape');
   assert.equal(await read(p,noteKey),noteRaw);
   // New ids, imported original line endings. Change metadata only through ordinary editor.
   const n2={...data[0],id:'round14-orig',body:files.source.replaceAll('\n','\r\n')};
   const a2={...arts.articles[0],id:'pub-round14-orig',body:files.changed.replaceAll('\n','\r\n')};
   await go(p,'#write');p.once('dialog',d=>d.accept());await upload('#draftImport',Buffer.from(JSON.stringify([n2])));await p.locator('a[href="#write/round14-orig"]').click();await p.locator('#title').fill('仅改元数据');await p.locator('#editor button[type=submit]').click();await p.waitForURL('**/#post/round14-orig');assert.equal(JSON.parse(await read(p,noteKey)).find(x=>x.id===n2.id).body===n2.body,true);
   await go(p,'#studio');await upload('#articleImport',Buffer.from(JSON.stringify({...arts,articles:[a2]})));await p.locator('#articleImportApply').click();await p.locator('a[href="#compose/pub-round14-orig"]').first().click();await p.locator('#articleTitle').fill('仅改元数据');await p.locator('#articleSave').click();await p.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).articles.find(a=>a.id==='pub-round14-orig').title==='仅改元数据',articleKey);
   assert.equal(JSON.parse(await read(p,articleKey)).articles.find(a=>a.id===a2.id).body===a2.body,true);report.exportBytes=[files.note.length,files.art.length];
  }finally{await c.close();}});
 await group('purely local rendering / browser error log',async()=>{assert.deepEqual(errors,[]);assert.deepEqual(external,[]);});
 }finally{await b.close();site.close();put();}
 process.exitCode=report.groups.some(x=>!x.ok)?1:0;
})().catch(e=>{site.close();console.error(e.stack);process.exitCode=1});
