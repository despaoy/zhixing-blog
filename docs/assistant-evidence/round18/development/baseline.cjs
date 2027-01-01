'use strict';
// Run on the unmodified parent revision with Playwright + CHROMIUM_PATH.
const { chromium }=require('playwright'), assert=require('node:assert/strict'), path=require('node:path'), {pathToFileURL}=require('node:url');
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try{const page=await browser.newPage({viewport:{width:320,height:700}}),file=pathToFileURL(path.resolve(process.env.CHAPTER_BASE_DIST || 'dist','index.html')).href;
page.setDefaultTimeout(4000); page.on('dialog',d=>d.accept());await page.goto(file+'#studio');
const prose='合成观测，比较相同样本。'.repeat(50);
const body=['# 概览',prose,'## 观测',prose,'### 公式 $x_i$ 与 `key`',prose,'~~~text\n# 代码里的假标题\n~~~','## 观测',prose].join('\n\n');
await page.locator('#mdFile').setInputFiles({name:'样本.md',mimeType:'text/markdown',buffer:Buffer.from(body)});
await page.locator('#mdApply').click();await page.locator('#mdOpen').click();await page.locator('#articlePreview').click();
async function inspect(selector){return page.locator(selector).evaluate(b=>({route:location.hash.split('/')[0],headings:[...b.querySelectorAll('h1,h2,h3,h4,h5,h6')].map(h=>[h.tagName,h.textContent,h.id]),readerControls:(b.closest('dialog')||b.closest('article')).querySelectorAll('nav,details,select').length}));}
const proof=await inspect('[data-proof=body]'); assert.equal(proof.headings.length,4);assert.equal(proof.readerControls,0);
await page.locator('#returnToDraft').click();await page.goto(file+'#write');await page.locator('#title').fill('合成阅读稿');await page.locator('#body').fill(body);await page.locator('#editor button[type=submit]').click();await page.locator('#articleBody').waitFor();
const post=await inspect('#articleBody');assert.deepEqual(post.headings,proof.headings);assert.equal(post.readerControls,0);
console.log(JSON.stringify({post,proof},null,2));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
