'use strict';
// Only the public catalogue fixture is synthetic. Production selection,
// router, editor, transaction, rendering and history APIs remain installed.
module.exports=({test,assert,session,stores,paint})=>{
 const pad=n=>Array.from({length:n},(_,i)=>'合成观察 '+i+'：以同一刻的测量值对照参考采样。'.repeat(5));
 const source=['## 观察',...pad(24),'## 摘录区','甲段：从**中间**开始，保留 & 与 <b>。',
  '乙段：到这里为止；尾部不应摘录。','下一段显示 `[外部](https://invalid.example/)`，公式 $x^2+y$。',
  '~~~python\n\tcount = 2\n\tprint(count)\n~~~','## 复核',...pad(24)].join('\n\n');
 const expected='中间开始，保留 & 与 <b>。\n\n乙段：到这里为止';
 const title='采样笔记：用一段曲线核对读数',btn=p=>p.getByRole('button',{name:'摘录到私人笔记',exact:true});
 const rows=async p=>JSON.parse((await stores(p))[0]);
 const choose=(p,rich=false)=>p.evaluate(rich=>{
  const body=document.querySelector('#articleBody'),r=new Range(),s=getSelection();
  const a=body.querySelector(rich?'p code':'strong'),b=rich?body.querySelector('pre code').lastChild:[...body.querySelectorAll('p')].find(e=>e.textContent.startsWith('乙段')).firstChild;
  r.setStart(a.firstChild,0);r.setEnd(b,rich?b.length:b.data.indexOf('；'));s.removeAllRanges();s.addRange(r);return s.toString();
 },rich);
 const geom=p=>p.evaluate(()=>[document.querySelector('#articleBody strong').getBoundingClientRect().top-document.querySelector('.chapter-nav').getBoundingClientRect().bottom,document.documentElement.scrollWidth-innerWidth]);
 for(const [width,quiet] of [[320,false],[320,true],[1280,false],[1280,true]])test('reading excerpt: private review, save/reopen and original position '+width+' '+quiet,async t=>{
  const {p,journal}=await session(t,width,quiet,source),n=journal.length;
  if(quiet){
   await p.locator('.reader-toggle').click();await p.locator('.reader-type-toggle').click();
   await p.getByRole('combobox',{name:'字号'}).selectOption('largest');await p.getByRole('combobox',{name:'行距'}).selectOption('loose');await p.keyboard.press('Escape');
  }
  await p.locator('#articleBody strong').evaluate(e=>scrollBy(0,e.getBoundingClientRect().top-document.querySelector('.chapter-nav').offsetHeight-24));
  await paint(p);const old=await geom(p),state=await p.evaluate(()=>[location.href,history.state,history.length,appearWrites.length]);
  assert.equal(await choose(p),expected);await paint(p);
  assert.deepEqual(await p.evaluate(()=>[location.href,history.state,history.length,appearWrites.length]),state);
  if(quiet)await p.keyboard.press('Alt+Shift+N');else await btn(p).click();
  await p.locator('.note-excerpt').waitFor({timeout:3000});assert.equal(new URL(p.url()).hash,'#write');
  const quote=p.locator('.note-excerpt');assert.equal(await quote.locator('blockquote').textContent(),expected);
  assert.equal(await quote.locator('blockquote *').count(),0);assert.equal(await quote.locator('a').getAttribute('href'),'#post/paper-demo');
  assert.equal(await p.locator('#title').inputValue(),title);await p.locator('#body').fill('PRIVATE_THOUGHT_仅留本机');
  assert.equal(await p.evaluate(()=>appearWrites.length),state[3]);
  await p.locator('#editor button[type=submit]').evaluate(b=>{b.click();b.click()});
  await p.waitForURL('**/#post/paper-demo',{timeout:3000});await btn(p).waitFor();await paint(p);
  const back=await geom(p);assert.ok(Math.abs(back[0]-old[0])<2,JSON.stringify({old,back}));assert.equal(back[1],0);
  assert.ok(await btn(p).evaluate(e=>e===document.activeElement));assert.equal(await p.locator('html[data-quiet-reader]').count(),Number(quiet));
  assert.equal(await p.locator('.reading-sheet').getAttribute('data-read-size'),quiet?'largest':null);
  assert.deepEqual(await p.evaluate(()=>[location.href,history.state]),state.slice(0,2));
  assert.doesNotMatch(await p.locator('body').innerText(),/PRIVATE_THOUGHT/);
  const notes=await rows(p);assert.equal(notes.length,2);
  assert.deepEqual(notes[0].excerpt,{v:1,articleId:'paper-demo',title,text:expected});
  await p.locator('[data-nav="notebook"]').click();await p.locator('#posts .post').filter({hasText:'PRIVATE_THOUGHT'}).click();
  await quote.waitFor();assert.equal(await quote.locator('blockquote').textContent(),expected);
  assert.equal(await p.locator('.reader-excerpt,.code-copy,.chapter-copy').count(),0);
  assert.equal(await p.locator('#articleBody').innerText(),'PRIVATE_THOUGHT_仅留本机');await quote.locator('a').click();
  await btn(p).waitFor();await p.locator('[data-nav="articles"]').click();await p.locator('#search').fill('PRIVATE_THOUGHT');assert.equal(await p.locator('#posts .post').count(),0);
  assert.deepEqual(await p.evaluate(()=>clipWrites),[]);assert.equal(journal.length,n);
  assert.doesNotMatch(await p.evaluate(()=>JSON.stringify(navigation.entries().map(e=>[e.url,e.getState()]))),/PRIVATE_THOUGHT|乙段|采样笔记/);
  t.diagnostic(JSON.stringify({width,quiet,before:old[0],after:back[0],records:notes.length,requests:journal.length-n,clipboard:0}));
 });
 test('reading excerpt: literal Markdown, native math/code, cancellation and out-of-body selection',async t=>{
  const {p}=await session(t,320,false,source),original=await stores(p);
  await btn(p).click();await p.getByRole('status').filter({hasText:'请先在正文中选中'}).waitFor();
  await p.evaluate(()=>{const r=new Range();r.setStartBefore(document.querySelector('.reading-head'));r.setEndAfter(document.querySelector('#articleBody p'));const s=getSelection();s.removeAllRanges();s.addRange(r)});
  await btn(p).click();assert.equal(new URL(p.url()).hash,'#post/paper-demo');
  const text=await choose(p,true);assert.ok(text.includes('[外部](https://invalid.example/)'));assert.doesNotMatch(text,/x\^2\+y|复制代码/);
  assert.ok(text.includes('\tcount = 2\n\tprint(count)'));
  await p.keyboard.press('Alt+Shift+N');await p.locator('#editor').waitFor();
  assert.equal(await p.locator('.note-excerpt blockquote').textContent(),text);assert.equal(await p.locator('.note-excerpt a').count(),1);assert.equal(await p.locator('.note-excerpt blockquote *').count(),0);
  await p.locator('#body').fill('不保存这段话');await p.locator('#cancelEdit').press('Enter');await btn(p).waitFor();
  await p.goForward();await p.locator('#editor').waitFor();assert.equal(await p.locator('#body').inputValue(),'');assert.equal(await p.locator('.note-excerpt').count(),0);
  assert.deepEqual(await stores(p),original);assert.deepEqual(await p.evaluate(()=>clipWrites),[]);
 });
 test('reading excerpt: parked forward note protected; duplicate gesture and quote-only save',async t=>{
  const {p}=await session(t,1280,false,source),original=await stores(p);
  await p.locator('.actions a[href="#write"]').click();await p.locator('#title').fill('不可覆盖的草稿');await p.locator('#body').fill('原来就有的想法');
  await p.goBack();await btn(p).waitFor();await choose(p);await p.keyboard.press('Alt+Shift+N');
  await p.getByRole('status').filter({hasText:'尚有未保存的编辑'}).waitFor();assert.deepEqual(await stores(p),original);
  await p.goForward();assert.equal(await p.locator('#title').inputValue(),'不可覆盖的草稿');assert.equal(await p.locator('#body').inputValue(),'原来就有的想法');
  await p.locator('#cancelEdit').click();await p.locator('#search').waitFor();await p.locator('#posts .post[href="#post/paper-demo"]').click();await btn(p).waitFor();
  await choose(p);await btn(p).evaluate(b=>{b.click();b.click()});await p.locator('.note-excerpt').waitFor();
  await p.locator('#editor button[type=submit]').click();await btn(p).waitFor();
  const notes=await rows(p);assert.equal(notes.length,2);assert.equal(notes[0].body,'');assert.equal(notes[0].excerpt.text,expected);
 });
 test('reading excerpt: revisit parked extraction with font changes; earlier unrelated editor survives',async t=>{
  const {p}=await session(t,320,true,source);
  await p.locator('.actions a').click();await p.locator('#body').fill('起初在写的笔记');
  const editor=await p.evaluate(()=>navigation.currentEntry.key);
  await p.locator('[data-nav="articles"]').click();await p.locator('#posts .post[href="#post/paper-demo"]').click();await btn(p).waitFor();
  await p.locator('.reader-toggle').click();await choose(p);await p.keyboard.press('Alt+Shift+N');await p.locator('#body').fill('途中自己的想法');
  await p.goBack();await btn(p).waitFor();assert.equal(await p.locator('html[data-quiet-reader]').count(),1);
  await p.locator('.reader-type-toggle').click();await p.getByRole('combobox',{name:'字号'}).selectOption('largest');await p.keyboard.press('Escape');
  await p.locator('#articleBody strong').evaluate(e=>scrollBy(0,e.getBoundingClientRect().top-document.querySelector('.chapter-nav').offsetHeight-30));await paint(p);const old=await geom(p);
  await p.goForward();await p.locator('.note-excerpt').waitFor();assert.equal(await p.locator('#body').inputValue(),'途中自己的想法');
  await p.locator('#cancelEdit').click();await btn(p).waitFor();await paint(p);
  assert.equal(await p.locator('html[data-quiet-reader]').count(),1);assert.equal(await p.locator('.reading-sheet').getAttribute('data-read-size'),'largest');
  assert.ok(Math.abs((await geom(p))[0]-old[0])<2);await p.evaluate(key=>navigation.traverseTo(key).finished.then(()=>true),editor);
  await p.locator('#editor').waitFor();assert.equal(await p.locator('#body').inputValue(),'起初在写的笔记');assert.equal((await rows(p)).length,1);
 });
 test('reading excerpt: single-page rescue file and confirmation; canonical local backup preserves versioned field',async t=>{
  const fs=require('node:fs/promises'),{p}=await session(t,320,false,source);
  await p.evaluate(()=>Object.defineProperty(navigator,'locks',{value:undefined}));await choose(p);await p.keyboard.press('Alt+Shift+N');
  await p.locator('#body').fill('只存在私人区的想法');const file=async b=>{const d=p.waitForEvent('download');await b.click();return fs.readFile(await (await d).path(),'utf8')};
  const rescue=await file(p.locator('#keepNoteInput'));for(const text of [expected,title,'#post/paper-demo','只存在私人区的想法'])assert.ok(rescue.includes(text));
  p.once('dialog',d=>d.dismiss());await p.locator('#editor button[type=submit]').click();assert.equal((await rows(p)).length,1);
  p.once('dialog',d=>d.accept());await p.locator('#editor button[type=submit]').click();await p.locator('#checkNote:not([hidden])').waitFor();
  const exported=await file(p.locator('#export')),saved=await rows(p);assert.deepEqual(JSON.parse(exported),saved);assert.equal(saved[0].excerpt.text,expected);
  // An import is user data, not trusted link construction or raw markup.
  const extra={...saved[0],id:'local-import-r30',title:'异本',excerpt:{...saved[0].excerpt,articleId:'https://invalid.example/',title:'[外部](javascript:no)',text:'<img src=x> [test](https://invalid.example/)'}};
  p.once('dialog',d=>d.accept());await p.locator('#draftImport').setInputFiles({name:'合成.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([extra]))});
  await p.locator('#draftImportStatus').filter({hasText:'新增 1 篇'}).waitFor();await p.locator('[data-nav="notebook"]').click();
  await p.locator('#posts a.post[href="#post/local-import-r30"]').click();await p.locator('.note-excerpt').waitFor();
  assert.equal(await p.locator('.note-excerpt a,.note-excerpt img').count(),0);assert.equal(await p.locator('.note-excerpt blockquote').textContent(),extra.excerpt.text);
 });
};
