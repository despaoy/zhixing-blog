// Independent measuring surface: native textarea clone's prefix height after
// native selection has settled; asserts the selected wrapped line is on screen.
// Synthetic text in a disposable file:// origin; no referenced file is read.
'use strict';
const {chromium}=require('playwright'), assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 try{
  const rows=[];
  for(const width of [320,1280]){
   const p=await b.newPage({viewport:{width,height:740}});
   await p.goto(pathToFileURL(path.resolve('dist/index.html')).href+'#compose');
   const s=p.locator('#articleSource');
   const body=Array.from({length:95},(_,i)=>'段落 '+i+' '+'paper 甲 text qi '.repeat(6)+(i%19===1?' [资源](target'+i+')':'')).join('\n');
   await s.fill(body);await p.locator('#articleCheckRefs').click();const buttons=await p.locator('[data-ref-locate]').all();
   assert.equal(buttons.length,5);
   for(const btn of buttons){
    await btn.focus();await p.keyboard.press('Enter');
    const row=await s.evaluate(async e=>{
     await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);
     const x=e.cloneNode();e.after(x);x.removeAttribute('id');x.style.height='0px';x.style.minHeight='0';
     x.style.width=e.getBoundingClientRect().width+'px';x.value=e.value.slice(0,e.selectionStart)+'x';
     const cs=getComputedStyle(e), line=parseFloat(cs.lineHeight), y=x.scrollHeight-parseFloat(cs.paddingBottom)-line;
     x.remove();return {sample:e.value.slice(e.selectionStart,e.selectionEnd),offset:y-e.scrollTop,height:e.clientHeight,line};
    });
    assert.ok(row.offset>=-2&&row.offset+row.line<=row.height+2,JSON.stringify(row));rows.push({width,...row});
   }await p.close();
  }console.log(JSON.stringify({chromium:b.version(),rows},null,2));
 } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
