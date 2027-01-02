'use strict';
const {assert,path,fs,server,boot,session,changes,frame,snap,sha}=require('./harness.cjs');
const dist=process.env.REVIEW_DIST||path.join(__dirname,'fixed/dist'),out=process.env.REVIEW_OUT||path.join(__dirname,'final-results');
(async()=>{const b=await boot(),srv=await server(dist);
const checks=[];try{const s=await session(b,srv,320),p=s.p;try{
const raw=[
'{{cite:Yes38}} should resolve, {{cite:SoleMissing38}} should not.',
'[{{ref:RejectLabel}}]: <./{{cite:RelativeDestination}}> "{{ref:Title38}}"',
'',
'[refuri]:','  <file:///tmp/synthetic/{{ref:MultiDest}}> "synthetic {{cite:MultiTitle}}"',
'',
'<file:///tmp/synthetic/{{ref:Angle}}> bare https://synthetic.invalid/{{cite:Address}}.',
'',
'[{{cite:RejectedLinkLabel}}](./{{ref:RejectedDestination}}) \u3002普通 {{ref:Yes38}} TARGET38'].join('\n');
await s.go('compose');const field=p.locator('#articleSource'),btn=p.locator('#articlePreview'),dlg=p.locator('#articleProof'),root=dlg.locator('[data-proof="body"]');await field.fill(raw);
const before=await snap(p);await changes(p);await btn.click();await dlg.locator('.bib-report summary').press('Enter');
const diagnost=await dlg.locator('.bib-report').innerText();assert.deepEqual(await root.locator('.bib-cite').allTextContents(),['[Yes38]']);
assert.deepEqual(await root.locator('.bib-unresolved').allTextContents(),['[SoleMissing38]（缺少条目）']);
for(const k of ['RejectLabel','RelativeDestination','Title38','MultiDest','MultiTitle','Angle','Address','RejectedLinkLabel','RejectedDestination'])assert.ok(!diagnost.includes(k),k);
assert.equal(await root.locator('.bib-ref').count(),1);await p.keyboard.press('Escape');assert.equal(await field.inputValue(),raw);
checks.push({test:'rejected ref definition label, destination, title, multiline, bare and angle URI',valid:1,realMissing:1,ignoredIds:9});
const limit='{{ref:R}}'+'{{cite:R}}'.repeat(1024);
await field.fill(limit);await btn.click();assert.equal(await dlg.locator('.bib-cite,.bib-ref').count(),0);assert.equal(await root.innerText(),limit);assert.match(await dlg.locator('.bib-report').innerText(),/未核对/);
await p.keyboard.press('Escape');checks.push({test:'1025 markers preserve complete text with unchecked warning',characters:limit.length});
const big='t'.repeat(131080)+' {{cite:R}}';await field.fill(big);await btn.click();assert.equal(await root.textContent(),big);assert.ok(await root.evaluate(n=>n.classList.contains('source-only')));
assert.equal(await dlg.locator('.bib-cite,.bib-ref,.bib-report').count(),0);await p.keyboard.press('Escape');assert.equal(await field.inputValue(),big);
assert.deepEqual(await snap(p),before);assert.deepEqual(await p.evaluate(()=>changed38),[]);checks.push({test:'long whole-source fallback after checked proof, no stale diagnostics',characters:big.length});assert.deepEqual(s.errors,[]);assert.deepEqual(s.bad,[]);
}finally{await s.ctx.close();}
const z=await session(b,srv,320);try{const p=z.p;await p.route('**/article-bibliography.js',r=>r.abort());await z.go('post/scope-a');const root=p.locator('#articleBody');await root.waitFor();assert.ok((await root.innerText()).includes('OCCFIRST38 {{cite:Shared38}}'));assert.equal(await root.locator('.bib-cite,.bib-ref').count(),0);assert.ok((await p.locator('.render-status').innerText()).includes('文献核对未加载'));assert.deepEqual(z.errors,[]);checks.push({test:'missing local extension, unparsed, no false all-clear'});}finally{await z.ctx.close();}
console.log(JSON.stringify(checks));fs.writeFileSync(path.join(out,'supplemental.json'),JSON.stringify(checks,null,2));
}finally{await b.close();await srv.close();}})().catch(e=>{console.error(e);process.exitCode=1});
