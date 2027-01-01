'use strict';
const fs=require('node:fs');
const {readRaw}=require('./draft-idb-probe.cjs');
const key='zx-article-drafts-v1', priv='zx-drafts';
const fixture=['\ufeff# 复核🪴','',
  '`[行内](file:///never-inline)` 和 $q_{[x](no-math)}$', '',
  '~~~txt','![围栏](file:///never-fence)','~~~','',
  '    [缩进](file:///never-indent)', '',
  '正文用于窄屏折行。'.repeat(100),'',
  String.raw`图：![甲](<C:\synthetic only\chart.svg>)；[盘](file:///tmp/mock.txt)；![乙](\\LAB\share\chart.svg)`,
  '同一行 🪴 ![相对](../img/p.png)；![相对](../img/p.png)；[章](#讨论)；[网站](https://paper.example.org/a)。',
  '[图表][ A  Key ]，再见 ![A key][]，以及 [A KEY]。',
  '[局部](http://127.0.0.1/p)，[内网](https://192.168.1.5/)，[根](/docs/r)，[缺][missing]。','',
  '[a key]:','  <plots/result.svg> "含空格的标题"','[A KEY]: https://ignored.example.org/a','',
  '| 链接 | 链接 |','|---|---|',String.raw`| 甲\|乙 [a](dup) | 甲\|乙 [a](dup) |`,
  '', '> - [清单](./nested.pdf)','', '尾部说明。'.repeat(300)].join('\r\n');
