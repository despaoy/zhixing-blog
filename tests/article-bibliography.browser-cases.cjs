'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const {readRaw,writeRaw}=require('./draft-idb-probe.cjs');
const app=fs.readFileSync(path.join(__dirname,'../dist/app.js'),'utf8');
const filler=Array.from({length:15},(_,i)=>'观察 '+(i+1)+'：'+'记录每个样本的结果，保持参数与样本顺序一致。'.repeat(4)).join('\n\n');
const text=['# 研究读本','',filler,'','第一处 {{cite:Paper.38}}','',filler,'','## 复核','',
  '第二处 {{cite:Paper.38}}。缺少 {{cite:Absent}}、重复 {{cite:Twin}}。','','~~~js','"{{cite:FakeCode}}"','~~~',
  '',String.raw`$\text{{{ref:FakeTeX}}}$`,'','[1] [普通链接](https://example.invalid) '+String.raw`\{{cite:Escaped}}`,'',filler,'',
  '## 书目','','{{ref:Paper.38}} SELECTED38 · 合成科研文章。','','{{ref:Twin}} 重复甲。','','{{ref:Twin}} 重复乙。','',filler].join('\n');
const raw='\ufeff'+text.replaceAll('\n','\r\n')+'\r尾行  \n';
const draft='zx-article-drafts-v1',priv='zx-drafts';
module.exports=({test,assert,getBrowser,getOrigin,note})=>{
  const pages=[{...note('a38','同一文章名'),body:text},{...note('b38','同一文章名'),body:'{{ref:Absent}} OTHER38。 {{cite:Paper.38}}'}];
  for(const p of pages)delete p.local;
  async function setup(t,width){
    const ctx=await getBrowser().newContext({viewport:{width,height:760},acceptDownloads:true,serviceWorkers:'block'}),base=getOrigin(),req=[],errors=[];
    await ctx.route('**/*',async r=>{
      const q=r.request(),u=new URL(q.url());req.push(q.url());
      if(u.origin!==base||u.search||q.method()!=='GET'){errors.push(q.method()+' '+q.url());return r.abort();}
      if(u.pathname==='/app.js')return r.fulfill({contentType:'text/javascript; charset=utf-8',body:app.replace('const categories=',()=>'initial.unshift(...'+JSON.stringify(pages)+');\nconst categories=')});
      return r.continue();
    });
    await ctx.addInitScript(()=>{Object.defineProperty(navigator,'clipboard',{value:{writeText(_text){return Promise.resolve()}}});
      if(!localStorage.getItem('zx-wall-state'))localStorage.setItem('zx-wall-state',JSON.stringify({id:'manga',auto:false}));});
    const p=await ctx.newPage();p.setDefaultTimeout(7000);p.on('pageerror',e=>errors.push(e.message));
    t.after(async()=>{await ctx.close();assert.deepEqual(errors,[]);});
    await p.goto(base);await writeRaw(p,priv,JSON.stringify([{...note('local-38','Private38'),body:'PRIVATE38 {{ref:Absent}}'}]));
    return {p,base,req};
  }
  const nav=p=>p.evaluate(()=>[location.href,history.state,history.length]);
  const stored=p=>Promise.all([readRaw(p,draft),readRaw(p,priv),p.evaluate(()=>JSON.stringify({...localStorage}))]);
  async function jump(p,scope,i,t) {
    const cite=scope.locator('.bib-cite').nth(i),dest=scope.locator('.bib-ref[data-bib="Paper.38"]');
    await cite.evaluate(e=>{e.scrollIntoView({block:"center"});e.focus({preventScroll:true});});
    await p.evaluate(()=>new Promise(requestAnimationFrame));
    const pos=e=>({top:e.getBoundingClientRect().top,y:(e.closest('dialog')||document.scrollingElement).scrollTop,outer:scrollY});
    const start=await cite.evaluate(pos);await p.keyboard.press(i?'Space':'Enter');
    assert.equal(await dest.evaluate(e=>document.activeElement===e),true);
    assert.match(await dest.evaluate(e=>e.parentElement.textContent),/SELECTED38/);
    const land=await dest.evaluate(e=>{const d=e.closest('dialog'),bar=(d||e.closest('.reading-sheet')).querySelector(d?'.proof-toolbar':'.chapter-nav');
      const r=e.getBoundingClientRect(),top=bar.getBoundingClientRect().bottom;return {y:r.top,top,visible:document.elementFromPoint(r.left+2,r.top+2)===e,extent:document.documentElement.scrollWidth-innerWidth};});
    assert.ok(land.y>=land.top && land.visible && land.extent<=1,JSON.stringify(land));
    await p.keyboard.press('Tab');assert.equal(await scope.locator('.bib-back').evaluate(e=>e===document.activeElement),true);
    await p.keyboard.press('Enter');assert.equal(await cite.evaluate(e=>e===document.activeElement),true);
    const end=await cite.evaluate(pos);assert.ok(Math.abs(start.top-end.top)<=1,JSON.stringify({start,end}));
    assert.equal(end.outer,start.outer);assert.ok(Math.abs(end.y-start.y)<=1);
    t.diagnostic(JSON.stringify({occurrence:i+1,start,jumpTop:land.y-land.top,return:end}));
  }
  for(const width of [320,1280])test('bibliography: public article keyboard round-trip, chapter URL and reading progress '+width,async t=>{
    const {p,base,req}=await setup(t,width);await p.goto(base+'/#articles');
    await p.locator('a.post[href="#post/a38"]').click();const body=p.locator('#articleBody');
    const details=p.locator('.chapter-nav details');await details.locator('summary').press('Enter');
    await details.locator('.chapter-copy').nth(1).press('Enter');const deep=await p.locator('.chapter-share input').inputValue();
    assert.match(deep,/\/s1-[a-f0-9]{16}$/);await p.goto(deep);await p.locator('#articleBody h2:focus').waitFor();
    const state=await nav(p),record=await stored(p),n=req.length;
    assert.equal(await body.locator('.bib-cite').count(),2);assert.equal(await body.locator('.bib-unresolved').count(),4);
    await jump(p,body,1,t);await jump(p,body,0,t);assert.deepEqual(await nav(p),state);assert.deepEqual(await stored(p),record);assert.equal(req.length,n);
    const y=await p.evaluate(()=>scrollY);
    await p.goto(base+'/#post/b38');await body.getByText(/OTHER38/).waitFor();
    assert.equal(await body.locator('.bib-cite').count(),0);assert.match(await body.innerText(),/\[Paper\.38\]（缺少条目）/);
    await p.goBack();await body.locator('.bib-cite').first().waitFor();assert.equal(p.url(),deep);assert.ok(Math.abs(await p.evaluate(()=>scrollY)-y)<=1);
    await p.goto(base+'/#post/local-38');await body.getByText(/PRIVATE38/).waitFor();assert.match(await body.innerText(),/\{\{ref:Absent\}\}/);
    assert.equal(await body.locator('.bib-cite,.bib-ref,.bib-back').count(),0);
  });
  test('bibliography: pointer at sticky edge returns to the exact reading line after focus settles',async t=>{
    const {p,base}=await setup(t,320);
    for(const author of [false,true]) {
      if(author){await p.goto(base+'/#compose');await p.locator('#articleSource').fill(text);await p.locator('#articlePreview').click();}
      else await p.goto(base+'/#post/a38');
      const scope=p.locator(author?'[data-proof="body"]':'#articleBody'),cite=scope.locator('.bib-cite').nth(1);
      for(const gap of [1,-7]){
        const origin=await cite.evaluate((e,g)=>{
          const d=e.closest('dialog'),s=d||document.scrollingElement,bar=d?.querySelector('.proof-toolbar')||document.querySelector('.chapter-nav');
          e.scrollIntoView({block:'center'});s.scrollTop+=e.getBoundingClientRect().top-(bar.getBoundingClientRect().bottom+g);
          const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.bottom-2;
          return {x,y,scroll:s.scrollTop,hit:document.elementFromPoint(x,y)===e};
        },gap);
        assert.equal(origin.hit,true);await p.mouse.click(origin.x,origin.y);await scope.locator('.bib-back').waitFor();
        await p.keyboard.press('Tab');await p.keyboard.press('Enter');
        await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        assert.equal(await cite.evaluate(e=>(e.closest('dialog')||document.scrollingElement).scrollTop),origin.scroll);
        assert.ok(await cite.evaluate(e=>e===document.activeElement));
      }
    }
  });
  const paint=p=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const position=cite=>cite.evaluate(e=>({scroll:document.scrollingElement.scrollTop,focused:document.activeElement===e}));
  const placeAtEdge=(cite,gap)=>cite.evaluate((e,g)=>{
    const s=document.scrollingElement,bar=document.querySelector('.chapter-nav');
    e.scrollIntoView({block:'center'});s.scrollTop+=e.getBoundingClientRect().top-(bar.getBoundingClientRect().bottom+g);
    const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.bottom-2;
    return {x,y,scroll:s.scrollTop,hit:document.elementFromPoint(x,y)===e};
  },gap);
  async function backFromReference(p){
    assert.ok(await p.locator('#articleBody .bib-ref[data-bib="Paper.38"]').evaluate(e=>e===document.activeElement));
    await p.keyboard.press('Tab');assert.ok(await p.locator('#articleBody .bib-back').evaluate(e=>e===document.activeElement));
    await p.keyboard.press('Enter');
  }
  const holdNextFocus=cite=>cite.evaluate(e=>{
    // Hold only requests made during the next focusin on this citation.
    // Other frames, native input, time, later focus and cancellations run normally.
    const raf=window.requestAnimationFrame,caf=window.cancelAnimationFrame,held=new Map();
    let count=0,fired=false;
    e.addEventListener('focusin',()=>{
      fired=true;
      window.requestAnimationFrame=fn=>{const id=-(++count);held.set(id,fn);return id;};
      window.cancelAnimationFrame=id=>{if(!held.delete(id))caf.call(window,id);};
      document.addEventListener('focusin',()=>{window.requestAnimationFrame=raf;},{once:true});
    },{once:true});
    window.releaseInitialCiteFrames=()=>{
      window.requestAnimationFrame=raf;window.cancelAnimationFrame=caf;
      for(const fn of held.values())requestAnimationFrame(fn);
      return {fired,count,released:held.size};
    };
  });
  for(const input of ['pointer','keyboard'])test('bibliography: a delayed first '+input+' focus frame cannot move a restored occurrence',async t=>{
    const {p,base}=await setup(t,320);await p.goto(base+'/#post/a38');
    const all=p.locator('#articleBody .bib-cite'),cite=all.nth(1),checks=[];
    for(const gap of [1,-7]){
      await all.first().focus();await paint(p);
      const origin=await placeAtEdge(cite,gap);assert.equal(origin.hit,true);
      await holdNextFocus(cite);
      if(input==='pointer')await p.mouse.click(origin.x,origin.y);
      else {await p.keyboard.press('Tab');assert.deepEqual(await position(cite),{scroll:origin.scroll,focused:true});await p.keyboard.press('Enter');}
      await backFromReference(p);
      const before=await position(cite),gate=await p.evaluate(()=>window.releaseInitialCiteFrames());
      await paint(p);checks.push({gap,origin:origin.scroll,before,...gate,settled:await position(cite)});
    }
    t.diagnostic(JSON.stringify(checks));
    for(const c of checks){
      assert.ok(c.fired);const expected={scroll:c.origin,focused:true};
      assert.deepEqual(c.before,expected);
      assert.deepEqual(c.settled,expected,'stale first-focus frame moved the reading line; '+JSON.stringify(c));
    }
  });
  test('bibliography: abandoned pointer on an already-focused citation retires its frame; later Tab still reveals it',async t=>{
    const {p,base}=await setup(t,320);await p.goto(base+'/#post/a38');
    const all=p.locator('#articleBody .bib-cite'),cite=all.nth(1);
    const clearance=()=>cite.evaluate(e=>e.getBoundingClientRect().top-document.querySelector('.chapter-nav').getBoundingClientRect().bottom);
    await all.first().focus();await paint(p);
    const origin=await placeAtEdge(cite,-7);assert.equal(origin.hit,true);assert.ok(await clearance()<0);
    await holdNextFocus(cite);await p.keyboard.press('Tab');assert.deepEqual(await position(cite),{scroll:origin.scroll,focused:true});
    await p.mouse.move(origin.x,origin.y);await p.mouse.down();await p.mouse.move(2,500);await p.mouse.up();
    assert.equal(await p.locator('#articleBody .bib-back').count(),0);
    const gate=await p.evaluate(()=>window.releaseInitialCiteFrames());assert.ok(gate.fired);await paint(p);
    assert.deepEqual(await position(cite),{scroll:origin.scroll,focused:true});
    await p.keyboard.press('Shift+Tab');await paint(p);assert.ok(await all.first().evaluate(e=>document.activeElement===e));
    await placeAtEdge(cite,-7);await p.keyboard.press('Tab');await paint(p);
    const end=await position(cite);assert.equal(end.focused,true);assert.ok(end.scroll<origin.scroll);assert.ok(await clearance()>0);
    t.diagnostic(JSON.stringify({origin:origin.scroll,abandoned:origin.scroll,gate,end:end.scroll,clearance:await clearance()}));
  });
  test('bibliography: a pointer held across native frames preserves its exact press and return line',async t=>{
    const {p,base}=await setup(t,320);await p.goto(base+'/#post/a38');
    const all=p.locator('#articleBody .bib-cite'),cite=all.nth(1),checks=[];
    for(const gap of [1,-7]){
      await all.first().focus();await paint(p);
      const origin=await placeAtEdge(cite,gap);assert.equal(origin.hit,true);
      await p.mouse.move(origin.x,origin.y);await p.mouse.down();await paint(p);
      const held=await position(cite);await p.mouse.up();await backFromReference(p);await paint(p);
      checks.push({gap,origin:origin.scroll,held,settled:await position(cite)});
    }
    t.diagnostic(JSON.stringify(checks));
    for(const c of checks){const expected={scroll:c.origin,focused:true};assert.deepEqual(c.held,expected);assert.deepEqual(c.settled,expected);}
  });
  test('bibliography: unavailable extension and source-only or mark-budget fallback never claim a clean audit',async t=>{
    const {p,base}=await setup(t,320);
    await p.goto(base+'/#compose');const field=p.locator('#articleSource'),dlg=p.locator('#articleProof');
    const numerous='{{ref:X}}'+'{{cite:X}}'.repeat(1024),long='{{cite:First}}'+'x'.repeat(131072)+'{{ref:Last}}';
    for(const src of [numerous,long]){
      await field.fill(src);await p.locator('#articlePreview').click();
      assert.match(await dlg.innerText(),src===numerous?/超过 1024.*未核对/:/尚未核对/);
      const leaf=src===numerous?' > p':''; // rich fallback still has a Markdown paragraph wrapper
      assert.equal(await dlg.locator('[data-proof="body"]'+leaf).textContent(),src);
      assert.equal(await dlg.locator('.bib-cite,.bib-ref,.bib-back').count(),0);
      await p.evaluate(()=>dispatchEvent(new Event('beforeprint')));
      assert.match(await p.locator('#articlePrintSheet header').textContent(),/未核对/);
      assert.equal(await p.locator('#articlePrintSheet .print-body'+leaf).textContent(),src);
      await p.evaluate(()=>dispatchEvent(new Event('afterprint')));await p.keyboard.press('Escape');
    }
    // New tab/reload through public reader, with optional asset absent.
    await p.goto(base+'/#post/a38');await p.route('**/article-bibliography.js',r=>r.abort());await p.reload();
    await p.locator('#articleBody').waitFor();assert.match(await p.locator('.reading-sheet').innerText(),/文献核对未加载/);
    assert.match(await p.locator('#articleBody').innerText(),/\{\{cite:Paper\.38\}\}/);
    assert.equal(await p.locator('.bib-cite,.bib-report,.bib-back').count(),0);
  });
  const download=async p=>{const [d]=await Promise.all([p.waitForEvent('download'),p.locator('#articleMarkdown').click()]);return fs.readFileSync(await d.path());};
  async function md(p,b){
    await p.locator('#mdFile').setInputFiles({name:'同名稿.md',mimeType:'text/markdown',buffer:b});
    await p.locator('#mdApply').click();await p.locator('#mdOpen').click();await p.locator('#articleSource').waitFor();
  }
  for(const width of [320,1280])test('bibliography: proof checks current unsaved text, exact Markdown export/re-import '+width,async t=>{
    const {p,base,req}=await setup(t,width);await p.goto(base+'/#studio');await md(p,Buffer.from(raw));
    const first=await download(p);assert.deepEqual(first,Buffer.from(raw));
    await p.goto(base+'/#studio');await md(p,first);
    const snapshot=await stored(p),orig=JSON.parse(snapshot[0]).articles;
    assert.equal(orig.length,2);assert.notEqual(orig[0].id,orig[1].id);assert.deepEqual(orig.map(x=>x.body),[raw,raw]);
    const field=p.locator('#articleSource'),dirty=text.replace('SELECTED38','DIRTY38 SELECTED38')+'\n\n{{cite:DirtyOnly}}';
    await field.fill(dirty);await field.evaluate(e=>{e.focus();e.setSelectionRange(41,68,'backward');e.scrollTop=95;});
    const before=await nav(p),n=req.length,dlg=p.locator('#articleProof'),proof=dlg.locator('[data-proof="body"]');
    await p.locator('#articlePreview').click();await dlg.locator('.bib-report summary').press('Enter');
    const report=await dlg.locator('.bib-report').innerText();assert.match(report,/引用 5 处，条目 3 处/);
    assert.match(report,/Absent、DirtyOnly/);assert.match(report,/Twin × 2/);assert.doesNotMatch(report,/Fake|Escaped|PRIVATE38|OTHER38/);
    await jump(p,proof,1,t);await jump(p,proof,0,t);assert.deepEqual(await nav(p),before);assert.deepEqual(await stored(p),snapshot);assert.equal(req.length,n);
    await p.keyboard.press('Escape');await dlg.waitFor({state:'hidden'});assert.equal(await field.inputValue(),dirty);assert.deepEqual(await download(p),Buffer.from(dirty));
    await field.fill('旧稿 [1] [@X]');await p.locator('#articlePreview').click();
    assert.equal(await dlg.locator('.bib-report,.bib-cite,.bib-ref,.bib-back,.bib-unresolved').count(),0);
    assert.equal(await proof.innerText(),'旧稿 [1] [@X]');assert.deepEqual(await stored(p),snapshot);
  });
  test('bibliography: actual public and unsaved draft A4, same legible author keys, no UI or other articles',async t=>{
    const {p,base}=await setup(t,320);
    for(const author of [false,true]){
      if(author){await p.goto(base+'/#compose');await p.locator('#articleSource').fill(text.replace('SELECTED38','UNSAVED38'));await p.locator('#articlePreview').click();}
      else await p.goto(base+'/#post/a38');
      const scope=p.locator(author?'[data-proof="body"]':'#articleBody');await scope.locator('.bib-cite').last().click();
      const snap=await stored(p),state=await nav(p);
      await p.evaluate(()=>addEventListener('beforeprint',()=>{const s=document.querySelector('#articlePrintSheet');
        window.b38={controls:s.querySelectorAll('input,button,nav,.bib-report,.bib-back').length,text:s.textContent};},{once:true}));
      const pdf=await p.pdf({preferCSSPageSize:true,displayHeaderFooter:false}),paper=pdf.toString('latin1'),pages=(paper.match(/\/Type\s*\/Page\b/g)||[]).length;
      assert.match(paper,/^%PDF-/);assert.ok(pages>=2);const box=/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)/.exec(paper);
      assert.ok(Math.abs(+box[1]-595)<2&&Math.abs(+box[2]-842)<2);
      const s=await p.evaluate(()=>b38);assert.equal(s.controls,0);const eligible=author?'UNSAVED38':'SELECTED38';
      const check=(v)=>{assert.equal(v.split('[Paper.38]').length-1,3);assert.ok(v.includes(eligible));assert.ok(v.includes('[Absent]（缺少条目）'));assert.equal(v.split('[Twin]（条目重复）').length-1,3);
        for(const no of ['返回刚才的引用','PRIVATE38','OTHER38','本稿文献核对',author?'SELECTED38':'UNSAVED38'])assert.ok(!v.includes(no),no);};
      check(s.text);const out=cp.spawnSync('pdftotext',['-layout','-','-'],{input:pdf});
      if(!out.error){assert.equal(out.status,0);check(out.stdout.toString('utf8').replace(/\s/g,''));}else assert.equal(out.error.code,'ENOENT');
      if(process.env.BIBLIOGRAPHY_EVIDENCE)fs.writeFileSync(path.join(process.env.BIBLIOGRAPHY_EVIDENCE,author?'draft38-a4.pdf':'public38-a4.pdf'),pdf);
      assert.equal(await scope.locator('.bib-back').count(),1);assert.deepEqual(await stored(p),snap);assert.deepEqual(await nav(p),state);
      t.diagnostic(JSON.stringify({author,pages,pdfBytes:pdf.length}));
    }
  });
};
