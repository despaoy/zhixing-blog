// #17: local file selections and real downloads using disposable profiles and synthetic data.
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const {createHash} = require('node:crypto');
const key = 'zx-article-drafts-v1', privateKey = 'zx-drafts', title = '采样与观测';
const original = {id:'pub-keep', title, category:'实验', summary:'同名原稿', body:'原报道。', revision:3, updated:'2026-01-01', extra:'保留'};
const lab = '\ufeff# 观察记录 🪴  \r\n\r\n' + String.raw`行内 $\alpha_i$，表格如下。` + '\r'
  + '\r| 项 | 结果 |\n| --- | --- |\n| 甲 | 0.42 |\n\n$$\r\n' + String.raw`\frac{1}{N}\sum_i x_i^2`
  + '\r\n$$\r\n\r\n```python\r\nfor x in data:\n\tprint(x)  \r\n```\r\n\r\n'
  + '<script>window.mdExecuted=true</script>\n<img src="https://example.invalid/md-raw.png">\n'
  + '![合成图](https://example.invalid/md-linked.png) [参考页](https://example.invalid/paper)\n\n尾行  ';
const normalized = s => s.replace(/\r\n?/g,'\n');
const stores = p => p.evaluate(([a,n])=>[localStorage.getItem(a),localStorage.getItem(n)],[key,privateKey]);
const stage = async (p,file) => {
  await p.locator('#mdFile').setInputFiles(file);
  await p.locator('#mdPreview').waitFor();
};
const file = (name,bytes) => ({name,mimeType:'application/octet-stream',buffer:Buffer.isBuffer(bytes)?bytes:Buffer.from(bytes)});
const clickApply = p => p.getByRole('button',{name:'确认新增这篇草稿'}).click();
const apply = async p => { await clickApply(p); await p.locator('#mdOpen').waitFor(); };
const hold = p => p.evaluate(k=>new Promise(ready=>navigator.locks.request(k,()=>new Promise(done=>{window.releaseMd=done;ready();}))),key);
const queued = p => p.waitForFunction(async k=>(await navigator.locks.query()).pending.some(x=>x.name===k),key);
const release = p => p.evaluate(k=>{window.releaseMd();return navigator.locks.request(k,()=>{});},key);
module.exports = ({test,assert,getBrowser,getOrigin,note}) => {
  async function setup(t,width) {
    const ctx=await getBrowser().newContext({viewport:{width,height:800},acceptDownloads:true,serviceWorkers:'block'}), origin=getOrigin();
    const forbidden=[], errors=[];
    await ctx.route(/^https?:/,r=>{
      const req=r.request();if(new URL(req.url()).origin===origin&&req.method()==='GET')return r.continue();
      forbidden.push([req.method(),req.url()]);return r.abort();
    });
    ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
    t.after(async()=>{await ctx.close();assert.deepEqual(forbidden,[]);assert.deepEqual(errors,[]);});
    const p=await ctx.newPage();await p.goto(origin);
    const raw=JSON.stringify({version:1,articles:[original],extra:'库扩展字段'},null,2), priv=JSON.stringify([note('local-private','合成私人笔记')]);
    await p.evaluate(([a,n,d,b])=>{localStorage.setItem(a,d);localStorage.setItem(n,b);},[key,privateKey,raw,priv]);
    await p.getByRole('link',{name:'文章草稿',exact:true}).click();await p.locator('#mdFile').waitFor();
    return {ctx,p,origin,raw,priv};
  }
  async function downloaded(p,dest) {
    const [d]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:'导出当前正文（Markdown）'}).click()]);
    await d.saveAs(dest); assert.equal(await d.failure(),null); return d.suggestedFilename();
  }
  for(const width of [1280,320]) test('markdown import: local research file, inert preview and actual export/re-import at '+width+'px',async t=>{
    const {p,raw,priv}=await setup(t,width);
    const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'zx-md-import-'));t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
    const external=path.join(tmp,title+'.MARKDOWN');fs.writeFileSync(external,lab,'utf8');
    // A parked same-title editor stays in its own history entry. The active
    // filter is preserved even if it hides the newly imported article.
    await p.locator('#studioQuery').fill('同名原稿');await p.locator('#articleDraftList a').click();
    await p.locator('#articleSource').fill('我还没保存的内容');assert.equal(await p.locator('#mdFile').count(),0);
    await p.getByRole('link',{name:'← 返回文章草稿箱'}).click();await stage(p,external);
    assert.equal(await p.locator('#mdName').textContent(),path.basename(external));
    assert.equal(await p.locator('#mdSize').textContent(),String(Buffer.byteLength(lab)));
    assert.equal(await p.locator('#mdSource').inputValue(),normalized(lab));
    assert.equal(await p.locator('#mdSource').evaluate(n=>n.readOnly),true);
    assert.equal(await p.locator('#mdTitle').inputValue(),title);assert.deepEqual(await stores(p),[raw,priv]);
    assert.equal(await p.locator('#mdPreview').locator('script,img,iframe,object,a[href]').count(),0);
    assert.ok(await p.locator('#mdApply').evaluate(e=>{const b=e.getBoundingClientRect();return b.left>=0&&b.right<=innerWidth&&document.documentElement.scrollWidth<=innerWidth;}));
    await p.locator('#mdCancel').click();assert.equal(await p.locator('#mdPreview').isVisible(),false);
    assert.deepEqual(await stores(p),[raw,priv]);await stage(p,external);await apply(p);
    const [after,n]=await stores(p),db=JSON.parse(after),[fresh,keep]=db.articles;assert.equal(n,priv);
    assert.equal(db.extra,'库扩展字段');assert.equal(db.articles.length,2);assert.deepEqual(keep,original);
    assert.equal(fresh.body,lab);assert.equal(fresh.title,title);assert.equal(fresh.revision,1);
    assert.equal(fresh.category,'');assert.equal(fresh.summary,'');assert.notEqual(fresh.id,keep.id);
    assert.equal(await p.locator('#studioQuery').inputValue(),'同名原稿');assert.equal(await p.locator('#articleDraftList a').count(),1);
    await p.locator('#returnEdit').click();assert.equal(await p.locator('#articleSource').inputValue(),'我还没保存的内容');
    await p.getByRole('link',{name:'← 返回文章草稿箱'}).click();await p.locator('#studioReset').click();
    await p.locator('a[href="#compose/'+fresh.id+'"]').click();await p.locator('#articleSource').waitFor();
    assert.equal(await p.locator('#articleSource').inputValue(),normalized(lab));
    await p.locator('#articlePreview').click();const proof=p.locator('#articleProof[open] [data-proof=body]');
    assert.equal(await proof.locator('table').count(),1);assert.equal(await proof.locator('pre code.language-python').count(),1);
    assert.ok(await proof.locator('.math-inline,.math-block').count()>=2);
    assert.equal(await proof.locator('script,img,iframe,object').count(),0);assert.equal(await p.evaluate(()=>window.mdExecuted),undefined);
    await p.locator('#returnToDraft').click();
    const actual=path.join(tmp,title+'.md');assert.equal(await downloaded(p,actual),title+'.md');
    const bytes=fs.readFileSync(actual);assert.deepEqual(bytes,fs.readFileSync(external));
    await p.getByRole('link',{name:'← 返回文章草稿箱'}).click();await stage(p,actual);
    await p.locator('#mdTitle').fill('复查稿');await apply(p);await p.locator('#mdOpen').click();
    await p.locator('#articleSource').waitFor();await p.reload();assert.equal(await p.locator('#articleTitle').inputValue(),'复查稿');
    const again=path.join(tmp,'second.md');assert.equal(await downloaded(p,again),'复查稿.md');assert.deepEqual(fs.readFileSync(again),bytes);
    t.diagnostic(JSON.stringify({width,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')}));
    const records=JSON.parse((await stores(p))[0]).articles;assert.deepEqual(records.map(a=>a.body),[lab,lab,original.body]);assert.equal(new Set(records.map(a=>a.id)).size,3);
  });

  test('markdown import: encoding/length boundaries and recovery by selecting a different file',async t=>{
    const {p,raw,priv}=await setup(t,320);
    for(const [name,bytes,pattern] of [
      ['稿.md','',/文件为空/],['错.md',Buffer.from([0xc3,0x28]),/不是有效的 UTF-8/],
      ['UTF16LE.md',Buffer.from('A\n','utf16le'),/控制字符/],['整库.json','[]',/文章草稿备份/],
      ['超大.md',Buffer.alloc(16*1024*1024+1,0x41),/超过 16 MiB/]
    ]) {
      await p.locator('#mdFile').setInputFiles(file(name,bytes));await p.locator('#mdError').filter({hasText:pattern}).waitFor();
      assert.equal(await p.locator('#mdPreview').isVisible(),false);assert.deepEqual(await stores(p),[raw,priv]);
    }
    // Check the inclusive byte cap with actual multibyte text, not characters.
    const strictLimit=Buffer.alloc(16*1024*1024,0x41);strictLimit[strictLimit.length-1]=0x5a;
    await stage(p,file('边界.MD',strictLimit));
    assert.equal(await p.locator('#mdSize').textContent(),'16777216');assert.equal(await p.locator('#mdPage').textContent(),'第 1 / 1024 段');
    assert.equal((await p.locator('#mdSource').inputValue()).length,16384);await p.locator('#mdCancel').click();
    assert.deepEqual(await stores(p),[raw,priv]);
    const limit='甲'.repeat(16383)+'🌿'+'X'.repeat(16383)+'\r\n'+('甲'.repeat(360)+'\n').repeat(1024), name='文'.repeat(99)+'🌿.md';
    assert.ok(Buffer.byteLength(limit)>1048576);
    await stage(p,file(name,limit));assert.equal(await p.locator('#mdTitle').inputValue(),'文'.repeat(99));
    assert.equal(await p.locator('#mdSize').textContent(),String(Buffer.byteLength(limit)));
    const parts=[];
    do {
      parts.push(await p.locator('#mdSource').inputValue());
      if(await p.locator('#mdNext').isDisabled())break;
      await p.locator('#mdNext').click();
    } while(true);
    assert.equal(parts[0].at(-2)+parts[0].at(-1),'🌿');assert.equal(parts[1].at(-1),'\n');
    assert.equal(parts.join(''),normalized(limit));await p.locator('#mdPrev').click();await apply(p);
    let [data,n]=await stores(p);assert.equal(JSON.parse(data).articles[0].body,limit);assert.equal(n,priv);
    await p.locator('#mdOpen').click();await p.locator('#articleSource').waitFor();
    const [largeExport]=await Promise.all([p.waitForEvent('download'),p.locator('#articleMarkdown').click()]);
    assert.deepEqual(fs.readFileSync(await largeExport.path()),Buffer.from(limit));
    await p.getByRole('link',{name:'← 返回文章草稿箱'}).click();
    await stage(p,file('.md',' '));assert.equal(await p.locator('#mdTitle').inputValue(),'无标题草稿');
    await p.locator('#mdTitle').fill('   ');await clickApply(p);await p.locator('#mdError').filter({hasText:'填写新草稿标题'}).waitFor();
    assert.deepEqual(await stores(p),[data,priv]);await p.locator('#mdTitle').fill('留白');await apply(p);
    assert.equal(JSON.parse((await stores(p))[0]).articles[0].body,' ');
  });

  test('markdown import: late/read-error files cannot replace the preview or survive cancellation',async t=>{
    const {p,raw,priv}=await setup(t,320);
    // Delay only delivery of the browser's actual File read, or simulate an OS
    // read failure. The form and its file-change/cancel/confirm paths stay real.
    await p.evaluate(()=>{
      const read=File.prototype.arrayBuffer;
      File.prototype.arrayBuffer=async function(){
        if(this.name==='不可读.md')throw Error('synthetic read failure');
        const bytes=await read.call(this);
        if(this.name==='慢.md')await new Promise(resolve=>{window.finishSlow=resolve;});
        return bytes;
      };
    });
    for(const keep of [false,true]){
      await p.locator('#mdFile').setInputFiles(file('慢.md','过期的读取'));
      await p.waitForFunction(()=>typeof window.finishSlow==='function');
      if(keep)await stage(p,file('新稿.md','新的源码'));
      else await p.locator('#mdCancel').click();
      await p.evaluate(async()=>{const finish=window.finishSlow;delete window.finishSlow;finish();await new Promise(r=>setTimeout(r,0));});
      assert.equal(await p.locator('#mdPreview').isVisible(),keep);assert.deepEqual(await stores(p),[raw,priv]);
      if(keep)assert.equal(await p.locator('#mdSource').inputValue(),'新的源码');
    }
    await p.locator('#mdFile').setInputFiles(file('不可读.md','读取异常'));
    await p.locator('#mdError').filter({hasText:'另存副本后重新选择'}).waitFor();
    assert.equal(await p.locator('#mdApply').isVisible(),false);assert.deepEqual(await stores(p),[raw,priv]);
    await stage(p,file('可读.md','恢复后的内容'));await apply(p);
    assert.equal(JSON.parse((await stores(p))[0]).articles[0].body,'恢复后的内容');
  });

  test('markdown import: queued cancel, departure/Back and two same-title commits under the real lock',async t=>{
    const {p,ctx,origin,raw,priv}=await setup(t,320), holder=await ctx.newPage();await holder.goto(origin+'/#studio');
    for(const mode of ['cancel','fastback']){
      await stage(p,file('同名.md',mode));await hold(holder);await clickApply(p);await queued(holder);
      if(mode==='cancel'){await p.locator('#mdCancel').click();await p.locator('#mdStatus').filter({hasText:'已取消'}).waitFor();}
      else {await p.evaluate(()=>{document.querySelector('[data-nav=about]').click();history.back();});await p.waitForURL(/#studio$/);}
      await release(holder);assert.deepEqual(await stores(p),[raw,priv]);assert.equal(await p.locator('#mdApply').isVisible(),false);
    }
    const q=await ctx.newPage();await q.goto(origin+'/#studio');await hold(holder);
    await Promise.all([stage(p,file(title+'.md','第一份')),stage(q,file(title+'.md','第二份'))]);await Promise.all([clickApply(p),clickApply(q)]);
    await holder.waitForFunction(async k=>(await navigator.locks.query()).pending.filter(x=>x.name===k).length===2,key);
    const changed={...original,body:'持锁页已改原稿',revision:4};
    await holder.evaluate(([k,a])=>{const db=JSON.parse(localStorage.getItem(k));db.articles=[a];localStorage.setItem(k,JSON.stringify(db));},[key,changed]);
    await release(holder);await Promise.all([p.locator('#mdOpen').waitFor(),q.locator('#mdOpen').waitFor()]);
    const [after,n]=await stores(p),rows=JSON.parse(after).articles;assert.equal(n,priv);
    assert.deepEqual(rows[2],changed);assert.equal(new Set(rows.map(r=>r.id)).size,3);assert.deepEqual(rows.slice(0,2).map(r=>r.body).sort(),['第一份','第二份']);
  });

  for(const mode of ['reload','close']) for(const stay of [false,true])
    test('markdown import: native '+mode+'/'+(stay?'stay':'leave')+' withdraws queued import while another tab releases the lock',async t=>{
    const {p,ctx,origin,raw,priv}=await setup(t,320);
    await p.getByRole('link',{name:'＋ 新建文章草稿'}).click();await p.locator('#articleSource').fill('停留后取回的未保存输入');
    await p.getByRole('link',{name:'← 返回文章草稿箱'}).click();await p.locator('#returnEdit').waitFor();
    const holder=await ctx.newPage();await holder.goto(origin+'/#studio');
    await stage(p,file('待确认.md','仅合成正文'));await hold(holder);await clickApply(p);await queued(holder);
    const cdp=mode==='reload'?await ctx.newCDPSession(p):null;
    const finished=stay?null:p.waitForEvent(mode==='reload'?'domcontentloaded':'close',{timeout:5000});
    try{
      await Promise.all([finished,p.waitForEvent('dialog',{timeout:5000}).then(async d=>{
        assert.equal(d.type(),'beforeunload');
        // Do not wait for the lock barrier while the renderer is paused.
        await holder.evaluate(()=>window.releaseMd());if(stay)await d.dismiss();else await d.accept();
      }),cdp?cdp.send('Page.reload'):p.close({runBeforeUnload:true})]);
    }finally{await cdp?.detach();}
    await holder.evaluate(k=>navigator.locks.request(k,()=>{}),key);
    assert.deepEqual(await stores(holder),[raw,priv]);
    if(stay){
      assert.equal(await p.locator('#mdSource').inputValue(),'仅合成正文');
      assert.ok(await p.locator('#mdApply').isEnabled());await apply(p);
      assert.equal(JSON.parse((await stores(holder))[0]).articles[0].body,'仅合成正文');
      await p.locator('#returnEdit').click();assert.equal(await p.locator('#articleSource').inputValue(),'停留后取回的未保存输入');
    }else if(mode==='reload'){
      await p.locator('#mdFile').waitFor();assert.equal(await p.locator('#mdPreview').isVisible(),false);
    }
  });

  test('markdown import: blocked commit retains the preview; real quota failure can be retried without reselecting',async t=>{
    const {p,raw,priv}=await setup(t,1280);await stage(p,file('重试.md','合成正文'.repeat(1024)));
    await p.evaluate(()=>Object.defineProperty(navigator,'locks',{value:undefined,configurable:true}));
    await clickApply(p);await p.locator('#mdError').filter({hasText:'Web Locks'}).waitFor();
    assert.deepEqual(await stores(p),[raw,priv]);assert.equal(await p.locator('#mdSource').isVisible(),true);
    await p.evaluate(k=>{delete navigator.locks;localStorage.setItem(k,'{损坏');},key);
    await clickApply(p);await p.locator('#mdError').filter({hasText:'草稿库格式异常'}).waitFor();
    assert.deepEqual(await stores(p),['{损坏',priv]);
    await p.evaluate(([k,db])=>{localStorage.setItem(k,db);let lo=0,hi=10*1024*1024;
      while(hi-lo>1){const mid=Math.floor((hi+lo)/2);try{localStorage.setItem('synthetic-md-space','x'.repeat(mid));lo=mid;}
      catch(e){if(e.name!=='QuotaExceededError')throw e;hi=mid;}}},[key,raw]);
    await clickApply(p);await p.locator('#mdError').filter({hasText:'空间不足'}).waitFor();assert.deepEqual(await stores(p),[raw,priv]);
    await p.evaluate(()=>localStorage.removeItem('synthetic-md-space'));await apply(p);
    const [after,n]=await stores(p);assert.equal(n,priv);assert.deepEqual(JSON.parse(after).articles.map(a=>a.body),['合成正文'.repeat(1024),original.body]);
  });
};
