'use strict';
const {assert,path,fs,server,boot,session,changes,frame,snap,sha}=require('./harness.cjs');
const outputs=process.env.REVIEW_OUT||path.join(__dirname,'final4-results');
const src=[
'行内代码：`https://site.invalid`{{cite:CodeBoundary}}',
'粗体：**https://site.invalid**{{cite:BoldBoundary}}',
'链接：[https://site.invalid](https://site.invalid/){{cite:LinkBoundary}}',
'数学：$\\text{https://site.invalid}$'+'{{cite:MathBoundary}}。',
'斜体：*https://site.invalid*{{cite:ItalicBoundary}}',
'裸地址：https://site.invalid/{{cite:UriOne}}/{{ref:UriTwo}}',
'继续裸地址：https://site.invalid/x?x={{cite:Query38}}&p={{cite:UriThree}}',
'字面代码：`https://site.invalid/{{cite:InCode}}`；数学：$\\text{ {{cite:InMath}} }$；超链接：[{{cite:InLabel}}](https://site.invalid/{{ref:InLink}}).',
'相邻真正标记 {{cite:After}} {{ref:After}}',
'',
...['CodeBoundary','BoldBoundary','LinkBoundary','MathBoundary','ItalicBoundary'].map(k=>'{{ref:'+k+'}} TARGET-'+k),
].join('\n\n');
(async()=>{const b=await boot(),rows=[];
for(const [name,dir] of [['before',process.env.REVIEW_BEFORE||path.join(__dirname,'fixed/dist')],['after',process.env.REVIEW_DIST||path.join(__dirname,'final4-dist/dist')]]){
 const srv=await server(dir),s=await session(b,srv,320),p=s.p;
 try{
 await s.go('compose');await p.locator('#articleSource').fill(src);await p.locator('#articlePreview').click();
 const root=p.locator('#articleProof [data-proof="body"]'),actual=await root.locator('.bib-cite').allTextContents();
 const ids=['CodeBoundary','BoldBoundary','LinkBoundary','MathBoundary','ItalicBoundary','After'];
 let x=await root.innerText();for(const k of ['UriOne','UriTwo','Query38','UriThree'])assert.ok(x.includes('{{cite:'+k+'}}')||x.includes('{{ref:'+k+'}}'),name+' inert embedded URI '+k);
 const inert=root.locator('code,.math-inline,a');assert.equal(await inert.locator('.bib-cite,.bib-ref,.bib-unresolved').count(),0);assert.ok(!await root.locator('.bib-cite,.bib-ref,.bib-unresolved').evaluateAll(ns=>ns.some(e=>/InCode|InMath|InLabel|InLink/.test(e.textContent))));const row={name,actual,expected:ids.map(k=>'['+k+']'),literalUris:4,ignoredWithinCodeMathAndLink:['InCode','InMath','InLabel','InLink']};rows.push(row);console.log(JSON.stringify(row));
 if(name==='before')assert.notDeepEqual(actual,row.expected,'regression negative control');
 else {
 assert.deepEqual(actual,row.expected);
 const old=(await root.locator('.bib-cite').count());assert.equal(old,6);
 await p.locator('#articleProof .bib-cite').nth(0).press('Enter');await p.locator('#articleProof .bib-back').waitFor();await p.keyboard.press('Tab');await p.keyboard.press('Enter');assert.ok(await root.locator('.bib-cite').nth(0).evaluate(e=>document.activeElement===e));
 }
 assert.deepEqual(s.errors,[]);assert.deepEqual(s.bad,[]);
 }finally{await s.ctx.close();await srv.close();}
}
await b.close();fs.writeFileSync(path.join(outputs,'token-boundaries.json'),JSON.stringify(rows,null,2));
})().catch(e=>{console.error(e);process.exitCode=1;});
