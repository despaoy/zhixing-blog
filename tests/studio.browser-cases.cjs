const {readRaw,writeRaw} = require('./draft-idb-probe.cjs');
// Issue #5: exercise the local author workflow in the same real-browser
// harness as the existing private-note/public-reading regression suite.
module.exports = ({ test, assert, isolated, go, note, read, seed }) => {
  const key = 'zx-article-drafts-v1';
  const raw = page => readRaw(page,key);
  const articles = async page => JSON.parse(await raw(page)).articles;
  const unique = '隐藏笔记边界样本Zx5';
  const privateFixture = () => ({...note('local-private-5',unique),body:'仅供本人阅读的合成私密正文Zx5'});
  const fixture = async page => {
    const original = JSON.stringify([privateFixture()]);
    await seed(page,original);
    return original;
  };
  const edit = async (page,title,body='文章草稿合成正文') => {
    await page.locator('#articleTitle').fill(title);
    await page.locator('#articleSource').fill(body);
    await page.locator('#articleSummary').fill('合成摘要');
  };
  const save = async page => {
    await page.locator('#articleSave').click();
    await page.waitForURL(/#compose\/pub-/);
    await page.locator('#articleTitle').waitFor();
    await page.locator('#articleSave:not([disabled])').waitFor();
  };
  const openNew = async page => {await go(page,'#studio');await page.locator('a[href="#compose"]').first().click();await page.locator('#articleTitle').waitFor();};
  const alert = page => page.locator('[role="alert"]').filter({hasText:/草稿|保存|本地存储|本机/}).first().waitFor();
  const publicClean = async (page, forbidden) => {
    for(const hash of ['#home','#articles','#archive']){
      await go(page,hash);
      const content=page.locator('#content');
      await content.locator('.post').first().waitFor();
      const text=await content.innerText();
      for(const token of forbidden) assert.ok(!text.includes(token),hash+' leaked '+token);
      assert.equal(await content.locator('a[href*="local-private-5"],a[href*="pub-"]').count(),0);
      if(hash !== '#archive'){
        const search=page.locator('#search');
        for(const token of forbidden){
          await search.fill(token);
          assert.equal(await page.locator('#posts .post').count(),0,hash+' search leaked '+token);
        }
        await search.fill('');
      }
    }
  };

  test('studio boundaries: only private notebook contains private notes; article draft is local, persisted, and absent from public lists', async t=>{
    const {page}=await isolated(t);
    const original=await fixture(page);
    await publicClean(page,[unique,privateFixture().body]);
    await go(page,'#notebook');
    await page.locator('#content').getByText(unique,{exact:true}).first().waitFor();
    await go(page,'#studio');
    assert.ok(!(await page.locator('#content').innerText()).includes(unique));
    assert.equal(await raw(page),null);
    await openNew(page);
    assert.equal(await page.locator('#articleTitle').inputValue(),'');
    assert.equal(await page.locator('#articleSource').inputValue(),'');
    await edit(page,'本地候选文章Zx5','待发布的合成正文Zx5');
    await page.locator('#articlePreview').click();
    const proof=page.locator('#articleProof');
    await proof.waitFor();
    assert.equal(await proof.locator('.article-title').textContent(),'本地候选文章Zx5');
    const proofText=await proof.innerText();
    assert.ok(!proofText.includes(unique));
    assert.ok(!proofText.includes(privateFixture().body));
    assert.equal(await raw(page),null,'preview before save must not implicitly create a saved draft');
    assert.equal(await read(page),original);
    await page.keyboard.press('Escape');
    await proof.waitFor({state:'hidden'});
    await save(page);
    const id=decodeURIComponent(new URL(page.url()).hash.slice('#compose/'.length));
    const saved=await articles(page);
    assert.equal(saved.length,1);
    assert.equal(saved[0].id,id);
    assert.equal(saved[0].title,'本地候选文章Zx5');
    assert.equal(saved[0].body,'待发布的合成正文Zx5');
    assert.equal(await read(page),original);
    await page.reload();
    assert.equal(await page.locator('#articleTitle').inputValue(),saved[0].title);
    assert.equal(await page.locator('#articleSource').inputValue(),saved[0].body);
    await go(page,'#studio');
    await page.locator('#content a[href="#compose/'+encodeURIComponent(id)+'"]').first().waitFor();
    const studio=await page.locator('#content').innerText();
    assert.ok(!studio.includes(unique));
    await publicClean(page,[unique,privateFixture().body,saved[0].title,saved[0].body]);
    await go(page,'#post/'+encodeURIComponent(id));
    assert.ok(!(await page.locator('#content').innerText()).includes(saved[0].title),'reader route cannot address an unpublished draft');
    const fresh=await isolated(t); // independent viewer profile, not another same-storage tab
    await publicClean(fresh.page,[unique,saved[0].title,saved[0].body]);
    await go(fresh.page,'#compose/'+encodeURIComponent(id));
    assert.ok(!(await fresh.page.locator('#content').innerText()).includes(saved[0].title));
    assert.equal(await raw(fresh.page),null);
    assert.equal(await read(fresh.page),null);
  });

  test('studio preview is read-only and keyboard return preserves unsaved Markdown, LaTeX and code at 320px',async t=>{
    const {page,context}=await isolated(t);
    const original=await fixture(page);
    await page.setViewportSize({width:320,height:700});
    const origin=new URL(page.url()).origin, external=[];
    await context.route('**/*',route=>{
      if(new URL(route.request().url()).origin===origin) return route.continue();
      external.push(route.request().url());return route.abort();
    });
    await openNew(page);
    const body=['# 合成结构','', '- 行内 $\\frac{1}{n}$','- 字面 `$raw$`','', '$$',
      Array.from({length:64},(_,i)=>'x_{'+i+'}').join('+'),'$$','', '```python',
      'print("'+ 'a'.repeat(260) +'")','```','',
      '<script>void 0</script> <button onclick="void 0">文字</button>', '',
      '![禁止加载](https://invalid.example.invalid/a.png) [危险](javascript:void(0))','',
      '[正常链接](https://docs.example.invalid/paper)'].join('\n');
    await edit(page,'窄屏合成文章Zx5',body);
    const opener=page.locator('#articlePreview');
    await opener.focus();await page.keyboard.press('Enter');
    const proof=page.locator('#articleProof');
    await proof.waitFor();
    assert.equal(await proof.locator('.article-title').textContent(),'窄屏合成文章Zx5');
    const rendered=proof.locator('.article-body');
    await rendered.locator('math').first().waitFor();
    assert.equal(await rendered.locator('h1').textContent(),'合成结构');
    assert.equal(await rendered.locator('.math-block math').count(),1);
    assert.equal(await rendered.locator('math').count(),2);
    assert.equal(await rendered.locator('li code').textContent(),'$raw$');
    assert.equal(await rendered.locator('pre code .token.keyword').first().textContent(),'print');
    assert.equal(await rendered.locator('script,[onclick],img,iframe,button').count(),0);
    assert.deepEqual(await rendered.locator('a').evaluateAll(links=>links.map(a=>a.href)),['https://docs.example.invalid/paper']);
    for(const selector of ['.math-block','pre']){
      const result=await rendered.locator(selector).evaluate(el=>{el.scrollLeft=el.scrollWidth;return [el.clientWidth,el.scrollWidth,el.scrollLeft,getComputedStyle(el).overflowX];});
      assert.ok(result[0]>0 && result[1]>result[0] && result[2]>0 && result[3]==='auto',selector+': '+result);
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.ok(await proof.evaluate(el=>el.getBoundingClientRect().left>=0&&el.getBoundingClientRect().right<=innerWidth));
    assert.equal(await raw(page),null);
    await proof.locator('#returnToDraft').focus();await page.keyboard.press('Enter');
    await proof.waitFor({state:'hidden'});
    assert.ok(await opener.evaluate(el=>document.activeElement===el),'keyboard return restores preview opener focus');
    assert.equal(await page.locator('#articleSource').inputValue(),body);
    assert.equal(await raw(page),null);
    await opener.press('Enter');await proof.waitFor();await page.keyboard.press('Escape');await proof.waitFor({state:'hidden'});
    assert.ok(await opener.evaluate(el=>document.activeElement===el),'Escape restores preview opener focus');
    await save(page);
    assert.equal((await articles(page))[0].body,body);
    assert.equal(await read(page),original);
    assert.deepEqual(external,[]);
  });

  test('studio explicit cancel discards unsaved new/existing draft edits without changing either saved dataset',async t=>{
    const {page}=await isolated(t);
    const original=await fixture(page);
    await openNew(page);await edit(page,'不会保存的草稿Zx5');
    await page.locator('#articleCancel').click();await page.waitForURL(/#studio$/);
    assert.equal(await raw(page),null);assert.equal(await read(page),original);
    await openNew(page);await edit(page,'保留版本Zx5');await save(page);
    const persisted=await raw(page), route=new URL(page.url()).hash;
    await edit(page,'应当丢弃Zx5');await page.locator('#articleCancel').click();await page.waitForURL(/#studio$/);
    assert.equal(await raw(page),persisted);assert.equal(await read(page),original);
    await page.locator('#content a[href="'+route+'"]').first().click();
    assert.equal(await page.locator('#articleTitle').inputValue(),'保留版本Zx5');
  });

  test('studio blocked article writes and corrupt data preserve private notes and original article bytes',async t=>{
    const {page}=await isolated(t);
    const original=await fixture(page);
    await openNew(page);await edit(page,'写入失败时的输入Zx5');
    await page.evaluate(k=>{
      const original=IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put=function(...args){if(this.transaction.db.name===k+'-tx-v1')throw new DOMException('synthetic quota','QuotaExceededError');return original.apply(this,args);};
    },key);
    await page.locator('#articleSave').click();
    await alert(page);
    assert.equal(await page.locator('#articleTitle').inputValue(),'写入失败时的输入Zx5');
    assert.equal(await raw(page),null);assert.equal(await read(page),original);
    await page.reload();
    // Malformed JSON, unsupported version, and legacy notebook-shaped content
    // must not be interpreted as interchangeable article records.
    for(const malformed of ['{broken-versioned-article-data','{"version":2,"articles":[]}',JSON.stringify([privateFixture()]),JSON.stringify({version:1,articles:[privateFixture()]})]){
      await page.evaluate(([k,v])=>localStorage.setItem(k,v),[key,malformed]);
      await go(page,'#studio');
      await alert(page);
      await go(page,'#compose');
      // Refusal may occur at entry (read-only recovery) or on attempted save.
      if(await page.locator('#articleTitle').count()){
        await edit(page,'不得覆盖损坏字节Zx5');
        if(await page.locator('#articleSave').isEnabled()) await page.locator('#articleSave').click();
        await page.locator('#articleSave:not([disabled])').waitFor();
        await alert(page);
      }
      assert.equal(await raw(page),malformed);assert.equal(await read(page),original);
    }
    await publicClean(page,[unique,privateFixture().body]);
  });

  test('studio concurrent new drafts stay distinct; stale same-draft edits are refused without overwriting either dataset',async t=>{
    const {page:a,context}=await isolated(t);
    const original=await fixture(a), b=await context.newPage();
    await Promise.all([go(a,'#compose'),go(b,'#compose')]);
    await Promise.all([edit(a,'版本A Zx5'),edit(b,'版本B Zx5')]);
    assert.equal(await a.evaluate(()=>Boolean(navigator.locks?.request)),true);
    await Promise.all([save(a),save(b)]);
    const combined=await articles(a);
    assert.deepEqual(combined.map(x=>x.title).sort(),['版本A Zx5','版本B Zx5']);
    const target=combined.find(x=>x.title==='版本A Zx5');
    const route='#compose/'+encodeURIComponent(target.id);
    await Promise.all([go(a,route),go(b,route)]);
    await Promise.all([edit(a,'胜出版本 Zx5'),edit(b,'陈旧版本 Zx5')]);
    await a.locator('#articleSave').click();
    await a.locator('#studioStatus').filter({hasText:'已保存到当前入口'}).waitFor();
    assert.equal((await articles(a)).find(x=>x.id===target.id).title,'胜出版本 Zx5');
    const committed=await raw(a);
    // An implementation may disable stale save immediately; either way the
    // conflict diagnosis must be visible and the stale form must remain.
    if(await b.locator('#articleSave').isEnabled()) await b.locator('#articleSave').click();
    await alert(b);
    assert.equal(await b.locator('#articleTitle').inputValue(),'陈旧版本 Zx5');
    assert.equal(await raw(b),committed);assert.equal(await read(a),original);
    const latest=await articles(a);
    assert.equal(latest.find(x=>x.id===target.id).title,'胜出版本 Zx5');
    assert.notEqual(latest.find(x=>x.id===target.id).revision,target.revision);
    assert.equal(latest.find(x=>x.id!==target.id).title,'版本B Zx5');
  });

  test('studio cancel while another tab holds the write lock cannot later create the abandoned draft',async t=>{
    const {page,context}=await isolated(t);
    const original=await fixture(page), holder=await context.newPage();
    await go(holder,'#studio');
    await holder.evaluate(k=>new Promise(ready=>{
      navigator.locks.request(k,()=>new Promise(release=>{window.releaseDraftTestLock=release;ready();}));
    }),key);
    await openNew(page);await edit(page,'锁队列中已撤销Zx5');
    await page.locator('#articleSave').click();
    await page.locator('#articleSave[disabled]').waitFor();
    await page.locator('#articleCancel').click();await page.waitForURL(/#studio$/);
    await holder.evaluate(()=>window.releaseDraftTestLock());
    // A subsequent lock request is a barrier behind the cancelled writer.
    await holder.evaluate(k=>navigator.locks.request(k,()=>{}),key);
    assert.equal(await raw(page),null);assert.equal(await read(page),original);
    await openNew(page);
    assert.equal(await page.locator('#articleTitle').inputValue(),'');
  });

  test('studio metadata-only save retains original CRLF and same-editor A to B to A saves retain the final selected source',async t=>{
    const {page}=await isolated(t);
    const original=await fixture(page);
    await openNew(page);await edit(page,'保留原始换行Zx5','A\n第二行');await save(page);
    const [created]=await articles(page);
    const initialBody='A\r\n第二行';
    // Seed a legitimate existing draft with Windows line endings; a textarea
    // presents LF, and a metadata-only save must not rewrite its raw bytes.
    await writeRaw(page,key,JSON.stringify({version:1,articles:[{...created,body:initialBody}]}));
    await page.reload();
    const body = page.locator('#articleSource');
    assert.equal(await body.inputValue(),'A\n第二行');
    const checkpoint=await body.evaluate(el=>{window.__draftBodyForTest=el;return el.value;});
    assert.equal(checkpoint,'A\n第二行');
    const submitCurrent = async expectedRevision => {
      await page.locator('#articleSave').click();
      await page.locator('#studioStatus').filter({hasText:'已保存到当前入口'}).waitFor();
      assert.equal((await articles(page))[0].revision,expectedRevision);
      await page.locator('#articleSave:not([disabled])').waitFor();
      assert.ok(await body.evaluate(el=>window.__draftBodyForTest===el),'same editor DOM remains mounted');
      return (await articles(page))[0];
    };
    await page.locator('#articleSummary').fill('只修改摘要');
    assert.equal((await submitCurrent(created.revision+1)).body,initialBody);
    await body.fill('B\n另一行');
    assert.equal((await submitCurrent(created.revision+2)).body,'B\n另一行');
    await body.fill('A\n第二行');
    await page.locator('#articlePreview').click();
    const proof=page.locator('#articleProof');await proof.waitFor();
    assert.match(await proof.locator('.article-body').innerText(),/A\s+第二行/);
    assert.ok(!(await proof.locator('.article-body').innerText()).includes('另一行'));
    await page.keyboard.press('Escape');await proof.waitFor({state:'hidden'});
    assert.equal((await submitCurrent(created.revision+3)).body,'A\n第二行');
    await page.reload();assert.equal(await body.inputValue(),'A\n第二行');
    assert.equal(await read(page),original);
  });

  test('studio rapid explicit cancel and immediate history back cannot resurrect unsaved new or existing article content',async t=>{
    const {page}=await isolated(t);
    const original=await fixture(page);
    await openNew(page);await edit(page,'已取消新稿Zx5');
    await page.evaluate(()=>{document.getElementById('articleCancel').click();history.back();});
    await page.waitForURL(/#compose$/);
    await page.waitForFunction(()=>document.querySelector('#articleTitle')?.value==='');
    assert.equal(await raw(page),null);
    await edit(page,'旧稿Zx5');await save(page);
    const persisted=await raw(page);
    await edit(page,'已取消旧稿编辑Zx5');
    await page.evaluate(()=>{document.getElementById('articleCancel').click();history.back();});
    await page.waitForURL(/#compose\/pub-/);
    await page.waitForFunction(()=>document.querySelector('#articleTitle')?.value==='旧稿Zx5');
    assert.equal(await raw(page),persisted);
    assert.equal(await read(page),original);
  });
};
