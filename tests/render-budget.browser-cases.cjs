'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');

const cap = 128 * 1024, articleKey = 'zx-article-drafts-v1';
const articleBody = '[data-proof="body"]';
const equation = '$$' + Array.from({length:52}, (_,i) => 'x_{'+i+'}').join('+') + '$$';
const paragraph = '我们分别记录椅背和扶手的观测点，比较两次采样后仍然可见的几何细节。每组使用相同的样本顺序。';
function fixture(name, size, formulas, codeSize) {
  // Several separate paragraphs avoid exercising the independent delimiter scan limit.
  // The fenced token INCLUDES the final LF. Its second, short block must still highlight.
  const code = 'def loss(x): return x  # '.padEnd(codeSize-1,'数') + '\n';
  const front = ['  ', '# '+name, '', equation, '', Array.from({length:formulas-1},(_,i)=>'$a_{'+i+'}$').join('，'),
    '', '```python', code+'```', '', '```js', 'const short = 1;', '```', ''].join('\n');
  const tail = '\n\n标本末行 🌱  \n';
  const pad = size-front.length-tail.length, unit = paragraph.repeat(4)+'\n\n';
  const source = front + unit.repeat(Math.ceil(pad/unit.length)).slice(0,pad) + tail;
  assert.equal(source.length,size); assert.equal(code.length,codeSize);
  return {name,source,code,formulas,codeSize};
}
const below = fixture('阈值以下',cap-1,127,11999);
const at = fixture('恰好到线',cap,128,12000);
const local = fixture('只退局部',cap,129,12001);
const whole = fixture('整篇原文',cap+1,128,12000);
const cases = [below,at,whole,local,at];

