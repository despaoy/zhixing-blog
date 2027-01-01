// Diagnose route/DOM timing of the original new file-history test. Use
// real anchor focus+Enter and record the actual rendered page at activation.
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url'),path=require('node:path');
const file=pathToFileURL(path.resolve(process.argv[2],'index.html')).href,id='rwkv-key';
const press=async(p,c,k)=>{await c.focus();await p.keyboard.press(k)};
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 for(let i=0;i<+(process.argv[3]||30);i++){
  const c=await b.newContext({viewport:{width:320,height:720}});await c.route(u=>u.protocol!=='file:',r=>r.abort());
  await c.addInitScript(gated=>{
   if(location.protocol!=='file:')return;
   if(gated){
    // Control only: delay the first real #later hashchange handler, making
    // the old home's identically-hrefed card remain in the DOM.
    const on=window.addEventListener;
    window.addEventListener=function(type,fn,...options){
     if(type==='hashchange')return on.call(this,type,function(event){
      if(location.hash==='#later'&&!window.probeRelease){
       window.probeRelease=()=>fn.call(this,event);return;
      }
      return fn.call(this,event);
     },...options);
     return on.call(this,type,fn,...options);
    };
   }
   localStorage.setItem('zx-wall-state','{"id":"manga","auto":false}');
   window.activations=[];
   window.addEventListener('click',e=>{
    const a=e.target.closest('a[href]');if(a)activations.push({href:a.getAttribute('href'),hash:location.hash,
     shelf:!!document.getElementById('laterHeading'),home:!!document.querySelector('.hero'),reader:!!document.querySelector('.article-title')});
   },true);
  },process.argv[4]?.startsWith('gated'));
  const p=await c.newPage();await p.goto(file+'#home');await p.waitForFunction(()=>document.getElementById('wallStatus')?.textContent==='当前壁纸：漫画手账');
  const button=p.locator('button[data-later="'+id+'"]'),link=p.locator('a.post[href="#post/'+id+'"]');
  await press(p,button,'Space');await p.waitForFunction(sel=>document.querySelector(sel)?.getAttribute('aria-pressed')==='true','button[data-later="'+id+'"]');
  await press(p,p.locator('[data-nav=later]'),'Enter');await link.waitFor();
  if(process.argv[4]?.startsWith('gated'))await p.waitForFunction(()=>typeof window.probeRelease==='function');
  if(process.argv[4]?.endsWith('fixed')){
   if(process.argv[4].startsWith('gated'))await p.evaluate(()=>window.probeRelease());
   await p.waitForFunction(()=>document.activeElement?.id==='laterHeading');
  }
  await press(p,link,'Enter');await p.locator('.article-title').waitFor();
  const back=p.locator('a[data-return]').first(),href=await back.getAttribute('href');
  await press(p,button,'Enter');await p.waitForFunction(sel=>document.querySelector(sel)?.getAttribute('aria-pressed')==='false','button[data-later="'+id+'"]');
  await press(p,back,'Enter');
  let ok=true;try{await p.waitForFunction(()=>document.activeElement?.id==='laterHeading',null,{timeout:2000})}catch{ok=false}
  console.log(JSON.stringify({i,mode:process.argv[4]||'old',href,ok,snapshot:await p.evaluate(()=>({hash:location.hash,active:document.activeElement?.id,activations}))}));
  await c.close();
 }
 await b.close();})().catch(e=>{console.error(e);process.exitCode=1});
