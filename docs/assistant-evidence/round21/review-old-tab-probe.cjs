// Copy the baseline's original tests into a disposable local directory with
// frozen candidate dist. Preserve ALL original checks, augment only terminal Tab expectation.
// Usage: node review-old-tab-probe.cjs baseline/tests candidate/dist
const A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
const [tests,dist]=process.argv.slice(2).map(x=>fs.realpathSync(x));
const root=fs.mkdtempSync(path.join(os.tmpdir(),'zx-review-tab-'));
try{
 fs.cpSync(tests,path.join(root,'tests'),{recursive:true});fs.cpSync(dist,path.join(root,'dist'),{recursive:true});
 const t=path.join(root,'tests/app.test.browser.cjs'),src=fs.readFileSync(t,'utf8');
 const old="await page.keyboard.press('Tab');\n    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('href')), '#post/entry-13');";
 A.equal(src.split(old).length,2);
 const modified=src.replace(old,`const beforeTab=await page.evaluate(()=>({href:document.activeElement.getAttribute('href'),y:scrollY,q:document.getElementById('search').value,html:document.activeElement.outerHTML.slice(0,110)}));
    await page.keyboard.press('Tab');
    const firstTab=await page.evaluate(()=>{const e=document.activeElement,r=e.getBoundingClientRect();return {tag:e.tagName,id:e.dataset.later,pressed:e.getAttribute('aria-pressed'),visible:e.matches(':focus-visible'),sameCard:e.previousElementSibling?.getAttribute('href'),fit:r.left>=0&&r.right<=innerWidth&&r.top<innerHeight&&r.bottom>0,y:scrollY}});
    assert.equal(firstTab.tag, 'BUTTON');assert.equal(firstTab.id,'entry-12');assert.equal(firstTab.pressed,'false');assert.equal(firstTab.sameCard,'#post/entry-12');assert.ok(firstTab.visible&&firstTab.fit, JSON.stringify(firstTab));
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('href')), '#post/entry-13');
    const secondTab=await page.evaluate(()=>({href:document.activeElement.getAttribute('href'),focusVisible:document.activeElement.matches(':focus-visible'),y:scrollY}));
    assert.ok(secondTab.focusVisible);
    console.log('probe '+JSON.stringify({width,originY,articleY,beforeTab,firstTab,secondTab,allPriorAssertionsPreserved:true}));`);
 fs.writeFileSync(t,modified);
 const result=cp.spawnSync(process.execPath,['--test','--test-name-pattern','journal list, keyboard focus and article history',t],{encoding:'utf8',env:{...process.env,NODE_PATH:path.dirname(path.dirname(require.resolve('playwright')))} ,timeout:120000});
 process.stdout.write(result.stdout);process.stderr.write(result.stderr);process.exitCode=result.status;
}finally{fs.rmSync(root,{recursive:true,force:true})}
