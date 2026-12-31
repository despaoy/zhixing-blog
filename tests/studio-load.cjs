// Issue #9. Opt-in native Chromium exercise; only disposable profiles and loopback GETs.
// CHROMIUM_PATH=/path/to/chrome node tests/studio-load.cjs > evidence.json
// STUDIO_DIST lets the same probe measure a different checkout's static files.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const os = require('node:os');
const {chromium} = require('playwright');
const root = path.resolve(process.env.STUDIO_DIST || path.join(__dirname,'../dist'));
const key = 'zx-article-drafts-v1', privKey = 'zx-drafts';
const privateRaw = JSON.stringify([{id:'local-isolated', title:'私簿暗号', summary:'', category:'学习', body:'私簿暗号', tags:[], date:'2026-11-01',local:true}]);
const stem = '这个合成年刊段落记录了温度和云层变化。Model XYZ Mixed-Case; value = 148; compare(A, B).\n';
const terms = ['', '纸','纸鸢','纸鸢归','纸鸢归航','  fALCon  ','私簿暗号','i\u0307z','RIVER-END','旷野','纹章','稀有类','断点接口'];
const membership = (i,q,n) => {
  // Fixture specification, not a second implementation of the product matcher.
  switch(q){
    case '':case '纸':return true;
    case '纸鸢':return i%4===0;
    case '纸鸢归':return i%16===0||i===n-4;
    case '纸鸢归航':return i===n-4;
    case '  fALCon  ':return i%13===0;
    case 'i\u0307z':return i===7; case 'RIVER-END':return i===1;
    case '旷野':return i===5;case '纹章':return i===6;case '稀有类':return i===2;
    case '私簿暗号':case '断点接口':return false;
    default:throw Error('no oracle for '+q);
  }
};
function fixture(n,target,heavy){
  const articles=Array.from({length:n}, (_,i)=>({id:'pub-load-'+i,revision:1,updated:'2026-11-01',title:i===5?'旷野':'合成手账',
    category:i===2?'稀有类':i%2?'实验':'日常', summary:i===6?'纹章':i===8?'结尾断点':'合成记录', body:''}));
  const base = JSON.stringify({version:1,articles}).length, spare = target-base;
  const big = heavy?Math.floor(spare*.14):Math.floor(spare/n);
  for(const [i,a] of articles.entries()){
    const word = i===n-4?'纸鸢归航':i%16===0?'纸鸢归':i%4===0?'纸鸢':'纸';
    const tail = '。'+word+(i%13===0?' FaLcOn':'')+(i===7?' İz':'')+(i===1?' river-end':'');
    const size = i===0?big:Math.floor((spare-big)/(n-1));
    // Single-line string: raw JSON units and requested corpus size stay close.
    const fill = (i===8?'接口':'')+stem.replace('\n',' ').repeat(Math.ceil(size/stem.length));
    a.body = fill.slice(0,size-tail.length)+tail;
  }
  return articles;
}
const units = s=>({codeUnits:s.length,utf16Bytes:s.length*2,utf8Bytes:Buffer.byteLength(s)});
const stats=nums=>{
  const sorted=[...nums].sort((a,b)=>a-b), pick=q=>+sorted[Math.ceil(sorted.length*q)-1].toFixed(2);
  return {n:sorted.length,p50:pick(.5),p95:pick(.95),max:pick(1)};
};
// Synthetic control to expose background frame scheduling noise, not a result latency.
// Runs outside the workload, with a second input and no list listener or network.
async function idleInputFrames(p){
  await p.evaluate(()=>{
    const el=document.createElement('input');el.id='probe-idle-control';
    document.querySelector('#studioQuery').after(el);el.focus();window.__idle=[];
    el.addEventListener('input',e=>{const t=e.timeStamp;
      requestAnimationFrame(()=>requestAnimationFrame(()=>window.__idle.push(performance.now()-t)));});
  });
  for(let i=1;i<=8;i++){
    await p.keyboard.insertText('甲');await p.waitForFunction(n=>window.__idle.length===n,i,{polling:8});
  }
  return p.evaluate(()=>{document.querySelector('#probe-idle-control').remove();document.querySelector('#studioQuery').focus();return window.__idle;});
}
const sleepFrames = p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const actual = p=>p.locator('#articleDraftList a').evaluateAll(ns=>ns.map(n=>n.hash.slice(9)));
async function screenProbe(p){
  await p.evaluate(()=>{
    const q=document.querySelector('#studioQuery'), list=document.querySelector('#articleDraftList'),count=document.querySelector('#studioCount');
    const data=window.__probe={seq:0,events:[],writes:[],reads:[],compositions:[],next:null,done:null};
    for(const name of ['getItem','setItem','removeItem','clear']){
      const old=Storage.prototype[name];Storage.prototype[name]=function(...args){
        (name==='getItem'?data.reads:data.writes).push([name,args[0]]);return old.apply(this,args);
      };
    }
    for(const name of ['compositionstart','compositionupdate','compositionend'])
      q.addEventListener(name,e=>{data.compositions.push({name,trusted:e.isTrusted});});
    document.addEventListener('input',e=>{
      if(e.target!==q)return;
      const seq=++data.seq, t=e.timeStamp;
      const rec={seq,trusted:e.isTrusted,composing:e.isComposing,length:q.value.length};data.events.push(rec);
      data.current={rec,t};
      const spec=data.next;if(!spec||q.value!==spec.q)return;
      const correct=()=>count.textContent===spec.count&&
        list.querySelectorAll('a').length===spec.ids.length&&
        [...list.querySelectorAll('a')].every((a,i)=>a.getAttribute('href')==='#compose/'+spec.ids[i]);
      const frame=()=>{
        if(data.next!==spec||data.seq!==seq)return;
        if(!correct()){requestAnimationFrame(frame);return;}
        // The matching DOM has a rendering opportunity between these callbacks.
        // Check again outside the timed interval to reject stale/transient results.
        requestAnimationFrame(()=>{
          const elapsed=performance.now()-t;
          if(data.next===spec&&data.seq===seq&&correct()){data.done={seq,frameMs:elapsed,dispatchMs:rec.dispatchMs};data.notify?.();}
        });
      };requestAnimationFrame(frame);
    },true);
    document.addEventListener('input',e=>{
      if(e.target===q){const {rec,t}=data.current;rec.dispatchMs=performance.now()-t;}
    });
  });
}
async function scenario(browser, origin, config, cap, cycles){
 const [name,n,target,w,heavy]=config;const context=await browser.newContext({viewport:{width:w,height:w===320?740:800},serviceWorkers:'block'});try{
 const bad=[],requests=[],errors=[];
 await context.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());
    if(u.origin!==origin||req.method()!=='GET'||u.search){bad.push([u.origin,req.method()]);await route.abort();}else {requests.push(u.pathname);await route.continue();}
 });
 context.on('page',pg=>pg.on('pageerror',e=>errors.push(e.name+': '+e.message)));
 await context.addInitScript(allowed=>{if(location.origin===allowed&&localStorage.getItem('zx-wall-state')===null)localStorage.setItem('zx-wall-state',JSON.stringify({id:'manga',auto:false}));},origin);
 const p=await context.newPage();await p.goto(origin);
 const docs=fixture(n,target,heavy),raw=JSON.stringify({version:1,articles:docs});
 const quotaCheck=await p.evaluate(([key,raw,pk,pr,cap])=>{
   localStorage.setItem(pk,pr);localStorage.setItem(key,raw);
   const stored=localStorage.getItem(key)===raw, used=Object.keys(localStorage).reduce((s,k)=>s+k.length+localStorage.getItem(k).length,0);
   // Non-destructive headroom check in this throwaway profile only; remove if unexpectedly accepted.
   let extraRejected=false;
   try{localStorage.setItem('probe-extra','测'.repeat(Math.ceil(cap*.15)));}
   catch(e){if(e.name!=='QuotaExceededError')throw e;extraRejected=true;}
   finally{localStorage.removeItem('probe-extra');}
   return {stored,usedCodeUnits:used,extra15PercentRejected:extraRejected};
 },[key,raw,privKey,privateRaw,cap]);assert.ok(quotaCheck.stored);if(heavy)assert.ok(quotaCheck.extra15PercentRejected);
 await p.evaluate(ids=>{
    document.addEventListener('click',function tapped(e){
      if(!e.target.closest('a[href="#studio"]'))return;document.removeEventListener('click',tapped,true);
      const mark=e.timeStamp;
      function check(){
        const list=document.querySelector('#articleDraftList');
        const rows=list?.querySelectorAll('a');
        if(!rows||rows.length!==ids.length||!Array.from(rows).every((a,i)=>a.hash==='#compose/'+ids[i]))return requestAnimationFrame(check);
        requestAnimationFrame(()=>{window.__mountMs=performance.now()-mark;});
      }requestAnimationFrame(check);
    },true);
 },docs.map(a=>a.id));
 await p.locator('a[href="#studio"]').first().click();await p.locator('#studioQuery').waitFor();await sleepFrames(p);
 const q=p.locator('#studioQuery');await q.focus();await screenProbe(p);
 const cdp=await context.newCDPSession(p), ids=q=>docs.filter((a,i)=>membership(i,q,n)).map(a=>a.id);
 const selectAll=()=>p.keyboard.press('ControlOrMeta+a');
 const set=async q=>{await selectAll();if(q)await p.keyboard.insertText(q);else await p.keyboard.press('Backspace');};
 const ime=async (clear=false)=>{
   await selectAll();
   for(const text of ['纸','纸鸢','纸鸢归'])await cdp.send('Input.imeSetComposition',{text,selectionStart:text.length,selectionEnd:text.length});
   await cdp.send('Input.insertText',{text:'纸鸢归航'});if(clear){await selectAll();await p.keyboard.press('Backspace');}
 };
 const samples=[];let coldInput=null;
 async function sample(kind,txt,act,keep){
   const want=ids(txt),spec={q:txt,ids:want,count:'显示 '+want.length+' / '+n+' 篇本机文章草稿'};
   await p.evaluate(spec=>{window.__probe.done=null;window.__probe.next=spec;},spec);
   await act();let result;
   try{
     const observed=await p.evaluate(async()=>{
       const d=window.__probe;if(!d.done)await new Promise((resolve,reject)=>{
         const tid=setTimeout(()=>{d.notify=null;reject(Error('no matching rendered result'));},5000);
         d.notify=()=>{clearTimeout(tid);d.notify=null;resolve();};
       });
       d.next=null;return {value:document.querySelector('#studioQuery').value,
         ids:Array.from(document.querySelectorAll('#articleDraftList a'),a=>a.hash.slice(9)),sample:d.done};
     });
     assert.equal(observed.value,txt);assert.deepEqual(observed.ids,want);result=observed.sample;
   }catch(e){throw Error(name+' '+kind+' expected '+JSON.stringify([txt,want])+'; saw '+JSON.stringify([await q.inputValue(),await actual(p),await p.evaluate(()=>window.__probe.events.slice(-3))]),{cause:e});}
   if(!coldInput)coldInput=result;
   if(keep)samples.push({kind,queryIndex:terms.indexOf(txt),...result});
 }
 const initialRequests=requests.length;
 for(let pass=0;pass<cycles+1;pass++){
   const keep=pass>0;
   // Existing list → all, 1/4, 1/16, unique body suffix, no matches, restore all.
   for(const txt of ['纸','纸鸢','纸鸢归','纸鸢归航','私簿暗号',''])
      await sample(txt===''?'clear':txt==='纸'?'broad':'narrow',txt,()=>set(txt),keep);
   await sample('imeCommit','纸鸢归航',()=>ime(false),keep);
   await sample('imeClear','',()=>ime(true),keep);
 }
 for(const txt of terms.slice(5).filter(x=>x!=='私簿暗号'))await sample('check',txt,()=>set(txt),false);
 const log=await p.evaluate(()=>({inputs:window.__probe.events.length,allTrusted:window.__probe.events.every(e=>e.trusted),
   composing:window.__probe.events.filter(e=>e.composing).length,compositions:window.__probe.compositions.filter(v=>v.name==='compositionend').length,
   trustedCompositionStarts:window.__probe.compositions.filter(v=>v.name==='compositionstart'&&v.trusted).length,
   storageReads:window.__probe.reads,storageWrites:window.__probe.writes}));
 assert.ok(log.allTrusted&&log.composing>0&&log.compositions>0&&log.trustedCompositionStarts>0,JSON.stringify(log));assert.deepEqual(log.storageReads,[]);assert.deepEqual(log.storageWrites,[]);
 const filterRequests=requests.length-initialRequests;assert.equal(filterRequests,0);assert.deepEqual(bad,[]);
 const idle=await idleInputFrames(p);
 // Under an active filter the explicit local download must still contain every article, byte-for-byte fields.
 await set('RIVER-END');assert.deepEqual(await actual(p),ids('RIVER-END'));
 const dl=p.waitForEvent('download');await p.locator('#articleExport').click();
 const payload=JSON.parse(fs.readFileSync(await(await dl).path(),'utf8'));assert.deepEqual(payload.articles,docs);
 assert.equal(await p.evaluate(k=>localStorage.getItem(k),privKey),privateRaw);
 // A real save in another tab moves this edited ID to the front. Old body match must vanish.
 const other=await context.newPage();await other.goto(origin+'/#compose/'+docs[1].id);
 await other.locator('#articleSource').fill('合成修订 移入灯塔');
 await other.locator('#articleSave').click();await other.waitForFunction(()=>document.querySelector('#studioStatus')?.textContent.includes('已保存到当前入口'));
 await p.waitForFunction(()=>document.querySelector('#studioCount')?.textContent.startsWith('显示 0 /'));
 assert.equal(await q.inputValue(),'RIVER-END');assert.deepEqual(await actual(p),[]);
 await other.close();await p.bringToFront();await q.focus();await set('移入灯塔');assert.deepEqual(await actual(p),[docs[1].id]);
 let keyboard=false;
 if(w===320){
   await p.keyboard.press('Tab');assert.equal(await p.evaluate(()=>document.activeElement.id),'studioCategory');
   await p.keyboard.press('Home');await p.keyboard.press('ArrowDown');assert.equal(await p.locator('#studioCategory').inputValue(),':实验');
   await p.keyboard.press('Tab');assert.equal(await p.evaluate(()=>document.activeElement.id),'studioReset');
   await p.keyboard.press('Tab');assert.equal(await p.evaluate(()=>document.activeElement.hash),'#compose/'+docs[1].id);
   await p.keyboard.press('Enter');await p.waitForURL('**/#compose/'+docs[1].id);assert.equal(await p.locator('#articleSource').inputValue(),'合成修订 移入灯塔');
   await p.goBack();await q.waitFor();await p.locator('#studioReset').focus();await p.keyboard.press('Enter');
   assert.equal(await q.inputValue(),'');assert.equal(await p.evaluate(()=>document.activeElement.id),'studioQuery');
   assert.deepEqual(await actual(p),[docs[1],...docs.filter(a=>a!==docs[1])].map(a=>a.id));
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));keyboard=true;
 }
 assert.deepEqual(errors,[]);assert.deepEqual(bad,[]);
 const summary={};for(const kind of ['all',...new Set(samples.map(s=>s.kind))]){
    const s=samples.filter(s=>kind==='all'||s.kind===kind);summary[kind]={frameMs:stats(s.map(x=>x.frameMs)),dispatchMs:stats(s.map(x=>x.dispatchMs))};}
 return {name,count:n,viewport:[w,w===320?740:800],raw:units(raw),longestBody:Math.max(...docs.map(a=>a.body.length)),
    idle:{frameMs:stats(idle),samples:idle},cold:{mountMs:await p.evaluate(()=>window.__mountMs),firstBroad:coldInput},quotaCheck,log,checks:{independentOrderedIDs:true,filteredBackupCount:payload.articles.length,privateRawUnchanged:true,crossTabEdit:true,narrowKeyboard:keyboard,filterRequests},
    summary,samples};
 } finally{await context.close();}
}
async function main(){
 const server=http.createServer((req,res)=>{
   const pathname=new URL(req.url,'http://localhost').pathname;
   const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
   if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return res.writeHead(404).end();
   const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp'};
   res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 let browser;
 try{
   browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true});
   const ctx=await browser.newContext();let cap;
   try{
     const p=await ctx.newPage();await p.goto(origin);
     cap=await p.evaluate(()=>{let lo=0,hi=12*1024*1024;const k='synthetic-quota';
       while(hi-lo>1024){const mid=(hi+lo)>>1;try{localStorage.setItem(k,'测'.repeat(mid));lo=mid;}catch(e){if(e.name!=='QuotaExceededError')throw e;hi=mid;}}
       localStorage.removeItem(k);return lo;});
   }finally{await ctx.close();}
   assert.ok(cap>1024*1024);
   const cycles=Number(process.env.STUDIO_CYCLES||6);assert.ok(Number.isSafeInteger(cycles)&&cycles>=1);
   const result={browser:browser.version(),platform:os.platform()+' '+os.arch(),node:process.version,playwright:require('playwright/package.json').version,cpu:os.cpus()[0].model,
     capApproxCodeUnits:cap,cycles,warmupCycles:1,scenarios:[]};
   const configs=[['short48',48,55*1024,1280,false],['medium288',288,600*1024,1280,false],['near288',288,Math.floor(cap*.91),1280,true],['near288-narrow',288,Math.floor(cap*.91),320,true]];
   const names=process.env.STUDIO_CASES?.split(',')||configs.map(c=>c[0]);
   for(const name of names){const cfg=configs.find(c=>c[0]===name);assert.ok(cfg,'unknown scenario: '+name);
     const s=await scenario(browser,origin,cfg,cap,cycles);result.scenarios.push(s);
     console.error(cfg[0],JSON.stringify(s.summary));
   }
   console.log(JSON.stringify(result,null,2));
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
