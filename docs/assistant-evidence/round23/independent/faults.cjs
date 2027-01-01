// Independent probes against actual browser storage, controls and native transactions.
'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const {lockState,serve,raw,note,article,keys,makeRaw,decoded}=require('./matrix.cjs');
const [, ,dist,output,choose='both',selection='all']=process.argv;
const all=['old-copy-only','bad-surrogate','bad-legacy','bad-canonical','missing-row','future-version','blocked-access','quota','abort-first','abort-existing','cleanup-throws','denied-before-mount','no-lock-handoff','parked-conflict','queued-cancel'];
async function run(browser,origin,n,which){
 const type=n?'notes':'articles',key=keys[type],old=n?note:article,route=n?'#write':'#compose',save=n?'#editor button[type=submit]':'#articleSave',body=n?'#body':'#articleSource',title=n?'#title':'#articleTitle',menu=n?'notebook':'studio';
 const ctx=await browser.newContext(),h=await ctx.newPage(),r={type,which},errs=[],checks={},marker='SYNTHETIC-unsaved-α\n第二行',winner='SYNTHETIC-winner',seed=makeRaw(type,[old]),bad='{"synthetic malformed α: \r\n ;'+(which==='bad-surrogate'?'\ud800':'');ctx.setDefaultTimeout(5400);ctx.on('page',p=>p.on('pageerror',e=>errs.push(e.message)));
 const mk=async()=>await ctx.newPage(),goto=(p,s)=>p.goto(origin+'/'+s),read=()=>raw(h,key),fill=async(p,v)=>{await p.locator(title).fill('合成标题');await p.locator(body).fill(v)},submit=p=>p.locator(save).click();
 const setup=async p=>await p.locator(body).waitFor(),inspect=p=>p.evaluate(n=>({body:document.querySelector(n?'#body':'#articleSource')?.value,error:document.querySelector(n?'.notice[role=alert]':'#studioError')?.textContent,status:document.querySelector(n?'#saveStatus':'#studioStatus')?.textContent}),n);
 const ended=async p=>{await p.waitForFunction(n=>location.hash.startsWith('#post/')||n&&/未保存，输入|已提交保存/.test(document.querySelector('#saveStatus')?.textContent||'')||!n&&document.querySelector('#articleSave:not(:disabled)')&&(/未修改|不写|不足|其他标签页|Web Locks|异常|失败/.test(document.querySelector('#studioError')?.textContent||'')||/已保存到当前入口/.test(document.querySelector('#studioStatus')?.textContent||'')||location.hash.startsWith('#compose/pub-')&&document.querySelector('#studioStatus')?.textContent?.startsWith('当前为已保存')),n,{timeout:5500})};
 const provision=async(payload,version=1,empty=false)=>h.evaluate(({key,payload,version,empty})=>new Promise((rs,rj)=>{const req=indexedDB.open(key+'-tx-v1',version);req.onupgradeneeded=()=>{const s=req.result.createObjectStore('data');if(!empty)s.put(payload,'raw')};req.onsuccess=()=>{req.result.close();rs()};req.onerror=()=>rj(req.error)}),{key,payload,version,empty});
 const getraw=async()=>{
   if(which==='future-version')return h.evaluate(key=>new Promise((r,j)=>{const q=indexedDB.open(key+'-tx-v1');q.onsuccess=()=>{const d=q.result,t=d.transaction('data'),a=t.objectStore('data').get('raw');t.oncomplete=()=>{r({legacy:localStorage.getItem(key),idb:a.result});d.close()}};q.onerror=()=>j(q.error)}),key);
   return read()
 };
 const download=async(p,b)=>{let dl=p.waitForEvent('download');await b.click();return fs.readFileSync(await (await dl).path(),'utf8')};
 let stage='setup';
 try{
  await goto(h,'hold');await h.evaluate(([key,val])=>localStorage.setItem(key,val),[key,which==='bad-legacy'?bad:seed]);
  if(which==='bad-canonical'||which==='bad-surrogate')await provision(bad);
  if(which==='missing-row')await provision('',1,true);
  if(which==='future-version')await provision(seed,2);
  if(which==='abort-existing')await provision(seed);
  if(which==='old-copy-only')await provision(makeRaw(type,[{...old,body:'CANONICAL-MORE-RECENT',title:'Canonical title'}]));
  const p=await mk();
  const deny=()=>{const op=indexedDB.open.bind(indexedDB);Object.defineProperty(indexedDB,'open',{value:(name,...args)=>{if(name.includes('-tx-v1'))throw new DOMException('denied synthetic','SecurityError');return op(name,...args)}})};
  if(['denied-before-mount','old-copy-only'].includes(which))await p.addInitScript(deny);
  stage='open-editor';await goto(p,route+(['parked-conflict','abort-existing'].includes(which)?'/'+old.id:''));await setup(p);await fill(p,marker);
  if(which==='old-copy-only'){
   const help=await p.locator('body').innerText(),button=n?p.getByRole('button',{name:'下载原始笔记数据'}):p.locator('#articleRaw');
   checks.labeledOld=/升级前|旧版副本/.test(help)&&/可能不含/.test(help);
   checks.editNotPopulated=(await p.locator(body).inputValue())===marker;
   checks.rescueRaw=(await download(p,button))===seed;
   await submit(p);await ended(p);const state=await inspect(p),stored=await read();
   checks.unsaved=state.body===marker;
   checks.newerNotTouched=decoded(type,stored.idb)[0].body==='CANONICAL-MORE-RECENT'&&stored.legacy===seed;
   await p.locator('[data-nav='+menu+']').click();await p.locator(n?'#posts':'#articleDraftList').waitFor();
   checks.notPresentedAsCurrent=!(await p.locator(n?'#posts':'#articleDraftList').innerText()).includes(old.title)&&!(await p.locator(n?'#posts':'#articleDraftList').innerText()).includes('Canonical title');
  }else if(which==='parked-conflict'){
    const peer=await mk();await goto(peer,route+'/'+old.id);await setup(peer);await fill(peer,winner);
    await p.locator('[data-nav='+menu+']').click();await p.locator('#returnEdit').waitFor();await submit(peer);await ended(peer);await p.locator('#returnEdit').click();await setup(p);
    r.restored=await inspect(p);checks.parkedText=r.restored.body===marker;await submit(p);await ended(p);const after=await inspect(p);r.after=after;checks.againstOriginal=after.body===marker&&/修改|删除/.test(after.error||'');
    const x=await read();checks.noOverwrite=decoded(type,x.idb??x.legacy).find(t=>t.id===old.id)?.body===winner;
  }else if(which==='queued-cancel'){
    await h.evaluate(k=>{window.__held=false;navigator.locks.request(k,()=>new Promise(r=>{window.rel=r;window.__held=true}))},key);await h.waitForFunction(()=>window.__held);await submit(p);await lockState(h,key,1);
    await p.locator('[data-nav='+menu+']').click();await p.locator('#returnEdit').waitFor();await h.evaluate(()=>window.rel());await lockState(h,key,0,true);
    await p.locator('#returnEdit').click();await setup(p);checks.recovered=(await p.locator(body).inputValue())===marker;const x=await read();checks.noCommit=x.legacy===seed&&x.idb===null;
  }else if(which==='no-lock-handoff'){
    const off=await mk();await off.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined}));await goto(off,route);await setup(off);await fill(off,'SYNTHETIC-no-lock');
    let dialogs=[];off.on('dialog',async d=>{dialogs.push(d.message());await d.accept()});await submit(off);await ended(off);
    const first=await read();checks.initialPolicy=n?dialogs.length===1&&dialogs[0].includes('缺少 Web Locks')&&decoded(type,first.idb??first.legacy).some(x=>x.body==='SYNTHETIC-no-lock'):/Web Locks/.test((await inspect(off)).error)&&(await off.locator(body).inputValue())==='SYNTHETIC-no-lock'&&first.idb===null;
    await submit(p);await ended(p);const b=await read();checks.lockedMarker=decoded(type,b.idb??b.legacy).some(x=>x.body===marker);const off2=await mk();await off2.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined}));await goto(off2,n?'#write':'#studio');const exp=off2.locator(n?'#export':'#articleExport');await exp.waitFor();const exported=JSON.parse(await download(off2,exp));checks.offSeesLatest=(n?exported:exported.articles).some(x=>x.body===marker);
    if(n){await fill(off2,'SYNTHETIC-after-switch');off2.on('dialog',d=>d.accept());await submit(off2);await ended(off2);const rr=await read();checks.neverForked=['SYNTHETIC-no-lock',marker,'SYNTHETIC-after-switch',old.body].every(v=>decoded(type,rr.idb??rr.legacy).some(x=>x.body===v))}
  }else{
   const before=await getraw();stage='inject';
   if(which==='blocked-access')await p.evaluate(deny);
   if(which==='cleanup-throws')await p.evaluate(key=>{const f=Storage.prototype.removeItem;Storage.prototype.removeItem=function(k){if(k===key)throw new DOMException('cleanup denied','SecurityError');return f.apply(this,arguments)}},key);
   if(which.startsWith('abort-'))await p.evaluate(key=>{window.probeAborts=0;const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){const q=put.apply(this,args),tx=this.transaction;if(tx.db.name===key+'-tx-v1')q.addEventListener('success',()=>{window.probeAborts++;tx.abort()});return q}},key);
   if(which==='quota'){const session=await ctx.newCDPSession(p);await session.send('Storage.overrideQuotaForOrigin',{origin,quotaSize:1024});await p.locator(body).evaluate((e,m)=>{e.value=m+'\n'+'測-0123456789α'.repeat(8000);e.dispatchEvent(new Event('input',{bubbles:true}))},marker);r.quota={overrideBytes:1024,attemptChars:await p.locator(body).evaluate(b=>b.value.length)}}
   stage='submit';await submit(p);await ended(p);
   const latest=await inspect(p);const after=await getraw();
   if(which==='cleanup-throws'){
     checks.committed=!!after.idb&&decoded(type,after.idb).some(x=>x.body===marker);checks.legacySafe=after.legacy===seed;
     if(n)await p.waitForURL('**/#post/*');else await p.waitForURL('**/#compose/pub-*');await p.waitForFunction(n=>n?document.querySelector('.article-title'):document.querySelector('#articleMigrationNotice:not([hidden])'),n,{timeout:3500}).catch(()=>{});const txt=await p.locator('body').innerText();checks.warning=/旧版.*未.*清理|旧版.*尚未清理|旧副本|旧数据.*清理/.test(txt);r.cleanupWarning=txt.split('\n').filter(t=>t.includes('清理')&&t.includes('旧'));
   }else{
     checks.rawUntouched=JSON.stringify(after)===JSON.stringify(before);checks.input=(latest.body||'').startsWith(marker);checks.noSuccess=!/已保存到当前入口|导入完成|已提交保存/.test((latest.status||''));
     checks.visibleError=/异常|不可用|无法|未保存|不足|未修改|失败/.test((latest.error||'')+' '+(latest.status||''));r.feedback=latest.error;
     if(which.startsWith('abort-'))checks.actualRollback=(await p.evaluate(()=>probeAborts))===1;
     if(which.startsWith('bad-')){let btn=n?p.getByRole('button',{name:'下载原始笔记数据'}):p.locator('#articleRaw');if(await btn.isVisible()){if(which==='bad-surrogate'){const dl=p.waitForEvent('download');await btn.click();const f=await dl;checks.download=f.suggestedFilename().endsWith('.utf16le.bin')&&fs.readFileSync(await f.path()).equals(Buffer.from(bad,'utf16le'))}else checks.download=await download(p,btn)===bad}else checks.download=false}
   }
  }
  checks.noPageError=errs.length===0;r.checks=checks;r.pass=Object.values(checks).every(Boolean)
 }catch(e){r.harnessError=stage+': '+e.message.slice(0,500);r.checks=checks;r.errors=errs}finally{await ctx.close()}
 const line=JSON.stringify(r);console.log(line);if(output)fs.appendFileSync(output,line+'\n')
}
(async()=>{const s=await serve(),b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});try{for(const n of choose==='both'?[true,false]:[choose==='notes'])for(const task of selection==='all'?all:selection.split(','))await run(b,'http://127.0.0.1:'+s.address().port,n,task)}finally{await b.close();s.close()}})().catch(e=>{console.error(e);process.exitCode=1});
