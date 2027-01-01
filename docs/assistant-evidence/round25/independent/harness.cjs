"use strict";
// Independent browser probe. DIST points to the unpacked public static site.
// Isolated Playwright profile, loopback only, clipboard/execCommand always replaced.
const fs=require("node:fs"),http=require("node:http"),path=require("node:path");
const assert=require('node:assert/strict');
const {chromium}=require("playwright");
const headRx='h1,h2,h3,h4,h5,h6';
const only=String(process.env.ONLY||"");
const long=Array.from({length:12},(_,i)=>"合成实验段落 "+(i+1)+"。为了区分标题与正文而设置的占位内容。").join("\n\n");
const sec=(title,key,n=2)=>"## "+title+"\n\n"+key+"。\n\n"+Array(n).fill(long).join("\n\n");
const sections=[sec("引言","context"),sec("参数 $x_i$","formula first"),sec("相同标题","duplicate first"),sec("相同标题","duplicate second"),sec("参数 $x_i$","formula second")+"\n\n\u542b\u516c\u5f0f $y = x^2$ \u3002","小结\n----\n\nlast section.\n\n"+long];
const fixtureID="public-synthetic";
const fixtures={normal:sections,insert:[sec("前置章节","insert"),...sections],reorder:[sections[0],sections[3],sections[1],sections[2],sections[5],sections[4]],deleted:sections.filter((v,i)=>i!==3),renamed:sections.map((v,i)=>i===3?v.replace("## 相同标题","## 已改名"):v),sameInsert:[...sections.slice(0,2),sec("相同标题","duplicate extra"),...sections.slice(2)],single:["## 单页短注\n\n只含一句。"],none:["没有章节的短文。"],source:["# 纯文本\n\n"+"长".repeat(131080)]};
async function launch(dist,settings={}) {
 const root=path.resolve(dist),stock=new Map(),variant={name:settings.variant||"normal"};
 const errors=[],requests=[];
 const server=http.createServer((req,res)=>{
  let pathname=new URL(req.url,"http://localhost").pathname.replace(/^\/publication\//,"/");
  if(pathname==="/")pathname="/index.html";
  const file=path.resolve(root,"."+pathname);if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return res.writeHead(404).end();
  const ext=path.extname(file);res.setHeader("Content-Type",({".js":"text/javascript",".css":"text/css",".html":"text/html; charset=utf-8",".svg":"image/svg+xml",".webp":"image/webp"})[ext]||"application/octet-stream");
  res.setHeader("Cache-Control","no-store");
  if(pathname==="/app.js"&&settings.fixture){
   let js=fs.readFileSync(file,"utf8");
   const item={id:fixtureID,category:"科研笔记",title:"隔离科研文章",date:"2026-12-01",summary:"仅供测试的公开文字",tags:["测试"],body:fixtures[variant.name].join("\n\n")};
   const marker="const categories=";assert(js.includes(marker),"fixture bootstrap marker");
   js=js.replace(marker,()=>"initial.push("+JSON.stringify(item)+");\n"+marker);res.end(js);return;
  }
  fs.createReadStream(file).pipe(res);
 });
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 const origin="http://127.0.0.1:"+server.address().port;
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true});
 async function context(width=1200,mode="ok"){
  const ctx=await browser.newContext({viewport:{width,height:width>500?800:660}});
  await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){requests.push(u.protocol+"//"+u.host);return r.abort();}return r.continue();});
  await ctx.addInitScript(({cm})=>{
   const log=window.review={writes:[],legacy:[],mode:cm};
   const clip={writeText(s){log.writes.push(s);if(log.mode==="reject")return Promise.reject(new DOMException("fixture denial","NotAllowedError"));if(log.mode==="throw")throw new Error("fixture failure");if(log.mode==="pending")return new Promise((resolve,reject)=>Object.assign(log,{resolve,reject}));return Promise.resolve();}};
   Object.defineProperty(navigator,"clipboard",{configurable:true,value:cm==="missing"?undefined:clip});
   Object.defineProperty(document,"execCommand",{configurable:true,value:(cmd)=>{log.legacy.push(cmd);return false;}});
  },{cm:mode});
  ctx.setDefaultTimeout(15000);ctx.setDefaultNavigationTimeout(45000);ctx.on("page",p=>p.on("pageerror",e=>errors.push(String(e))));
  return ctx;
 }
 return {browser,context,errors,requests,url:origin+"/publication/",variant,close:async()=>{await browser.close();await new Promise(resolve=>server.close(resolve));}};
}
const stable=page=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
async function readTitle(page){await page.locator("#articleBody").waitFor();await stable(page);return page.locator(".article-title").innerText();}
async function metrics(page,selector="#articleBody :focus"){return page.locator(selector).evaluate(h=>{const r=h.getBoundingClientRect(),nav=document.querySelector('.reading-sheet > .chapter-nav'),bar=nav?.getBoundingClientRect(),isFixed=nav&&getComputedStyle(nav).position==="sticky"&&bar.top<1;const x=Math.min(r.right-1,r.left+6),y=Math.min(r.bottom-1,r.top+Math.min(6,r.height/2)),recv=document.elementFromPoint(x,y);return{tag:h.nodeName,y:Math.round(scrollY),top:Math.round(r.top),bottom:Math.round(r.bottom),bar:Math.round(isFixed?bar.bottom:0),viewport:innerHeight,wide:document.documentElement.scrollWidth>innerWidth+1,hit:h.contains(recv)||recv===h};});}
async function records(obj){const entries=Object.entries(obj);console.log(JSON.stringify(Object.fromEntries(entries),null,2));}
module.exports={launch,headRx,fixtureID,fixtures,stable,readTitle,metrics,assert,only,records};
