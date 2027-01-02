'use strict';
const L=require('./review-lib.cjs'),{fs,assert,sha,app,raw,json,dl,check,save,submitFile,mk,source,n1,n2,n3,T,S,ids,rows,root,path}=L,{privacy}=require('./privacy.cjs');
const a0=source.id,b=n2.id,c=n3.id,news='改名-PRIVATE39',times=new Map();let snapshot,log=[],suite,all;
const mergedRecords=()=>[...rows.map(n=>({...n,noteLinks:{v:1,key:L.sha(n.id).slice(0,32),to:n.id===a0?[{id:b,key:L.sha(b).slice(0,32)}]:n.id===b?[{id:a0,key:L.sha(a0).slice(0,32)}]:[]}}))];
const opt=p=>p.locator('#noteLinkTarget option'),jump=(p,dir,id)=>p.locator('[data-note-jump="'+dir+'"]').filter({hasText:id});
const lit=(p,s,t)=>p.locator(s).filter({hasText:t}).first().waitFor({state:'visible'});
async function post(h,p,id,side){await h.go(p,'#post/'+encodeURIComponent(id),side);await check(p,'#articleBody')}
async function select(h,p,id){
 const togg=p.locator('#noteLinkPicker summary');await check(p,'#noteLinkPicker');if(!await p.locator('#noteLinkPicker').evaluate(e=>e.open))await togg.press('Enter');
 const at=opt(p).filter({hasText:id});const choice=await at.getAttribute('value');await p.locator('#noteLinkTarget').selectOption(choice);await lit(p,'#noteLinkChoice',id);
}
async function edge(h,p,id){await select(h,p,id);await p.locator('#noteLinkAdd').press('Enter');await check(p,'[data-note-jump=out]');await jump(p,'out',id).waitFor();}
async function edit(h,p,id,title,body,side){await h.go(p,'#write/'+id,side);await check(p,'#editor');if(title!=null)await p.locator('#title').fill(title);if(body!=null)await p.locator('#body').fill(body);await save(p,id)}
async function del(h,p,id){await h.go(p,'#write');await check(p,'#draftManager');const d=p.locator('[data-delete="'+id+'"]');await d.click();await d.waitFor({state:'detached'});}
async function hold(p){await p.evaluate(async()=>{window.__gate=undefined;await new Promise(ready=>{navigator.locks.request('zx-drafts',()=>new Promise(done=>{window.__gate=done;ready()}))})})}
async function waitPending(p,n){await p.waitForFunction(async count=>(await navigator.locks.query()).pending.filter(x=>x.name==='zx-drafts').length===count,n,{timeout:4500})}
async function qpos(p,button,targetBody){
 await button.focus();await button.scrollIntoViewIfNeeded();await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
 const y=await p.evaluate(()=>scrollY),state=await p.evaluate(()=>history.state.zxVisit),u=p.url();await button.press('Enter');
 await lit(p,'#articleBody',targetBody);
 return {y,state,u};
}
async function back(p,old,focus,body){
 if(!(await p.locator('[data-link-return]').count()))throw Error('no return for '+body);
 await p.locator('[data-link-return]').first().press('Enter');await lit(p,'#articleBody',body);await p.waitForFunction(key=>history.state.zxVisit===key,old.state);
 const pos=await p.evaluate(()=>scrollY);assert.ok(Math.abs(pos-old.y)<=2,'scroll '+pos+' vs '+old.y);assert.ok(await focus.evaluate(e=>document.activeElement===e),'focus not on original occurrence');return [old.y,pos];
}
async function runCase(name,fn){const t=Date.now();try{const observed=await fn();log.push({name,ms:Date.now()-t,pass:true,observed});console.log('PASS',name)}catch(err){console.error('FAIL',name,err.message);log.push({name,ms:Date.now()-t,pass:false,error:err.stack});}fs.writeFileSync(path.join(__dirname,process.env.RESULT||'independent-results.json'),JSON.stringify({browser:suite.version,revision:process.env.REVIEW_REVISION||null,tests:log},null,2)+'\n')}
async function inSession(w,initial,fn){const h=await suite.session(w,initial);try {const result=await fn(h,h.p);assert.deepEqual(h.errors,[]);const relevant=h.network.filter(([method,url,data])=>{if(url.startsWith('blob:'))return false;const u=new URL(url);return method!=='GET'||data!==null||u.origin!==suite.origin||u.search!=='';});assert.deepEqual(relevant,[]);return result;}finally{await h.close()}}
(async()=>{suite=await app();try{
 await runCase('01-explicit-choice-and-atomic-pair/320',()=>inSession(320,JSON.stringify(rows,null,2)+'\n',async(h,p)=>{
  const original=await raw(p);await post(h,p,a0);await p.locator('#noteLinkPicker summary').press('Enter');
  const opts=await opt(p).allTextContents();const twins=opts.filter(o=>o.includes(T));assert.equal(twins.length,3);assert.equal(new Set(twins).size,3);assert.ok(twins.every(o=>[n1,n2,n3].some(n=>o.includes(n.id))));assert.equal(await p.locator('#noteLinkAdd').isEnabled(),false);
  await p.locator('#noteLinkPicker summary').focus();await p.keyboard.press('Tab');assert.equal(await p.evaluate(()=>document.activeElement.id),'noteLinkQuery');await p.keyboard.press('Tab');assert.equal(await p.evaluate(()=>document.activeElement.id),'noteLinkTarget');await p.keyboard.press('Home');await p.keyboard.press('ArrowDown');await p.keyboard.press('ArrowDown');await lit(p,'#noteLinkChoice',b);assert.equal(await raw(p),original);await p.keyboard.press('Tab');assert.equal(await p.evaluate(()=>document.activeElement.id),'noteLinkAdd');await p.keyboard.press('Enter');await jump(p,'out',b).waitFor();
  const result=await json(p);assert.deepEqual(result.map(n=>n.id),rows.map(n=>n.id));for(const n of result){const {noteLinks,...other}=n;assert.deepEqual(other,rows.find(x=>x.id===n.id));if(![a0,b].includes(n.id))assert.ok(!noteLinks);}
  const sm=result.find(x=>x.id===a0).noteLinks,tm=result.find(x=>x.id===b).noteLinks;assert.equal(sm.to.length,1);assert.equal(sm.to[0].key,tm.key);assert.equal(sm.to[0].id,b);
  const overflow=await p.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]);assert.ok(overflow[0]<=overflow[1]);
  await post(h,p,b);await edge(h,p,a0);await post(h,p,c);await edge(h,p,b);
  await h.go(p,'#write');await check(p,'#export');snapshot=await dl(p,'#export');assert.deepEqual(JSON.parse(snapshot),await json(p));return {twins,rawInitiallyIdentical:true,selectedTarget:b,twoWay:true,backupBytes:snapshot.length,viewport:overflow};
 }));
 const data=()=>snapshot?JSON.parse(snapshot):mergedRecords();
 for(const width of [320,1280])await runCase('02-source-backlink-cycle-exact-history/'+width,()=>inSession(width,data(),async(h,p)=>{
  await post(h,p,a0);const initial=await qpos(p,jump(p,'out',b),'B2-PRIVATE39');assert.ok(initial.y>300);assert.equal(new URL(p.url()).hash,'#notelink');
  const names=await p.locator('[data-note-jump=in]').allTextContents();assert.equal(names.some(t=>t.includes(a0)),true);if(snapshot)assert.ok(names.some(t=>t.includes(c)));
  const goSource=await qpos(p,jump(p,'in',a0),'SOURCEBODY-PRIVATE39');assert.ok(goSource.y>300);
  const again=await qpos(p,jump(p,'out',b),'B2-PRIVATE39');const b1=await back(p,again,jump(p,'out',b),'SOURCEBODY-PRIVATE39');const b2=await back(p,goSource,jump(p,'in',a0),'B2-PRIVATE39');const b3=await back(p,initial,jump(p,'out',b),'SOURCEBODY-PRIVATE39');assert.notEqual(initial.state,again.state);
  const y=await p.evaluate(()=>scrollY);return {historyDepth:3,sourceRows:names,roundTripYs:[b1,b2,b3],originalScroll:y,focusRestored:true};
 }));
 await runCase('03-live-rename-delete-and-recreate-with-identical-title',()=>inSession(320,data(),async(h,p)=>{
  const q=await h.more();await post(h,p,a0);await qpos(p,jump(p,'out',b),'B2-PRIVATE39');
  await edit(h,q,b,news+'更新',null);await lit(p,'.article-title',news);
  await p.locator('[data-link-return]').first().click();await lit(p,'[data-note-jump=out]',news);
  await del(h,q,b);await lit(p,'#noteLinks','未连接');assert.equal(await jump(p,'out',b).count(),0);
  await h.go(q,'#write');await check(q,'#editor');await q.locator('#title').fill(news+'更新');await q.locator('#body').fill('REPLACEMENT-PRIVATE39');await save(q);const newID=decodeURIComponent(new URL(q.url()).hash.split('/')[1]);assert.notEqual(newID,b);assert.equal(await jump(p,'out',newID).count(),0);await lit(p,'#noteLinks','未连接');
  const unchanged=await json(p);const old=unchanged.find(i=>i.id===a0).noteLinks.to[0];assert.equal(old.id,b);await post(h,p,newID);assert.equal(await p.locator('[data-note-jump=in]').count(),0);
  return {renamedAcrossTabs:true,oldId:b,newIdDifferent:true,newHasNoBacklink:true,retainsDeadTarget:true};
 }));
 await runCase('04-stale-private-input+forward-branch-protection',()=>inSession(1280,data(),async(h,p)=>{
  const q=await h.more();await post(h,p,a0);await p.locator('a[href="#write/'+a0+'"]').click();await check(p,'#editor');await p.locator('#body').fill('UNSAVED-PRIVATE39');await p.goBack();await lit(p,'#articleBody','SOURCEBODY-PRIVATE39');
  const at=p.url(),forward=await p.evaluate(()=>navigation.entries().filter(e=>e.index>navigation.currentEntry.index).map(e=>e.key));assert.ok(forward.length);
  await jump(p,'out',b).press('Enter');await p.waitForFunction(()=>document.querySelector('#noteLinkStatus')?.textContent?.match(/未保存|编辑|先.*保存/)||location.hash==='#notelink');
  assert.equal(p.url(),at,'link must not truncate only forward dirty editor');await p.goForward();await check(p,'#editor');assert.equal(await p.locator('#body').inputValue(),'UNSAVED-PRIVATE39');
  await edit(h,q,a0,'另一标签-PRIVATE39','CONCURRENT-PRIVATE39');await p.locator('#editor button[type=submit]').click();await lit(p,'#saveStatus','未保存');assert.equal(await p.locator('#body').inputValue(),'UNSAVED-PRIVATE39');assert.equal((await json(p)).find(x=>x.id===a0).body,'CONCURRENT-PRIVATE39');
  return {forwardEntries:forward.length,staleTextRetained:true,storedNewerBody:true};
 }));
 await runCase('05-explicit-selection-vs-competing-real-write-in-lock-queue',()=>inSession(1280,rows,async(h,p)=>{
  const q=await h.more(),gate=await h.more();await post(h,p,a0);await select(h,p,b);await h.go(gate,'#about');await hold(gate);await h.go(q,'#write/'+b);await check(q,'#editor');await q.locator('#title').fill('UPDATED-PRIVATE39');await q.locator('#editor button[type=submit]').click();await waitPending(gate,1);await p.locator('#noteLinkAdd').click();await waitPending(gate,2);await gate.evaluate(()=>window.__gate());await q.waitForURL('**/#post/'+b);await lit(p,'#noteLinkStatus',/未|重新|变化/);const result=await json(p);assert.equal(result.find(n=>n.id===b).title,'UPDATED-PRIVATE39');assert.ok(!result.find(n=>n.id===a0).noteLinks);return {queueBeforeRelease:2,staleEdge:false};
 }));
 await runCase('06-clean-restore+same-token-id-conflict-quarantine+idempotence',async()=>{
  const base=data(),file=Buffer.from(JSON.stringify(base)),clean=await inSession(320,null,async(h,p)=>{await h.go(p,'#write');await check(p,'#draftImport');const receipt=await submitFile(p,file);assert.deepEqual(await json(p),base);await post(h,p,b);await jump(p,'in',a0).waitFor();return receipt});
  return inSession(320,[{...base.find(n=>n.id===b),body:'CONFLICT-OTHER-PRIVATE39'}],async(h,p)=>{
   await h.go(p,'#write');await check(p,'#draftImport');const msg=await submitFile(p,file);const once=await raw(p);let restored=JSON.parse(once);assert.equal(restored.find(n=>n.id===b).body,'CONFLICT-OTHER-PRIVATE39');await post(h,p,a0);assert.equal(await jump(p,'out',b).count(),0);await lit(p,'#noteLinks',/冲突|未连接/);
   await h.go(p,'#write');await check(p,'#draftImport');const again=await submitFile(p,file);assert.equal(await raw(p),once);return {cleanReceipt:clean,conflict:msg,again,repeatByteIdentical:true,edgeDisabled:true};});
 });
 await runCase('07-racing-import-will-not-resurrect-previewed-target',()=>inSession(320,[data().find(n=>n.id===b)],async(h,p)=>{
  const gate=await h.more(),q=await h.more(),file=Buffer.from(JSON.stringify(data()));await h.go(gate,'#about');await hold(gate);await h.go(q,'#write');await check(q,'#draftManager');await q.locator('[data-delete="'+b+'"]').click();await waitPending(gate,1);await h.go(p,'#write');await check(p,'#draftImport');await p.locator('#draftImport').setInputFiles({name:'race.json',mimeType:'application/json',buffer:file});await waitPending(gate,2);await gate.evaluate(()=>window.__gate());await lit(p,'#draftImportStatus','导入完成');const now=await json(p);assert.equal(now.some(n=>n.id===b),false);const src=now.find(n=>n.id===a0);assert.ok(src.noteLinks.to.find(e=>e.id===b).blocked);await post(h,p,a0);await lit(p,'#noteLinks',/冲突|未连接/);assert.equal(await jump(p,'out',b).count(),0);return {queue:2,targetNotResurrected:true,sourceQuarantined:true};
 }));
 await runCase('08-actual-old38-and-pretransaction-writers/unknown-field-preservation',()=>inSession(1280,data(),async(h,p)=>{
  const q=await h.more(),v1=await h.more();await h.go(v1,'#write','old');await check(v1,'#editor');assert.equal(await v1.evaluate(()=>typeof ZXDraftStore),'undefined');await v1.locator('#title').fill('旧页-PRIVATE39');await v1.locator('#body').fill('V1-UNIQUE-PRIVATE39');
  const original=(await json(p)).find(n=>n.id===a0);await edit(h,q,a0,'旧38改名-PRIVATE39',null,'base');const changed=(await json(p)).find(n=>n.id===a0);assert.deepEqual(changed.noteLinks,original.noteLinks);assert.deepEqual(changed.customFuture,original.customFuture);
  await post(h,p,b);await jump(p,'in',a0).waitFor();await lit(p,'[data-note-jump=in]','旧38改名');
  const canonical=await raw(p);await save(v1);const legacy=await v1.evaluate(()=>localStorage.getItem('zx-drafts'));assert.ok(legacy.includes('V1-UNIQUE-PRIVATE39'));assert.equal(await raw(p),canonical);await h.go(p,'#write');await check(p,'#noteLegacyRecovery');await lit(p,'#noteLegacySummary','旧版独有');return {old38RealEdit:true,olderV1OnlyInLegacy:true,canonicalUnaffected:true,hasManualRecovery:true};
 }));
 await runCase('09-public-scopes-search-actual-pdf-json-md-restrictions',()=>inSession(320,data(),privacy));
 await runCase('10-reload-private-link-does-not-fall-through-or-recover-from-url',()=>inSession(320,data(),async(h,p)=>{
  await post(h,p,a0);await qpos(p,jump(p,'out',b),'B2-PRIVATE39');const state=await p.evaluate(()=>JSON.stringify(history.state));for(const x of [a0,b,T,'B2-PRIVATE39'])assert.ok(!state.includes(x));assert.equal(new URL(p.url()).hash,'#notelink');await p.reload();await lit(p,'h2','无法打开');assert.equal(await p.locator('#articleBody').count(),0);return {opaqueUrl:'#notelink',stateOnlyOpaque:true,reloadFailsClosed:true};
 }));
}finally{await suite.close();}if(log.some(r=>!r.pass))process.exitCode=1;})().catch(e=>{console.error(e);process.exitCode=1});
