'use strict';
// Isolated Chromium experiments. Only synthetic fixtures; same document hash routing,
// real Chromium close/reload, keyboard and browser history traversals.
const {chromium}=require('playwright'), fs=require('node:fs'), path=require('node:path'), http=require('node:http'), assert=require('node:assert/strict');
const [site,mode='candidate']=process.argv.slice(2);const root=path.resolve(site);
const server=http.createServer((req,res)=>{let p=path.join(root,new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html'));if(!p.startsWith(root+'/')||!fs.existsSync(p))return res.writeHead(404).end();res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css'})[path.extname(p)]||'application/octet-stream');fs.createReadStream(p).pipe(res)});
const configs={note:{editor:'#write',list:'#notebook',marker:'#search',f:'#body',title:'#title',cancel:'#cancelEdit',listName:'notebook'},article:{editor:'#compose',list:'#studio',marker:'#studioQuery',f:'#articleSource',title:'#articleTitle',cancel:'#articleCancel',listName:'studio'}};
const names=['note','article'],ks=['zx-drafts','zx-article-drafts-v1'],values=['poem-NOTE-FIRST','star-ARTICLE-SECOND','char-UNPUBLISHED'];
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/',browser=await chromium.launch({ignoreDefaultArgs:['--disable-back-forward-cache'],executablePath:process.env.CHROMIUM_PATH||path.resolve(__dirname,'../chrome-headless-shell-linux64/chrome-headless-shell')});let pass=0,fail=0;console.log(JSON.stringify({browser:browser.version(),mode}));
async function run(name,fun,legacy=false){let c=await browser.newContext(),p=await c.newPage();p.setDefaultTimeout(3000);if(legacy)await c.addInitScript(()=>Object.defineProperty(window,'navigation',{value:undefined}));const dialogs=[],errors=[];p.on('dialog',async d=>{dialogs.push(d.type());await (p.reviewStay?d.dismiss():d.accept())});p.on('pageerror',e=>errors.push(e.message));try{await p.goto(url);await fun(p,c,dialogs);assert.deepEqual(errors,[]);console.log('PASS',name,JSON.stringify({dialogs}));pass++}catch(e){fail++;console.log('FAIL',name,JSON.stringify({name:e.name,message:e.message,stack:e.stack,dialogs,errors,url:p.url()}))}finally{await c.close()}}
const q=(p,f)=>p.locator(f.f), nav=async(p,f)=>{await p.locator('nav a[href="'+f.list+'"]').click();await p.locator(f.marker).waitFor()};
const fresh=async(p,f)=>{await p.locator('a[href="'+f.editor+'"]').first().click();await q(p,f).waitFor()};
const input=async(p,f,s)=>{await p.locator(f.title).fill(s+'-TITLE');await q(p,f).fill(s)};
const envelope=async p=>p.evaluate(()=>({html:document.body.innerText,location:location.href,history:history.state,storage:[{...localStorage},{...sessionStorage}]}));const safe=async p=>{const s=await envelope(p);for(const t of values)assert.ok(!JSON.stringify(s).includes(t),'marker leaks into list DOM/URL/storage/history');assert.equal(s.storage[0]['zx-drafts'],undefined);assert.equal(s.storage[0]['zx-article-drafts-v1'],undefined);};
const nativeRapid=async(p,d1,d2)=>p.evaluate(([d1,d2])=>new Promise(resolve=>{addEventListener('popstate',()=>{addEventListener('popstate',()=>resolve(location.hash),{once:true});history.go(d2)},{once:true});history.go(d1)}),[d1,d2]);
const visit=async p=>p.evaluate(()=>history.state?.zxVisit);

const freshLife=()=>{window.reviewPageshows=[];addEventListener('pageshow',e=>window.reviewPageshows.push(e.persisted))};
const log=[];
await run('cross document positive BFCache baseline',async(p,c,dialogs)=>{
 await c.addInitScript(freshLife);await p.goto(url+'?one#about');await p.goto(url+'?two#projects');await p.goBack();await p.locator('[data-nav=about].active').waitFor();const ev=await p.evaluate(()=>window.reviewPageshows);log.push({case:'eligible clean document baseline',ev});});
for(const name of names)await run('real document departure on protected list then Back: '+name,async(p,c,dialogs)=>{
 const f=configs[name];await c.addInitScript(freshLife);await p.goto(url+'?one'+f.list);await fresh(p,f);await input(p,f,values[0]);await nav(p,f);assert.equal(await p.locator('#returnEdit').count(),1);
 // Initiate true cross-document navigation; accept beforeunload. Reuse old entry via real Back.
 await p.goto(url+'?two#about');assert.deepEqual(dialogs,['beforeunload']);await p.goBack();await p.locator(f.marker).waitFor();const ev=await p.evaluate(()=>window.reviewPageshows);assert.equal(await p.locator('#returnEdit').count(),0);await safe(p);
 await p.goBack();await q(p,f).waitFor();assert.equal(await q(p,f).inputValue(),'');log.push({case:name,ev,backToOriginalEditor:''});});
console.log('BFCACHE',JSON.stringify(log));
try{}finally{console.log(JSON.stringify({pass,fail}));await browser.close();server.close();if(fail)process.exitCode=1}
})().catch(e=>{console.error(e);process.exit(1)});
