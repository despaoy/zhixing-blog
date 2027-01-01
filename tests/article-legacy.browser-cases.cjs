// #24: all profiles, manuscripts, old and new writes are synthetic/local.
'use strict';
const fs=require('node:fs'),crypto=require('node:crypto'),os=require('node:os'),path=require('node:path');
const {chromium}=require('playwright');
const {readRaw,writeRaw}=require('./draft-idb-probe.cjs');
const {installLegacy}=require('./legacy-dist.cjs');
const key='zx-article-drafts-v1', kNote='zx-drafts';
const item=(id,body)=>({id:'pub-'+id,title:'同名 🪴',category:'研究',summary:'摘要',body,revision:3,updated:'2026-12-21'});
const raw=(a,tag)=>JSON.stringify({version:1,articles:a,extension:tag},null,2);
const portable=a=>Object.fromEntries(['id','title','category','summary','body','revision','updated'].map(k=>[k,a[k]]));
const file=arr=>Buffer.from(JSON.stringify({format:'zhixing.article-drafts',version:1,articles:arr.map(portable)}));
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
async function dl(p,id){const ev=p.waitForEvent('download');await p.locator('#'+id).click();const d=await ev;return {name:d.suggestedFilename(),data:fs.readFileSync(await d.path())};}
const select=(p,id,buffer,name='selected.json')=>p.locator('#'+id).setInputFiles({name,mimeType:name.endsWith('.md')?'text/markdown':'application/json',buffer});
const local=p=>p.evaluate(k=>localStorage.getItem(k),key);
async function install(p,cur,old){
 await writeRaw(p,key,cur);
 await p.evaluate(([k,v,n])=>{localStorage.setItem(k,v);localStorage.setItem(n,'PRIVATE-NOTE-SENTINEL')},[key,old,kNote]);
}
const counts=(p,s)=>p.locator('#articleLegacyStatus').filter({hasText:s}).waitFor();
async function both(p,cur,old){return [await readRaw(p,key)===cur,await local(p)===old];}
module.exports=({test,assert,isolated,go,getOrigin})=>{
 test('article legacy: separate exact snapshots, cancel, only-add and chosen same-ID source as independent Markdown draft',async t=>{
  const {page:p,context}=await isolated(t);
  const shared=item('same','正文一致'),current={...item('conflict','当前稿'),x:1},only=item('current','只在当前');
  await p.setViewportSize({width:320,height:740});
  const oldBody='\ufeff旧稿 中🪴\r\n\r\n $a_b$\n尾  ',conflict={...item('conflict',oldBody),revision:current.revision,x:2},orphan=item('old','旧稿新增');
  const currentRows=[current,only,shared],oldRows=[shared,orphan,conflict];
  const c=raw(currentRows,'current extension'),l=raw(oldRows,'old extension');await install(p,c,l);await go(p,'#studio');await p.reload();
  await counts(p,'仅旧版有 1 篇，同 ID 同内容 1 篇，同 ID 冲突 1 篇，仅当前版有 1 篇');
  assert.equal(await p.locator('#articleDraftList a').count(),3);assert.equal(await p.locator('#articleDraftList a[href="#compose/pub-old"]').count(),0);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'narrow rescue controls must fit');
  const cb=await dl(p,'articleCurrentBackup'),lb=await dl(p,'articleLegacyBackup');
  assert.ok(!cb.data.includes('PRIVATE-NOTE-SENTINEL'));assert.notEqual(cb.name,lb.name);assert.deepEqual(cb.data,file(currentRows));assert.deepEqual(lb.data,file(oldRows));
  const cr=await dl(p,'articleCurrentRaw'),lr=await dl(p,'articleLegacyRaw');assert.notEqual(cr.name,lr.name);assert.equal(cr.data.toString(),c);assert.equal(lr.data.toString(),l);
  assert.deepEqual(await both(p,c,l),[true,true]);
  await select(p,'articleImport',lb.data);await p.locator('#articleBackupStatus').filter({hasText:'预计新增 1 篇，重复 1 篇，冲突 1 篇'}).waitFor();
  await p.locator('#articleImportCancel').click();assert.deepEqual(await both(p,c,l),[true,true]);
  // The import cannot override a newly arrived conflicting canonical row
  // even if its ID had been approved as missing in the first preview.
  await select(p,'articleImport',lb.data);await p.locator('#articleImportApply').waitFor();
  const other=await context.newPage();await go(other,'#studio');const race={...orphan,body:'另一新版先保存'};
  await select(other,'articleImport',file([race]));await other.locator('#articleImportApply').click();await other.locator('#articleBackupStatus').filter({hasText:'导入完成'}).waitFor();
  const afterRace=await readRaw(other,key);
  await p.locator('#articleImportApply').click();await p.locator('#articleBackupStatus').filter({hasText:'新增 0 篇，重复 1 篇，冲突 2 篇'}).waitFor();
  assert.deepEqual(await both(p,afterRace,l),[true,true]);
  await p.locator('#articleLegacyPick').selectOption(conflict.id);const md=await dl(p,'articleLegacyMarkdown');
  assert.deepEqual(md.data,Buffer.from(oldBody));await select(p,'mdFile',md.data,md.name);await p.locator('#mdApply').click();
  await p.locator('#mdOpen').waitFor();await p.reload();const actual=JSON.parse(await readRaw(p,key));
  const copy=actual.articles.find(x=>x.body===oldBody);assert.ok(copy);assert.ok(![...currentRows,...oldRows].some(x=>x.id===copy.id));assert.equal(copy.revision,1);
  assert.deepEqual(actual.articles.filter(x=>x.id!==copy.id),JSON.parse(afterRace).articles);assert.deepEqual(actual.articles.find(x=>x.id===current.id),current);
  assert.equal(await local(p),l);assert.equal(await p.evaluate(k=>localStorage.getItem(k),kNote),'PRIVATE-NOTE-SENTINEL');
  t.diagnostic(JSON.stringify({currentRawSHA256:sha(c),legacyRawSHA256:sha(l),portableCurrentSHA256:sha(cb.data),portableLegacySHA256:sha(lb.data),preservedConflictRevision:current.revision,independentRevision:copy.revision}));
 });
 test('article legacy: invalid JSON including lone surrogate preserves raw code units; canonical corruption does not adopt valid legacy',async t=>{
  const {page:p}=await isolated(t),entry=item('a','保留'),c=raw([entry],'canonical'),bad=' \r\n{"坏 🪴\ud800';await install(p,c,bad);
  await go(p,'#studio');await counts(p,'旧版副本格式损坏或不受支持');
  assert.ok(await p.locator('#articleLegacyBackup').isHidden());assert.ok(await p.locator('#articleLegacyChoice').isHidden());
  const old=await dl(p,'articleLegacyRaw');assert.match(old.name,/utf16le\.bin/);assert.ok(old.data.equals(Buffer.from(bad,'utf16le')));
  assert.equal((await dl(p,'articleCurrentRaw')).data.toString(),c);assert.deepEqual(await both(p,c,bad),[true,true]);
  await install(p,'[broken current]',c);await p.reload();await counts(p,'当前库格式损坏');
  assert.ok(await p.locator('#articleCurrentBackup').isHidden());assert.equal((await dl(p,'articleRaw')).data.toString(),'[broken current]');
  const portableOld=await dl(p,'articleLegacyBackup');assert.deepEqual(portableOld.data,file([entry]));
  await select(p,'articleImport',portableOld.data);await p.locator('#articleBackupError').filter({hasText:'草稿库格式异常'}).waitFor();
  assert.deepEqual(await both(p,'[broken current]',c),[true,true]);
 });
 test('article legacy: identical, formatting-only and inaccessible legacy stay distinct; never show stale old text in catalogue',async t=>{
  const {page:p}=await isolated(t),c=raw([item('a','保留正文')],'字段');await install(p,c,c);await go(p,'#studio');
  await counts(p,'原始内容完全相同');assert.deepEqual(await both(p,c,c),[true,true]);
  const x=JSON.stringify(JSON.parse(c));await p.evaluate(([k,v])=>localStorage.setItem(k,v),[key,x]);await p.reload();
  await counts(p,'原始内容不同');await counts(p,'仅旧版有 0 篇，同 ID 同内容 1 篇，同 ID 冲突 0 篇，仅当前版有 0 篇');assert.deepEqual(await both(p,c,x),[true,true]);
  await p.addInitScript(k=>{const get=Storage.prototype.getItem;Storage.prototype.getItem=function(n){if(n===k&&this===localStorage)throw new DOMException('blocked','SecurityError');return get.apply(this,arguments)}},key);
  await p.reload();await counts(p,'无法读取旧版副本');assert.ok(await p.locator('#articleLegacyRaw').isHidden());assert.deepEqual((await dl(p,'articleCurrentBackup')).data,file([item('a','保留正文')]));
  await go(p,'#articles');await p.getByRole('heading',{name:'全部文章',exact:true}).waitFor();assert.equal(await p.locator('#articleLegacyRecovery').count(),0);
 });
 test('article legacy: delayed notification cannot silently download the wrong old revision',async t=>{
  const {page:p}=await isolated(t),c=raw([item('c','当前')],'x'),first=raw([item('o','旧 A')],'A'),second=raw([item('o','旧 B')],'B');
  await install(p,c,first);await go(p,'#studio');await counts(p,'仅旧版有 1 篇');
  // Same-renderer localStorage changes do NOT dispatch a storage event.
  // This models a notification not yet observed without faking any read.
  await p.evaluate(([k,v])=>localStorage.setItem(k,v),[key,second]);
  // Page.evaluate(click) avoids an unrelated activation refresh in this check.
  const downloads=[];p.on('download',d=>downloads.push(d));
  await p.locator('#articleLegacyRaw').evaluate(e=>e.click());await p.locator('#articleRescueResult').filter({hasText:'核对期间数据有变化'}).waitFor();
  assert.equal(downloads.length,0);const saved=await dl(p,'articleLegacyRaw');assert.equal(saved.data.toString(),second);
  assert.deepEqual(await both(p,c,second),[true,true]);
 });
 test('article legacy: real quota abort and missing locks preserve both snapshots; retry restores only the eligible old ID',async t=>{
  const same=item('s','当前'),oldSide={...same,body:'旧版'};
  // Below the legacy localStorage limit: distinct, hard-to-compress synthetic bytes.
  const newRow=item('old',crypto.createHash('shake256',{outputLength:2350000}).update('synthetic-quota-24').digest('base64'));
  const c=raw([same],'only current'),l=raw([oldSide,newRow],'old state');
  // A warm renderer can reuse a prior quota reservation. Setting a cap before
  // initial writes can also reject Edge's initial DB allocation, not the import.
  // Persist both fixtures without a cap; close the *whole browser process*;
  // reopen that same isolated profile before applying the real origin override.
  const profile=fs.mkdtempSync(path.join(os.tmpdir(),'zx-article-quota-'));
  const launch=()=>chromium.launchPersistentContext(profile,{
    executablePath:process.env.CHROMIUM_PATH||undefined,headless:true
  });
  let ctx;
  t.after(async()=>{
    try{await ctx?.close()}
    finally{fs.rmSync(profile,{recursive:true,force:true,maxRetries:8,retryDelay:100})}
  });
  const open=async()=>{
    ctx=await launch();const page=ctx.pages()[0]||await ctx.newPage();
    await page.goto(getOrigin()+'/#about');return page;
  };
  const assertInitial=async p=>{
    assert.deepEqual(await both(p,c,l),[true,true]);
    assert.equal(await p.evaluate(k=>localStorage.getItem(k),kNote),'PRIVATE-NOTE-SENTINEL');
  };
  let p=await open();
  await install(p,c,l);await assertInitial(p);
  await ctx.close();ctx=null;
  p=await open();await assertInitial(p);
  await go(p,'#studio');await counts(p,'同 ID 冲突 1 篇');
  const chosen=(await dl(p,'articleLegacyBackup')).data;
  assert.deepEqual(chosen,file([oldSide,newRow]));
  const quota=await p.context().newCDPSession(p),origin=new URL(p.url()).origin;
  const before=await quota.send('Storage.getUsageAndQuota',{origin});
  assert.equal(before.overrideActive,false);
  let limited,trace;
  // Only observe native transaction completion/abort; never abort, throw,
  // replace a result, supply a fake error, or change an IDB method's arguments.
  await p.evaluate(k=>{
    window.quotaTrace=[];
    const transaction=IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction=function(...args){
      const tx=transaction.apply(this,args);
      if(this.name===k+'-tx-v1'&&tx.mode==='readwrite'){
        tx.addEventListener('complete',()=>quotaTrace.push({event:'complete'}),{once:true});
        tx.addEventListener('abort',()=>quotaTrace.push({event:'abort',error:tx.error?.name||null}),{once:true});
      }
      return tx;
    };
  },key);
  try{
    await quota.send('Storage.overrideQuotaForOrigin',{origin,quotaSize:1});
    limited=await quota.send('Storage.getUsageAndQuota',{origin});
    assert.equal(limited.overrideActive,true);assert.equal(limited.quota,1);
    // Preview is readable, and no mutation has happened yet.
    await select(p,'articleImport',chosen);
    await p.locator('#articleBackupStatus').filter({hasText:'预计新增 1 篇，重复 0 篇，冲突 1 篇'}).waitFor();
    await assertInitial(p);assert.deepEqual(await p.evaluate(()=>quotaTrace),[]);
    await p.locator('#articleImportApply').click();
    await p.locator('#articleBackupError').filter({hasText:'空间不足'}).waitFor({timeout:12000}).catch(async e=>{
      throw Error('Expected real storage refusal; status='+await p.locator('#articleBackupStatus').innerText()+' error='+await p.locator('#articleBackupError').innerText()+' native='+JSON.stringify(await p.evaluate(()=>quotaTrace)));
    });
    trace=await p.evaluate(()=>quotaTrace);
    assert.deepEqual(trace,[{event:'abort',error:'QuotaExceededError'}]);
    await assertInitial(p);
  }finally{
    await quota.send('Storage.overrideQuotaForOrigin',{origin});
    const restored=await quota.send('Storage.getUsageAndQuota',{origin});
    assert.equal(restored.overrideActive,false);
    await quota.detach();
  }
  await p.evaluate(()=>Object.defineProperty(navigator,'locks',{value:undefined,configurable:true}));
  await select(p,'articleImport',chosen);await p.locator('#articleImportApply').click();
  await p.locator('#articleBackupError').filter({hasText:'缺少 Web Locks'}).waitFor();
  assert.deepEqual(await p.evaluate(()=>quotaTrace),trace,'no-lock refusal must not start another write transaction');
  await assertInitial(p);
  await p.reload();await select(p,'articleImport',chosen);await p.locator('#articleImportApply').click();
  await p.locator('#articleBackupStatus').filter({hasText:'导入完成（按最新草稿核对）：新增 1 篇，重复 0 篇，冲突 1 篇'}).waitFor();
  const actual=JSON.parse(await readRaw(p,key));assert.deepEqual(actual.articles,[newRow,same]);
  assert.equal(actual.extension,'only current');assert.equal(await local(p),l);
  assert.equal(await p.evaluate(k=>localStorage.getItem(k),kNote),'PRIVATE-NOTE-SENTINEL');
  t.diagnostic(JSON.stringify({coldProfile:true,initialCanonicalBytes:Buffer.byteLength(c),initialLegacyBytes:Buffer.byteLength(l),currentSHA256:sha(c),legacySHA256:sha(l),backupSHA256:sha(chosen),initialUsage:before.usage,quotaBytes:limited.quota,nativeTransactions:trace,afterRetryRows:actual.articles.length}));
 });
 if(process.env.LEGACY_DIST)test('article legacy: genuine pre-transaction tab writes after retirement alongside true current authoring; recover both without merging',async t=>{
  const {page:newer,context}=await isolated(t),old=await context.newPage();await installLegacy(old,process.env.LEGACY_DIST);
  const fill=async(p,title,body)=>{await p.locator('#articleTitle').fill(title);await p.locator('#articleSource').fill(body)};
  const saveNew=async p=>{await p.locator('#articleSave').click();await p.waitForURL(/#compose\/pub-/,{timeout:12000}).catch(async e=>{throw Error('Old/new save not navigated: '+p.url()+' '+await p.locator('#studioStatus').innerText()+' '+await p.locator('#studioError').innerText()+' title='+await p.locator('#articleTitle').inputValue()+' body='+await p.locator('#articleSource').inputValue())});await p.locator('#articleSource').waitFor()};
  const edit=async (p,body)=>{await p.locator('#articleSource').fill(body);await p.locator('#articleSave').click();await p.locator('#studioStatus').filter({hasText:'已保存到当前入口'}).waitFor()};
  await go(old,'#compose');await fill(old,'共同原稿','起点');await saveNew(old);const original=JSON.parse(await local(old)).articles[0];
  const beforeUpgrade=await dl(old,'articleExport');await go(old,'#compose');await fill(old,'旧页未存稿','忘记刷新的旧页');
  await go(newer,'#compose/'+original.id);await edit(newer,'当前权威版本');assert.equal(await local(newer),null);
  await go(newer,'#compose');await fill(newer,'新版独立稿','迁移后的另一次保存');await Promise.all([saveNew(old),saveNew(newer)]);
  let ls=JSON.parse(await local(old)).articles;const orphan=ls[0];assert.equal(ls.length,1);assert.equal(orphan.body,'忘记刷新的旧页');
  // With normal retirement the old editor no longer has the original ID.
  // On the *actual old site*, reimport the saved pre-upgrade export and edit it:
  // an independently saved same-ID divergence, not a hand-written payload.
  await go(old,'#studio');await select(old,'articleImport',beforeUpgrade.data);await old.locator('#articleImportApply').click();await old.locator('#articleBackupStatus').filter({hasText:'导入完成'}).waitFor();
  await go(old,'#compose/'+original.id);await edit(old,'旧版也编辑了共同原稿');await old.close();
  const currentRaw=await readRaw(newer,key),legacyRaw=await local(newer);const now=JSON.parse(currentRaw).articles,then=JSON.parse(legacyRaw).articles;
  assert.equal(now.find(x=>x.id===original.id).revision,2);assert.equal(then.find(x=>x.id===original.id).revision,2);
  await go(newer,'#studio');await newer.reload();await counts(newer,'仅旧版有 1 篇，同 ID 同内容 0 篇，同 ID 冲突 1 篇，仅当前版有 1 篇');
  assert.equal((await dl(newer,'articleCurrentRaw')).data.toString(),currentRaw);assert.equal((await dl(newer,'articleLegacyRaw')).data.toString(),legacyRaw);
  assert.deepEqual((await dl(newer,'articleCurrentBackup')).data,file(now));const oldJSON=(await dl(newer,'articleLegacyBackup')).data;assert.deepEqual(oldJSON,file(then));
  await select(newer,'articleImport',oldJSON);await newer.locator('#articleImportApply').click();await newer.locator('#articleBackupStatus').filter({hasText:'新增 1 篇，重复 0 篇，冲突 1 篇'}).waitFor();
  await newer.reload();const end=JSON.parse(await readRaw(newer,key));assert.deepEqual(end.articles,[orphan,...now]);assert.equal(await local(newer),legacyRaw);
  t.diagnostic(JSON.stringify({pretransaction:'ad9e878',common:original.id,currentOriginalRevision:2,oldOriginalRevision:2,currentRows:now.length,oldRows:then.length,afterRecovery:end.articles.length,rawCurrentSHA256:sha(currentRaw),rawLegacySHA256:sha(legacyRaw)}));
 });
};
