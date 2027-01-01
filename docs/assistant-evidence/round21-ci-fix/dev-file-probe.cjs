// Probe actual file:// renderer/storage event timing with unchanged product.
// Usage: CHROMIUM_PATH=... node dev-file-probe.cjs /path/to/dist [count]
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url'),path=require('node:path');
const key='zx-drafts',a={id:'priv20-a',title:'Synthetic A',body:'text a',summary:'summary',category:'科研笔记',tags:['ZX_PRIVATE_TOPIC_20'],date:'2030-01-01',local:true},b={...a,id:'priv20-b',title:'Synthetic B',tags:['other']};
const raw=JSON.stringify([a,b]),changed=JSON.stringify([b]),file=pathToFileURL(path.resolve(process.argv[2],'index.html')).href;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 for(let i=0;i<+(process.argv[3]||12);i++){
  const ctx=await browser.newContext({viewport:{width:320,height:720}}),fail=[];
  ctx.on('page',p=>p.on('pageerror',e=>fail.push([p.url(),e.message])));
  await ctx.route(u=>u.protocol!=='file:',r=>r.abort());
  const p=await ctx.newPage();
  await ctx.addInitScript(({key,raw})=>{
   if(location.protocol!=='file:')return;
   window.log=[];
   const get=Storage.prototype.getItem,set=Storage.prototype.setItem;
   Storage.prototype.getItem=function(k){const v=get.call(this,k);if(k===key)log.push(['get',v,performance.now()]);return v};
   Storage.prototype.setItem=function(k,v){if(k===key)log.push(['set',v,performance.now()]);return set.call(this,k,v)};
   window.addEventListener('storage',e=>{if(e.key===key)log.push(['event',e.newValue,get.call(localStorage,key),performance.now()])});
   if(localStorage.getItem(key)===null)localStorage.setItem(key,raw);
   if(localStorage.getItem('zx-wall-state')===null)localStorage.setItem('zx-wall-state',JSON.stringify({id:'manga',auto:false}));
  },{key,raw});
  await p.goto(file+'#notebook');
  await p.waitForFunction(()=>document.querySelector('#wallStatus')?.textContent==='当前壁纸：漫画手账');
  const opener=process.argv[4]==='opener';
  const q=opener?await Promise.all([p.waitForEvent('popup'),p.evaluate(()=>{window.open(location.href,'_blank')})]).then(([page])=>page):await ctx.newPage();
  if(!opener)await q.goto(file+'#notebook');
  await q.waitForFunction(()=>document.querySelector('#wallStatus')?.textContent==='当前壁纸：漫画手账');
  await p.bringToFront();
  await p.locator('#tagFilter').selectOption('ZX_PRIVATE_TOPIC_20');await p.locator('#tagFilter').focus();
  await q.evaluate(([k,v])=>localStorage.setItem(k,v),[key,changed]);
  let error=null;try{await p.locator('.empty').waitFor({timeout:2000})}catch(e){error=e.message}
  const snapshots=await Promise.all([p,q].map(page=>page.evaluate(k=>({raw:localStorage.getItem(k),log:window.log,options:[...document.querySelector('#tagFilter').options].map(x=>[x.value,x.text]),focus:document.activeElement.id,cards:document.querySelector('#count').textContent}),key)));
  console.log(JSON.stringify({i,mode:opener?'opener':'independent',version:browser.version(),error,fail,snapshots}));
  await ctx.close();
 }
 await browser.close();
})().catch(e=>{console.error(e);process.exitCode=1});
