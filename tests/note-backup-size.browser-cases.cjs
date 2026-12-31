// Issue #10: real browser storage, a real download and independent profiles.
// All fixtures are synthetic. Keep multi-MiB files local rather than base64-encoding over CDP.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
module.exports=({test,assert,isolated,go,note,read,seed,selectBackup,importStatus})=>{
  const MiB=1024*1024,articleKey='zx-article-drafts-v1';
  const article={id:'pub-isolated',title:'合成文章哨兵',category:'仅文章',summary:'',body:'不得出现在私人备份',revision:1,updated:'2026-01-01T12:00:00.000Z'};
  const articleStore=JSON.stringify({version:1,articles:[article]});
  const articleFile=JSON.stringify({format:'zhixing.article-drafts',version:1,articles:[article]});
  const articleRaw=p=>p.evaluate(k=>localStorage.getItem(k),articleKey);
  const seedArticle=p=>p.evaluate(([k,v])=>localStorage.setItem(k,v),[articleKey,articleStore]);
  const temp=t=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zx-synthetic-notes-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));return path.join(dir,'notes.json');};

  test('private backup size: actual saved Chinese array restores intact into a fresh profile; article and private stores stay separate',async t=>{
    const file=temp(t),{page:source}=await isolated(t);
    const notes=[1,2,3].map(i=>({...note('local-size-'+i),body:'  \r\n'+'测'.repeat(600000)+'🗒️'+i+'\n ',legacy:{list:[i,'  保留字段  ']}}));
    const compact=JSON.stringify(notes);
    await seedArticle(source);await seed(source,compact);await go(source,'#write');
    assert.equal(await read(source),compact); // actually writable, not an assumed quota
    const event=source.waitForEvent('download');await source.locator('#export').click();const download=await event;
    assert.equal(download.suggestedFilename(),'知行札记-本地笔记.json');
    await download.saveAs(file);
    const bytes=fs.readFileSync(file);assert.ok(bytes.length>5*MiB);
    t.diagnostic(`Synthetic private store: ${compact.length} UTF-16 code units; actual UTF-8 download: ${bytes.length} bytes.`);
    assert.equal(bytes.toString('utf8'),compact);assert.equal(await articleRaw(source),articleStore);

    const {page}=await isolated(t);await seedArticle(page);await go(page,'#write');assert.equal(await read(page),null);
    // Neither a truncated multi-MiB file nor the other feature's valid envelope can add a prefix.
    const broken=file+'.broken';fs.writeFileSync(broken,bytes.subarray(0,-1));
    for(const invalid of [broken,Buffer.from(articleFile)]){
      assert.equal(await selectBackup(page,invalid,true),undefined);
      assert.match(await importStatus(page).textContent(),/导入失败/);
      assert.equal(await read(page),null);assert.equal(await articleRaw(page),articleStore);
    }
    assert.match(await selectBackup(page,file,true),/新增 3 篇/);
    await page.reload();assert.equal(await read(page),compact);
    assert.equal(await articleRaw(page),articleStore);
    // Trying the real private download at the article entrance must not change either database.
    await go(page,'#studio');await page.locator('#articleImport').setInputFiles(file);
    await page.locator('#articleBackupError').filter({hasText:'不接受笔记 JSON 数组'}).waitFor();
    assert.equal(await read(page),compact);assert.equal(await articleRaw(page),articleStore);
  });

  test('private backup size: valid legacy JSON at old and new byte edges; oversized file rejected before read',async t=>{
    const file=temp(t),{page}=await isolated(t);
    const original=note('local-existing-size');await seed(page,JSON.stringify([original]));await seedArticle(page);await go(page,'#write');
    const seen=[original];
    // Padding is legal JSON whitespace, so the exact file ceiling is tested independently of storage quota.
    await page.evaluate(()=>{window.noteFileReads=0;const read=Blob.prototype.arrayBuffer;Blob.prototype.arrayBuffer=function(){window.noteFileReads++;return read.call(this)};});
    for(const size of [5*MiB-1,5*MiB,5*MiB+1,32*MiB-1,32*MiB,32*MiB+1]){
      const next={...note('local-size-'+size),body:'换行\r\n与 UTF-8 🧪'},head=Buffer.from(JSON.stringify([next],null,2));
      const bytes=Buffer.alloc(size,32);head.copy(bytes);fs.writeFileSync(file,bytes);
      const before=await page.evaluate(()=>window.noteFileReads);
      const prompt=await selectBackup(page,file,true);
      if(size<=32*MiB){
        assert.match(prompt,/新增 1 篇/);assert.match(await importStatus(page).textContent(),/导入完成/);
        assert.equal(await page.evaluate(()=>window.noteFileReads),before+1);seen.unshift(next);
      }else{
        assert.equal(prompt,undefined);assert.match(await importStatus(page).textContent(),/32 MiB/);
        assert.equal(await page.evaluate(()=>window.noteFileReads),before);
      }
      assert.equal(await read(page),JSON.stringify(seen));assert.equal(await articleRaw(page),articleStore);
    }
  });

  test('private backup size: actual target quota prevents the whole merge, then the identical file can be retried',async t=>{
    const {page}=await isolated(t),file=temp(t);
    const old=note('local-unchanged'),add=[note('local-small-first'),{...note('local-quota-large'),body:'测'.repeat(1800000)}];
    const before=JSON.stringify([old],null,2);await seed(page,before);await seedArticle(page);await go(page,'#write');
    // Fill only a synthetic auxiliary key to the actual maximum this profile accepts.
    // Unique key + binary search, no mocked quota or hard-coded browser allowance.
    const occupied=await page.evaluate(()=>{
      let lo=0,hi=1;const put=n=>{try{localStorage.setItem('test-quota-pad','x'.repeat(n));return true}catch(e){if(e.name==='QuotaExceededError')return false;throw e}};
      while(hi<=16*1024*1024&&put(hi)){lo=hi;hi*=2}
      if(hi>16*1024*1024)throw Error('Fixture expects <=16 Mi UTF-16 units of writable storage');
      while(lo+1<hi){const mid=Math.floor((lo+hi)/2);if(put(mid))lo=mid;else hi=mid;}
      return localStorage.getItem('test-quota-pad').length;
    });
    assert.ok(occupied>0);fs.writeFileSync(file,JSON.stringify(add,null,2));assert.ok(fs.statSync(file).size>5*MiB);
    t.diagnostic(`Synthetic filler reached ${occupied} UTF-16 code units before merge; retry file: ${fs.statSync(file).size} bytes.`);
    assert.match(await selectBackup(page,file,true),/新增 2 篇/);
    assert.match(await importStatus(page).textContent(),/导入失败/);
    await page.getByRole('alert').filter({hasText:'空间不足'}).waitFor();
    assert.equal(await read(page),before);assert.equal(await articleRaw(page),articleStore);
    // Only the synthetic test filler is removed; existing user-facing data remains intact.
    await page.evaluate(()=>localStorage.removeItem('test-quota-pad'));
    assert.match(await selectBackup(page,file,true),/新增 2 篇/);
    assert.match(await importStatus(page).textContent(),/导入完成/);
    await page.reload();assert.equal(await read(page),JSON.stringify([...add,old]));assert.equal(await articleRaw(page),articleStore);
  });
};