const normalized=fixture.replaceAll('\r\n','\n');
module.exports=({test,assert,getBrowser,getOrigin,note})=>{
  async function setup(t,w=320){
    const ctx=await getBrowser().newContext({viewport:{width:w,height:760},serviceWorkers:'block',acceptDownloads:true});
    const origin=getOrigin(),errors=[],external=[],requests=[];
    await ctx.route('**/*',route=>{
      const q=route.request(),u=new URL(q.url());requests.push(u.pathname);
      if(u.origin===origin && q.method()==='GET' && !u.search)return route.continue();
      external.push(q.method());return route.abort();
    });
    const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
    t.after(async()=>{await ctx.close();assert.deepEqual(external,[]);assert.deepEqual(errors,[]);});
    p.setDefaultTimeout(6000);await p.goto(origin);const secret=JSON.stringify([note('local-check','合成笔记不要进入结果')]);
    await p.evaluate(([k,s])=>localStorage.setItem(k,s),[priv,secret]);
    await p.getByRole('link',{name:'文章草稿',exact:true}).click();await p.locator('#mdFile').waitFor();
    return {p,ctx,requests,origin,secret};
  }
  const scan=p=>p.getByRole('button',{name:'检查正文引用',exact:true}).click();
  const status=p=>p.locator('#articleRefStatus').innerText();
  const stored=p=>Promise.all([readRaw(p,key),readRaw(p,priv)]);
  const download=async (p,id)=>{const [d]=await Promise.all([p.waitForEvent('download'),p.locator(id).click()]);
    return fs.readFileSync(await d.path());};
  async function importFixture(p){
    await p.locator('#mdFile').setInputFiles({name:'合成手稿.md',mimeType:'text/markdown',buffer:Buffer.from(fixture)});
    await p.locator('#mdApply').click();await p.locator('#mdOpen').click();await p.locator('#articleSource').waitFor();
  }
  for(const width of [320,1280])test('reference preflight: import to locate, edit, recheck and native exports '+width,async t=>{
    const {p,requests,secret}=await setup(t,width);await importFixture(p);
    const src=p.locator('#articleSource'), list=p.locator('#articleRefList'), before=await stored(p), url=p.url();
    assert.equal(before[1],secret);assert.equal((JSON.parse(before[0]).articles)[0].body,fixture);
    await p.locator('#articlePreview').click();assert.equal(await p.locator('#articleProof img').count(),0);
    await p.locator('#returnToDraft').click();
    const start=requests.length;
    // Audit + locating must not even request a same-origin relative destination.
    // File reading is allowed for the earlier explicit import only; fail if this path reuses it.
    await p.evaluate(()=>{
      window.auditEffects=[];
      for(const [o,methods] of [[Blob.prototype,['text','arrayBuffer','stream']], [FileReader.prototype,['readAsText','readAsArrayBuffer','readAsDataURL']],
        [IDBDatabase.prototype,['transaction']],[Storage.prototype,['setItem','removeItem']]])for(const method of methods){
        const fn=o[method];o[method]=function(...a){window.auditEffects.push(method);return fn.apply(this,a);};
      }
    });
    await scan(p);assert.match(await status(p),/本地依赖 4，需人工确认 13，普通 HTTPS 2/);
    assert.equal(await list.locator('li').count(),19);assert.equal(await list.locator('a,img,iframe,input,video,source,object,script').count(),0);
    assert.doesNotMatch(await list.innerText(),/never-|no-math|合成笔记不要/);
    const rows=list.locator('li'), selected=[];
    for(const row of await rows.all()){
      const label=await row.locator('strong').textContent(), locator=row.locator('[data-ref-locate]');
      await locator.focus();await p.keyboard.press('Enter');
      const pos=await src.evaluate(e=>({focus:e===document.activeElement,a:e.selectionStart,b:e.selectionEnd,txt:e.value.slice(e.selectionStart,e.selectionEnd),width:document.documentElement.scrollWidth,st:e.scrollTop}));
      assert.equal(pos.focus,true);assert.ok(pos.width<=width);assert.ok(pos.b>pos.a);assert.equal(Number(/第 (\d+) 行/.exec(label)[1]),normalized.slice(0,pos.a).split('\n').length);
      if(selected.length)assert.ok(pos.a>selected.at(-1).a,'strict occurrence order, including identical inline/table destinations');
      selected.push(pos);
      if(await row.locator('[data-ref-def]').count()){
        await row.locator('[data-ref-def]').click();const d=await src.evaluate(e=>[e.selectionStart,e.value.slice(e.selectionStart,e.selectionEnd)]);
        assert.deepEqual(d,[normalized.indexOf('plots/result.svg'),'plots/result.svg']);
      }
    }
    assert.deepEqual(selected.map(x=>x.txt),[
      String.raw`C:\synthetic only\chart.svg`,'file:///tmp/mock.txt',String.raw`\\LAB\share\chart.svg`,
      '../img/p.png','../img/p.png','#讨论','https://paper.example.org/a','[图表][ A  Key ]','![A key][]','[A KEY]',
      'http://127.0.0.1/p','https://192.168.1.5/','/docs/r','[缺][missing]','plots/result.svg','https://ignored.example.org/a','dup','dup','./nested.pdf'
    ]);
    assert.ok(selected.some(x=>x.st>0));assert.equal(p.url(),url);assert.deepEqual(requests.slice(start),[]);
    assert.deepEqual(await p.evaluate(()=>window.auditEffects),[]);assert.deepEqual(await stored(p),before);
    assert.deepEqual(await download(p,'#articleMarkdown'),Buffer.from(fixture)); // untouched mixed Unicode + CRLF
    assert.deepEqual(JSON.parse(await download(p,'#articleExport')).articles,JSON.parse(before[0]).articles);
    // Replace just the second of two equal targets by typing into the real selection.
    await rows.nth(4).locator('[data-ref-locate]').click();await p.keyboard.insertText('https://paper.example.org/new');
    assert.match(await status(p),/重新检查/);assert.equal(await rows.count(),0);
    const edited=normalized.slice(0,selected[4].a)+'https://paper.example.org/new'+normalized.slice(selected[4].b);
    assert.equal(await src.inputValue(),edited);await scan(p);assert.match(await status(p),/本地依赖 4，需人工确认 12，普通 HTTPS 3/);
    assert.deepEqual(await download(p,'#articleMarkdown'),Buffer.from(edited));await p.locator('#articleExport').click();
    assert.match(await p.locator('#articleBackupError').innerText(),/未保存/);assert.deepEqual(await stored(p),before);
    // Private outputs and selections are neither public article data nor a public action.
    await p.locator('nav a[href="#archive"]').click();await p.getByRole('heading',{name:'文章归档',exact:true}).waitFor();
    assert.equal(await p.locator('#articleRefList,#articleCheckRefs').count(),0);assert.doesNotMatch(await p.locator('#content').innerText(),/synthetic only|合成手稿|合成笔记不要/);
    await p.goBack();await src.waitFor();assert.equal(await src.inputValue(),edited);
    assert.equal(await p.locator('#articleRefList li').count(),0);assert.deepEqual(await stored(p),before);
  });
  test('reference preflight: optional checker asset unavailable cannot disable existing exports or editor',async t=>{
    const {p}=await setup(t);
    await p.route('**/article-reference-check.js',route=>route.abort());
    await p.reload();await p.locator('a[href="#compose"]').click();
    const source='[甲](file:///offline-only)';
    await p.locator('#articleTitle').fill('合成稿');await p.locator('#articleSource').fill(source);
    assert.match(await p.locator('#articleForm').innerText(),/检查器未加载/);
    assert.deepEqual(await download(p,'#articleMarkdown'),Buffer.from(source));
    await p.locator('#articleSave').click();await p.waitForURL('**/#compose/pub-*');
    assert.deepEqual(JSON.parse(await download(p,'#articleExport')).articles.map(a=>a.body),[source]);
  });
  test('reference preflight: parser boundaries, numeric hosts, unknown schemes and escaped labels',async t=>{
    const {p}=await setup(t);await p.locator('a[href="#compose"]').click();
    const body=[
      '\\[escaped](nope) `[x][gone]`','',
      '[x](https://127.example.org/) [x](https://10.example.org/) [x](https://public.example/) [x](https://[::ffff:127.0.0.1]/)',
      '[x](https://[::1]/) [x](https://[fc00::1]/) [x](https://8.8.8.8/) [x](https://127.42.0.3.example.org/)',
      '![missing][absent] [x](javascript:alert(1)) [x](data:text/plain,dummy) [x](<>) [x]()',
      '[x](//cdn.example/a) ![a](fig(a).png "title(fake.png)") [x](https://me:pw@paper.example/)',
      '![ok `[fake](fake)`](a.png) [ref] [REF][]','',
      '> [REF]: <https://paper.example/>','> [ref]: ./shadow',
      '', '    [code]: <file:///code>', '', '~~~', '[no](bad)', '~~~',
      '', '| cell | b |', '|---|---|', String.raw`| x\|y [s](a\|b.png) | [s](a\|b.png) |`
    ].join('\n');
    await p.locator('#articleSource').fill(body);await scan(p);
    const list=p.locator('#articleRefList'), result=await list.locator('li').evaluateAll(ns=>ns.map(n=>[n.dataset.kind,n.querySelector('bdi').textContent]));
    assert.deepEqual(result.map(x=>x[0]),['web','web','web','local','local','review','review','web','review','review','review','review','review','review','review','review','review','web','web','web','review','review','review']);
    assert.equal(result.filter(x=>x[1]==='![missing][absent]').length,1);assert.doesNotMatch(await list.innerText(),/file:\/\/\/code|nope/);
    const tied=list.locator('li').filter({hasText:'a\\|b.png'});assert.equal(await tied.count(),2);
    for(const n of [0,1]){await tied.nth(n).locator('button').click();assert.equal(await p.locator('#articleSource').evaluate(e=>e.selectionStart),n===0?body.indexOf('a\\|b.png'):body.lastIndexOf('a\\|b.png'));}
  });
  test('reference preflight: fail closed on complexity and encoding; stale positions cannot write or focus',async t=>{
    const {p}=await setup(t);await p.locator('a[href="#compose"]').click();const src=p.locator('#articleSource');
    const before=await stored(p);
    for(const [body,why] of [['x'.repeat(131073),/超过 131072/],['[x](a) '.repeat(401),/超过 400/],['<'.repeat(8193),/标记超过/]]){
      await src.fill(body);await scan(p);assert.match(await status(p),why);assert.equal(await p.locator('#articleRefList li').count(),0);
      assert.equal(await src.inputValue(),body);assert.deepEqual(await download(p,'#articleMarkdown'),Buffer.from(body));
    }
    await src.evaluate(e=>{e.value='bad\ud800';});await scan(p);assert.match(await status(p),/Unicode/);
    await src.fill('[a](../x)');await scan(p);const old=await p.locator('[data-ref-locate]').elementHandle();
    await src.evaluate(e=>{e.value='modified without input event';});await old.click();
    assert.match(await status(p),/重新检查/);assert.equal(await p.locator('#articleRefList li').count(),0);
    await src.fill('only prose `[a](file:///code)`');await scan(p);assert.match(await status(p),/共 0 处/);
    assert.deepEqual(await stored(p),before);
  });
};
