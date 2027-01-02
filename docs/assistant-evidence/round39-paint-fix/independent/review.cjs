'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {chromium}=require('playwright'),{PNG}=require('playwright-core/lib/utilsBundle');
const [arg,mode='geometry',count='4']=process.argv.slice(2),root=path.resolve(arg),tests=path.join(root,'tests'),dist=path.join(root,'dist');
const [privatePath,privateQuery]=['not-a-public-fixture-marker-X','query-marker-private-Y'];
const note=(id,title=id)=>({id,title,category:'生活日常',tags:['生活'],date:'2026-12-18',body:'合成',summary:'合成',local:true});
const box={x:1,y:32,width:4,height:128};
let serverHits=0;const server=http.createServer((q,s)=>{serverHits++;const url=new URL(q.url,'http://test').pathname,file=path.resolve(dist,'.'+(url==='/'?'/index.html':url));if(!file.startsWith(dist+path.sep)||!fs.statSync(file,{throwIfNoEntry:false})?.isFile())return s.writeHead(404).end();s.setHeader('content-type',({html:'text/html;charset=utf-8',js:'text/javascript',css:'text/css',webp:'image/webp'})[path.extname(file).slice(1)]||'application/octet-stream');fs.createReadStream(file).pipe(s)});
const hash=a=>crypto.createHash('sha256').update(a.data).digest('hex').slice(0,16);
const diff=(a,b)=>{let px=0,n=0,peak=0,first=[];for(let i=0;i<a.data.length;i+=4){let touched=false;for(let k=0;k<4;k++){const d=Math.abs(a.data[i+k]-b.data[i+k]);if(d){n++;touched=true;peak=Math.max(peak,d);if(first.length<3)first.push([i/4%4,i/4>>2,k,a.data[i+k],b.data[i+k]])}}px+=Number(touched)}return {px,n,peak,first}};
async function surface(page){
 return await page.evaluate(()=>{const de=document.documentElement,body=document.body,rs=getComputedStyle(de),bs=getComputedStyle(body),vv=visualViewport;return {dpr:devicePixelRatio,css:[de.clientWidth,de.clientHeight],scroll:[scrollX,scrollY,de.scrollWidth,de.scrollHeight],body:[body.offsetWidth,body.offsetHeight],vv:[vv.width,vv.height,vv.scale,vv.offsetLeft,vv.offsetTop],rootScheme:rs.colorScheme,rootBG:rs.backgroundColor,bodyAtt:bs.backgroundAttachment,bodySize:bs.backgroundSize,bodyOrigin:bs.backgroundOrigin,bodyClip:bs.backgroundClip,bodyPos:bs.backgroundPosition,bodyColor:bs.backgroundColor,blend:bs.backgroundBlendMode,hit:document.elementFromPoint(3,100)?.tagName||null};});
}
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true});
 const rows=[];let live;
 try{
 async function run(label,dpr=1,opts={}){
 const realPrint=s=>String(s).replaceAll(origin,'$SITE'),scrub=s=>realPrint(s).replaceAll(privatePath,'[REDACTION FAILURE]').replaceAll(privateQuery,'[REDACTION FAILURE]');
 const out={label,dpr},record={site:[],ref:[],net:[],diag:[],after:[],refFrames:[],refLoops:[],refAssets:[],refBodies:[]};let actual,reference,scope,seen=false;
 const t={after(f){record.after.push(f)},diagnostic(s){record.diag.push(typeof s==='string'?s:JSON.stringify(s))}};
 const key=path.join(tests,'reading-type.browser-cases.cjs');
 for(const id of Object.keys(require.cache))if(id.startsWith(tests+path.sep))delete require.cache[id];
 const type=require(key);require.cache[key].exports=a=>{live=a;return type(a)};
 function watch(page,role){
   if(role==='site')actual=page;else reference=page;
   if(role==='site'&&opts.delayNav){const go=page.goto.bind(page);let done=false;page.goto=async(...a)=>{if(!done){done=true;const start=performance.now();await new Promise(r=>setTimeout(r,11000));out.syntheticNavigationDelayMs=Math.round(performance.now()-start)}return go(...a)};}
   const capture=page.screenshot.bind(page);page.screenshot=async(options={})=>{
    let bytes=await capture(options);
    if(options.clip?.width!==4||options.clip?.height!==128)return bytes;
    const img=PNG.sync.read(bytes);
    if(!record[role].length){record[role+'Geometry']=await surface(page)}
    if(role==='ref'){record.refFrames.push({pixels:hash(img),css:await page.evaluate(()=>{const s=getComputedStyle(document.body).backgroundImage;return s.includes('sakura.webp')?'sakura':s.includes('night.webp')?'night':s.includes('manga.webp')?'manga':'other'}),box:options.clip});}
    if(opts.perturb&&role==='site'){
      // A physical opaque CSS overlay at the owner-reported gutter pixels; do
      // not substitute image bytes or change the comparison support in either page.
      if(!seen){
       const rows=[[0,0,1,-1],[1,0,0,1]].slice(0,opts.perturb).map(([x,y,c,delta])=>{const rgb=Array.from(img.data.subarray((4*y+x)*4,(4*y+x)*4+3));rgb[c]+=rgb[c]===255?-1:delta;return [x+options.clip.x,y+options.clip.y,rgb];});
       await page.evaluate(rows=>{for(const [x,y,rgb] of rows){const e=document.createElement('i');e.style.cssText='all:initial;position:absolute!important;z-index:2147483647;pointer-events:none;left:'+x+'px;top:'+y+'px;width:1px;height:1px;display:block;background:rgb('+rgb.join(',')+')';document.documentElement.appendChild(e)}},rows);
       seen=true;
      }
      bytes=await capture(options);
    }
    const raw=PNG.sync.read(bytes);record[role].push(raw);record[role+'Box']=options.clip;return bytes;
   };
   return page;
 }
 async function trackCtx(ctx,role){
   if(role==='site'){scope=ctx;
     if(opts.noCSS){const oldReg=ctx.route.bind(ctx);ctx.route=(pat,handler,...args)=>oldReg(pat,async route=>{
       if(pat==='**/*'&&new URL(route.request().url()).pathname==='/manga.css'){
         const orig=route.continue.bind(route);route.continue=async(...a)=>{
           const bytes=fs.readFileSync(path.join(dist,'manga.css'),'utf8')+'\nbody{background-image:none!important}';
           return route.fulfill({contentType:'text/css',body:bytes});
         };
       }return handler(route);
     },...args);}
   }else{
      const start=serverHits;ctx.on('close',()=>record.refLoops.push(serverHits-start));
      if(opts.corruptRef){const reg=ctx.route.bind(ctx);ctx.route=(pattern,fn,...extra)=>reg(pattern,async route=>{const u=new URL(route.request().url()).pathname;
        if(u==='/wallpapers/sakura.webp'){const fulfill=route.fulfill.bind(route);route.fulfill=x=>fulfill({...x,path:path.join(dist,'wallpapers/manga.webp')});}
        return fn(route);
      },...extra);}
      ctx.on('response',r=>{const f=new URL(r.url()).pathname.match(/^\/wallpapers\/(manga|night|sakura)\.webp$/)?.[1];if(f)record.refBodies.push(r.body().then(b=>({f,sha:crypto.createHash('sha256').update(b).digest('hex').slice(0,16)})).catch(()=>({f,err:'response unavailable'})));});
   }
   ctx.on('request',r=>{const u=new URL(r.url());if(/^https?:$/.test(u.protocol))record.net.push({role,path:u.origin===origin&&['/wallpapers/night.webp','/wallpapers/sakura.webp'].includes(u.pathname)&&!u.search?u.pathname: u.origin===origin&&u.pathname==='/'?'index':'other',type:r.resourceType()})});
   if(role==='site'&&opts.inject)await ctx.addInitScript(({fault,privatePath,privateQuery})=>{
     let done=false;document.addEventListener('click', e=>{if(done||!e.target.closest?.('.reader-toggle'))return;done=true;const name='/wallpapers/night.webp';
       if(fault==='fetch')void fetch(name,{cache:'no-store'});else if(fault==='image'){const i=new Image();i.crossOrigin='use-credentials';window._testImg=i;i.src=name}
       else void fetch(fault==='query'?name+'?x='+privateQuery:'/'+privatePath+'?x='+privateQuery).catch(()=>{});
     },true);
   },{fault:opts.inject,privatePath,privateQuery});
   const np=ctx.newPage.bind(ctx);ctx.newPage=async()=>watch(await np(),role);return ctx;
 }
 let first=true;
 const wrapped=new Proxy(browser,{get(target,k){if(k==='newContext')return async o=>{const role=o?.serviceWorkers==='block'?'ref':'site';first=false;return trackCtx(await browser.newContext(opts.mismatchDPR&&role==='ref'?{...o,deviceScaleFactor:1}:o?.deviceScaleFactor===undefined?{...o,deviceScaleFactor:dpr}:o),role)};
 if(k==='newPage')return async o=>{const page=await browser.newPage(o);page.context().on('request',r=>{if(/^https?:/.test(r.url()))record.net.push({role:'ref',path:'other',type:r.resourceType()})});return watch(page,'ref')};
 const v=target[k];return typeof v==='function'?v.bind(target):v}});
 const registered=new Map();require(path.join(tests,'reading-appearance.browser-cases.cjs'))({getBrowser:()=>wrapped,getOrigin:()=>origin,note,test:(n,f)=>registered.set(n,f),assert});
 let ok=true,msg='',eType='',primaryError=null;
 try{
   if(opts.cacheDPR){out.series=[];for(const d of opts.cacheDPR){const start=record.ref.length;const current=await live.session(t,320,false,undefined,{deviceScaleFactor:d,deferReady:true});await current.ready();out.series.push({requestedDPR:d,observedDPR:await current.p.evaluate(()=>devicePixelRatio),referenceFrames:record.ref.length-start});}}
   else if(opts.group){
     out.series=[]; const selections=opts.pair?['decoded image is not a painted CSS background','reports and rejects an independent late same-path image returning 503']:['trace delayed sakura and reject','decoded image is not a painted CSS background','late saved night restore','same-path GET with restore pending','same-path GET with restore settled','reports and rejects an independent late same-path image returning 503'];
     for(let n=1;n<=opts.group;n++)for(const name of selections){const hits=[...registered].filter(([k])=>k.includes(name));assert.equal(hits.length,1,name);const slot={n,name,diag:[],ok:false},hooks=[];out.series.push(slot);
       const child={after(f){hooks.push(f)},diagnostic(s){slot.diag.push(scrub(String(s)))}};
       try{await hits[0][1](child);slot.ok=true}finally{for(const f of hooks.reverse())await f()}
     }
   }else if(opts.real){const matches=[...registered].filter(([n])=>n.includes(opts.real));assert.equal(matches.length,1,'registered test selector '+opts.real);await matches[0][1](t);}
   else{
     const gate=Promise.withResolvers(),held=Promise.withResolvers();let gateN=0;
     const h=await live.session(t,320,!!opts.dark,undefined,{deviceScaleFactor:dpr,deferReady:true,beforeNavigation:async(ctx,o)=>{
       await ctx.addInitScript(()=>{const Orig=Image;window.Image=class extends Orig{constructor(...args){super(...args);this.crossOrigin='anonymous'}}});
       if(opts.wrong){await ctx.route(o+'/wallpapers/'+(opts.dark?'night':'sakura')+'.webp',r=>r.fulfill({path:path.join(dist,'wallpapers/manga.webp'),contentType:'image/webp'}));}
       if(opts.gate==='script')await ctx.route(o+'/wall.js',async r=>{held.resolve();await gate.promise;return r.fallback()});
       if(opts.gate==='css')await ctx.route(o+'/wallpapers/'+(opts.dark?'night':'sakura')+'.webp',async r=>{if(await r.request().headerValue('referer')===o+'/manga.css'){gateN++;held.resolve();await gate.promise;}return r.fallback()});
     }});
     try{
       if(opts.gate==='script'){await held.promise;assert.equal(h.journal.some(r=>r.url()===h.wallURL),false);gate.resolve()}
       if(opts.nonfixtureCSS){await h.p.waitForFunction(()=>document.querySelector('#wallStatus')?.textContent?.includes('樱花'));await h.p.evaluate(({privatePath,privateQuery})=>{const v=getComputedStyle(document.body).backgroundImage;
        document.body.style.backgroundImage=v+', url("/'+privatePath+'?x='+privateQuery+'")';
      },{privatePath,privateQuery})}
       const misses=[],firstMismatch=Promise.withResolvers();
       const onMismatch=s=>{misses.push(s);firstMismatch.resolve();if(!opts.fullBudget&&misses.length>=3&&opts.gate!=='css')throw Error('three independently sampled nonmatching frames')};
       const proof=h.verifyPaint?h.verifyPaint(onMismatch):require(path.join(tests,'painted-wall.cjs')).paintedWall(h.p,wrapped,origin,opts.dark?'night':'sakura',onMismatch);
       if(opts.gate==='css'){await held.promise;await Promise.race([firstMismatch.promise,proof.then(()=>{throw Error('false ready before CSS release')})]);out.mismatchBeforeCSS=misses.length;gate.resolve()}
       try{await proof}finally{out.mismatches=misses.length;if(misses.length)out.firstMismatch=misses[0];out.cssHeld=gateN}
     }finally{gate.resolve()}
   }
 }catch(e){ok=false;msg=e.message;eType=e.name;primaryError=e}
 const hookErrors=[];for(const f of record.after.reverse()){try{await f()}catch(e){hookErrors.push(e.message)}}
 const combined=[msg,...hookErrors,...record.diag].join('\n');
 Object.assign(out,{refFrames:record.refFrames,referenceServerHits:record.refLoops,referenceBodies:await Promise.all(record.refBodies),ok,err:scrub(msg).slice(0,1200),hookErrors:hookErrors.map(s=>scrub(s).slice(0,500)),privatePathLeaked:combined.includes(privatePath),privateQueryLeaked:combined.includes(privateQuery),diag:record.diag.map(s=>scrub(s).slice(0,10000)),referenceRequests:record.net.filter(x=>x.role==='ref'),siteWallRequests:record.net.filter(x=>x.role==='site'&&x.path.startsWith('/wallpapers/')),site:record.siteGeometry,reference:record.refGeometry,siteClip:record.siteBox,refClip:record.refBox,siteSamples:record.site.length,referenceSamples:record.ref.length});
 if(record.site.length&&record.ref.length){const ref=record.ref.at(-1);out.comparison={first:diff(ref,record.site[0]),last:diff(ref,record.site.at(-1)),hashes:[hash(ref),hash(record.site.at(-1))]}}
 rows.push(out);console.error(label,dpr,ok,out.mismatches??'',record.site.length,record.ref.length,out.comparison?.last.px,'leak?',out.privatePathLeaked,out.privateQueryLeaked,out.err.split('\n')[0]);
 }
 if(mode==='geometry'){for(const d of [1,1.25,2])for(const g of ['script','css'])await run('delayed-sakura-'+g,d,{gate:g});await run('reference-wrong-DPR',2,{gate:'script',mismatchDPR:true});}
 else if(mode==='controls'){
   await run('sakura-one-channel',1,{gate:'script',perturb:1});await run('sakura-two-distinct-channels',1,{gate:'script',perturb:2});await run('wrong-night-bytes',1,{dark:true,wrong:true,fullBudget:true});await run('night-unpainted-until-release',1,{dark:true,gate:'css'});
 }else if(mode==='budget'){
   await run('decoded-night-11s-before-observed-navigation',1,{real:'decoded image is not a painted CSS background',delayNav:true});
   await run('detached-decode-without-CSS-consumer',1,{real:'decoded image is not a painted CSS background',noCSS:true});
   await run('three-consecutive-decoded-pairs',1,{group:3,pair:true});
 }else if(mode==='group'){await run('three-consecutive-registered-six-case-combinations',1,{group:+count});}
 else if(mode==='cache'){await run('same-registry-cold-warm-DPR-cache',1,{cacheDPR:[1,1.25,1,2,1.25,2]});}
 else if(mode==='reference'){
   await run('reference-fault-selected-bytes-are-original',1,{corruptRef:true});
   await run('off-fixture-layout-rejected-and-redacted',1,{nonfixtureCSS:true});
 }else if(mode==='failures'){
   for(const fault of ['image','fetch','query','unknown'])await run('decoded-night-inject-'+fault,1,{real:'decoded image is not a painted CSS background',inject:fault});
 }else if(mode==='repeat'){
   for(let i=0;i<+count;i++)for(const name of ['trace delayed sakura and reject','decoded image is not a painted CSS background','late saved night restore','same-path GET with restore pending','same-path GET with restore settled',...(require('node:fs').readFileSync(path.join(tests,'reading-appearance.browser-cases.cjs'),'utf8').includes('returning 503')?['reports and rejects an independent late same-path image returning 503']:[])])await run((i+1)+'-'+name,1,{real:name});
 }
 console.log(JSON.stringify({browser:browser.version(),node:process.version,platform:process.platform,mode,rows},null,2));
 }finally{await browser.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1});
