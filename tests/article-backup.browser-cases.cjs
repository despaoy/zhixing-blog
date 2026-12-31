// Issue #6. Actual browser file download, separate profiles, storage quota,
// Web Locks, IndexedDB, editing/history and public-reader entry points.
const fs=require('node:fs');
const path=require('node:path');
module.exports=({test,assert,isolated,go,note,read,seed})=>{
  const key='zx-article-drafts-v1', format='zhixing.article-drafts';
  const a=id=>({id:'pub-'+id,title:'合成稿 '+id,category:' 手账・日常 ',summary:'摘要 🖋',body:'  \r\n# 小记\r\n\r\n- $x$\r\n\r\n```js\r\nconst x = 2;\r\n```\r\n ',revision:3,updated:'2026-01-01T12:00:00.000Z'});
  const file=articles=>JSON.stringify({format,version:1,articles});
  const input=async(p,bytes)=>p.locator('#articleImport').setInputFiles({name:'fixture.json',mimeType:'application/json',buffer:Buffer.isBuffer(bytes)?bytes:Buffer.from(bytes)});
  const raw=p=>p.evaluate(k=>localStorage.getItem(k),key);
  const set=async(p,records,extra={})=>p.evaluate(([k,db])=>localStorage.setItem(k,JSON.stringify(db)),[key,{version:1,articles:records,...extra}]);
  const preview=(p,part)=>p.locator('#articleBackupStatus').filter({hasText:part}).waitFor();
  const error=(p,part)=>p.locator('#articleBackupError').filter({hasText:part}).waitFor();
  const apply=async(p,part)=>{await p.locator('#articleImportApply').click();await preview(p,part);};
  const wallCount=p=>p.evaluate(()=>new Promise((resolve,reject)=>{
    const req=indexedDB.open('zx-wallpapers',1);req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{const db=req.result;const tx=db.transaction('images');const count=tx.objectStore('images').count();
      tx.oncomplete=()=>{db.close();resolve(count.result);};tx.onerror=()=>reject(tx.error);};
  }));
  const hold=(p)=>p.evaluate(k=>new Promise(ready=>{
    navigator.locks.request(k,()=>new Promise(done=>{window.releaseBackupTest=done;ready();}));
  }),key);
  const barrier=p=>p.evaluate(k=>navigator.locks.request(k,()=>{}),key);
  const queued=p=>p.waitForFunction(async k=>(await navigator.locks.query()).pending.some(x=>x.name===k),key);
  const waitSaved=async(p,r)=>{await p.locator('#articleSave').click();await p.waitForFunction(([k,r])=>JSON.parse(localStorage.getItem(k)).articles.some(x=>x.revision===r),[key,r]);};
  const download=async p=>{const event=p.waitForEvent('download');await p.locator('#articleExport').click();const d=await event;
    assert.equal(d.suggestedFilename(),'知行札记-文章草稿-v1.json');return fs.readFileSync(await d.path());};
  test('article backup: actual JSON download transfers only draft source to an empty separate profile, edits persist',async t=>{
    const {page}=await isolated(t), fresh=await isolated(t), b=fresh.page;
    const n=JSON.stringify([note('local-secret-6','合成私人笔记哨兵-6')]);await seed(page,n);
    const article=a('roundtrip');
    await set(page,[{...article,privateExtra:'合成扩展字段哨兵-6'}],{privateNotes:'不得导出'});
    await go(page,'#studio');
    const srcRaw=await raw(page);
    await page.locator('#wallSettings').click();
    await page.locator('#wallUpload').setInputFiles({name:'合成壁纸哨兵.webp',mimeType:'image/webp',buffer:fs.readFileSync(path.join(__dirname,'../dist/wallpapers/sakura.webp'))});
    await page.locator('.wall-item').filter({hasText:'合成壁纸哨兵.webp'}).waitFor();await page.locator('#wallClose').click();
    assert.equal(await wallCount(page),1);
    const bytes=await download(page), manifest=JSON.parse(bytes);
    assert.deepEqual(manifest,{format,version:1,articles:[article]});
    assert.equal(await read(page),n);assert.equal(await raw(page),srcRaw);
    assert.equal(await wallCount(b),0);assert.equal(await read(b),null);assert.equal(await raw(b),null);
    const origin=new URL(b.url()).origin, external=[];
    await fresh.context.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)return r.continue();external.push(r.request().url());return r.abort();});
    await go(b,'#studio');await input(b,bytes);await preview(b,'预计新增 1 篇');assert.equal(await raw(b),null);
    await apply(b,'导入完成');assert.deepEqual(JSON.parse(await raw(b)).articles,[article]);assert.equal(await read(b),null);
    await b.locator('#articleDraftList a').click();
    assert.equal(await b.locator('#articleTitle').inputValue(),article.title);
    assert.equal(await b.locator('#articleCategory').inputValue(),article.category);
    assert.equal(await b.locator('#articleSummary').inputValue(),article.summary);
    assert.equal(await b.locator('#articleSource').inputValue(),article.body.replaceAll('\r\n','\n'));
    await b.locator('#articleSummary').fill('恢复后编辑了摘要');await waitSaved(b,4);
    assert.equal(JSON.parse(await raw(b)).articles[0].body,article.body);
    await b.reload();assert.equal(await b.locator('#articleSummary').inputValue(),'恢复后编辑了摘要');
    await b.locator('#articleSource').fill('# 新正文\n\n**继续写**');await waitSaved(b,5);
    assert.equal(JSON.parse((await download(b)).toString()).articles[0].body,'# 新正文\n\n**继续写**');
    for(const hash of ['#articles','#archive','#home']){await go(b,hash);assert.ok(!(await b.locator('#content').innerText()).includes(article.title));}
    assert.deepEqual(external,[]);assert.equal(await wallCount(b),0);assert.equal(await read(b),null);
  });

  test('article backup: duplicate and same-ID conflict import does not even normalize local storage bytes',async t=>{
    const {page}=await isolated(t), orig=a('orig'), c=a('conflict');
    const before=JSON.stringify({version:1,articles:[orig,c]},null,2);
    await page.evaluate(([k,v])=>localStorage.setItem(k,v),[key,before]);
    await go(page,'#studio');
    const reordered=Object.fromEntries(Object.entries(orig).reverse());
    for(let i=0;i<2;i++){
      await input(page,file([reordered,{...c,category:c.category+'!'}]));
      await preview(page,'预计新增 0 篇，重复 1 篇，冲突 1 篇');await apply(page,'导入完成');
      assert.equal(await raw(page),before);
    }
  });
  test('article backup: incorrect file, encoding, duplicate IDs, mixed schemas or damaged target produce actionable no-write errors',async t=>{
    const {page}=await isolated(t), old=a('keep'), n=JSON.stringify([note('local-note-6')]);await seed(page,n);
    await set(page,[old]);const before=await raw(page);await go(page,'#compose/'+old.id);
    await page.locator('#articleSource').fill('未保存的编辑');
    for(const [bad,msg] of [[n,'私人笔记'],['{','有效的 JSON'],[Buffer.from([0xff]),'UTF-8'],['','非空'],[file([old,old]),'重复 ID'],[file([{...old,wallpaper:'no'}]),'未知字段'],[file([old]).replace('"version":1','"version":9'),'版本']]){
      await input(page,bad);await error(page,msg);assert.equal(await page.locator('#articleImportApply').isVisible(),false);
      assert.equal(await raw(page),before);assert.equal(await read(page),n);assert.equal(await page.locator('#articleSource').inputValue(),'未保存的编辑');
    }
    await page.locator('#articleExport').click();await error(page,'有未保存的输入');
    await page.evaluate(k=>localStorage.setItem(k,'{broken'),key);await input(page,file([a('valid')]));await error(page,'草稿库格式异常');
    assert.equal(await raw(page),'{broken');assert.equal(await page.locator('#articleSource').inputValue(),'未保存的编辑');
    await go(page,'#write');await page.locator('#draftImport').setInputFiles({name:'articles.json',mimeType:'application/json',buffer:Buffer.from(file([old]))});
    await page.locator('#draftImportStatus').filter({hasText:'文章草稿文件'}).waitFor();assert.equal(await read(page),n);
  });

  test('article backup: real storage quota failure is atomic, preserves typed editor and private bytes, retry works after freeing test space',async t=>{
    const {page}=await isolated(t), n=JSON.stringify([note('local-quota-6')]); await seed(page,n);
    const original=a('quota-old'), incoming={...a('quota-new'),body:'合成'.repeat(16000)};await set(page,[original]);
    const before=await raw(page);await go(page,'#compose/'+original.id);
    await page.locator('#articleSource').fill('失败后仍在');await input(page,file([incoming]));await preview(page,'预计新增 1 篇');
    const filled=await page.evaluate(()=>{let lo=0,hi=10*1024*1024;
      while(hi-lo>1){const mid=Math.floor((lo+hi)/2);try{localStorage.setItem('zx-synthetic-fill','x'.repeat(mid));lo=mid;}
        catch(e){if(e.name!=='QuotaExceededError')throw e;hi=mid;}}return lo;});
    assert.ok(filled>100000);await page.locator('#articleImportApply').click();await error(page,'空间不足');
    assert.equal(await raw(page),before);assert.equal(await read(page),n);
    assert.equal(await page.locator('#articleSource').inputValue(),'失败后仍在');
    await page.evaluate(()=>localStorage.removeItem('zx-synthetic-fill'));
    await input(page,file([incoming]));await preview(page,'预计新增 1 篇');await apply(page,'导入完成');
    assert.deepEqual(JSON.parse(await raw(page)).articles,[incoming,original]);
    assert.equal(await page.locator('#articleSource').inputValue(),'失败后仍在');
  });

  test('article backup: rechecks actual Web Lock state; concurrent conflict, duplicate, deleted and unrelated rows stay safe',async t=>{
    const {context,page}=await isolated(t), holder=await context.newPage();await go(holder,'#studio');
    const [first,second,dupe,conflict,newSame,unrelated]='abcdef'.split('').map(a);
    await set(page,[dupe,conflict]);await go(page,'#studio');
    const incoming=[first,second,dupe,{...conflict,title:'文件中的冲突稿'},newSame];
    await input(page,file(incoming));await preview(page,'预计新增 3 篇，重复 1 篇，冲突 1 篇');
    await hold(holder);await page.locator('#articleImportApply').click();await queued(holder);
    const winner={...first,summary:'右侧标签页最新版'};
    await set(holder,[winner,newSame,unrelated]);await holder.evaluate(()=>window.releaseBackupTest());
    await preview(page,'新增 1 篇，重复 1 篇，冲突 1 篇，因其他标签页删除而跳过 2 篇');
    assert.deepEqual(JSON.parse(await raw(page)).articles,[second,winner,newSame,unrelated]);
  });
  test('article backup: cancelling or leaving a queued restore never writes; rapid back and real editor input survive',async t=>{
    const {context,page}=await isolated(t), holder=await context.newPage();await go(holder,'#studio');
    await go(page,'#compose');await page.locator('#articleSource').fill('保留这段未保存内容');
    for(const mode of ['cancel','leave','fastback']){
      await hold(holder);await input(page,file([a(mode)]));await preview(page,'预计新增 1 篇');
      await page.locator('#articleImportApply').click();await queued(holder);
      if(mode==='cancel'){await page.locator('#articleImportCancel').click();await preview(page,'已取消');}
      if(mode==='leave'){await page.locator('a.back[href="#studio"]').click();await page.locator('#articleDraftList').waitFor();}
      if(mode==='fastback'){await page.evaluate(()=>{document.querySelector('a.back[href="#studio"]').click();history.back();});await page.waitForURL(/#compose$/);}
      await holder.evaluate(()=>window.releaseBackupTest());await barrier(holder);assert.equal(await raw(page),null);
      if(mode==='leave') await page.goBack();
      assert.equal(await page.locator('#articleSource').inputValue(),'保留这段未保存内容');
    }
  });
  test('article backup: returning from studio retains unsaved fields against original revision after another tab changes or deletes article',async t=>{
    const {context,page}=await isolated(t), other=await context.newPage();await go(other,'#studio');
    for(const deleted of [false,true]){
      const old=a(deleted?'deleted':'edited'), winner={...old,title:'其他标签页新版本',revision:4};
      await set(page,[old]);await go(page,'#compose/'+old.id);
      await page.locator('#articleTitle').fill('本页未保存标题');await page.locator('#articleSource').fill('本页正文\n**未保存**');
      await page.locator('a.back[href="#studio"]').click();await page.locator('#articleDraftList').waitFor();
      await set(other,deleted?[]:[winner]);await page.goBack();
      assert.equal(await page.locator('#articleTitle').inputValue(),'本页未保存标题');assert.equal(await page.locator('#articleSource').inputValue(),'本页正文\n**未保存**');
      await page.locator('#studioError').filter({hasText:'其他标签页'}).waitFor();
      await page.locator('#articleSave').click();await page.locator('#articleSave:not([disabled])').waitFor();
      assert.deepEqual(JSON.parse(await raw(page)).articles,deleted?[]:[winner]);
    }
  });
  test('article backup: missing Web Locks refuses restore and preserves previewed file and unsaved input',async t=>{
    const {page}=await isolated(t);await go(page,'#compose');await page.locator('#articleTitle').fill('本轮未保存');
    await input(page,file([a('nolocks')]));await preview(page,'预计新增 1 篇');
    await page.evaluate(()=>Object.defineProperty(navigator,'locks',{value:undefined}));
    await page.locator('#articleImportApply').click();await error(page,'Web Locks');
    assert.equal(await raw(page),null);assert.equal(await page.locator('#articleTitle').inputValue(),'本轮未保存');
  });
};
