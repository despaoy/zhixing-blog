// Real user-route file reload probe. No product mutation. The seed behavior
// intentionally mirrors the original #21 test, while recording BEFORE it.
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url'),path=require('node:path');
const file=pathToFileURL(path.resolve(process.argv[2],'index.html')).href,key='zx-read-later-v1',id='rwkv-key';
const r={id:'reload-probe21',title:'合成',body:'内容',category:'科研笔记',summary:'',tags:['合成'],date:'2030-01-01',local:true};
const seeds=[['zx-drafts',JSON.stringify([r])],['zx-article-drafts-v1','{"version":1,"articles":[]}'],['zx-wall-state','{"id":"manga","auto":false}']];
const keys=[...seeds.map(x=>x[0]),key,'zx-theme'];
async function ready(p){await p.waitForLoadState('load');await p.waitForFunction(()=>document.getElementById('wallStatus')?.textContent==='当前壁纸：漫画手账'&&document.documentElement.style.getPropertyValue('--wall')==='url("wallpapers/manga.webp")');await p.evaluate(()=>new Promise(d=>requestAnimationFrame(()=>requestAnimationFrame(d))))}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 for(let n=0;n<+(process.argv[3]||20);n++){
  const ctx=await browser.newContext({viewport:{width:320,height:720}});await ctx.route(u=>u.protocol!=='file:',r=>r.abort());
  await ctx.addInitScript(({keys,seeds})=>{
   if(location.protocol!=='file:')return;
   window.preInitSnapshot=Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)]));
   if(localStorage.getItem('zx-wall-state')===null)for(const [k,v]of seeds)localStorage.setItem(k,v);
  },{keys,seeds});
  const p=await ctx.newPage();await p.goto(file+'#home');await ready(p);
  await p.locator('button[data-later="'+id+'"]').press('Space');
  await p.waitForFunction(id=>document.querySelector('button[data-later="'+id+'"]')?.getAttribute('aria-pressed')==='true',id);
  await p.locator('[data-nav=later]').press('Enter');await p.locator('a.post[href="#post/'+id+'"]').waitFor();
  const before=await p.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)])),keys);
  await p.reload();await ready(p);
  const after=await p.evaluate(keys=>({beforeSeed:preInitSnapshot,afterSeed:Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)])),
   cards:[...document.querySelectorAll('a.post')].map(x=>x.hash),status:document.getElementById('laterStatus').textContent}),keys);
  console.log(JSON.stringify({n,browser:browser.version(),before,after,ok:after.cards.includes('#post/'+id)}));await ctx.close();
 }
 await browser.close();
})().catch(e=>{console.error(e);process.exitCode=1});
