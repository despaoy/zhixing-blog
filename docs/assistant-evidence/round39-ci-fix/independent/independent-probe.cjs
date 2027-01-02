'use strict';
// Isolated synthetic public-catalogue record + standard compose proof. No account,
// real drafts, network services, screenshots, content dumps or timings-as-assertions.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto');
const {chromium}=require('playwright'), {strict:assert}=require('node:assert');
const [rootArg,mode,tag]=process.argv.slice(2),root=path.resolve(rootArg),script=fs.readFileSync(path.join(root,'reading-chapters.js'),'utf8');
const chrome=process.env.CHROMIUM_PATH;
const seed='实验样例：只使用合成的段落进行排版。'.repeat(4);
const filler=Array.from({length:21},(_,i)=>(i+1)+' '+seed).join('\n\n');
const text=['# 合成用例',filler,'第一处 {{cite:R.1}}',filler,'## 对照','第二处 {{cite:R.1}}','[普通链接](https://example.invalid)',filler,'## 书目','{{ref:R.1}} 合成条目。',filler].join('\n\n');
const record={id:'r39-independent',title:'排版合成用例',summary:'合成',body:text,category:'生活日常',tags:[],date:'2026-12-18'};
const mime={'.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.html':'text/html; charset=utf-8','.webp':'image/webp'};
const errors=[],results=[];
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 const file=path.join(root,pathname==='/'?'index.html':pathname);
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);return res.end();}
 let data=fs.readFileSync(file);
 if(pathname==='/app.js'){let s=data.toString();assert.equal(s.split('const categories=').length,2);data=s.replace('const categories=',()=>`initial.unshift(${JSON.stringify(record)});\nconst categories=`);}
 res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});res.end(data);
});
const paint=p=>p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
const digest=s=>crypto.createHash('sha256').update(s).digest('hex');
(async()=>{
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const base='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({executablePath:chrome,headless:true});
 try{
 for(const width of (process.env.WIDTHS||'320,1280').split(',').map(Number)){
 for(const author of (process.env.PUBLIC_ONLY? [false]:[false,true])){
  for(const schedule of (process.env.SCHEDULES?process.env.SCHEDULES.split(','):mode==='negative'?['key-late','late','early']:mode==='key'?['key-late']:mode==='simple'?['held']:['click','early','held','late','key-late','mixed-held','drag-away','touch-cancel','tab-cite','tab-link'])){
   for(const requestedGap of(process.env.GAPS?process.env.GAPS.split(',').map(Number):['tab-link','tab-cite','touch-cancel','drag-away'].includes(schedule)?[-7]:[1,-7])){
    const ctx=await browser.newContext({viewport:{width,height:760},serviceWorkers:'block',hasTouch:schedule==='touch-cancel'});
    try{
     const p=await ctx.newPage();p.setDefaultTimeout(5500);
     p.on('pageerror',e=>errors.push(String(e.message).slice(0,160)));
     await p.route('**/*',r=>{const q=r.request(),u=new URL(q.url());if(u.origin!==base||q.method()!=='GET'||u.search)errors.push('unexpected network');return u.origin===base?r.continue():r.abort();});
     await p.addInitScript(()=>{
      localStorage.setItem('zx-wall-state',JSON.stringify({id:'manga',auto:false}));
     });
     if(author){await p.goto(base+'/#compose');await p.locator('#articleSource').fill(text);await p.locator('#articlePreview').click();}
     else await p.goto(base+'/#post/r39-independent');
     const el=p.locator((author?'[data-proof="body"]':'#articleBody')+(schedule==='tab-link'?' a': ' .bib-cite')).nth(schedule==='tab-link'?0:1);
     await el.waitFor();await paint(p);
     if(author && (schedule.startsWith('tab-')||schedule==='touch-cancel'||schedule==='drag-away'))continue; // document sticky control is public-only
     const info=await el.evaluate((el,[gap,late,tab,schedule])=>{
      const d=el.closest('dialog'),s=d||document.scrollingElement,bar=d?.querySelector('.proof-toolbar')||document.querySelector('.chapter-nav,.reader-appearance');
      const rect=()=>{const r=el.getBoundingClientRect(),b=bar.getBoundingClientRect();return {y:s.scrollTop,outer:scrollY,top:r.top,gap:r.top-b.bottom,barTop:b.top};};
      window.marks=[];const trace=(event)=>marks.push({event,...rect(),focus:document.activeElement?.classList.contains('bib-cite')?'cite':document.activeElement?.classList.contains('bib-ref')?'ref':document.activeElement?.classList.contains('bib-back')?'back':'other'});
      window.rect=rect;window.rel=()=>{};window.heldCount=0;
      for(const ev of ['pointerdown','mousedown','focusin','pointerup','mouseup','click'])document.addEventListener(ev,e=>{if(e.target===el||e.target.classList?.contains('bib-back')||e.target.classList?.contains('bib-ref'))trace(ev);},true);
      // Hold only RAFs registered during focusin on this exact element. Leave every
      // other frame, focus event and application operation normal. Support native
      // cancellation even after the underlying callback would have fired.
      if(late){
       let inside=false,hold=true;const queued=new Map(),raf=requestAnimationFrame.bind(window),cancel=cancelAnimationFrame.bind(window);
       document.addEventListener('focusin',e=>{inside=e.target===el},true);
       window.addEventListener('focusin',()=>{inside=false;});
       window.requestAnimationFrame=f=>{
        if(!inside||!hold)return raf(f);
        let id;id=raf(t=>{if(!queued.has(id))return;if(hold){queued.set(id,()=>f(t));}else{queued.delete(id);f(t);}});
        queued.set(id,null);heldCount++;trace('queued');return id;
       };
       window.cancelAnimationFrame=id=>{queued.delete(id);cancel(id);};
       window.rel=()=>{hold=false;trace('before-release');for(const [id,g] of [...queued]){if(g){queued.delete(id);g();}}trace('after-release');};
      }
      el.scrollIntoView({block:'center'});s.scrollTop+=el.getBoundingClientRect().top-(bar.getBoundingClientRect().bottom+gap);
      if(tab){
       const nodes=[...document.querySelectorAll('input,button,a[href],select,textarea,summary,pre[tabindex]')].filter(e=>e.tabIndex>=0&&!e.disabled&&e.getClientRects().length&&!e.closest('details:not([open])')&&!e.closest('[hidden]'));
       const prev=nodes[nodes.indexOf(el)-1];if(!prev)throw Error('no adjacent Tab control');prev.focus({preventScroll:true});
      }
      const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.bottom-2;
      return {...rect(),pointerX:x,pointerY:y,hit:document.elementFromPoint(x,y)===el};
     },[requestedGap,['late','key-late','mixed-held'].includes(schedule),schedule.startsWith('tab-')||['key-late','mixed-held'].includes(schedule),schedule]);
     let steps={},extra={};const get=()=>el.evaluate(e=>({y:rect().y,gap:rect().gap,outer:scrollY,hit:(()=>{const r=e.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===e;})(),focus:e===document.activeElement,top:rect().top,at:document.activeElement?.className}));
     if(schedule.startsWith('tab-')){
      await p.keyboard.press('Tab');await paint(p);const end=await get();
      results.push({tag,width,which:'public',schedule,requestedGap,initialGap:info.gap,endGap:end.gap,focus:end.focus,hit:end.hit,ok:end.focus&&end.hit&&end.gap>=3});continue;
     }
     assert.equal(info.hit,true,'click point obstructed');
     if(schedule==='touch-cancel'||schedule==='drag-away'){
      let cancel=null;
      if(schedule==='touch-cancel'){
       await p.evaluate(()=>document.addEventListener('pointercancel',e=>window.sawCancel=[e.isTrusted,e.pointerType],{once:true,capture:true}));
       const cdp=await ctx.newCDPSession(p);
       await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:info.pointerX,y:info.pointerY}]});
       await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
       cancel=await p.evaluate(()=>window.sawCancel);
      }else{
       await p.mouse.move(info.pointerX,info.pointerY);await p.mouse.down();await paint(p);await p.mouse.move(2,310);await p.mouse.up();
      }
      const noJump=!(await p.locator('.bib-back').count());
      // A native Tab after a different focus target must reveal this occurrence.
      await p.locator('#articleBody .bib-cite').first().focus();await paint(p);
      const under=await el.evaluate((e,g)=>{let s=document.scrollingElement,b=document.querySelector('.chapter-nav');s.scrollTop+=e.getBoundingClientRect().top-b.getBoundingClientRect().bottom-g;return rect().gap;},-7);
      await p.keyboard.press('Tab');await paint(p);const end=await get();
      results.push({tag,width,which:'public',schedule,requestedGap,initialGap:under,endGap:end.gap,focus:end.focus,hit:end.hit,noJump,cancel,ok:noJump&&end.focus&&end.hit&&end.gap>=3&&(schedule!=='touch-cancel'||(cancel?.[0]&&cancel[1]==='touch'))});continue;
     }
     if(schedule==='mixed-held'){
      await p.keyboard.press('Tab');assert.equal(await el.evaluate(e=>e===document.activeElement),true);
      Object.assign(info,await get());
      await p.mouse.move(info.pointerX,info.pointerY);await p.mouse.down();
      await paint(p);await p.evaluate(()=>rel());await paint(p);steps.beforeUp=await get();await p.mouse.up();
     }else
     if(schedule==='held'){
      await p.mouse.move(info.pointerX,info.pointerY);await p.mouse.down();await paint(p);steps.beforeUp=await get();await p.mouse.up();
     }else if(schedule==='key-late'){await p.keyboard.press('Tab');assert.equal(await el.evaluate(e=>e===document.activeElement),true);Object.assign(info,await get());await p.keyboard.press('Enter');}else{await p.mouse.click(info.pointerX,info.pointerY);}
     const scope=p.locator(author?'[data-proof="body"]':'#articleBody');
     await scope.locator('.bib-back').waitFor();
     if(schedule==='early')await paint(p); // old local RAF runs away from its source
     await p.keyboard.press('Tab');await p.keyboard.press('Enter');
     const pre=await get();if(schedule==='late'||schedule==='key-late'){await paint(p);await p.evaluate(()=>rel());}
     await paint(p);const end=await get();
     const ev=await p.evaluate(()=>({held:heldCount,marks}));
     const d=end.y-info.y;
     results.push({tag,width,which:author?'proof':'public',schedule,requestedGap,from:info.y,initialGap:info.gap,delta:d,offsetBeforeUp:steps.beforeUp?steps.beforeUp.y-info.y:null,preReleaseOffset:pre.y-info.y,held:ev.held,focus:end.focus,outerDelta:end.outer-info.outer,ok:d===0&&end.top===info.top&&end.focus&&end.outer===info.outer&&(!steps.beforeUp||steps.beforeUp.y===info.y),...(d?{events:ev.marks.map(m=>[m.event,m.y-info.y,m.focus])}:{})});
    }finally{await ctx.close();}
   }
  }
 }}
 }finally{await browser.close();await new Promise(ok=>server.close(ok));}
 const result={input:{tag,sha256:digest(script),mode},browser:'Chromium 151.0.7922.34 Linux / Playwright 1.62.1',errors,results};
 console.log(JSON.stringify(result,null,2));
})().catch(e=>{console.error(e);process.exitCode=1;server.close();});
