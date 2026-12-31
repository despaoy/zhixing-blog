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

for(const name of names){
 const f=configs[name];
 await run('discarding newer dirty visit must not silence first parked '+name+' on its own prior list',async(p,c,dialogs)=>{
   await p.goto(url+f.list);await fresh(p,f);const id1=await visit(p);await input(p,f,values[0]);await nav(p,f);const list1=await visit(p);assert.equal(await p.locator('#returnEdit').count(),1);
   await fresh(p,f);const id2=await visit(p);assert.notEqual(id1,id2);assert.equal(await q(p,f).inputValue(),'');await input(p,f,values[1]);await p.goBack();await p.locator(f.marker).waitFor();assert.equal(await visit(p),list1);
   // Reopen the second manuscript via a fresh link rather than its receipt;
   // this genuinely replaces the previous forward branch in browser history.
   await fresh(p,f);assert.notEqual(await visit(p),id2);assert.equal(await q(p,f).inputValue(),'');
   await input(p,f,values[1]);await p.goBack();await p.locator(f.marker).waitFor();
   await p.locator('#returnEdit').click();assert.equal(await q(p,f).inputValue(),values[1]);
   await p.locator(f.cancel).click();await p.waitForURL('**/'+(name==='note'?'#articles':'#studio'));await p.goBack();assert.equal(await q(p,f).inputValue(),'');await p.goBack();await p.locator(f.marker).waitFor();assert.equal(await visit(p),list1);
   const after=await p.locator('#returnEdit').count();
   await p.goBack();assert.equal(await visit(p),id1);assert.equal(await q(p,f).inputValue(),values[0]);console.log('EVIDENCE',JSON.stringify({name,sameListVisit:true,afterNewerDiscard:after,firstDraftStillRestorable:true}));
   assert.equal(after,1);
 });
}
try{}finally{console.log(JSON.stringify({pass,fail}));await browser.close();server.close();if(fail)process.exitCode=1}
})().catch(e=>{console.error(e);process.exit(1)});
