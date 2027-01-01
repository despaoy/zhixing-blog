// Editing while another tab is active: resurrect original base, never historical paper/notes into a public page.
const t=require('./audit.cjs'),fs=require('fs'),assert=require('assert/strict'),path=require('path');
(async()=>{const r={product:{compare:t.sha(t.contents('article-compare.js')),studio:t.sha(t.contents('article-studio.js'))}};await t.start();try{
 const s=await t.session(320,[t.record,t.other],true),p=s.p;await t.realEdit(p,t.revised);await t.source(p).evaluate(e=>{e.setSelectionRange(14,29,'backward');e.focus()});
 await t.preloadDiff(p);await t.close(p);await p.locator('[data-nav=articles]').click();await p.locator('#posts').waitFor();
 assert.doesNotMatch(await p.locator('#content').innerText(),/old_n|new_n|PRIVATE-echo|另一稿413|笔记区隔离987/);assert.equal(await p.locator(t.C+','+t.D).count(),0);
 const hist=await p.evaluate(()=>JSON.stringify(navigation.entries().map(e=>[e.url,e.getState()])));assert.doesNotMatch(hist,/old_n|new_n|PRIVATE-echo|另一稿413|笔记区隔离987/);
 // Back to list, then use its ordinary "return unsaved" control, not a new editor for the same ID.
 const b=await s.ctx.newPage();await b.goto(new URL(p.url()).origin+'/#compose/'+t.record.id);
 await t.realEdit(b,'另页修改；不能回填基准');await b.locator('#articleSave').click();await b.waitForFunction(()=>document.querySelector('#studioStatus').textContent.includes('已保存到当前入口'));
 const resume=p.locator('#returnEdit');await resume.waitFor();
 await resume.click();await t.source(p).waitFor();const state=await t.snapEditor(p);assert.equal(state.fields[3][0],t.revised);assert.deepEqual(state.fields[3].slice(1,4),[14,29,'backward']);
 const snap=await t.storage(p);await t.meter(p);const n=s.req.length;await t.preloadDiff(p);const v=await t.vis(p);assert.match(v.authority,/基准已变化/);assert.ok(v.dialog.includes('old_n')&&v.dialog.includes('new_n'));assert.doesNotMatch(v.dialog,/另页修改；不能回填基准/);
 await t.close(p);await t.conserve(s,snap,n);await p.locator('#articleSave').click();await p.locator('#articleSave:not([disabled])').waitFor();assert.match(await p.locator('#studioError').innerText(),/请先复制/);assert.deepEqual(await t.storage(p),snap);
 r.outcome={parkedDraftSelection:state.fields[3].slice(1,4),publicRouteAndHistoryLeak:false,originalBasePreserved:true,staleSaveRejected:true};r.ok=true;await t.endSession(s);
 }catch(e){r.error=e.message;process.exitCode=1;}finally{await t.stop();console.log(r);fs.writeFileSync(path.join(__dirname,'history.json'),JSON.stringify(r,null,2)+'\n');}})();
