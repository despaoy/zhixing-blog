// Issue #34. Independent commit inspection; anonymous, disposable profiles only.
'use strict';
const fs=require('node:fs'),{readRaw,writeRaw,setQuota,waitQueue}=require('./draft-idb-probe.cjs');
const key='zx-article-drafts-v1',notes='zx-drafts',id='pub-original';
const original={id,title:'合成同名稿',category:'研究',summary:'最初的摘要',body:'\ufeff# 合成\r\n公式 $x$\r末行\n',revision:4,updated:'2026-12-01',extra:{flag:true}};
const twin={...original,id:'pub-twin',body:'同名但不是来源',extra:{flag:false}};
const mine={title:original.title,category:' 试验 · 私域 ',summary:'草稿专用摘要-34',body:'# 我的待保存版-34\n\n```\n<img src="/must-not-load-34">\n```\n'};
const bag=articles=>JSON.stringify({version:1,articles,rootExtra:34});
const privateRaw=JSON.stringify([{id:'local-34',title:'合成私簿',body:'笔记专用-34',category:'测试',summary:'',tags:[],date:'2026-12-02',local:true}]);
const fields={title:'#articleTitle',category:'#articleCategory',summary:'#articleSummary',body:'#articleSource'};
const confirm='#articleDiffForkConfirm', notice=(p,sel,words)=>p.locator(sel).filter({hasText:words}).waitFor();
const ready=p=>p.locator(confirm+':not([disabled])').waitFor();
const open=async p=>{await p.locator('#articleCompare').click();await ready(p);};
const download=async(p,selector)=>{const [f]=await Promise.all([p.waitForEvent('download'),p.locator(selector).click()]);return fs.readFileSync(await f.path(),'utf8');};
const projection=a=>Object.fromEntries(['id','title','category','summary','body','revision','updated'].map(k=>[k,a[k]]));
const rows=async p=>JSON.parse(await readRaw(p,key)).articles;
const hold=p=>p.evaluate(k=>new Promise(held=>{navigator.locks.request(k,()=>new Promise(done=>{window.release34=done;held();}));}),key);
const release=p=>p.evaluate(k=>{release34();return navigator.locks.request(k,()=>{});},key);
module.exports=({test,assert,getBrowser,getOrigin})=>{
  async function context(t,width=320){
    const ctx=await getBrowser().newContext({viewport:{width,height:830},serviceWorkers:'block'}),requests=[],errors=[];
    await ctx.addInitScript(origin=>{if(location.origin===origin && !localStorage.getItem('zx-wall-state'))localStorage.setItem('zx-wall-state',JSON.stringify({id:'manga',auto:false}));},getOrigin());
    ctx.on('page',p=>p.on('pageerror',err=>errors.push(String(err))));
    await ctx.route('**/*',r=>{const req=r.request(),u=new URL(req.url());requests.push([u.pathname,u.search,req.method(),req.postData()]);
      if(u.origin!==getOrigin() || u.search || req.method()!=='GET' || req.postData()!==null){errors.push('unexpected network '+u.pathname);return r.abort();}
      return r.continue();});
    t.after(async()=>{await ctx.close();assert.deepEqual(errors,[]);});return {ctx,requests};
  }
  async function setup(t,{width,legacy=false,metadataOnly=false}={}){
    const {ctx,requests}=await context(t,width),p=await ctx.newPage(),other=await ctx.newPage();
    await p.goto(getOrigin());await p.evaluate(([k,s])=>localStorage.setItem(k,s),[notes,privateRaw]);
    const raw=bag([twin,original]);
    if(legacy)await p.evaluate(([k,s])=>localStorage.setItem(k,s),[key,raw]);else await writeRaw(p,key,raw);
    const route=getOrigin()+'/#compose/'+id;await Promise.all([p.goto(route),other.goto(route)]);
    await other.locator('#articleSource').waitFor();
    for(const [k,selector] of Object.entries(fields))if(k!=='body'||!metadataOnly)await p.locator(selector).fill(mine[k]);
    await p.evaluate(k=>{
      window.puts34=[];const put=IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put=function(...args){if(this.transaction.db.name===k+'-tx-v1'){
        const rec={complete:false,error:null};puts34.push(rec);
        this.transaction.addEventListener('complete',()=>{rec.complete=true;},{once:true});
        this.transaction.addEventListener('abort',()=>{rec.error=this.transaction.error?.name||'AbortError';},{once:true});
      }return put.apply(this,args);};
    },key);
    return {p,other,ctx,requests};
  }
  async function modify(p,body='另一页成功保存的版本'){
    await p.locator('#articleSource').fill(body);await p.locator('#articleSave').click();
    await notice(p,'#studioStatus','已保存到当前入口');
  }
  async function receipt(p){
    await notice(p,'#studioStatus','已另存为独立新稿');const next=new URL(p.url()).hash.slice(9);
    assert.notEqual(next,id);assert.notEqual(next,twin.id);assert.match(next,/^pub-[a-z0-9-]+$/);
    assert.ok((await p.locator('#studioStatus').innerText()).includes(next));return next;
  }
  async function exportAndRestore(t,p,newId,expected,width){
    const raw=await download(p,'#articleExport'),back=JSON.parse(raw);
    assert.deepEqual(back.articles,expected.map(projection));assert.ok(!raw.includes('笔记专用-34'));
    const {ctx}=await context(t,width),dst=await ctx.newPage();await dst.goto(getOrigin()+'/#studio');
    await dst.locator('#articleImport').setInputFiles({name:'合成本地备份.json',mimeType:'application/json',buffer:Buffer.from(raw)});
    await notice(dst,'#articleBackupStatus','预计新增 '+expected.length+' 篇');await dst.locator('#articleImportApply').click();
    await notice(dst,'#articleBackupStatus','导入完成');
    await dst.reload();const card=dst.locator('#articleDraftList a[href="#compose/'+newId+'"]');await card.waitFor();
    assert.ok((await card.innerText()).includes(newId));await card.click();
    const saved=expected.find(a=>a.id===newId);
    for(const [k,selector] of Object.entries(fields))assert.equal(await dst.locator(selector).inputValue(),saved[k].replace(/\r\n?/g,'\n'));
    assert.equal(await download(dst,'#articleMarkdown'),saved.body);assert.equal(await readRaw(dst,notes),null);
  }
  for(const [width,deleted] of [[320,false],[1280,true]])test('article fork: '+width+' '+(deleted?'removed source':'remote save')+'; exact new ID, reload, portable restore and isolated surfaces',async t=>{
    const {p,other,requests}=await setup(t,{width,metadataOnly:deleted});const start=requests.length;
    if(deleted){
      // No delete button in this studio: a separate renderer commits the removal
      // to the real database; the normal BroadcastChannel notification follows.
      await writeRaw(other,key,bag([twin]));
      // First two generated candidates collide with the removed ID and a live twin.
      await p.evaluate(()=>{const seq=['original','twin','valid-copy'];crypto.randomUUID=()=>seq.shift()||'fallback';});
    }else await modify(other);
    const before=await rows(other);await open(p);
    const screen=await p.locator('#articleDiffAuthority').innerText();
    assert.match(screen,deleted?/已从本机库删除/:/其他页面已修改/);assert.ok(await p.locator('#articleDiffRows li').count());
    await p.locator(confirm).focus();await p.keyboard.press('Enter');
    const newId=await receipt(p),saved=await rows(p),a=saved[0];assert.equal(a.id,newId);
    assert.deepEqual(saved.slice(1),before);assert.equal(a.revision,1);assert.deepEqual(Object.keys(a).sort(),Object.keys(projection(a)).sort());assert.ok(Number.isFinite(Date.parse(a.updated)));
    for(const k of Object.keys(fields))assert.equal(a[k],k==='body'&&deleted?original.body:mine[k]);
    if(deleted)assert.equal(newId,'pub-valid-copy');
    assert.deepEqual(await p.evaluate(()=>puts34),[{complete:true,error:null}]);
    assert.equal(JSON.parse(await readRaw(p,key)).rootExtra,34);
    assert.equal(await readRaw(other,notes),privateRaw);
    assert.deepEqual(requests.slice(start),[],'the compare/copy path used the network');assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await p.reload();assert.equal(await download(p,'#articleMarkdown'),a.body);await exportAndRestore(t,p,newId,saved,width);
    for(const [route,marker] of [['#articles','#posts'],['#archive','.page'],['#notebook','#posts'],['#post/'+newId,'h2']]){
      await other.goto(getOrigin()+'/'+route);await other.waitForFunction(([route,marker])=>location.hash===route && !!document.querySelector('#content '+marker) && !document.querySelector('#articleForm'),[route,marker]);
      assert.doesNotMatch(await other.locator('#content').innerText(),/草稿专用摘要-34|我的待保存版-34|合成同名稿/);
    }
    assert.equal(await readRaw(other,notes),privateRaw);t.diagnostic(JSON.stringify({width,deleted,newId,count:saved.length,backupCount:saved.length,copyRequests:0,articleCommits:1}));
  });
  test('article fork: updated source changes again during review or while queued; only fresh explicit confirmation can add',async t=>{
    const {p,other}=await setup(t);await modify(other);await open(p);await modify(other,'第二次修改');
    await notice(p,'#articleDiffForkNote','再次变化');assert.equal(await p.locator(confirm).isDisabled(),true);assert.equal((await rows(other)).length,2);
    await p.keyboard.press('Escape');await open(p);await hold(other);
    await p.locator(confirm).click();await waitQueue(other,key,1);
    // No BroadcastChannel race can bypass the in-transaction comparison, even
    // if only an extension changes and portable fields/revision are identical.
    const changed=await rows(other);changed.find(a=>a.id===id).extra.flag='新扩展值';
    await writeRaw(other,key,bag(changed));await release(other);
    await notice(p,'#articleDiffForkNote','再次变化');assert.deepEqual(await rows(other),changed);
    assert.deepEqual(await p.evaluate(()=>puts34),[]);await p.locator('#articleDiffClose').click();assert.equal(await download(p,'#articleMarkdown'),mine.body);
    await open(p);await p.locator(confirm).click();await receipt(p);assert.deepEqual((await rows(p)).slice(1),changed);
  });
  test('article fork: cancel in review/real lock queue and ignore repeated confirmation; preserve selection, allow unrelated changes',async t=>{
    const {p,other}=await setup(t);await modify(other);const before=await readRaw(other,key),b=p.locator('#articleSource');
    await b.focus();await b.evaluate(e=>e.setSelectionRange(3,9,'backward'));await open(p);await p.keyboard.press('Escape');
    assert.deepEqual(await b.evaluate(e=>[e===document.activeElement,e.selectionStart,e.selectionEnd,e.selectionDirection]),[true,3,9,'backward']);
    await open(p);await hold(other);await p.locator(confirm).click();await waitQueue(other,key,1);
    await p.locator('#articleDiffClose').click();await release(other);assert.deepEqual(await readRaw(other,key),before);
    assert.deepEqual(await p.evaluate(()=>puts34),[]);assert.equal(await download(p,'#articleMarkdown'),mine.body);
    await open(p);await hold(other);await p.locator(confirm).evaluate(e=>{e.click();e.dispatchEvent(new MouseEvent('click',{bubbles:true}));e.click();});
    await waitQueue(other,key,1);const latest=await rows(other);latest.find(a=>a.id===twin.id).summary='并发未涉及原稿';await writeRaw(other,key,bag(latest));await release(other);
    await receipt(p);assert.deepEqual((await rows(p)).slice(1),latest);assert.deepEqual(await p.evaluate(()=>puts34),[{complete:true,error:null}]);
  });
  for(const fault of ['no locks','quota','ID collision'])test('article fork: '+fault+' refuses atomically and preserves four fields and Markdown for retry',async t=>{
    // For quota, use only pre-migration storage until the failure: a renderer
    // that already committed IDB can have a cached quota reservation.
    const {p,other}=await setup(t,{legacy:fault==='quota'});let restore;
    if(fault==='quota'){
      const legacy=bag([twin,{...original,revision:5,body:'旧编辑器另存的正文'}]);
      await other.evaluate(([k,raw])=>localStorage.setItem(k,raw),[key,legacy]);
    }else await modify(other);
    const before=await readRaw(other,key);await open(p);
    if(fault==='quota')restore=await setQuota(p,1);
    else if(fault==='no locks')await p.evaluate(()=>Object.defineProperty(navigator,'locks',{value:undefined,configurable:true}));
    else await p.evaluate(()=>{crypto.randomUUID=()=>'original';});
    await p.locator(confirm).click();await notice(p,'#articleDiffForkNote',{'no locks':'Web Locks',quota:'空间不足','ID collision':'未能分配'}[fault]);
    assert.ok(await p.locator(confirm).isDisabled());assert.deepEqual(await readRaw(other,key),before);
    assert.equal(await readRaw(p,notes),privateRaw);
    if(fault==='quota'){
      const log=await p.evaluate(()=>puts34);assert.equal(log.length,1);assert.ok(!log[0].complete);assert.ok(log[0].error);
      t.diagnostic('native quota transaction: '+JSON.stringify(log));await restore();
    }else assert.deepEqual(await p.evaluate(()=>puts34),[]);
    await p.keyboard.press('Escape');for(const [k,selector] of Object.entries(fields))assert.equal(await p.locator(selector).inputValue(),mine[k]);
    assert.equal(await download(p,'#articleMarkdown'),mine.body);
    if(fault==='no locks')await p.evaluate(()=>delete navigator.locks);
    if(fault==='ID collision')await p.evaluate(()=>delete crypto.randomUUID);
    await open(p);await p.locator(confirm).click();await receipt(p);assert.deepEqual((await rows(p)).slice(1),JSON.parse(before).articles);
  });
  test('article fork: no action on current/new/unreadable/oversize; incomplete comparison never authorizes a write',async t=>{
    const {p,other}=await setup(t);await p.locator('#articleCompare').click();await notice(p,'#articleDiffAuthority','仍一致');
    assert.ok(await p.locator(confirm).isHidden());await p.keyboard.press('Escape');
    const fresh=await p.context().newPage();await fresh.goto(getOrigin()+'/#compose');await fresh.locator('#articleCompare').click();
    await notice(fresh,'#articleDiffAuthority','空白新稿');assert.ok(await fresh.locator(confirm).isHidden());await fresh.close();
    await modify(other);
    await p.locator('#articleSource').fill('x'.repeat(131073));await p.locator('#articleCompare').click();await notice(p,'#articleDiffStatus','无法完整对照');
    assert.ok(await p.locator(confirm).isHidden());await p.keyboard.press('Escape');await p.locator('#articleSource').fill(mine.body);
    await writeRaw(other,key,'{broken');await p.locator('#articleCompare').click();await notice(p,'#articleDiffStatus','对照未完成');
    assert.ok(await p.locator(confirm).isHidden());await p.keyboard.press('Escape');assert.equal(await download(p,'#articleMarkdown'),mine.body);
    await other.goto(getOrigin()+'/#compose');await notice(other,'#studioStatus','新建草稿尚未保存');await other.locator('#articleCompare').click();await notice(other,'#articleDiffStatus','未完成');assert.ok(await other.locator(confirm).isHidden());
    assert.deepEqual(await p.evaluate(()=>puts34),[]);assert.equal(await readRaw(p,key),'{broken');
  });
};
