const {app,json,assert,ids,mk,check,save,sha}=require('./review-lib.cjs'),k=n=>sha('whole'+n).slice(0,32),id='local-focal39',r=mk(id,'被引-PRIVATE39','Focal',{noteLinks:{v:1,key:k(id),to:[]}}),notes=[r,...Array.from({length:81},(_,i)=>{const s='local-p39-'+String(i).padStart(2,'0');return mk(s,'同名-PRIVATE39','BODY-'+s,{noteLinks:{v:1,key:k(s),to:[{id,key:r.noteLinks.key}]}})})];
(async()=>{const suite=await app();try{
 const h=await suite.session(320,notes),{p,go}=h,q=await h.more(),record=[];
 const stamp=async(i)=>{const s=notes.at(-1).id;await go(q,'#write/'+s);await check(q,'#editor');await q.locator('#body').fill('Change '+i);await save(q,s);};
 const snap=async(selector)=>{
  // Wait for the previous DOM root to detach on the fresh BroadcastChannel read,
  // not merely for unchanged text still present in the old view.
  const root=await p.locator('#noteLinks').elementHandle();await stamp(record.length+1);await p.waitForFunction(e=>!e.isConnected,root);
  assert.ok(await selector.evaluate(e=>document.activeElement===e),'focus lost for '+await selector.innerText());
  record.push(await selector.evaluate(e=>e.tagName+':'+(e.getAttribute('aria-label')||e.id||e.textContent).slice(0,90)));
 };
 await go(p,'#post/'+id);await check(p,'#noteLinks');assert.equal(await p.locator('[data-note-jump=in]').count(),40);
 const next=p.getByRole('button',{name:'下一组来源',exact:true});await next.press('Enter');const chosen=notes[45].id,src=p.locator('[data-note-jump=in]').filter({hasText:chosen});
 assert.equal(await p.locator('[data-note-jump=in]').count(),40);await src.focus();await snap(src);
 await next.focus();await snap(next);const sum=p.locator('#noteLinkPicker summary');await sum.focus();await snap(sum);await sum.press('Enter');const qry=p.locator('#noteLinkQuery');await qry.fill('local-p39');await qry.focus();await qry.evaluate(e=>e.setSelectionRange(2,8));await snap(qry);assert.deepEqual(await qry.evaluate(e=>[e.selectionStart,e.selectionEnd]),[2,8]);await sum.press('Enter');
 const own=p.locator('[data-note-jump=in]').filter({hasText:chosen});await own.press('Enter');await p.locator('#articleBody').filter({hasText:'BODY-'+chosen}).waitFor();await p.locator('[data-link-return]').first().press('Enter');await own.waitFor();assert.ok(await own.evaluate(e=>document.activeElement===e));assert.deepEqual(h.errors,[]);
 console.log(JSON.stringify({revision:process.env.REVIEW_REVISION,browser:suite.version,totalSources:81,pageSize:40,keyboardForwardReturnOnSecondPage:true,exactFocusAfterRemoteWrites:record,selectionAfterRefresh:[2,8],pageErrors:[]},null,2));
 await h.close();
}finally{await suite.close()}})().catch(e=>{console.error(e);process.exitCode=1});
