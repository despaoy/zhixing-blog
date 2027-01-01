const {readRaw} = require('./draft-idb-probe.cjs');
'use strict';
const artKey = 'zx-article-drafts-v1', privKey = 'zx-drafts';
const prose = ('本次仅使用合成素材，分别记录两次采样时的方向、距离和读数。'.repeat(14)+'\n\n').repeat(3);
const headings = ['总览','重复小节','关键 $x_i$ 和 run()','假设 <img src=x>','参考资料','重复小节','重复小节'];
const manuscript = [
  '# 总览',prose, '重复小节\n------',prose,'### 关键 $x_i$ 和 `run()`',prose,
  '~~~md\n# 伪标题\n## 重复小节\n~~~','    #### 缩进代码',
  '#### 假设 <img src=x>',prose,'##### [参考资料](https://example.invalid/manual)',prose,
  '###### 重复小节',prose,'## 重复小节',prose
].join('\n\n');
const historyState = p => p.evaluate(()=>[location.href,history.length,history.state]);
const stores = p=>Promise.all([readRaw(p,artKey),readRaw(p,privKey)]);
const pos = (p,proof) => p.evaluate(d=>(d?document.querySelector('#articleProof'):document.scrollingElement).scrollTop,proof);
const levels = [1,2,3,4,5,6,2];
module.exports=({test,assert,isolated,go,note,read,seed})=>{
  async function exercise(p,proof,names) {
    const host = proof?p.locator('#articleProof'):p.locator('.reading-sheet'), body=host.locator('.article-body');
    const nav=host.locator('.chapter-nav'), toggle=nav.locator('summary'), rows=nav.locator('li button'), back=nav.locator('.chapter-back');
    const hh=body.locator('h1,h2,h3,h4,h5,h6'), state=await historyState(p);
    assert.equal(await hh.count(),names.length);
    assert.equal(await rows.count(),names.length);
    assert.equal(await nav.locator('a,img,script,math,code').count(),0); // names only, no interactive clones
    const labels=await rows.evaluateAll(bs=>bs.map(b=>[b.firstChild.textContent,b.lastChild.textContent]));
    assert.deepEqual(labels,names.map((s,i)=>[(i+1)+' · H'+levels[i],s]));
    const width = await p.evaluate(()=>innerWidth);
    assert.equal(await rows.first().isVisible(),false);
    if(proof) { // initial focus comes from the actual opener, Tab reaches the summary
      assert.equal(await p.evaluate(()=>document.activeElement.id),'returnToDraft');
      await p.keyboard.press('Tab'); assert.equal(await toggle.evaluate(e=>document.activeElement===e),true);
    } else await toggle.focus();
    await p.keyboard.press('Enter'); await rows.first().waitFor();
    assert.ok(await nav.locator('.chapter-panel').evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.height<=innerHeight*.46;}));
    await p.keyboard.press('Escape');assert.equal(await rows.first().isVisible(),false);
    if(proof)assert.equal(await host.evaluate(e=>e.open),true,'Escape collapses outline before dismissing proof');
    // Start from a real in-between reading position, not the first line.
    await p.evaluate(proof=>{(proof?document.querySelector('#articleProof'):document.scrollingElement).scrollTop=660;},proof);
    const before=await pos(p,proof), outer=await p.evaluate(()=>scrollY);
    assert.ok(before>=650);
    async function jump(i) {
      await toggle.press('Enter'); await rows.first().waitFor();
      for(let n=0;n<=i;n++)await p.keyboard.press('Tab');
      assert.equal(await rows.nth(i).evaluate(e=>e===document.activeElement),true);
      await p.keyboard.press('Enter');
      assert.equal(await rows.first().isVisible(),false);
      assert.equal(await hh.nth(i).evaluate(e=>e===document.activeElement),true);
      const gap=await hh.nth(i).evaluate(h=>{
        const sheet=h.closest('.reading-sheet'),dlg=h.closest('dialog'), bar=dlg?.querySelector('.proof-toolbar')||sheet.querySelector('.chapter-nav');
        const r=h.getBoundingClientRect(),top=bar.getBoundingClientRect().bottom,probe=document.elementFromPoint(r.left+5,r.top+4);
        return {gap:r.top-top,visible:h===probe||h.contains(probe),fits:r.left>=0&&r.right<=innerWidth+1&&r.top<innerHeight};
      });
      assert.ok(gap.gap>=2&&gap.gap<20,JSON.stringify(gap));assert.equal(gap.visible,true);assert.equal(gap.fits,true);
      assert.deepEqual(await historyState(p),state);
      if(proof)assert.equal(await p.evaluate(()=>scrollY),outer);
    }
    await jump(5);const first=await pos(p,proof);assert.ok(first>before+500);
    await back.press('Enter');assert.ok(Math.abs(await pos(p,proof)-before)<=1);
    assert.equal(await toggle.evaluate(e=>e===document.activeElement),true);
    await jump(1);const second=await pos(p,proof);await jump(6);
    await back.press('Enter');assert.ok(Math.abs(await pos(p,proof)-second)<=1);
    assert.equal(await hh.nth(1).evaluate(e=>e===document.activeElement),true,'restore prior visible heading focus');
    assert.equal(await back.isVisible(),false);assert.deepEqual(await historyState(p),state);
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    return {width,before,afterLatestReturn:await pos(p,proof),firstJump:first};
  }
  for(const width of [320,1280]){
    test('reading chapters: imported unsaved proof, keyboard jumps and parked editor at '+width,async t=>{
      const {page:p,context}=await isolated(t);await p.setViewportSize({width,height:780});
      const unexpected=[],origin=new URL(p.url()).origin;
      await context.route(/^https?:/,async r=>{
        const q=r.request(),u=new URL(q.url());
        if(u.origin===origin&&q.method()==='GET'&&!u.search&&u.pathname!='/x')return r.continue();
        unexpected.push(q.method()+' '+u.pathname);return r.abort();
      });
      await go(p,'#studio');await p.locator('#mdFile').setInputFiles({name:'合成研究.md',mimeType:'text/markdown',buffer:Buffer.from(manuscript)});
      await p.locator('#mdApply').click();await p.locator('#mdOpen').click();await p.locator('#articleSource').waitFor();
      const actual=manuscript.replace('# 总览','# 尚未保存的新开头');
      await p.locator('#articleSource').fill(actual);await p.locator('#articleSummary').fill('尚未保存的摘要');
      const previous=await stores(p),route=p.url();
      await p.locator('#articlePreview').click();t.diagnostic(JSON.stringify(await exercise(p,true,['尚未保存的新开头',...headings.slice(1)])));
      await p.locator('#returnToDraft').press('Enter');
      assert.equal(await p.locator('#articleSource').inputValue(),actual);assert.equal(p.url(),route);
      assert.deepEqual(await stores(p),previous);
      await p.getByRole('link',{name:'← 返回文章草稿箱'}).click();await p.locator('#returnEdit').click();
      await p.locator('#articleSource').waitFor();assert.equal(p.url(),route);assert.equal(await p.locator('#articleSummary').inputValue(),'尚未保存的摘要');
      assert.equal(await p.locator('#articleSource').inputValue(),actual);assert.deepEqual(await stores(p),previous);
      assert.deepEqual(unexpected,[]);
    });
    test('reading chapters: reader list/back/forward and same-named target identity at '+width,async t=>{
      const {page:p}=await isolated(t);await p.setViewportSize({width,height:780});
      const raw=JSON.stringify([{...note('local-article','合成阅读稿'),body:manuscript}]);await seed(p,raw);
      await go(p,'#notebook');await p.locator('#search').fill('合成阅读稿');await p.locator('#posts .post').click();await p.locator('#articleBody').waitFor();
      const stats=await exercise(p,false,headings),route=p.url();t.diagnostic(JSON.stringify(stats));
      await p.goBack();await p.locator('#posts .post').waitFor();
      assert.equal(await p.locator('#search').inputValue(),'合成阅读稿');
      await p.goForward();await p.locator('#articleBody').waitFor();assert.equal(p.url(),route);
      assert.ok(Math.abs(await pos(p,false)-stats.afterLatestReturn)<=1);
      assert.equal(await read(p),raw);
    });
  }
  test('reading chapters: no stale outline in short, empty, and over-budget source-only proofs',async t=>{
    const {page:p}=await isolated(t);await go(p,'#compose');
    const open=async body=>{await p.locator('#articleSource').fill(body);await p.locator('#articlePreview').click();};
    const close=()=>p.locator('#returnToDraft').click();
    for(const [src,n] of [[manuscript,1],['# 一节\n正文',0],['## A\n\n### B\n\n末尾。',0],['只有正文',0],['',0],[manuscript,1],['# 一\n\n## 二\n\n'+'甲'.repeat(131073),0],[manuscript,1]]){
      await open(src);const b=p.locator('[data-proof=body]');assert.equal(await p.locator('.chapter-nav').count(),n);
      if(src.length>131072){assert.equal(await b.textContent(),src);assert.equal(await b.locator('h1,h2').count(),0);
        assert.match(await p.locator('.render-status').innerText(),/纯文本模式没有章节目录/);}
      await close();assert.equal(await p.locator('#articleSource').inputValue(),src);
    }
    assert.deepEqual(await stores(p),[null,null]);
  });
  test('reading chapters: tiny source boundaries and last heading under a wrapped toolbar',async t=>{
    const {page:p}=await isolated(t);await p.setViewportSize({width:320,height:320});await go(p,'#compose');
    await p.evaluate(()=>{document.documentElement.style.fontSize='140%';});
    const b=p.locator('[data-proof=body]'), nav=p.locator('.chapter-nav');
    for(const [n,units,expected] of [[3,240,0],[3,241,1],[4,240,1]]) {
      const heads=Array.from({length:n},(_,i)=>'# '+(i+1)).join('\n\n');
      const source=heads+'\n\n'+'字'.repeat(units-heads.length-2);
      assert.equal(source.length,units);await p.locator('#articleSource').fill(source);await p.locator('#articlePreview').click();
      assert.equal(await nav.count(),expected);
      await p.keyboard.press('Escape');assert.equal(await p.locator('#articleProof').evaluate(e=>e.open),false);
    }
    const last='完整标题'+('长'.repeat(35)),src='# 开始\n\n'+prose+'\n\n## '+last;
    await p.locator('#articleSource').fill(src);await p.locator('#articlePreview').click();await nav.locator('summary').press('Enter');
    await nav.locator('li button').last().press('Enter');
    const hit=await b.locator('h2').evaluate(h=>{
      const r=h.getBoundingClientRect(),d=h.closest('dialog'),bar=d.querySelector('.proof-toolbar').getBoundingClientRect();
      return {top:r.top,bar:bar.bottom,view:d.getBoundingClientRect().bottom,actual:document.elementFromPoint(r.left+5,r.top+4)===h,scrollWidth:d.scrollWidth,client:d.clientWidth};
    });
    assert.ok(hit.top>=hit.bar&&hit.top<hit.view&&hit.actual,JSON.stringify(hit));assert.ok(hit.scrollWidth<=hit.client+1);
    await nav.locator('summary').press('Enter');await p.keyboard.press('Escape');
    assert.equal(await nav.locator('details').evaluate(d=>d.open),false);assert.equal(await p.locator('#articleProof').evaluate(d=>d.open),true);
    await p.keyboard.press('Escape');assert.equal(await p.locator('#articleProof').evaluate(d=>d.open),false);
    assert.equal(await p.locator('#articleSource').inputValue(),src);
  });
  test('reading chapters: keyboard browsing a near-bottom index does not overwrite its opening position',async t=>{
    const {page:p}=await isolated(t);await p.setViewportSize({width:320,height:640});
    await seed(p,JSON.stringify([{...note('local-open','合成目录起点'),body:manuscript}]));
    await go(p,'#post/local-open');
    const nav=p.locator('.chapter-nav'),summary=nav.locator('summary'), rows=nav.locator('li button');
    await summary.focus();await p.evaluate(()=>{scrollTo(0,0);});
    assert.ok(await summary.evaluate(e=>{const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<innerHeight;}),'summary initially reachable without scrolling');
    const y=await pos(p,false);assert.equal(y,0);
    await p.keyboard.press('Enter');for(let i=0;i<7;i++)await p.keyboard.press('Tab');
    assert.ok(await rows.last().evaluate(e=>document.activeElement===e));
    const browsingY=await pos(p,false);
    await p.keyboard.press('Enter');assert.ok(await pos(p,false)>y+500);await nav.locator('.chapter-back').press('Enter');
    assert.equal(await pos(p,false),y);t.diagnostic(JSON.stringify({y,browsingY,returnY:await pos(p,false)}));
  });
  test('reading chapters: dense document pages bounded, search and jump to final ordinal',async t=>{
    const {page:p}=await isolated(t);await p.setViewportSize({width:320,height:700});await go(p,'#compose');
    const src=Array.from({length:213},(_,i)=>'## 章节 '+(i+1)+'\n\n'+(i===212?prose:'文字')).join('\n\n');
    await p.locator('#articleSource').fill(src);await p.locator('#articlePreview').click();
    const nav=p.locator('.chapter-nav'),rows=nav.locator('li button'),summary=nav.locator('summary'),search=nav.locator('input');
    await summary.press('Enter');assert.equal(await rows.count(),40);await nav.getByRole('button',{name:'下一组'}).press('Enter');
    assert.equal(await rows.first().evaluate(e=>e===document.activeElement),true);assert.match(await rows.first().textContent(),/41 · H2章节 41/);
    for(const i of [81,121,161,201]) {
      await nav.getByRole('button',{name:'下一组'}).press('Enter');
      assert.equal(await rows.first().isVisible(),true);
      assert.equal(await rows.first().getAttribute('aria-label'),'第 '+i+' 节，2 级标题，章节 '+i);
      assert.equal(await rows.first().evaluate(e=>e===document.activeElement),true);
    }
    assert.equal(await rows.count(),13);assert.equal(await nav.getByRole('button',{name:'下一组'}).isDisabled(),true);
    for(let i=0;i<5;i++)await nav.getByRole('button',{name:'上一组'}).press('Enter');
    assert.equal(await rows.first().isVisible(),true);assert.equal(await nav.getByRole('button',{name:'上一组'}).isDisabled(),true);
    await search.fill('无此章节');assert.match(await nav.locator('[role=status]').textContent(),/无匹配/);assert.equal(await rows.count(),0);
    await search.fill('章节 213');assert.equal(await rows.count(),1);await search.press('Tab');await p.keyboard.press('Enter');
    assert.equal(await p.evaluate(()=>document.activeElement.textContent),'章节 213');assert.equal(await rows.first().isVisible(),false);
    assert.equal(await p.locator('#articleProof[open]').count(),1);assert.deepEqual(await stores(p),[null,null]);
  });
};
