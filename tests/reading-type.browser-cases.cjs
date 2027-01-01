'use strict';
// Shared public-catalogue fixture and storage/network guards from #28. No
// author data: every long line, chapter, wallpaper and private row is synthetic.
module.exports=({test,assert,session,stores,state,paint,shot})=>{
 const repeated='逐段对照曲线形状，记录观测值与边界条件。';
 const longPara=Array.from({length:190},(_,i)=>'样本'+(100+i)+'：'+repeated).join('');
 const code='series = "'+'abcdef'.repeat(150)+'"\n';
 const math=Array.from({length:68},(_,i)=>'x_{'+i+'}').join('+');
 const chapter=(n)=>'## 观测 '+n+'\n\n'+Array.from({length:8},(_,i)=>'段 '+n+'-'+i+'：'+repeated.repeat(4)).join('\n\n');
 const source=[chapter(1),chapter(2),'## 连续记录\n\n'+longPara,chapter(4),'## 算式与代码\n\n$$\n'+math+'\n$$\n\n~~~python\n'+code+'~~~',chapter(6),chapter(7)].join('\n\n');
 const toolbar='.reading-sheet > :is(.chapter-nav,.reader-appearance)';
 // A character fixed BEFORE touching reader controls: keep that same text near
 // the reading edge, not just the same element somewhere on a 20,000px page.
 async function place(p,locator,needle){
  await locator.evaluate((e,needle)=>{
   const walker=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);
   let n,at;
   while(n=walker.nextNode()){at=n.data.indexOf(needle);if(at>=0)break;}
   if(!n)throw Error('missing synthetic character');
   const r=new Range();r.setStart(n,at);r.setEnd(n,at+1);window.testChar=r;
   const bar=document.querySelector('.reading-sheet > :is(.chapter-nav,.reader-appearance)');
   scrollBy(0,r.getBoundingClientRect().top-bar.offsetHeight-10);
  },needle);await paint(p);
 }
 const geom=p=>p.evaluate(sel=>{
  const r=testChar.getBoundingClientRect(),bar=document.querySelector(sel).getBoundingClientRect(),b=document.querySelector('#articleBody');
  return {gap:r.top-bar.bottom,y:scrollY,overflow:document.documentElement.scrollWidth-innerWidth,
   size:getComputedStyle(b).fontSize,line:getComputedStyle(b.querySelector('p')||b).lineHeight,bar:bar.height};
 },toolbar);
 function visible(g){assert.ok(g.gap>=-3 && g.gap<115,JSON.stringify(g));assert.equal(g.overflow,0);}
 // Override only storage API observers, never the real operations. Stop BEFORE
 // the independent final snapshots which intentionally read the two stores.
 async function audit(p){
  await p.evaluate(()=>{
   window.typeAccess=[];
   for(const [proto,ops] of [[Storage.prototype,['getItem','setItem','removeItem','clear']],[IDBFactory.prototype,['open','deleteDatabase','databases']],[IDBDatabase.prototype,['transaction']]]){
    for(const op of ops){const f=proto[op];proto[op]=function(...a){typeAccess.push(op);return f.apply(this,a);};}
   }
  });
 }
 for(const width of [320,1280])for(const dark of [false,true])test('reading type: character, TOC return, overflow and controls at '+width+' '+(dark?'dark':'light'),async t=>{
  const {p,journal}=await session(t,width,dark,source),bar=p.locator(toolbar),type=p.getByRole('button',{name:'排版',exact:true});
  const size=p.getByRole('combobox',{name:'字号',exact:true}),leading=p.getByRole('combobox',{name:'行距',exact:true}),reset=p.getByRole('button',{name:'恢复默认',exact:true});
  const quiet=p.locator('.reader-toggle'),summary=bar.locator('summary'),para=p.locator('#articleBody p').filter({hasText:'样本289'});
  assert.equal(await type.count(),1);assert.equal(await p.locator('#readerTypePanel').count(),1);
  const initial=await stores(p),snapshot=await state(p),n=journal.length;
  const content=()=>p.locator('#articleBody').evaluate(e=>{
   const copy=e.cloneNode(true);
   // The copy button is not article content; browser screenshot handling can
   // also leave style="" on an input. TOC focus sets tabindex on a heading.
   copy.querySelectorAll('.code-tools').forEach(x=>x.remove());
   copy.querySelectorAll(':is(h1,h2,h3,h4,h5,h6)[tabindex="-1"]').forEach(x=>x.removeAttribute('tabindex'));
   return copy.innerHTML;
  });
  const html=await content();
  await audit(p);await place(p,para,'样本196');const before=await geom(p);visible(before);
  await type.press('Enter');assert.equal(await type.getAttribute('aria-expanded'),'true');
  await p.keyboard.press('Tab');assert.ok(await size.evaluate(e=>e===document.activeElement));await p.keyboard.press('End');
  await p.keyboard.press('Tab');assert.ok(await leading.evaluate(e=>e===document.activeElement));await p.keyboard.press('End');
  await paint(p);const large=await geom(p);visible(large);assert.equal(large.size,'22px');assert.equal(large.line,'49.5px');
  await quiet.press('Enter');await paint(p);assert.deepEqual(await geom(p),large);
  const quietState=await quiet.innerText();assert.equal(quietState,'恢复外观');
  for(const [sz,line] of [['small','tight'],['large','loose'],['largest','tight'],['small','loose'],['largest','loose']]){
   await size.selectOption(sz);await leading.selectOption(line);await paint(p);visible(await geom(p));
  }
  await shot(p,'type-'+width+'-'+(dark?'dark':'light')+'-large');
  await reset.press('Space');await paint(p);const restored=await geom(p);visible(restored);
  assert.equal(restored.size,before.size);assert.equal(restored.line,before.line);assert.equal(await quiet.innerText(),quietState);
  await p.keyboard.press('Escape');assert.equal(await type.getAttribute('aria-expanded'),'false');assert.ok(await type.evaluate(e=>e===document.activeElement));
  const closed=await geom(p);assert.ok(Math.abs(closed.y-before.y)<=1,JSON.stringify({closed,before}));
  // Jump at default metrics, change metrics far below the origin, and
  // return. Reusing the saved scrollY would put us in an unrelated passage.
  await summary.press('Enter');await bar.getByRole('button',{name:/^第 5 节/}).press('Enter');
  await type.press('Enter');await size.selectOption('largest');await leading.selectOption('loose');
  const mathBlock=p.locator('.math-block'),pre=p.locator('#articleBody pre'),copy=p.getByRole('button',{name:/复制代码/});
  for(const field of [mathBlock,pre]){
   const g=await field.evaluate(e=>{e.scrollLeft=999;const b=e.getBoundingClientRect();return [e.scrollWidth,e.clientWidth,e.scrollLeft,b.left,b.right,innerWidth,document.documentElement.scrollWidth]});
   assert.ok(g[0]>g[1]&&g[2]>0&&g[3]>=0&&g[4]<=g[5]+1&&g[5]===g[6],JSON.stringify(g));
  }
  await copy.scrollIntoViewIfNeeded();await copy.press('Space');await p.getByRole('status').filter({hasText:'已复制代码'}).waitFor();
  assert.deepEqual(await p.evaluate(()=>clipWrites),[code]);
  await bar.locator('.chapter-back').press('Enter');await paint(p);
  const returned=await geom(p);visible(returned);assert.ok(Math.abs(returned.y-before.y)>1000,JSON.stringify({returned,before}));
  await reset.press('Enter');await p.keyboard.press('Escape');
  // Typographic changes and browsing never re-render or annotate the source.
  // The existing explicit copy action affects only its live, out-of-text UI.
  assert.equal(await content(),html);assert.ok(await p.evaluate(()=>testChar.startContainer.isConnected));
  assert.deepEqual(await p.evaluate(()=>typeAccess),[]);assert.deepEqual(await state(p),snapshot);assert.deepEqual(await stores(p),initial);assert.equal(journal.length,n);
  t.diagnostic(JSON.stringify({width,dark,before,large,returned,closed,requests:journal.length-n,appearanceStoreAccess:0}));
 });
 test('reading type: full-source fallback, first/last view and route isolation',async t=>{
  const text=Array.from({length:5900},(_,i)=>'记录 '+i+'：'+repeated).join('\n');
  const {p,origin}=await session(t,320,true,text);
  const type=p.getByRole('button',{name:'排版',exact:true}),size=p.getByRole('combobox',{name:'字号',exact:true}),leading=p.getByRole('combobox',{name:'行距',exact:true});
  const body=p.locator('#articleBody.source-only');assert.equal(await body.textContent(),text);
  await p.evaluate(()=>scrollTo(0,0));
  const first=()=>body.evaluate(e=>{const r=new Range();r.setStart(e.firstChild,0);r.setEnd(e.firstChild,1);return r.getBoundingClientRect().top;});
  const atStart=await first();await type.press('Enter');await size.selectOption('largest');
  if(atStart<760)assert.ok(await first()<760,'the first visible source line remains on screen');
  await place(p,body,'记录 2810：');const old=await geom(p);visible(old);
  await leading.selectOption('tight');await paint(p);visible(await geom(p));
  await place(p,body,'记录 5880：');await leading.selectOption('loose');await paint(p);visible(await geom(p));
  assert.equal(await body.textContent(),text);
  await p.goto(origin+'/#articles');await p.goto(origin+'/#post/paper-demo');await p.getByRole('button',{name:'排版',exact:true}).press('Space');
  assert.equal(await size.inputValue(),'');assert.equal(await leading.inputValue(),'');assert.equal(await body.textContent(),text);
 });
 test('reading type: first visible paragraph and sticky keyboard copy target',async t=>{
  const para='起始标记，先观察已经进入屏幕的这一段。';
  const tail=Array.from({length:65},(_,i)=>'条 '+i+'：'+repeated.repeat(5)).join('\n\n');
  const {p}=await session(t,320,false,'## 第一节\n\n'+para+'\n\n'+tail+'\n\n~~~python\nprint(1)\n~~~\n\n## 第二节\n\n'+tail);
  const copy=p.locator('.code-copy'),type=p.getByRole('button',{name:'排版',exact:true}),reset=p.getByRole('button',{name:'恢复默认'});
  const first=p.getByText(para,{exact:true}),top=()=>first.evaluate(e=>{const r=new Range();r.setStart(e.firstChild,0);r.setEnd(e.firstChild,1);return r.getBoundingClientRect().top;});
  // Establish the natural first-screen boundary without editing the article.
  // At least part of the paragraph is visible and the bar is NOT sticky.
  const y=await top();await p.setViewportSize({width:320,height:Math.ceil(y+32)});await paint(p);
  assert.ok(await p.locator(toolbar).evaluate(e=>e.getBoundingClientRect().top>1));
  const before=await top();assert.ok(before<await p.evaluate(()=>innerHeight));
  await type.press('Enter');await p.getByRole('combobox',{name:'字号'}).selectOption('largest');await p.getByRole('combobox',{name:'行距'}).selectOption('loose');await paint(p);
  const after=await top();assert.ok(after>0 && after<await p.evaluate(()=>innerHeight),JSON.stringify({before,after}));
  await reset.focus();await copy.evaluate(e=>scrollBy(0,e.getBoundingClientRect().top-20));await paint(p);
  const hit=()=>copy.evaluate(e=>{const r=e.getBoundingClientRect();return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===e;});
  assert.equal(await hit(),false,'reproduce a real control hidden behind the sticky bar before Tab');
  await p.keyboard.press('Tab');await paint(p);assert.ok(await copy.evaluate(e=>e===document.activeElement));
  assert.ok(await hit(),'focused copy control is actually exposed');await copy.press('Space');
  assert.deepEqual(await p.evaluate(()=>clipWrites),['print(1)\n']);t.diagnostic(JSON.stringify({before,after,keyboardHit:true}));
 });
};
