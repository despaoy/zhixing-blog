// Compare inherited file descendants with the real same-path file opener.
// Each run is an isolated Chromium context. No weakened browser security flags.
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url'),path=require('node:path');
(async()=>{
 const br=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true});const file=pathToFileURL(path.resolve(process.argv[2],'index.html')).href;
 for(let i=0;i<+(process.argv[3]||20);i++){
  const cx=await br.newContext();const p=await cx.newPage();await cx.route(u=>u.protocol!=='file:',r=>r.abort());await p.addInitScript(()=>{if(location.protocol!=='file:')return;localStorage.setItem('zx-wall-state','{"id":"manga","auto":false}');localStorage.setItem('zx-drafts','[]');window.ev=[];addEventListener('storage',e=>{if(e.key==='inherited-probe-ci')ev.push([e.url,e.isTrusted,e.newValue])});localStorage.setItem('inherited-probe-ci','start')});await p.goto(file+'#notebook');
  const modes=['about:blank','srcdoc','same-file'],out=[];
  for(const mode of modes){
   let writer,closer=null;
   try{
    if(mode==='srcdoc'){await p.evaluate(()=>{const f=document.createElement('iframe');f.id='review21-frame';f.srcdoc='<p>synthetic review writer</p>';document.body.append(f)});const handle=await p.locator('#review21-frame').elementHandle();writer=await handle.contentFrame();await writer.waitForLoadState('load');closer=()=>p.locator('#review21-frame').evaluate(e=>e.remove())}
    else{const pending=p.waitForEvent('popup',{timeout:2000});await p.evaluate(url=>window.open(url,'_blank'),mode==='same-file'?file+'#notebook':'about:blank');writer=await pending;await writer.waitForLoadState('load');closer=()=>writer.close()}
    const prior=await writer.evaluate(()=>{try{return localStorage.getItem('inherited-probe-ci')}catch(e){return 'ERR:'+e.name}}),token=mode+'_'+i;let write;
    try{write=await writer.evaluate(token=>{localStorage.setItem('inherited-probe-ci',token);return localStorage.getItem('inherited-probe-ci')},token)}catch(e){write='ERR:'+String(e.message).slice(0,160)}
    try{await p.waitForFunction(t=>ev.some(e=>e[2]===t)&&localStorage.getItem('inherited-probe-ci')===t,token,{timeout:350})}catch{}
    const seen=await p.evaluate(token=>({event:ev.filter(x=>x[2]===token),value:localStorage.getItem('inherited-probe-ci')}),token);
    out.push({mode,prior,write,seen});
   }catch(e){out.push({mode,error:e.message})}finally{await closer?.()}
  }
  console.log(JSON.stringify({i,out}));await cx.close();
 }
 await br.close();
})().catch(e=>{console.error(e);process.exitCode=1})
