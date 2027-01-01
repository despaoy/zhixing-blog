'use strict';
const {readRaw,writeRaw}=require('./draft-idb-probe.cjs'), fs=require('node:fs');
const key='zx-article-drafts-v1',privateKey='zx-drafts';
const head=Array.from({length:120},(_,i)=>'科研记录 '+i+'：物体表面采样与特征表达。').join('\n')+'\n';
const old=head+['删去的段落','相邻锚点','重复段','重复段','',String.raw`$\alpha^2$`,'    code = 1','保留锚点','结尾'].join('\n');
const edit=head+['相邻锚点','重复段','重复段','',String.raw`$\alpha^3$`,'\tcode = 2','保留锚点','<img src="/never-load">','','结尾'].join('\n');
const row={id:'pub-diff',title:'同名稿',category:'科研',summary:'摘要',body:old,revision:3,updated:'2026-12-12',extra:'原始扩展'};
const other={...row,id:'pub-twin',body:'同名不同 ID，不参与比较'};
const raw=JSON.stringify({version:1,articles:[other,row]});
module.exports=({test,assert,getBrowser,getOrigin})=>{
  async function setup(t,{width=320,legacy=false,route='#compose/pub-diff',seed=raw}={}){
    const ctx=await getBrowser().newContext({viewport:{width,height:810},serviceWorkers:'block'}),p=await ctx.newPage();
    const errors=[],requests=[];p.on('pageerror',err=>errors.push(err.message));
    await ctx.route('**/*',q=>{
      const u=new URL(q.request().url());requests.push(u.pathname);
      return u.origin===getOrigin()&&!u.search?q.continue():q.abort();
    });
    t.after(async()=>{await ctx.close();assert.deepEqual(errors,[]);});
    await p.goto(getOrigin());await p.evaluate(k=>localStorage.setItem(k,'[]'),privateKey);
    if(seed!==null){if(legacy)await p.evaluate(([k,s])=>localStorage.setItem(k,s),[key,seed]);else await writeRaw(p,key,seed);}
    await p.goto(getOrigin()+'/'+route);await p.locator('#articleSource').waitFor();
    await p.evaluate(()=>{
      window.diffEffects=[];
      for(const [o,keys] of [[Storage.prototype,['setItem','removeItem','clear']],[IDBObjectStore.prototype,['put','add','delete','clear']],
        [IDBDatabase.prototype,['transaction','createObjectStore','deleteObjectStore']],[Clipboard.prototype,['write','writeText']],[BroadcastChannel.prototype,['postMessage']]]){
        for(const key of keys){const orig=o[key];o[key]=function(...args){
          if(key!=='transaction'||(args[1]&&args[1]!=='readonly'))window.diffEffects.push(key);
          return orig.apply(this,args);
        };}
      }
    });
    return {p,ctx,requests};
  }
  const open=async p=>{await p.locator('#articleCompare').click();await p.locator('#articleDiffStatus').filter({hasText:/无差异|元数据变化|无法完整对照|本次对照未完成/}).waitFor();};
  const close=p=>p.locator('#articleDiffClose').click();
  const state=p=>p.locator('#articleSource').evaluate(e=>[e.selectionStart,e.selectionEnd,e.selectionDirection,e.scrollTop,e.scrollLeft,e.value]);
  const download=async(p,id)=>{const [f]=await Promise.all([p.waitForEvent('download'),p.locator(id).click()]);return fs.readFileSync(await f.path(),'utf8');};
  for(const width of [320,1280])test('article compare: Chinese manuscript, repeated paragraphs, code/formula, caret and private read-only path '+width,async t=>{
    const {p,requests}=await setup(t,{width,legacy:width===320});const start=requests.length;
    const body=p.locator('#articleSource');
    await p.locator('#articleTitle').fill(' 同名稿 '); // explicit save leaves title unchanged
    await p.locator('#articleCategory').fill('');await p.locator('#articleSummary').fill('说明');
    await body.fill(edit);await body.evaluate(e=>{e.focus();e.setSelectionRange(600,632,'backward');e.scrollTop=120;});
    const before=await state(p);assert.ok(before[3]>0);await open(p);
    const report=p.locator('#articleDiffRows'),rows=report.locator('li');
    assert.match(await p.locator('#articleDiffStatus').innerText(),/元数据变化 2 项；正文新增 2 行，删除 1 行，修改 2 行/);
    assert.doesNotMatch(await report.innerText(),/同名不同 ID|重复段/);
    assert.deepEqual(await rows.locator('strong').allTextContents(),['分类 · 删除','摘要 · 修改','正文 · 删除','正文 · 修改','正文 · 修改','正文 · 新增','正文 · 新增']);
    const values=await rows.locator('pre').allTextContents();assert.ok(values.includes('    code = 1'));assert.ok(values.includes('\tcode = 2'));
    assert.ok(values.includes('<img src="/never-load">'));assert.ok(values.includes(''));assert.ok(values.includes(String.raw`$\alpha^3$`));
    assert.equal(await report.locator('img,a,script,iframe,math').count(),0);
    assert.ok(await p.locator('#articleDiffDialog').evaluate(e=>e.scrollWidth<=e.clientWidth && document.documentElement.scrollWidth<=innerWidth));
    assert.equal(await p.locator('#articleDiffClose').evaluate(e=>e===document.activeElement),true);
    if(width===320)await p.keyboard.press('Escape');else await close(p);
    assert.deepEqual(await state(p),before);assert.equal(await body.evaluate(e=>e===document.activeElement),true);
    assert.deepEqual(requests.slice(start),[]);assert.deepEqual(await p.evaluate(()=>diffEffects),[]);
    assert.equal(await readRaw(p,key),raw);assert.equal(await readRaw(p,privateKey),'[]');
    if(width===320)assert.equal(await p.evaluate(async k=>(await indexedDB.databases()).some(d=>d.name===k+'-tx-v1'),key),false);
    assert.equal(await download(p,'#articleMarkdown'),edit);
    await p.locator('#articleExport').click();await p.locator('#articleBackupError').filter({hasText:'未保存'}).waitFor();
    await p.locator('#articleSave').click();await p.locator('#studioStatus').filter({hasText:'已保存到当前入口'}).waitFor();
    await open(p);assert.match(await p.locator('#articleDiffStatus').innerText(),/无差异/);await close(p);
    const backed=JSON.parse(await download(p,'#articleExport'));
    assert.deepEqual(backed.articles.map(x=>[x.id,x.body]),[[row.id,edit],[other.id,other.body]]);
  });
  test('article compare: new, per-page 32 items, metadata-only mixed EOL, body edit LF, final newline and native Undo',async t=>{
    const imported={...row,body:'\ufeff甲\r\n\r乙\r丙'};const {p,requests}=await setup(t,{seed:JSON.stringify({version:1,articles:[imported]})});
    await p.locator('#articleSummary').fill('说明');await open(p);assert.match(await p.locator('#articleDiffStatus').innerText(),/元数据变化 1 项；正文新增 0 行，删除 0 行，修改 0 行/);await close(p);
    const body=p.locator('#articleSource');await body.focus();await body.press('Control+End');await body.press('Enter');await open(p);
    const content=await p.locator('#articleDiffRows').innerText();assert.match(content,/CRLF/);assert.match(content,/CR\b/);assert.match(content,/无换行/);assert.match(content,/LF/);
    assert.match(await p.locator('#articleDiffStatus').innerText(),/修改 4 行/);await close(p);
    await p.keyboard.press('Control+z');assert.equal(await body.inputValue(),'\ufeff甲\n\n乙\n丙');
    await p.locator('[data-nav="studio"]').click();await p.locator('a[href="#compose"]').click();
    await p.locator('#articleSource').fill('条目\n'.repeat(66));const count=requests.length;await open(p);
    assert.match(await p.locator('#articleDiffAuthority').innerText(),/空白新稿/);assert.match(await p.locator('#articleDiffStatus').innerText(),/新增 66 行/);
    assert.equal(await p.locator('#articleDiffRows li').count(),32);await p.locator('#articleDiffNext').click();await p.locator('#articleDiffNext').click();
    assert.equal(await p.locator('#articleDiffRows li').count(),2);assert.match(await p.locator('#articleDiffRows').innerText(),/第 66 行/);
    assert.equal(await p.locator('#articleDiffNext').isDisabled(),true);await p.keyboard.press('Enter');assert.match(await p.locator('#articleDiffPage').innerText(),/2 \/ 3/);
    assert.deepEqual(requests.slice(count),[]);assert.deepEqual(await p.evaluate(()=>diffEffects),[]);
  });
  test('article compare: live remote save/delete and stale parked base cannot overwrite or resurrect',async t=>{
    const {p,ctx}=await setup(t),b=await ctx.newPage();await b.goto(getOrigin()+'/#compose/pub-diff');
    const body=p.locator('#articleSource');await body.fill('本页保留的修改');
    await open(p);assert.match(await p.locator('#articleDiffAuthority').innerText(),/仍一致/);
    await b.locator('#articleSource').fill('另一页实存');await b.locator('#articleSave').click();await b.locator('#studioStatus').filter({hasText:'已保存到当前入口'}).waitFor();
    await p.locator('#articleDiffAuthority').filter({hasText:'基准已变化：其他页面已修改'}).waitFor();
    assert.doesNotMatch(await p.locator('#articleDiffRows').innerText(),/另一页实存/);
    await close(p);await p.locator('#articleSave').click();await p.locator('#studioError').filter({hasText:'其他标签页修改或删除'}).waitFor();
    assert.equal(JSON.parse(await readRaw(b,key)).articles.find(a=>a.id===row.id).body,'另一页实存');
    await body.focus();await body.evaluate(e=>e.setSelectionRange(1,4,'backward'));await open(p);
    await p.evaluate(()=>location.hash='#archive');await p.locator('#articleForm').waitFor({state:'detached'});assert.doesNotMatch(await p.locator('#content').innerText(),/本页保留/);
    await writeRaw(b,key,JSON.stringify({version:1,articles:[other]}));await p.goBack();assert.equal(await body.inputValue(),'本页保留的修改');
    assert.deepEqual((await state(p)).slice(0,3),[1,4,'backward']);await open(p);
    assert.match(await p.locator('#articleDiffAuthority').innerText(),/基准已变化：原稿已从本机库删除/);
    await close(p);await p.locator('#articleSave').click();await p.locator('#studioError').filter({hasText:'其他标签页修改或删除'}).waitFor();
    assert.deepEqual(JSON.parse(await readRaw(b,key)).articles,[other]);
  });
  test('article compare: invalid authority, damaged/over-budget input and failed optional asset do not write',async t=>{
    const {p,requests}=await setup(t,{route:'#compose'});const body=p.locator('#articleSource');const before=requests.length;
    await body.fill('x'.repeat(131073));await open(p);assert.match(await p.locator('#articleDiffStatus').innerText(),/无法完整对照.*131072/);
    assert.equal(await p.locator('#articleDiffRows li').count(),0);await close(p);assert.equal((await body.inputValue()).length,131073);
    await body.fill('要保留');await p.evaluate(()=>{const orig=IDBObjectStore.prototype.get;IDBObjectStore.prototype.get=function(...args){if(this.transaction.db.name==='zx-article-drafts-v1-tx-v1')throw Error('injected read');return orig.apply(this,args);};});
    await open(p);assert.match(await p.locator('#articleDiffStatus').innerText(),/对照未完成/);
    assert.match(await p.locator('#articleDiffAuthority').innerText(),/无法读取/);assert.equal(await p.locator('#articleDiffRows li').count(),0);
    await close(p);assert.equal(await body.inputValue(),'要保留');assert.deepEqual(requests.slice(before),[]);assert.deepEqual(await p.evaluate(()=>diffEffects),[]);
    await p.route('**/article-compare.js',r=>r.abort());await p.reload();await p.locator('#articleForm').waitFor();
    assert.match(await p.locator('#articleForm').innerText(),/修改对照未加载/);await body.fill('仍可导出');assert.equal(await download(p,'#articleMarkdown'),'仍可导出');assert.equal(await readRaw(p,key),raw);
  });
  test('article compare: cancel an in-flight readonly check; queued save excludes compare; composition does not create a report',async t=>{
    const {p,ctx}=await setup(t),holder=await ctx.newPage();await holder.goto(getOrigin()+'/#studio');
    const source=p.locator('#articleSource'),button=p.locator('#articleCompare');
    await source.fill('等待时也保留原输入');await source.focus();
    await source.dispatchEvent('compositionstart',{data:'未提交'});assert.ok(await button.isDisabled());
    await source.dispatchEvent('compositionend',{data:'已提交'});assert.ok(await button.isEnabled());
    // Keep a genuine read/write transaction open using only reads. The editor's
    // verification queues behind it; no synthetic response supplies its result.
    await holder.evaluate(k=>new Promise((ready,reject)=>{
      const req=indexedDB.open(k+'-tx-v1',1);req.onerror=()=>reject(req.error);req.onsuccess=()=>{
        const db=req.result,tx=db.transaction('data','readwrite'),store=tx.objectStore('data');
        let hold=true;const poll=()=>{const r=store.get('raw');r.onsuccess=()=>{if(hold)poll();};};
        tx.oncomplete=()=>db.close();poll();window.diffRelease=()=>{hold=false;};ready();
      };
    }),key);
    await button.click();await p.locator('#articleDiffAuthority').filter({hasText:'正在只读核对'}).waitFor();
    await close(p);assert.equal(await p.locator('#articleDiffDialog').isVisible(),false);
    await source.fill('取消后写的新文字');await button.click();await holder.evaluate(()=>diffRelease());
    await p.locator('#articleDiffRows pre').filter({hasText:'取消后写的新文字'}).waitFor();
    assert.doesNotMatch(await p.locator('#articleDiffRows').innerText(),/等待时也保留原输入/);
    await close(p);assert.deepEqual(await p.evaluate(()=>diffEffects),[]);
    await holder.evaluate(k=>new Promise(held=>{navigator.locks.request(k,()=>new Promise(r=>{window.diffUnlock=r;held();}));}),key);
    await p.locator('#articleSave').click();assert.ok(await button.isDisabled());
    await p.locator('#articleCancel').click();await p.locator('#articleDraftList').waitFor();await holder.evaluate(k=>{diffUnlock();return navigator.locks.request(k,()=>{});},key);
    assert.equal(await p.locator('#articleDiffDialog').count(),0);assert.equal(await readRaw(holder,key),raw);
  });
  test('article compare: default wallpaper timer stays quiet throughout review, resumes after close or route departure',async t=>{
    const {p,requests}=await setup(t);
    // Install the browser clock before this mount, leaving the real default
    // slideshow enabled. Static decoding, localStorage and IDB remain real.
    await p.clock.install();await p.reload();await p.locator('#articleSource').waitFor();
    await p.evaluate(()=>document.fonts.ready);
    const wall=()=>p.evaluate(()=>localStorage.getItem('zx-wall-state'));
    const before=await wall();await open(p);const start=requests.length;
    await p.clock.fastForward(31000);await p.evaluate(()=>new Promise(r=>requestAnimationFrame(r)));
    assert.deepEqual(requests.slice(start),[],'automatic wallpaper fetched during comparison');
    assert.equal(await wall(),before,'automatic wallpaper selection persisted during comparison');
    await close(p);const next=p.waitForRequest(q=>q.url().endsWith('/wallpapers/sakura.webp'));
    await p.clock.fastForward(31000);await next;
    await p.waitForFunction(()=>JSON.parse(localStorage.getItem('zx-wall-state')||'{}').id==='sakura');
    await open(p);await p.evaluate(()=>location.hash='#archive');await p.locator('#articleForm').waitFor({state:'detached'});
    const resumed=p.waitForRequest(q=>q.url().endsWith('/wallpapers/summer.webp'));
    await p.clock.fastForward(31000);await resumed;
  });
};
