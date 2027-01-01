// Direct file:// entry, using only UI controls to create one synthetic private note.
// Usage: CHROMIUM_PATH=... node file-entry.cjs <frozen-dist> <report.json>
'use strict';
const assert=require('node:assert/strict'),{chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const [dist,output]=process.argv.slice(2),src=pathToFileURL(path.resolve(dist,'index.html')).href;
const term='FiLe_Paper19',body='合成观察。'.repeat(480)+' 局部前 '+term+' 局部后 '+'合成结语。'.repeat(60);
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});try{
 const runs=[];for(const width of [320,1280]){
 const ctx=await browser.newContext({viewport:{width,height:740}});try{let network=[],errors=[];
 await ctx.route(/^https?:/,r=>{network.push(r.request().method()+' '+r.request().resourceType());return r.abort()});
 const p=await ctx.newPage();p.on('pageerror',e=>errors.push(String(e)));p.setDefaultTimeout(6000);await p.goto(src+'#write');
 await p.locator('#title').fill('合成本机样本');await p.locator('#summary').fill('不含关键词的原摘要');await p.locator('#body').fill(body);
 await p.locator('#editor button[type=submit]').click();await p.waitForURL(/#post\/local-/);const noteRoute=new URL(p.url()).hash;
 await p.locator('a.back[data-return]').first().click();await p.getByRole('searchbox',{name:'搜索私人笔记'}).fill('file_paper19');
 const card=p.locator('#posts a.post');assert.ok((await card.innerText()).includes('局部前 '+term+' 局部后'));assert.equal(await card.getAttribute('href'),noteRoute);
 await card.focus();await p.keyboard.press('Enter');await p.locator('#articleBody').waitFor();
 await p.goBack();await p.locator('#posts .post').waitFor();assert.equal(await p.locator('#search').inputValue(),'file_paper19');assert.equal(await p.evaluate(()=>document.activeElement.getAttribute('href')),noteRoute);
 await p.locator('[data-nav][href="#articles"]').click();await p.getByRole('searchbox',{name:'搜索文章'}).waitFor();assert.equal(await p.locator('#search').inputValue(),'');
 await p.locator('#search').fill('file_paper19');assert.equal(await p.locator('#posts .post').count(),0);
 assert.ok(!p.url().toLowerCase().includes('paper19'));assert.deepEqual(network,[]);assert.deepEqual(errors,[]);
 runs.push({width,saveThroughEditor:true,privateContext:true,restoredQueryAndFocus:true,privateHitsOnPublicSearch:0,outboundHttpAttempts:network.length,pageErrors:errors});}finally{await ctx.close()}}
 fs.writeFileSync(output,JSON.stringify({entry:'file://',chromium:browser.version(),runs},null,2)+'\n');console.log(JSON.stringify(runs));
 }finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
