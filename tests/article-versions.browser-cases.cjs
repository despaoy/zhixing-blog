// #35: independent durable reads; disposable loopback hosts with synthetic manuscripts.
'use strict';
const fs=require('node:fs'),{readRaw,writeRaw,waitQueue,setQuota}=require('./draft-idb-probe.cjs');
const key='zx-article-drafts-v1',ledger='zx-article-versions-v1',priv='zx-drafts';
const base={id:'pub-main',title:'同题',category:'分类',summary:'原摘要',body:'\ufeff# 原稿\r\n正文\r最后\n',revision:3,updated:'2027-01-01',extra:35};
const twin={...base,id:'pub-twin',body:'另一篇同题的正文'},bag=arr=>JSON.stringify({version:1,articles:arr,extension:{keep:35}});
const fields={title:'#articleTitle',category:'#articleCategory',summary:'#articleSummary',body:'#articleSource'};
const picked={title:' 同题 ',category:' 自定类 ',summary:'元数据35',body:'# 机密版本35\n<!-- <img src="/never35"> -->\n\n\`\`\`ts\nx\n\`\`\`\n'};
const privDoc='[{"local":true,"id":"local-paper","title":"私簿35","category":"private","summary":"","body":"note35","date":"2027-01-01","tags":[]}]';
const noted=(p,sel,s)=>p.locator(sel).filter({hasText:s}).waitFor();
const message=(p,s)=>noted(p,'#versionStatus',s);
const open=async p=>{await p.locator('#articleVersions').click();await noted(p,'#versionSpace','份，');};
const capture=async(p,n)=>{await p.locator('#versionNote').fill(n);await p.locator('#versionCapture').click();await message(p,'已保留当前编辑框版本');};
const inspect=async p=>{await p.locator('#versionInspect').click();await p.locator('#versionReview:not([hidden])').waitFor();};
const restore=async p=>{await p.locator('#versionRestore').click();await message(p,'已恢复为独立新稿');return (await p.locator('#versionNew').getAttribute('href')).slice(9);};
const close=p=>p.keyboard.press('Escape');
const boundary=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
const count=async p=>(JSON.parse(await readRaw(p,ledger))?.rows||[]).length;
const rowFields=a=>Object.fromEntries(Object.keys(fields).map(k=>[k,a[k]]));
const current=async p=>Object.fromEntries(await Promise.all(Object.entries(fields).map(async([k,sel])=>[k,await p.locator(sel).inputValue()])));
const hold=p=>p.evaluate(k=>new Promise(resolve=>navigator.locks.request(k,()=>new Promise(d=>{window.unlock35=d;resolve();}))),key);
const release=p=>p.evaluate(k=>{unlock35();return navigator.locks.request(k,()=>{});},key);
const download=async(p,sel)=>{const [d]=await Promise.all([p.waitForEvent('download'),p.locator(sel).click()]);return fs.readFileSync(await d.path(),'utf8');};
module.exports=({test,assert,getBrowser,getOrigin})=>{
  async function setup(t,{width=320,legacy=false,empty=false}={}){
    const ctx=await getBrowser().newContext({viewport:{width,height:850},serviceWorkers:'block'}),net=[],errs=[];
    const origin=getOrigin(), url=id=>origin+'/#'+id;
    await ctx.addInitScript(o=>{if(location.origin===o&&!localStorage.getItem('zx-wall-state'))localStorage.setItem('zx-wall-state',JSON.stringify({id:'manga',auto:false}));},origin);
    ctx.on('page',page=>page.on('pageerror',e=>errs.push(e.message)));
    await ctx.route('**/*',r=>{const q=r.request(),u=new URL(q.url());net.push([u.pathname,u.search,q.method()]);if(u.origin!==origin||u.search||q.method()!=='GET'||q.postData()!==null||u.pathname.includes('never35')){errs.push('unexpected '+u.pathname);return r.abort();}return r.continue();});
    const p=await ctx.newPage();await p.goto(origin);await p.evaluate(([k,s])=>localStorage.setItem(k,s),[priv,privDoc]);
    if(!empty){if(legacy)await p.evaluate(([k,s])=>localStorage.setItem(k,s),[key,bag([base,twin])]);else await writeRaw(p,key,bag([base,twin]));}
    await p.goto(url('compose'+(empty?'':'/'+base.id)));await p.locator('#articleSource').waitFor();
    t.after(async()=>{await ctx.close();assert.deepEqual(errs,[]);});return {ctx,p,url,net};
  }
  for(const width of [320,1280])test('article versions: snapshot is editor data; read-only comparison, independent restore & exact seven-field backup '+width,async t=>{
    const {p,ctx,url,net}=await setup(t,{width});
    await p.evaluate(boundary);const n=net.length;
    for(const [k,sel] of Object.entries(fields))await p.locator(sel).fill(picked[k]);
    await p.locator('#articleSource').focus();await p.locator('#articleSource').evaluate(e=>e.setSelectionRange(4,12,'backward'));
    const untouched=await readRaw(p,key);
    await open(p);assert.equal(await readRaw(p,ledger),null);await capture(p,'重写前35');
    const raw=await readRaw(p,ledger),[snap]=JSON.parse(raw).rows;
    assert.deepEqual(snap.fields,picked);assert.equal(snap.source,base.id);assert.equal(snap.revision,3);assert.equal(snap.note,'重写前35');
    await noted(p,'#versionSpace',String(Buffer.byteLength(raw)));await inspect(p);
    await noted(p,'#versionInfo',String(Buffer.byteLength(JSON.stringify(snap))));await noted(p,'#versionDiffStatus','四个字段无差异');
    assert.equal(await download(p,'#versionMarkdown'),picked.body);assert.equal(await readRaw(p,key),untouched);
    await close(p);assert.deepEqual(await p.locator('#articleSource').evaluate(e=>[e===document.activeElement,e.selectionStart,e.selectionEnd,e.selectionDirection]),[true,4,12,'backward']);
    await p.locator('#articleSource').fill('留在编辑框的新写法35');await open(p);await inspect(p);await noted(p,'#versionDiffStatus','修改');
    assert.equal(await p.locator('#versionOld').textContent(),picked.body);assert.equal(await p.locator('#versionNow').textContent(),'留在编辑框的新写法35');
    assert.equal(await p.evaluate(()=>document.querySelector('#versionDialog').scrollWidth<=document.querySelector('#versionDialog').clientWidth),true);
    const id=await restore(p);assert.notEqual(id,base.id);await close(p);
    assert.equal(await p.locator('#articleSource').inputValue(),'留在编辑框的新写法35');assert.ok(p.url().endsWith('#compose/'+base.id));
    const db=JSON.parse(await readRaw(p,key)),a=db.articles[0];assert.deepEqual(db.articles.slice(1),[base,twin]);assert.deepEqual(db.extension,{keep:35});assert.equal(a.id,id);assert.equal(a.revision,1);assert.deepEqual(rowFields(a),picked);
    assert.equal(await readRaw(p,ledger),raw);assert.equal(await readRaw(p,priv),privDoc);
    await p.locator('#articleExport').click();await noted(p,'#articleBackupError','未保存');assert.deepEqual(net.slice(n),[]);
    const q=await ctx.newPage();await q.goto(url('studio'));const backup=JSON.parse(await download(q,'#articleExport'));assert.equal(backup.articles.length,3);assert.deepEqual(Object.keys(backup.articles[0]).sort(),['id','title','category','summary','body','revision','updated'].sort());
    assert.ok(!JSON.stringify(backup).includes('重写前35'));
  });
  test('article versions: concurrent edits, same-title selection, reopen after source deletion and two reserved ID collisions',async t=>{
    const {p,ctx,url}=await setup(t);await open(p);await capture(p,'有换行');const first=(await p.locator('#versionPick').inputValue());await close(p);
    const b=await ctx.newPage();await b.goto(url('compose/'+twin.id));await open(b);await capture(b,'同名另一份');await close(b);
    await b.goto(url('compose/'+base.id));await b.locator('#articleSource').fill('其他标签页改写');await b.locator('#articleSave').click();await noted(b,'#studioStatus','草稿已保存');
    await noted(p,'#studioError','其他标签页');await p.locator('#articleCategory').fill('我的分类');await open(p);await capture(p,'我的旧载入，元数据更新');
    let records=JSON.parse(await readRaw(p,ledger)).rows;assert.equal(records.length,3);assert.equal(records[0].fields.body,base.body);assert.equal(records[0].revision,3);
    assert.equal(await p.locator('#versionPick option').count(),2);await p.locator('#versionScope').selectOption('all');assert.equal(await p.locator('#versionPick option').count(),3);
    await p.locator('#versionQuery').fill('同名另一份');assert.equal(await p.locator('#versionPick option').count(),1);await inspect(p);assert.equal(await p.locator('#versionOld').textContent(),twin.body);
    await p.close();await b.close();const q=await ctx.newPage();await q.goto(url('studio'));await writeRaw(q,key,bag([twin]));
    await open(q);await q.locator('#versionQuery').fill(records.find(x=>x.id===first).created);await q.locator('#versionPick').selectOption(first);await inspect(q);assert.equal(await q.locator('#versionOld').textContent(),base.body);assert.ok(await q.locator('#versionDiff').isHidden());
    await q.evaluate(()=>{let n=0;crypto.randomUUID=()=>['main','twin','fresh-copy'][n++];});
    assert.equal(await restore(q),'pub-fresh-copy');const rows=JSON.parse(await readRaw(q,key)).articles;assert.deepEqual(rows,[{...rowFields(base),id:'pub-fresh-copy',revision:1,updated:rows[0].updated},twin]);
    assert.deepEqual(JSON.parse(await readRaw(q,ledger)).rows,records);
  });
  test('article versions: native lock queue, Escape capture/restore, duplicate activation, cross-tab atomic append',async t=>{
    const {p,ctx,url}=await setup(t),q=await ctx.newPage();await q.goto(url('compose/'+twin.id));
    await open(p);await hold(q);await p.locator('#versionCapture').click();await waitQueue(q,key,1);await close(p);await release(q);assert.equal(await readRaw(q,ledger),null);
    await open(q);await open(p);await Promise.all([capture(p,'甲'),capture(q,'乙')]);const raw=await readRaw(p,ledger);assert.equal(JSON.parse(raw).rows.length,2);await close(q);
    await inspect(p);await hold(q);await p.locator('#versionRestore').click();await waitQueue(q,key,1);await close(p);await release(q);assert.deepEqual(JSON.parse(await readRaw(q,key)).articles,[base,twin]);
    await open(p);await inspect(p);await hold(q);await p.locator('#versionRestore').evaluate(e=>{e.click();e.dispatchEvent(new MouseEvent('click',{bubbles:true}));e.click();});
    await waitQueue(q,key,1);await release(q);await message(p,'已恢复为独立新稿');assert.equal(JSON.parse(await readRaw(p,key)).articles.length,3);assert.equal(await readRaw(p,ledger),raw);
  });
  test('article versions: real rapid leave and Back withdraw queued captures and restores even when the editor DOM is reused',async t=>{
    const {p,ctx,url}=await setup(t),q=await ctx.newPage();await q.goto(url('studio'));
    await open(p);await capture(p,'留下的唯一版本');await close(p);
    const before=await readRaw(q,key),v=await readRaw(q,ledger);await p.locator('#articleSource').fill('未保存的正文-35');
    for(const selector of ['#versionCapture','#versionRestore']){
      await open(p);if(selector==='#versionRestore')await inspect(p);
      await hold(q);await p.locator(selector).click();await waitQueue(q,key,1);
      await p.evaluate(()=>{document.querySelector('[data-nav=about]').click();history.back();});
      await p.waitForURL('**/#compose/'+base.id);await p.locator('#articleSource').waitFor();
      await release(q);assert.equal(await readRaw(q,ledger),v);assert.equal(await readRaw(q,key),before);assert.equal(await p.locator('#articleSource').inputValue(),'未保存的正文-35');
    }
  });
  test('article versions: full encoded ledger exactly 32 MiB succeeds; one more snapshot cannot evict or shorten old rows',async t=>{
    const {p}=await setup(t),limit=32*1024*1024,created='2027-01-02T12:00:00.000Z',title='边界标题\n"';
    const old={id:'v-seeded',revision:3,source:base.id,created,note:'保留旧稿',fields:{...rowFields(base),title,body:''}};
    const next={id:'v-edge',source:base.id,revision:3,created,note:'合成边界',fields:rowFields(base)};
    const room=limit-Buffer.byteLength(JSON.stringify({version:1,rows:[next,old]}));
    old.fields.body='x'.repeat(room);await writeRaw(p,ledger,JSON.stringify({version:1,rows:[old]}));
    await p.evaluate(()=>{crypto.randomUUID=()=>'edge';});await open(p);await capture(p,next.note);await noted(p,'#versionSpace',limit+' / '+limit);
    const before=await readRaw(p,ledger,true);await p.evaluate(()=>{crypto.randomUUID=()=>'edge-over';});
    await p.locator('#versionCapture').click();await message(p,'超过 32 MiB');assert.equal(await readRaw(p,ledger,true),before);assert.deepEqual(JSON.parse(await readRaw(p,key)).articles,[base,twin]);
    t.diagnostic('accepted '+limit+' encoded UTF-8 bytes; refused next complete record; digest '+before);
  });
  test('article versions: selected complete record is rechecked under queued restore; corrupt ledger never falls back to empty',async t=>{
    const {p,ctx,url}=await setup(t),q=await ctx.newPage();await q.goto(url('studio'));
    await open(p);await capture(p,'最初备注');await inspect(p);await hold(q);await p.locator('#versionRestore').click();await waitQueue(q,key,1);
    const db=JSON.parse(await readRaw(q,ledger));db.rows[0].fields.summary='same-id changed';await writeRaw(q,ledger,JSON.stringify(db));await release(q);
    await message(p,'所选版本已变化');assert.deepEqual(JSON.parse(await readRaw(q,key)).articles,[base,twin]);await close(p);
    await writeRaw(q,ledger,'{"version":99,"rows":[]}');await p.locator('#articleVersions').click();await message(p,'格式异常');
    assert.ok(await p.locator('#versionCapture').isDisabled());assert.equal(await readRaw(p,ledger),'{"version":99,"rows":[]}');
    await close(p);await p.locator('#articleSummary').fill('正常编辑');await p.locator('#articleSave').click();await noted(p,'#studioStatus','草稿已保存');
  });
  test('article versions: native IDB quota abort on first capture, preserve dirty fields and retry; missing lock and identifier exhaustion',async t=>{
    const {p}=await setup(t,{legacy:true});const before=await readRaw(p,key);await p.locator('#articleSource').fill(picked.body);await open(p);
    const unquota=await setQuota(p,1);await p.locator('#versionCapture').click();await message(p,'空间不足');
    assert.equal(await readRaw(p,ledger),null);assert.equal(await readRaw(p,key),before);await unquota();await capture(p,'重试成功');const vraw=await readRaw(p,ledger);
    await p.evaluate(()=>Object.defineProperty(navigator,'locks',{value:undefined,configurable:true}));await inspect(p);await p.locator('#versionRestore').click();await message(p,'Web Locks');assert.equal(await download(p,'#versionMarkdown'),picked.body);
    await p.evaluate(()=>{delete navigator.locks;crypto.randomUUID=()=>'main';});await p.locator('#versionRestore').click();await message(p,'分配');assert.equal(await readRaw(p,key),before);assert.equal(await readRaw(p,ledger),vraw);await close(p);
    assert.equal(await p.locator('#articleSource').inputValue(),picked.body);
  });
  test('article versions: new unsaved manuscripts have no invented identity, paged literal source > diff budget, no reads on public route',async t=>{
    const {p,ctx,url}=await setup(t,{empty:true}),large='A'.repeat(8191)+'🪴'+'b'.repeat(131000)+'𠮷';await p.locator('#articleSource').fill(large);
    await open(p);await capture(p,'长未定稿');assert.equal(await p.locator('#versionScope').inputValue(),'all');assert.ok(await p.locator('#versionScopeBox').isHidden());await inspect(p);
    await noted(p,'#versionDiffStatus','无法完整对照');let all='';for(let i=0;;i++){assert.ok(i<25);all+=await p.locator('#versionOld').textContent();if(await p.locator('#versionLater').isDisabled())break;await p.locator('#versionLater').click();}
    assert.equal(all,large);assert.equal(await download(p,'#versionMarkdown'),large);assert.equal((JSON.parse(await readRaw(p,ledger)).rows[0]).source,null);
    await close(p);assert.equal(await readRaw(p,key),null);
    const q=await ctx.newPage();await q.addInitScript(()=>{window.versionOpens=[];const open=IDBFactory.prototype.open;IDBFactory.prototype.open=function(...a){if(a[0].includes('article-versions'))versionOpens.push(a[0]);return open.apply(this,a);};});
    await q.goto(url('articles'));await q.locator('#posts').waitFor();assert.deepEqual(await q.evaluate(()=>versionOpens),[]);assert.equal(await q.locator('#articleVersions').count(),0);assert.ok(!(await q.locator('#content').innerText()).includes('长未定稿'));
  });
};
