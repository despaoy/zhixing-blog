"use strict";
// DOM adapter: actual disclosure and user-visible commands, never internal app functions.
const {headRx}=require("./harness.cjs");
const CSEL="button.chapter-copy, button[data-share-section], button[aria-label*='复制']";
async function countCopy(p){return await p.locator(CSEL).count();}
async function button(p,i){
 const nav=p.locator(".reading-sheet .chapter-nav"),listBtn=nav.locator(CSEL).nth(i);
 if(await listBtn.count()){
  if(!await listBtn.isVisible())await nav.locator("summary").press("Enter");
  await listBtn.waitFor();return listBtn;
 }
 const inline=p.locator(CSEL).nth(i);await inline.waitFor();return inline;
}
const focusSel="#articleBody :is(h1,h2,h3,h4,h5,h6):focus";
async function selectedOptional(p){
 const target=p.locator(focusSel);
 if(!await target.count())return null;
 return {sel:focusSel,nextElement:()=>target.evaluate(e=>{let n=e.nextElementSibling;while(n&&!n.matches("p"))n=n.nextElementSibling;return n?.textContent||null;}),text:()=>target.evaluate(e=>e.textContent)};
}
async function selected(p){const a=await selectedOptional(p);if(!a)throw Error("No section heading focused after opening link");return a;}
const result=p=>p.locator('body [role="status"]:visible');
const successRx=/已复制|复制成功/;
async function success(p){return (await result(p).allTextContents()).some(t=>successRx.test(t)&&!/未复制|未能|没有复制/.test(t));}
async function waitSuccess(p){await result(p).filter({hasText:successRx}).first().waitFor({timeout:2000});}
const manual=p=>p.locator("input[readonly]:visible,textarea[readonly]:visible").first();
const visibleManualCount=p=>p.locator("input[readonly]:visible,textarea[readonly]:visible").count();
async function stale(p){return /章节(?:链接)?(?:已)?(?:失效|变更|不存在|不可用)|未能定位|找不到(?:原|此|这|对应)?(?:章节|小节)|未找到(?:对应|此|这|原)?章节|该章节.+?(?:不存在|变动|变化|调整)|章节.+?变化/.test(await p.locator("#content").innerText());}
module.exports={button,selected,selectedOptional,success,waitSuccess,manual,visibleManualCount,stale,countCopy};
