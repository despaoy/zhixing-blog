'use strict';
// Shared public-catalogue fixture and storage/network guards from #28. No
// author data: every long line, chapter, wallpaper and private row is synthetic.
module.exports=({test,assert,session,stores,state,paint,shot})=>{
 const {quiet:assertQuiet}=require('./static-traffic.cjs');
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
  const {p,journal,start,trace}=await session(t,width,dark,source,{traceRequests:true,finalQuiet:true}),bar=p.locator(toolbar),type=p.getByRole('button',{name:'排版',exact:true});
  const size=p.getByRole('combobox',{name:'字号',exact:true}),leading=p.getByRole('combobox',{name:'行距',exact:true}),reset=p.getByRole('button',{name:'恢复默认',exact:true});
  const quiet=p.locator('.reader-toggle'),summary=bar.locator('summary'),para=p.locator('#articleBody p').filter({hasText:'样本289'});
  assert.equal(await type.count(),1);assert.equal(await p.locator('#readerTypePanel').count(),1);
  // Use the single cursor returned at verified startup, BEFORE taking any
  // snapshots. Diagnosis can never reset the baseline or accept an extra GET.
  trace.mark('initial snapshots');const initial=await stores(p),snapshot=await state(p);
  const content=()=>p.locator('#articleBody').evaluate(e=>{
   const copy=e.cloneNode(true);
   // The copy button is not article content; browser screenshot handling can
   // also leave style="" on an input. TOC focus sets tabindex on a heading.
   copy.querySelectorAll('.code-tools').forEach(x=>x.remove());
   copy.querySelectorAll(':is(h1,h2,h3,h4,h5,h6)[tabindex="-1"]').forEach(x=>x.removeAttribute('tabindex'));
   return copy.innerHTML;
  });
  const html=await content();
  trace.mark('first paragraph scroll');
  await audit(p);await place(p,para,'样本196');const before=await geom(p);visible(before);
  trace.mark('open typography');
  await type.press('Enter');assert.equal(await type.getAttribute('aria-expanded'),'true');
  trace.mark('change font size');
  await p.keyboard.press('Tab');assert.ok(await size.evaluate(e=>e===document.activeElement));await p.keyboard.press('End');
  trace.mark('change leading');
  await p.keyboard.press('Tab');assert.ok(await leading.evaluate(e=>e===document.activeElement));await p.keyboard.press('End');
  await paint(p);const large=await geom(p);visible(large);assert.equal(large.size,'22px');assert.equal(large.line,'49.5px');
  trace.mark('enter quiet appearance');
  await quiet.press('Enter');await paint(p);assert.deepEqual(await geom(p),large);
  const quietState=await quiet.innerText();assert.equal(quietState,'恢复外观');
  trace.mark('quiet font/leading changes');
  for(const [sz,line] of [['small','tight'],['large','loose'],['largest','tight'],['small','loose'],['largest','loose']]){
   await size.selectOption(sz);await leading.selectOption(line);await paint(p);visible(await geom(p));
  }
  trace.mark('optional screenshot');
  await shot(p,'type-'+width+'-'+(dark?'dark':'light')+'-large');
  trace.mark('reset typography');
  await reset.press('Space');await paint(p);const restored=await geom(p);visible(restored);
  assert.equal(restored.size,before.size);assert.equal(restored.line,before.line);assert.equal(await quiet.innerText(),quietState);
  await p.keyboard.press('Escape');assert.equal(await type.getAttribute('aria-expanded'),'false');assert.ok(await type.evaluate(e=>e===document.activeElement));
  const closed=await geom(p);assert.ok(Math.abs(closed.y-before.y)<=1,JSON.stringify({closed,before}));
  // Jump at default metrics, change metrics far below the origin, and
  // return. Reusing the saved scrollY would put us in an unrelated passage.
  trace.mark('TOC jump');
  await summary.press('Enter');await bar.getByRole('button',{name:/^第 5 节/}).press('Enter');
  trace.mark('post-jump typography');
  await type.press('Enter');await size.selectOption('largest');await leading.selectOption('loose');
  const mathBlock=p.locator('.math-block'),pre=p.locator('#articleBody pre'),copy=p.getByRole('button',{name:/复制代码/});
  for(const field of [mathBlock,pre]){
   const g=await field.evaluate(e=>{e.scrollLeft=999;const b=e.getBoundingClientRect();return [e.scrollWidth,e.clientWidth,e.scrollLeft,b.left,b.right,innerWidth,document.documentElement.scrollWidth]});
   assert.ok(g[0]>g[1]&&g[2]>0&&g[3]>=0&&g[4]<=g[5]+1&&g[5]===g[6],JSON.stringify(g));
  }
  trace.mark('clipboard');
  await copy.scrollIntoViewIfNeeded();await copy.press('Space');await p.getByRole('status').filter({hasText:'已复制代码'}).waitFor();
  assert.deepEqual(await p.evaluate(()=>clipWrites),[code]);
  trace.mark('TOC return');
  await bar.locator('.chapter-back').press('Enter');await paint(p);
  const returned=await geom(p);visible(returned);assert.ok(Math.abs(returned.y-before.y)>1000,JSON.stringify({returned,before}));
  trace.mark('final typography reset');
  await reset.press('Enter');await p.keyboard.press('Escape');
  // Typographic changes and browsing never re-render or annotate the source.
  // The existing explicit copy action affects only its live, out-of-text UI.
  assert.equal(await content(),html);assert.ok(await p.evaluate(()=>testChar.startContainer.isConnected));
  trace.mark('final snapshots');
  assert.deepEqual(await p.evaluate(()=>typeAccess),[]);assert.deepEqual(await state(p),snapshot);assert.deepEqual(await stores(p),initial);
  if(process.env.READING_TYPE_TRACE || journal.length!==start)t.diagnostic('request trace '+JSON.stringify(await trace.report(start)));
  assertQuiet(journal,start,trace.pathOnly);
  t.diagnostic(JSON.stringify({width,dark,before,large,returned,closed,requests:journal.length-start,appearanceStoreAccess:0}));
 });
 // Same light, 320px reader. Hold the real restore script, then cause one
 // explicit control-side GET to that same static URL after startup. The trace
 // separates the two; only the latter is post-cursor and it MUST fail quiet().
 test('reading type: trace delayed sakura and reject an extra request from a leading change',async t=>{
  const gate=Promise.withResolvers();let trace,start=null;
  try{
   const {p,wallURL,journal,ready,acceptInjectedControl}=await session(t,320,false,source,{deferReady:true,traceRequests:true,finalQuiet:true,splitPhase:'script-held',onTrace:x=>{trace=x},
    beforeNavigation:async(ctx,origin)=>{
     // Separate the native detached decode (CORS) and stylesheet fetch
     // (no-CORS), so both consumers have observable starts in this control.
     await require('./reader-split.cjs').installSplit(ctx,'sakura');
     await ctx.route(origin+'/wall.js',async route=>{await gate.promise;await route.fallback()});
    }});
   assert.equal(journal.some(r=>r.url()===wallURL),false);
   trace.mark('release saved-wall restore before controls');gate.resolve();
   start=await ready();
   trace.mark('unmodified typography and quiet controls');
   await p.getByRole('button',{name:'排版',exact:true}).press('Enter');
   const leading=p.getByRole('combobox',{name:'行距',exact:true});
   await leading.selectOption('loose');await p.locator('.reader-toggle').press('Enter');await paint(p);assertQuiet(journal,start,trace.pathOnly);
   await leading.evaluate((el,url)=>el.addEventListener('change',()=>void fetch(url,{cache:'no-store'}),{once:true}),wallURL);
   trace.mark('injected leading change');
   const [extra]=await Promise.all([p.waitForRequest(r=>r.url()===wallURL&&r.resourceType()==='fetch'),leading.selectOption('tight')]);
   acceptInjectedControl(extra);assert.equal(await (await extra.response()).finished(),null);
   // Resource Timing is published when the response has finished in the
   // renderer; it is evidence, never a replacement for the request guard.
   await p.waitForFunction(url=>performance.getEntriesByName(url,'resource').some(e=>e.initiatorType==='fetch'),wallURL);
   const result=await trace.report(start),url='/wallpapers/sakura.webp';
   assert.deepEqual(result.extra,[{method:'GET',type:'fetch',path:url,observed:'injected leading change',owner:'reader page'}]);
   assert.ok(result.resources.some(r=>r.url===url && r.initiatorType==='img' && r.phase==='release saved-wall restore before controls'));
   assert.ok(result.resources.some(r=>r.url===url && r.initiatorType==='css' && r.phase==='release saved-wall restore before controls'));
   assert.ok(result.resources.some(r=>r.url===url && r.initiatorType==='fetch' && r.phase==='injected leading change'));
   assert.throws(()=>assertQuiet(journal,start,trace.pathOnly),e=>{assert.deepEqual(e.actual,[['GET','fetch',url]]);return true});
   t.diagnostic('control request trace '+JSON.stringify(result));
  }catch(e){
   if(trace){
    t.diagnostic('delayed sakura failure request trace '+JSON.stringify(await trace.report(start)));
    try{t.diagnostic('delayed sakura completed source evidence '+JSON.stringify(await trace.splitImages()))}catch{}
   }
   throw e;
  }finally{gate.resolve()}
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
