'use strict';
// Isolated Chromium experiments. Only synthetic fixtures; same document hash routing,
// real Chromium close/reload, keyboard and browser history traversals.
const {chromium}=require('playwright'), fs=require('node:fs'), path=require('node:path'), http=require('node:http'), assert=require('node:assert/strict');
const [site,mode='candidate']=process.argv.slice(2);const root=path.resolve(site);
const server=http.createServer((req,res)=>{let p=path.join(root,new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html'));if(!p.startsWith(root+'/')||!fs.existsSync(p))return res.writeHead(404).end();res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css'})[path.extname(p)]||'application/octet-stream');fs.createReadStream(p).pipe(res)});
const configs={note:{editor:'#write',list:'#notebook',marker:'#search',f:'#body',title:'#title',cancel:'#cancelEdit',listName:'notebook'},article:{editor:'#compose',list:'#studio',marker:'#studioQuery',f:'#articleSource',title:'#articleTitle',cancel:'#articleCancel',listName:'studio'}};
const names=['note','article'],ks=['zx-drafts','zx-article-drafts-v1'],values=['poem-NOTE-FIRST','star-ARTICLE-SECOND','char-UNPUBLISHED'];
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/',browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||path.resolve(__dirname,'../chrome-headless-shell-linux64/chrome-headless-shell')});let pass=0,fail=0;console.log(JSON.stringify({browser:browser.version(),mode}));
async function run(name,fun,legacy=false){let c=await browser.newContext(),p=await c.newPage();p.setDefaultTimeout(3000);if(legacy)await c.addInitScript(()=>Object.defineProperty(window,'navigation',{value:undefined}));const dialogs=[],errors=[];p.on('dialog',async d=>{dialogs.push(d.type());await (p.reviewStay?d.dismiss():d.accept())});p.on('pageerror',e=>errors.push(e.message));try{await p.goto(url);await fun(p,c,dialogs);assert.deepEqual(errors,[]);console.log('PASS',name,JSON.stringify({dialogs}));pass++}catch(e){fail++;console.log('FAIL',name,JSON.stringify({name:e.name,message:e.message,stack:e.stack,dialogs,errors,url:p.url()}))}finally{await c.close()}}
const q=(p,f)=>p.locator(f.f), nav=async(p,f)=>{await p.locator('nav a[href="'+f.list+'"]').click();await p.locator(f.marker).waitFor()};
const fresh=async(p,f)=>{await p.locator('a[href="'+f.editor+'"]').first().click();await q(p,f).waitFor()};
const input=async(p,f,s)=>{await p.locator(f.title).fill(s+'-TITLE');await q(p,f).fill(s)};
const envelope=async p=>p.evaluate(()=>({html:document.body.innerText,location:location.href,history:history.state,storage:[{...localStorage},{...sessionStorage}]}));const safe=async p=>{const s=await envelope(p);for(const t of values)assert.ok(!JSON.stringify(s).includes(t),'marker leaks into list DOM/URL/storage/history');assert.equal(s.storage[0]['zx-drafts'],undefined);assert.equal(s.storage[0]['zx-article-drafts-v1'],undefined);};
const nativeRapid=async(p,d1,d2)=>p.evaluate(([d1,d2])=>new Promise(resolve=>{addEventListener('popstate',()=>{addEventListener('popstate',()=>resolve(location.hash),{once:true});history.go(d2)},{once:true});history.go(d1)}),[d1,d2]);
const visit=async p=>p.evaluate(()=>history.state?.zxVisit);


for(const legacy of [false,true])for(const parkLeft of [false,true])await run('archive storage refresh after unreachable forward draft cut '+JSON.stringify({legacy,parkLeft}),async(p,c,dialogs)=>{
 const f=configs.note;await p.evaluate(()=>{
 const add=window.addEventListener,rm=window.removeEventListener,reg=new Set(),trace=[];
 window.reviewListeners=()=>({count:reg.size,trace});
 window.addEventListener=function(n,cb,...args){if(n==='beforeunload'){reg.add(cb);trace.push(['add',location.hash,cb.toString().slice(0,110)])}return add.call(this,n,cb,...args)};
 window.removeEventListener=function(n,cb,...args){if(n==='beforeunload'){reg.delete(cb);trace.push(['remove',location.hash,cb.toString().slice(0,110)])}return rm.call(this,n,cb,...args)};
 });await p.goto(url+f.editor);const first=await visit(p);if(parkLeft)await input(p,f,values[0]);
 const arch=async()=>{await p.locator('[data-nav=archive]').click();await p.getByRole('heading',{name:'文章归档'}).waitFor()};
 await arch();const l=await visit(p);await fresh(p,f);const b=await visit(p);await input(p,f,values[1]);await p.goBack();await p.locator('#returnNotice').waitFor();assert.equal(await visit(p),l);
 await fresh(p,f);assert.notEqual(await visit(p),b);assert.equal(await q(p,f).inputValue(),'');await p.goBack();await p.getByRole('heading',{name:'文章归档'}).waitFor();assert.equal(await visit(p),l);
 const before=await p.locator('#returnNotice').count();
 const other=await c.newPage();await other.goto(url);await p.evaluate(()=>{window.observedStorage=false;addEventListener('storage',()=>{window.observedStorage=true},{once:true})});
 await other.evaluate(()=>localStorage.setItem('zx-drafts',JSON.stringify([{id:'local-synthetic',title:'saved other',body:'saved other',category:'生活日常',summary:'',tags:[],date:'2026-12-31',local:true}])));
 await p.waitForFunction(()=>window.observedStorage);const after=await p.locator('#returnNotice').count(),btn=await p.locator('#returnEdit').count();
 console.log('TRACE',JSON.stringify({legacy,parkLeft,...await p.evaluate(()=>window.reviewListeners())}));if(!parkLeft)await p.reload();
 console.log('EVIDENCE',JSON.stringify({legacy,parkLeft,before,after,btn,dialogs}));
 assert.deepEqual(dialogs,[],'no reachable input must not produce a native unload prompt');
 assert.equal(before,+parkLeft);assert.equal(after,+parkLeft);assert.equal(btn,+parkLeft);
 if(parkLeft){await p.locator('#returnEdit').click();assert.equal(await visit(p),first);assert.equal(await q(p,f).inputValue(),values[0]);}
},legacy);
try{}finally{console.log(JSON.stringify({pass,fail}));await browser.close();server.close();if(fail)process.exitCode=1}
})().catch(e=>{console.error(e);process.exit(1)});