async function download(p,button) {
  const event=p.waitForEvent('download'); await p.locator(button).click();
  return fs.readFileSync(await (await event).path());
}
function exact(actual,expected) {
  assert.equal(actual===expected,true,'UTF-16 body differs (units: '+actual?.length+' vs '+expected.length+')');
  assert.ok(Buffer.from(actual,'utf8').equals(Buffer.from(expected,'utf8')),'UTF-8 body differs');
}
async function inspect(p,sel,item) {
  const {name,source,code,formulas,codeSize}=item, body=p.locator(sel);
  const isWhole = source.length > cap, partial = item===local;
  if (isWhole) {
    await p.waitForFunction(([sel,name])=>{const b=document.querySelector(sel);return b?.classList.contains('source-only')&&b.textContent.includes(name);},[sel,name]);
    exact(await body.textContent(),source);assert.equal(await body.locator('math,pre,h1').count(),0);
  } else {
    await body.getByRole('heading',{level:1,name,exact:true}).waitFor();
    assert.equal(await body.locator('math').count(),Math.min(formulas,128));
    assert.equal(await body.locator('.math-source').count(),partial?1:0);
    if (partial) assert.equal(await body.locator('.math-source').textContent(),'$a_{127}$');
    const blocks=body.locator('pre code');
    exact(await blocks.first().textContent(),code);
    assert.equal(await blocks.first().locator('.token.keyword').count()>0,!partial);
    assert.equal(await blocks.nth(1).locator('.token.keyword').count()>0,true);
    assert.ok((await body.textContent()).includes('标本末行 🌱'));
    for(const block of ['.math-block','pre']) {
      assert.ok(await body.locator(block).first().evaluate(e=>{
        e.scrollLeft=e.scrollWidth; const ok=e.scrollLeft>0 && e.clientWidth>0 && getComputedStyle(e).overflowX==='auto';e.scrollLeft=0;return ok;
      }),sel+' locally scrolls '+block);
    }
  }
  const status=p.locator('.render-status:has(+ '+sel+')');
  assert.equal(await status.isVisible(),isWhole||partial,sel+' visible mode explanation');
  if(isWhole||partial) {
    const text=await status.innerText();
    assert.equal(await status.getAttribute('role'),'status');
    assert.equal(await p.locator('.render-status').count(),1,'no duplicate status');
    if(isWhole){assert.match(text,/131072/);assert.match(text,/整篇显示纯文本原文/);assert.match(text,/未截断/);}
    else{assert.match(text,/128 次公式/);assert.match(text,/12000.*不加高亮/);assert.doesNotMatch(text,/整篇显示纯文本原文/);}
  }
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(sel===articleBody) assert.ok(await p.locator('#articleProof').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  return {name,units:source.length,formulas,codeSize,mode:isWhole?'whole':partial?'partial':'rich'};
}
async function paste(p,field,text) {
  await p.evaluate(s=>navigator.clipboard.writeText(s),text);
  await field.press('Control+a'); await field.press('Control+v');
}

module.exports=({test,isolated,go,read,selectBackup})=>{
  test('budget matrix: three real surfaces at 320px, including recovery and local scroll',async t=>{
    const {page}=await isolated(t);await page.setViewportSize({width:320,height:800});
    await go(page,'#write');await page.locator('#title').fill('合成点云观测笔记');
    for(const item of cases) {
      await page.locator('#body').fill(item.source);
      await inspect(page,'#bodyPreview',item);
      await page.locator('#editor button[type=submit]').click();await page.waitForURL('**/#post/*');
      await inspect(page,'#articleBody',item);
      exact(JSON.parse(await read(page))[0].body,item.source);
      await page.getByRole('link',{name:'编辑笔记'}).click();
    }
    await go(page,'#compose');await page.locator('#articleTitle').fill('合成样本记录');
    for(const item of cases) {
      await page.locator('#articleSource').fill(item.source);await page.locator('#articlePreview').click();
      const seen=await inspect(page,articleBody,item);
      t.diagnostic(JSON.stringify(seen));
      await page.locator('#returnToDraft').click();
    }
    // A proof is not a save.
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),articleKey),null);
  });

  test('budget long formula: an oversized single TeX remains complete at 320px and does not consume the next formula slot',async t=>{
    const {page}=await isolated(t);await page.setViewportSize({width:320,height:800});
    const tex='x+'.repeat(2048)+'x', raw='$$'+tex+'$$', short=Array(128).fill('$x$').join('，');
    const source='# 长式记录\n\n'+raw+'\n\n'+short;assert.equal(tex.length,4097);
    await go(page,'#write');await page.locator('#title').fill('长式记录');await page.locator('#body').fill(source);
    for(const sel of ['#bodyPreview','#articleBody',articleBody]){
      if(sel==='#articleBody'){await page.locator('#editor button[type=submit]').click();await page.waitForURL('**/#post/*');}
      if(sel===articleBody){await go(page,'#compose');await page.locator('#articleSource').fill(source);await page.locator('#articlePreview').click();}
      const body=page.locator(sel), result=body.locator('.math-block.math-source');
      await result.waitFor();exact(await result.textContent(),raw);assert.equal(await body.locator('math').count(),128);
      const status=page.locator('.render-status:has(+ '+sel+')');
      assert.equal(await status.isVisible(),true);
      assert.match(await status.innerText(),/4096.*单个公式显示源码/);assert.doesNotMatch(await status.innerText(),/128 次公式/);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
  });

  test('budget editing: trusted clipboard paste, native undo and empty-field recovery',async t=>{
    const {page,context}=await isolated(t);
    await context.grantPermissions(['clipboard-read','clipboard-write'],{origin:new URL(page.url()).origin});
    for(const article of [false,true]) {
      const sel=article?'#articleSource':'#body', target=article?articleBody:'#bodyPreview';
      await go(page,article?'#compose':'#write');
      const field=page.locator(sel);await field.focus();
      await field.evaluate(e=>{window.budgetInputs=[];e.addEventListener('input',v=>window.budgetInputs.push([v.inputType,v.isTrusted,e.value.length]));});
      const short='# 最后保留的版本\n\n取样均值 $x$，末行 🪴  ';
      await paste(page,field,short);
      await paste(page,field,whole.source);await field.press('Control+z'); // no wait for intermediate preview
      if(!article) {
        // Let pending 100ms preview callbacks finish before judging the *last* view;
        // the previous short document can already look correct immediately after undo.
        await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,200)));
      }
      exact(await field.inputValue(),short);
      assert.deepEqual(await page.evaluate(()=>window.budgetInputs),[
        ['insertFromPaste',true,short.length],['insertFromPaste',true,whole.source.length],['historyUndo',true,short.length]]);
      if(article)await page.locator('#articlePreview').click();
      await page.locator(target+' h1').filter({hasText:'最后保留的版本'}).waitFor();
      assert.equal(await page.locator(target+' math annotation').textContent(),'x');
      assert.ok((await page.locator(target).textContent()).includes('末行 🪴'));
      if(article)await page.locator('#returnToDraft').click();
      // First observe the source view, then clear it: no old status or markup may remain.
      await field.focus();await paste(page,field,whole.source);
      // Check the actual textarea after native paste, separately from what proof displays.
      await page.waitForFunction(([sel,s])=>document.querySelector(sel).value===s,[sel,whole.source]);
      if(article)await page.locator('#articlePreview').click();
      await page.locator(target+'.source-only').waitFor();exact(await page.locator(target).textContent(),whole.source);
      if(article)await page.locator('#returnToDraft').click();
      await field.press('Control+a');await field.press('Backspace');
      await page.waitForFunction(sel=>document.querySelector(sel).value==='',sel);
      if(article)await page.locator('#articlePreview').click();
      await page.locator(target).filter({hasText:article?'尚未撰写正文':'输入正文后'}).waitFor();
      assert.equal(await page.locator(target+'.source-only').count(),0);
      const status=page.locator('.render-status:has(+ '+target+')');
      assert.equal(await status.count(),1);assert.equal(await status.isVisible(),false);assert.equal(await status.textContent(),'');
    }
  });

  test('budget proof close: a late native close event cannot take the keyboard away from the editor',async t=>{
    const {page,context}=await isolated(t);await context.grantPermissions(['clipboard-read','clipboard-write'],{origin:new URL(page.url()).origin});
    await go(page,'#compose');
    const field=page.locator('#articleSource'), opener=page.locator('#articlePreview');
    await field.fill('初稿'); await opener.click();
    // Deterministically arrange the interleaving observed in a rapid return:
    // a real button click closes the dialog synchronously, then the author
    // refocuses the field before Chromium dispatches its queued native close.
    await page.evaluate(()=>{
      const dialog=document.querySelector('#articleProof'), source=document.querySelector('#articleSource');
      window.nativeCloseSeen=false;
      dialog.addEventListener('close',e=>{window.nativeCloseSeen=e.isTrusted;},{once:true});
      document.querySelector('#returnToDraft').addEventListener('click',()=>{
        source.focus({preventScroll:true});source.select();
      },{once:true});
    });
    await page.locator('#returnToDraft').click();await page.waitForFunction(()=>window.nativeCloseSeen);
    assert.equal(await field.evaluate(e=>document.activeElement===e),true,'refocused textarea must still receive keyboard input after close');
    await page.evaluate(s=>navigator.clipboard.writeText(s),whole.source);
    await page.keyboard.press('Control+v'); // no helper refocus, native paste must reach the actual active element
    await page.waitForFunction(s=>document.querySelector('#articleSource').value===s,whole.source);
    await opener.click();
    assert.equal(await page.locator(articleBody+'.source-only').isVisible(),true);
    exact(await page.locator(articleBody).textContent(),whole.source);
  });

  test('budget backups: actual UTF-8 downloads into an empty profile keep both over-budget bodies in their own stores',async t=>{
    const {page}=await isolated(t),{page:fresh}=await isolated(t);
    const drafts=p=>p.evaluate(k=>localStorage.getItem(k),articleKey);
    const noteText=whole.source,articleText=whole.source.replace('整篇原文','文章原文');
    await go(page,'#write');await page.locator('#title').fill('私有合成观测');await page.locator('#body').fill(noteText);
    await page.locator('#editor button[type=submit]').click();await page.waitForURL('**/#post/*');await go(page,'#write');
    const notes=await download(page,'#export');
    const decoded=bytes=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    const [savedNote]=decoded(notes);exact(savedNote.body,noteText);assert.equal(await drafts(page),null);
    await go(page,'#compose');await page.locator('#articleTitle').fill('合成论文草稿');await page.locator('#articleSource').fill(articleText);
    await page.locator('#articleSave').click();await page.waitForURL('**/#compose/*');
    const articles=await download(page,'#articleExport'),[savedArticle]=decoded(articles).articles;
    exact(savedArticle.body,articleText);exact(JSON.parse(await drafts(page)).articles[0].body,articleText);
    assert.equal(await read(fresh),null);assert.equal(await drafts(fresh),null);
    await go(fresh,'#write');await selectBackup(fresh,notes,true);
    assert.deepEqual(JSON.parse(await read(fresh)),[savedNote]);assert.equal(await drafts(fresh),null);
    await go(fresh,'#studio');
    await fresh.locator('#articleImport').setInputFiles({name:'合成文章.json',mimeType:'application/json',buffer:articles});
    await fresh.locator('#articleImportApply').click();await fresh.locator('#articleBackupStatus').filter({hasText:'导入完成'}).waitFor();
    assert.deepEqual(JSON.parse(await drafts(fresh)).articles,[savedArticle]);assert.deepEqual(JSON.parse(await read(fresh)),[savedNote]);
    await fresh.reload();assert.ok((await download(fresh,'#articleExport')).equals(articles));
    await go(fresh,'#write');assert.ok((await download(fresh,'#export')).equals(notes));
    t.diagnostic('body UTF-16 units: '+noteText.length+'; UTF-8 body bytes: '+Buffer.byteLength(noteText)+'; both restored, re-exported files byte-identical');
  });
};
