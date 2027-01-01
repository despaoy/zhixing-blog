// Run from the repository root. BASE_DIST is an extracted, unchanged owner dist.
'use strict';
const {chromium}=require('playwright'),path=require('node:path'),fs=require('node:fs/promises'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const old=process.env.BASE_DIST;if(!old)throw Error('BASE_DIST is required');
const fixture=['初读','普通的笔记','重读'].map((title,i)=>({id:'file-local-'+i,local:true,title,category:'日常思考',summary:'合成私有数据',date:'2026-12-31',tags:['测试'],body:'个人想法 '+i,...(i===1?{}:{excerpt:{v:1,articleId:'point-dg',title:'三维点云域泛化：从问题出发',text:'合成的历史摘录 '+i}})}));
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try{
 const result={browser:browser.version(),entry:'file://dist/index.html#notebook'};
 for(const [label,dir] of [['owner',old],['candidate',path.resolve('dist')]]){
  const ctx=await browser.newContext({viewport:{width:320,height:740}});
  const errors=[],journal=[],p=await ctx.newPage();
  p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>journal.push(r.url()));
  const url=pathToFileURL(path.join(dir,'index.html')).href+'#notebook';await p.goto(url);
  await p.evaluate(raw=>{localStorage.setItem('zx-drafts',raw);localStorage.setItem('zx-wall-state',JSON.stringify({id:'manga',auto:false}))},JSON.stringify(fixture));
  await p.reload();await p.locator('#posts a.post').nth(2).waitFor();
  await p.waitForFunction(()=>document.querySelector('#wallStatus').textContent==='当前壁纸：漫画手账');
  const barrier=journal.length;
  const r={ordinaryAndExcerptCards:await p.locator('#posts a.post').count(),sourcePanel:await p.locator('#excerptReview').count(),individualPages:[]};
  if(label==='owner'){
   assert.equal(r.sourcePanel,0);
   for(const i of [0,2]){
    await p.locator('#posts a').nth(i).click();await p.locator('.note-excerpt').waitFor();
    r.individualPages.push([await p.locator('.note-excerpt blockquote').textContent(),await p.locator('#articleBody').innerText()]);
    await p.locator('[data-return]').first().click();await p.locator('#posts .post').nth(2).waitFor();
   }
  }else{
   assert.equal(r.sourcePanel,1);await p.locator('#excerptReview summary').press('Enter');
   await p.locator('#excerptSource option').nth(1).waitFor({state:'attached'});
   await p.locator('#excerptSource').focus();await p.keyboard.press('ArrowDown');
   r.groupQuotes=await p.locator('#excerptReviewRows blockquote').allTextContents();
   r.groupThoughts=await p.locator('.excerpt-thought').allTextContents();
   r.original=await p.locator('#excerptOriginal').getAttribute('href');
   assert.deepEqual(r.groupQuotes,[fixture[0].excerpt.text,fixture[2].excerpt.text]);assert.deepEqual(r.groupThoughts,[fixture[0].body,fixture[2].body]);assert.equal(r.original,'#post/point-dg');
   await p.locator('#excerptReview').evaluate(el=>el.scrollIntoView({block:'start'}));
   await p.screenshot({path:path.join(__dirname,'notebook-320.png')});
   await p.locator('#excerptOriginal').press('Enter');await p.locator('.article-title').waitFor();
   assert.equal(await p.locator('#excerptReview,.excerpt-thought').count(),0);
   await p.goBack();await p.locator('#excerptOriginal').waitFor();
   r.returnFocus=await p.evaluate(()=>document.activeElement.id);assert.equal(r.returnFocus,'excerptOriginal');
  }
  r.reviewRequests=journal.length-barrier;r.rawBytesUnchanged=await p.evaluate(s=>localStorage.getItem('zx-drafts')===s,JSON.stringify(fixture));r.horizontalOverflow=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
  assert.equal(r.reviewRequests,0);assert.ok(r.rawBytesUnchanged);assert.equal(r.horizontalOverflow,0);assert.deepEqual(errors,[]);assert.ok(journal.every(u=>u.startsWith('file:')));
  result[label]=r;await ctx.close();
 }
 console.log(JSON.stringify(result,null,2));
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
