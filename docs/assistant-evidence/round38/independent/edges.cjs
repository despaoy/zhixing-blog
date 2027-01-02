const {assert,path,fs,server,boot,session,frame}=require('./harness.cjs'),{body}=require('./fixture.cjs');
(async()=>{const dir=process.env.REVIEW_DIST||path.join(__dirname,'frozen/dist'),br=await boot(),srv=await server(dir);
try{const results=[];for(const proof of [false,true]){
const s=await session(br,srv,320),p=s.p;
try{await s.go(proof?'compose':'post/scope-a');if(proof){await p.locator('#articleSource').fill(body('DRAFT'));await p.locator('#articlePreview').click();}
const cite=p.locator('.bib-cite').nth(1);
for(const edge of ['fully visible at top','half visible at top','fully visible at bottom']){
 const setup=await cite.evaluate((e,edge)=>{
 const p=e.closest('dialog'),scroller=p||document.scrollingElement,bar=p?.querySelector('.proof-toolbar')||document.querySelector('.chapter-nav');
 e.scrollIntoView({block:'center'});const bound=p?p.getBoundingClientRect().bottom:innerHeight;
 const top=bar.getBoundingClientRect().bottom+(edge==='half visible at top'?-10:1);
 const target=edge.includes('bottom')?bound-e.getBoundingClientRect().height-1:top;
 scroller.scrollTop+=e.getBoundingClientRect().top-target;
 const r=e.getBoundingClientRect(),yy=edge.includes('half')?r.bottom-2:r.top+r.height/2,xx=r.left+r.width/2;const hit=document.elementFromPoint(xx,yy);
 return {x:xx,y:yy,clickable:e===hit||e.contains(hit),oldY:scroller.scrollTop,top:r.top,bottom:r.bottom,barBottom:bar.getBoundingClientRect().bottom,bound};
 },edge);
 if(!setup.clickable){results.push({proof,edge,setup,skipped:'point outside viewport'});continue;}
 await p.mouse.click(setup.x,setup.y);await p.locator('.bib-back:visible').waitFor();await p.keyboard.press('Tab');await p.keyboard.press('Enter');await frame(p);
 const post=await cite.evaluate(e=>({top:e.getBoundingClientRect().top,y:(e.closest('dialog')||document.scrollingElement).scrollTop,focus:e===document.activeElement}));
 results.push({proof,edge,setup,post,delta:post.y-setup.oldY});
}
}finally{await s.ctx.close();}}
console.log(JSON.stringify(results,null,2));}finally{await br.close();await srv.close();}})().catch(e=>{console.error(e);process.exitCode=1});
