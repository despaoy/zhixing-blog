'use strict';
// Separate the browser's own history traversal from the preview's Escape/Return controls.
const path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try{const p=await b.newPage({viewport:{width:320,height:740}});
 const u=pathToFileURL(path.resolve(process.argv[2]||'dist','index.html')).href;
 await p.goto(u+'#studio');await p.locator('a[href="#compose"]').first().click();await p.locator('#articleTitle').fill('合成浏览器返回样本');
 const md='# 首节\n\n'+('甲乙丙丁记录。'.repeat(100))+'\n\n## 次节\n\n'+('复查。'.repeat(180));
 await p.locator('#articleSource').fill(md);await p.locator('#articlePreview').click();const nav=p.locator('#articleProof .chapter-nav');
 await nav.locator('summary').press('Enter');await nav.locator('li button').last().press('Enter');
 const before=await p.evaluate(()=>[location.hash,history.state.zxVisit,localStorage.getItem('zx-article-drafts-v1')]);
 await p.goBack();await p.locator('#returnEdit').waitFor();assert.equal(await p.evaluate(()=>location.hash),'#studio');await p.goForward();
 await p.locator('#articleSource').waitFor();assert.equal(await p.locator('#articleSource').inputValue(),md);assert.equal(await p.locator('#articleTitle').inputValue(),'合成浏览器返回样本');
 assert.deepEqual(await p.evaluate(()=>[location.hash,history.state.zxVisit,localStorage.getItem('zx-article-drafts-v1')]),before);
 console.log(JSON.stringify({browser:b.version(),viewport:[320,740],origin:'isolated file:',back:'#studio',forward:'#compose',sameHistoryEntry:true,unchangedUnsavedForm:true,savedArticles:before[2],previewReopened:await p.locator('#articleProof').evaluate(d=>d.open)}));
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
