'use strict';
// All records and clipboard outcomes are synthetic, in disposable browser contexts.
// No clipboard permission, system read/write, execCommand, or copy shortcut is used.
const {readRaw,writeRaw}=require('./draft-idb-probe.cjs');
module.exports=({test,assert,getBrowser,getOrigin,note})=>{
 const a='\tconst s = "甲\u00a0乙 <b> &amp;";  \n\n',b=a.replace('乙','丙');
 const tail='x'.repeat(12345)+'\n', last='未闭合尾行，没有换行';
 const blocks=[a,b,'alpha\n  beta\n','\treturn "引用";\n',tail,'',last];
 // The expected values are explicit; never derive the oracle from the renderer.
 // Mixed file line endings and container markers are Markdown, not payload.
 const title='合成代码复用记录';
 const body=['## 开始','上文与 $x_i$、行内 CODE_MARK。','','~~~js',a+'~~~','','~~~js',b+'~~~',
  '','## 中段','','    alpha','      beta','','> ~~~js','> \treturn "引用";','> ~~~','',
  '## 结束','','~~~js',tail+'~~~','','~~~','~~~','','下文不是代码。','','~~~unknown',last].join('\n')
  .replace('CODE_MARK',String.fromCharCode(96)+'inline'+String.fromCharCode(96))
  .replace(/\n/g,'\r\n').replace('## 中段\r\n','## 中段\r');
 async function session(t,width=320,source=body){
  const ctx=await getBrowser().newContext({viewport:{width,height:730}}),origin=getOrigin();t.after(()=>ctx.close());
  const p=await ctx.newPage(),requests=[];let attempted=false;
  // Block even a hypothetical outgoing request and fail if one was attempted.
  await ctx.route(u=>/^https?:$/.test(u.protocol)&&u.origin!==origin,r=>{attempted=true;return r.abort()});
  t.after(()=>assert.equal(attempted,false));ctx.on('request',r=>requests.push(r.url()));
  if(source!==null)await ctx.route(origin+'/app.js',async r=>{
   const response=await r.fetch(),article={...note('code-demo',title),body:source};delete article.local;
   await r.fulfill({response,body:(await response.text()).replace('const categories=',()=>'initial.unshift('+JSON.stringify(article)+');\nconst categories=')});
  });
  await ctx.addInitScript(()=>{
   window.mode='success';window.writes=[];
   Object.defineProperty(navigator,'clipboard',{get(){
    if(mode==='missing')return undefined;if(mode==='no-method')return {};
    if(mode==='denied-getter')throw Error('blocked');
    return {writeText(s){writes.push(s);
     if(mode==='denied')return Promise.reject(Error('denied'));if(mode==='throws')throw Error('sync');
     if(mode==='no-promise')return undefined;if(mode==='pending')return new Promise((yes,no)=>{window.settle=ok=>ok?yes():no(Error('denied'));});
     return Promise.resolve();
    }};
   }});
  });
  await p.goto(origin+'/#articles');await p.locator('.post[href="#post/'+(source===null?'lora':'code-demo')+'"]').click();
  await p.locator('#articleBody').waitFor();
  return {p,origin,requests};
 }
 const button=(p,i)=>p.locator('.code-copy').nth(i),status=p=>p.locator('.code-copy-status');
 const writes=p=>p.evaluate(()=>writes);
 const activate=(p,i,key='Enter')=>button(p,i).press(key);
 const selected=field=>field.evaluate(e=>[e===document.activeElement,e.readOnly,e.selectionStart,e.selectionEnd,e.value.length]);
 function exact(got,want){
  assert.equal(got===want,true,'unexpected code payload (UTF-16 length '+got?.length+' vs '+want.length+')');
  assert.ok(Buffer.from(got).equals(Buffer.from(want)));
 }
 const state=p=>p.evaluate(()=>[location.href,history.length,history.state,JSON.stringify({...localStorage})]);
 for(const width of [320,1280])test('code copy: exact per-block public reader payload, layout and selection at '+width,async t=>{
  const {p,requests}=await session(t,width);const body=p.locator('#articleBody'),codes=body.locator('pre > code');
  assert.equal(await codes.count(),blocks.length);assert.equal(await body.locator('.code-copy').count(),blocks.length);
  assert.ok(await codes.first().locator('.token').count()>0);assert.equal(await codes.nth(4).locator('.token').count(),0);
  assert.equal(await body.locator('math').count(),1);
  assert.equal(await body.locator('pre .code-copy,:not(pre)>code .code-copy').count(),0);
  // Tab from the article's title, rather than relying on programmatic button focus.
  let tabs=0;while(tabs++<20&&!(await button(p,0).evaluate(e=>document.activeElement===e)))await p.keyboard.press('Tab');
  assert.ok(tabs<=20,'first action reachable by keyboard');const before=await state(p),bodyText=await body.textContent(),n=requests.length;
  for(let i=0;i<blocks.length;i++){
   const btn=button(p,i);assert.match(await btn.getAttribute('aria-label'),new RegExp('第 '+(i+1)+' 段'));
   await activate(p,i,i%2?'Space':'Enter');await status(p).filter({hasText:'第 '+(i+1)+' 段代码：已复制代码'}).waitFor();
   const copies=await writes(p);assert.equal(copies.length,i+1);exact(copies[i],blocks[i]);
   assert.ok(await btn.evaluate(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.left>=0&&r.right<=innerWidth+1&&getComputedStyle(e).visibility==='visible'&&document.documentElement.scrollWidth<=innerWidth+1}));
  }
  const selectedText=await body.evaluate(el=>{
   const range=document.createRange();range.selectNodeContents(el);const sel=getSelection();sel.removeAllRanges();sel.addRange(range);return sel.toString();
  });
  assert.match(selectedText,/下文不是代码/);assert.doesNotMatch(selectedText,/复制代码|可手动复制|正在复制/);
  assert.equal(await body.textContent(),bodyText);assert.equal(requests.length,n);assert.deepEqual(await state(p),before);
  assert.ok(await codes.nth(4).evaluate(el=>{const pre=el.parentElement;pre.scrollLeft=200;return pre.scrollLeft>0&&pre.previousElementSibling.querySelector('.code-copy').getBoundingClientRect().left>=0}));
  t.diagnostic(JSON.stringify({width,blocks:blocks.length,UTF8:blocks.map(x=>Buffer.byteLength(x)),tabs}));
 });
 test('code copy: shipped LoRA Python example from catalogue without article injection',async t=>{
  const {p}=await session(t,320,null);
  const expected=['# 每对数依次是 B、A','pairs = [(1, 4), (3, 2)]','mean_ba = sum(b * a for b, a in pairs) / len(pairs)',
    'mean_b = sum(b for b, _ in pairs) / len(pairs)','mean_a = sum(a for _, a in pairs) / len(pairs)','print(mean_ba, mean_b * mean_a)  # 5.0 6.0',''].join('\n');
  await p.getByRole('button',{name:/复制代码.*第 1 段/}).click();await status(p).filter({hasText:'已复制'}).waitFor();
  assert.deepEqual(await writes(p),[expected]);assert.equal(await p.locator('#articleBody pre code.language-python .token').count()>0,true);
 });
 test('code copy: missing, denied, thrown or unconfirmed write leaves exact selected manual field',async t=>{
  const {p}=await session(t);const field=p.locator('.code-manual');let n=0;
  for(const mode of ['missing','no-method','denied-getter','throws','denied','no-promise']){
   await p.evaluate(m=>window.mode=m,mode);await activate(p,1);await status(p).filter({hasText:'未能自动复制'}).waitFor();
   exact(await field.inputValue(),b);assert.deepEqual(await selected(field),[true,true,0,b.length,b.length]);
   assert.equal((await writes(p)).length,n+=['throws','denied','no-promise'].includes(mode)?1:0);
   assert.equal(await p.locator('.code-manual').count(),1);assert.doesNotMatch(await status(p).textContent(),/已复制/);
  }
  await p.evaluate(()=>window.mode='success');await activate(p,2);await status(p).filter({hasText:'已复制'}).waitFor();assert.equal(await field.count(),0);
 });
 test('code copy: later block, later route and late rejection never confirm or refocus the wrong block',async t=>{
  const {p,origin}=await session(t);await p.evaluate(()=>window.mode='pending');await activate(p,0);
  await activate(p,1);await status(p).filter({hasText:'上次复制尚未完成'}).waitFor();exact(await p.locator('.code-manual').inputValue(),b);
  await p.evaluate(()=>settle(true));assert.deepEqual(await writes(p),[a]);assert.doesNotMatch(await status(p).textContent(),/已复制/);
  await activate(p,2);await p.locator('#theme').focus();
  const reading=await p.locator('#articleBody').evaluate(body=>{
   const range=document.createRange();range.selectNodeContents(body);const sel=getSelection();
   sel.removeAllRanges();sel.addRange(range);return sel.toString();
  });
  await p.evaluate(()=>settle(false));await status(p).filter({hasText:'未能自动复制'}).waitFor();
  assert.equal(await p.evaluate(()=>document.activeElement.id),'theme');
  assert.equal(await p.evaluate(()=>getSelection().toString()),reading);
  const manual=p.locator('.code-manual');exact(await manual.inputValue(),blocks[2]);assert.equal(await manual.isVisible(),false);
  await button(p,2).focus();assert.equal(await manual.isVisible(),true);
  await activate(p,0);await p.goto(origin+'/#post/lora');await p.locator('.code-copy').waitFor();await activate(p,0);await status(p).filter({hasText:'上次复制尚未完成'}).waitFor();
  await p.evaluate(()=>settle(true));assert.doesNotMatch(await status(p).textContent(),/已复制/);assert.deepEqual(await writes(p),[a,blocks[2],a]);
  // A native select-all intersects the article even with both endpoints outside
  // it and keyboard focus still on the copy button. A late rejection must wait.
  await activate(p,0);await p.keyboard.press('Control+a');
  const all=await p.evaluate(()=>getSelection().toString());assert.match(all,/聚合方法需要权衡/);
  await p.evaluate(()=>settle(false));await status(p).filter({hasText:'再点复制代码'}).waitFor();
  assert.equal(await p.evaluate(()=>getSelection().toString()),all);
  assert.equal(await button(p,0).evaluate(e=>e===document.activeElement),true);
  await activate(p,0);const recovered=p.locator('.code-manual'),size=(await recovered.inputValue()).length;
  assert.deepEqual(await selected(recovered),[true,true,0,size,size]);
 });
 test('code copy: chapter and code share one outstanding writer in both directions',async t=>{
  const {p}=await session(t);const nav=p.locator('.chapter-nav'),cite=nav.locator('.chapter-copy').first(),citeStatus=nav.locator('.chapter-share [role=status]');
  const open=async()=>{if(!await nav.locator('details').evaluate(e=>e.open))await nav.locator('summary').press('Enter')};
  await p.evaluate(()=>window.mode='pending');await activate(p,0);await open();await cite.press('Enter');
  await citeStatus.filter({hasText:'上次复制尚未完成'}).waitFor();await p.evaluate(()=>settle(true));assert.deepEqual(await writes(p),[a]);
  assert.doesNotMatch(await status(p).textContent(),/已复制/);await cite.press('Enter');const link=await nav.locator('.chapter-share input').inputValue();await activate(p,1);
  await status(p).filter({hasText:'上次复制尚未完成'}).waitFor();await p.evaluate(()=>settle(false));
  assert.deepEqual(await writes(p),[a,link]);assert.doesNotMatch(await citeStatus.textContent(),/已复制/);exact(await p.locator('.code-manual').inputValue(),b);
 });
 test('code copy: no public action on private readers, source fallback, inline code or proofs',async t=>{
  const {p,origin}=await session(t,320,'文'.repeat(131073)+'\n~~~js\nsecret\n~~~');
  await p.locator('#articleBody.source-only').waitFor();assert.equal(await button(p,0).count(),0);
  const raw=JSON.stringify([{...note('notebook-only','私人记录'),body:'~~~js\n本地标记\n~~~'}]);
  await writeRaw(p,'zx-drafts',raw);await p.goto(origin+'/#post/notebook-only');await p.locator('#articleBody pre code').waitFor();
  assert.equal(await button(p,0).count(),0);await p.goto(origin+'/#compose');await p.locator('#articleSource').fill(body);
  await p.locator('#articlePreview').click();await p.locator('#articleProof pre').first().waitFor();assert.equal(await button(p,0).count(),0);
  assert.deepEqual(await writes(p),[]);assert.equal(await readRaw(p,'zx-drafts'),raw);assert.equal(await readRaw(p,'zx-article-drafts-v1'),null);
 });
};
