'use strict';
const {fs,path,assert,sha,A,raw,initial,source,normalized,old,runtime}=require('./common.cjs');
const folder=path.join(__dirname,'files','keyboard');fs.mkdirSync(folder,{recursive:true});
const file=path.join(folder,'键盘样稿.MARKDOWN');fs.writeFileSync(file,source);
const act=p=>p.evaluate(()=>{const a=document.activeElement;return {id:a.id||null,tag:a.tagName,text:a.innerText?.trim().slice(0,100)||null,href:a.getAttribute('href')}});
const tabs=async(p,id)=>{await p.keyboard.press('Tab');const a=await act(p);console.log('TAB',JSON.stringify(a));assert.equal(a.id,id);};
(async()=>{const mode=process.argv[3];const r=await runtime(process.argv[2]);try{
for(const width of [320,1280]){const f=await r.setup(width),{p,ctx,origin}=f;try{
 const [orig,priv,wall]=initial;
 const {extension,...portable}=old;const backup={format:'zhixing.article-drafts',version:1,articles:[{...portable,id:'pub-from-keyboard-json'}]};
 await p.locator('#articleImport').setInputFiles({name:'independent.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))});await p.locator('#articleImportControls').waitFor();const staged=await p.locator('#articleBackupStatus').textContent();
 await p.getByRole('link',{name:'查看私人笔记'}).focus();await p.keyboard.press('Tab');const first=await act(p);console.log('WIDTH',width,'first Tab',JSON.stringify(first));
 if(mode==='old'){assert.notEqual(first.id,'studioQuery');assert.equal(first.id,'mdFile');assert.deepEqual(await raw(p),initial);continue;}
 assert.equal(first.id,'studioQuery');await p.keyboard.type('原有独立稿');await tabs(p,'studioCategory');await p.keyboard.press('Home');await p.keyboard.press('ArrowDown');assert.equal(await p.locator('#studioCategory').inputValue(),':随记');await tabs(p,'studioReset');
 await p.keyboard.press('Tab');assert.equal((await act(p)).href,'#compose/'+old.id);
 assert.equal(await p.locator('#articleBackupStatus').textContent(),staged);assert.ok(await p.locator('#articleImportControls').isVisible());assert.deepEqual(await raw(p),initial);
 // Reverse Shift+Tab restores reset; Enter clears with focus on search, then traverse existing focus order again.
 await p.keyboard.press('Shift+Tab');assert.equal((await act(p)).id,'studioReset');await p.keyboard.press('Enter');assert.equal(await p.locator('#studioQuery').inputValue(),'');assert.equal(await p.locator('#studioCategory').inputValue(),'');assert.equal((await act(p)).id,'studioQuery');
 await tabs(p,'studioCategory');await tabs(p,'studioReset');await p.keyboard.press('Tab');assert.equal((await act(p)).href,'#compose/'+old.id);
 // Walk actual focus, not programmatic focus or click, until new feature file input.
 let trail=[];for(let i=0;i<12;i++){await p.keyboard.press('Tab');trail.push(await act(p));if(trail.at(-1).id==='mdFile')break;}
 console.log('TAB reach importer',JSON.stringify(trail));assert.equal(trail.at(-1).id,'mdFile');
 const [fc]=await Promise.all([p.waitForEvent('filechooser',{timeout:5000}),p.keyboard.press('Enter')]);await fc.setFiles(file);await p.locator('#mdPreview').waitFor();
 assert.equal(await p.locator('#mdName').textContent(),path.basename(file));assert.equal(await p.locator('#mdSource').inputValue(),normalized(source));assert.ok(await p.locator('#mdSource').evaluate(e=>e.readOnly));assert.equal(await p.locator('#articleBackupStatus').textContent(),staged);
 assert.equal((await act(p)).id,'mdFile');await tabs(p,'mdTitle');await p.keyboard.press('Control+a');await p.keyboard.insertText('键盘确认题名');await tabs(p,'mdSource');
 assert.equal(await p.locator('#mdSource').inputValue(),normalized(source));
 await tabs(p,'mdApply');await tabs(p,'mdCancel');await p.keyboard.press('Enter');await p.locator('#mdPreview').waitFor({state:'hidden'});assert.deepEqual(await raw(p),initial);
 assert.equal((await act(p)).id,'mdFile');await p.keyboard.press('Tab');await p.keyboard.press('Shift+Tab');assert.equal((await act(p)).id,'mdFile');const [again]=await Promise.all([p.waitForEvent('filechooser',{timeout:10000}),p.keyboard.press('Space')]);await again.setFiles(file);await p.locator('#mdPreview').waitFor();await tabs(p,'mdTitle');await p.keyboard.press('Control+a');await p.keyboard.insertText('键盘确认题名');await tabs(p,'mdSource');await tabs(p,'mdApply');await p.keyboard.press('Enter');
 await p.locator('#mdOpen').waitFor();const [state,n,w]=await raw(p),record=JSON.parse(state).articles[0];assert.equal(record.title,'键盘确认题名');assert.equal(record.body,source);assert.deepEqual(JSON.parse(state).articles[1],old);assert.deepEqual([n,w],initial.slice(1));assert.equal((await act(p)).id,'mdOpen');assert.equal(await p.locator('#articleBackupStatus').textContent(),staged);assert.ok(await p.locator('#articleImportControls').isVisible());
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await p.keyboard.press('Enter');await p.locator('#articleSource').waitFor();assert.equal(await p.locator('#articleTitle').inputValue(),'键盘确认题名');assert.equal(await p.locator('#articleSource').inputValue(),normalized(source));
 console.log('PASS '+width+' preserved existing filter keyboard sequence; native filechooser Enter; keyboard title, source, cancel/Enter; keyboard confirm one, direct open; prior JSON preview untouched while on list; private and old rows unchanged',sha(record.body));
 }finally{await f.finish();}}
}finally{await r.close();}})().catch(e=>{console.error(e);process.exitCode=1;})
