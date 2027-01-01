// Same-task DOM activations while the visual view and location hash disagree; native storage and actual notifications.
const {chromium}=require('playwright'),fs=require('node:fs');const {serve,raw,note,article,makeRaw,keys}=require('./matrix.cjs');
const [dist,out,selection='both']=process.argv.slice(2);
(async()=>{const s=await serve(),origin='http://127.0.0.1:'+s.address().port,b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {for(const n of [true,false])for(const test of selection==='both'?['route-delay','commit-notice']:selection.split(',')){
const c=await b.newContext(),h=await c.newPage(),p=await c.newPage(),w=await c.newPage(),type=n?'notes':'articles',key=keys[type],other=keys[n?'articles':'notes'],row=n?note:article,val=makeRaw(type,[row]),hash=n?'#write':'#compose',body=n?'#body':'#articleSource',title=n?'#title':'#articleTitle',save=n?'#editor button[type=submit]':'#articleSave',marker='SYNTHETIC-dirty-return',o={type,test},checks={};c.setDefaultTimeout(5200);
try{await h.goto(origin+'/hold');
if(test==='route-delay'){
 await h.evaluate(([key,val])=>localStorage.setItem(key,val),[key,val]);
 await p.goto(origin+'/'+hash+'/'+row.id);await p.locator(body).fill(marker);
 // Two navigational DOM activations in the same event-loop turn, before
 // hashchange/mount (hash changes synchronously). No fake state or write.
 const snap=await p.evaluate(({menu,body,save,key})=>{
  const manager=navigator.locks,request=manager.request.bind(manager);window.staleCalls=0;
  Object.defineProperty(manager,'request',{value:(name,...rest)=>{if(name===key)window.staleCalls++;return request(name,...rest)}});
  document.querySelector('[data-nav='+menu+']').click();
  const result={hash:location.hash,body:document.querySelector(body)?.value};
  document.querySelector(save).click();return result
 },{menu:n?'studio':'notebook',body,save,key});
 checks.oldStillMounted=snap.body===marker&&snap.hash===(n?'#studio':'#notebook');
 await p.locator(n?'#articleDraftList':'#posts').waitFor();await p.goBack();await p.locator(body).waitFor();
 const data=await raw(h,key);checks.untouched=data.legacy===val&&data.idb===null;checks.dirtyRecovered=await p.locator(body).inputValue()===marker;
}else{
 await h.evaluate(([key,val])=>new Promise((ok,bad)=>{const q=indexedDB.open(key+'-tx-v1',1);q.onupgradeneeded=()=>q.result.createObjectStore('data').put(val,'raw');q.onsuccess=()=>{q.result.close();ok()};q.onerror=()=>bad(q.error)}),[key,val]);
 await p.goto(origin+'/'+(n?'#notebook':'#studio'),{waitUntil:'networkidle'});await p.locator(n?'#posts a.post':'#articleDraftList a').first().waitFor();
 await w.goto(origin+'/'+hash+'/'+row.id,{waitUntil:'networkidle'});await w.locator(title).fill('SYNTHETIC-title-after-commit');await w.locator(body).fill(marker);
 await p.evaluate(key=>{window.beats={bc:[],storage:[],focus:0};const c=window.reviewBC=new BroadcastChannel(key+'-tx-v1');c.onmessage=e=>beats.bc.push(e.data);addEventListener('storage',e=>beats.storage.push(e.key));addEventListener('focus',()=>beats.focus++)},key);
 const requests=[];c.on('request',r=>requests.push(r.url()));await w.locator(save).click();
 await p.waitForFunction(n=>[...document.querySelectorAll(n?'#posts h3':'#articleDraftList h3')].some(x=>x.textContent==='SYNTHETIC-title-after-commit'),n,{timeout:4500});
 const beats=await p.evaluate(()=>beats);o.beats=beats;checks.contentFree=JSON.stringify(beats.bc)==='["changed"]';checks.noStorageEvent=beats.storage.length===0;checks.noFocus=beats.focus===0;checks.noNetwork=requests.length===0;const scoped=await c.newPage();await scoped.goto(origin+'/#articles');await scoped.locator('#posts a').first().waitFor();checks.private=!(await scoped.locator('#posts').innerText()).includes('SYNTHETIC-title-after-commit')
}
o.checks=checks;o.pass=Object.values(checks).every(Boolean)
}catch(e){o.harnessError=e.message.slice(0,350);o.checks=checks}finally{await c.close()}
const line=JSON.stringify(o);if(out)fs.appendFileSync(out,line+'\n');console.log(line)
}}finally{await b.close();s.close()}})().catch(e=>{console.error(e);process.exitCode=1});
