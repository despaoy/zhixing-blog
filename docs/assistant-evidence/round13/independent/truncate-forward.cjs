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


const notice=p=>p.locator('#returnNotice'),btn=p=>p.locator('#returnEdit');
const check=(async(p,id,f,body)=>{await q(p,f).waitFor();assert.equal(await visit(p),id);assert.equal(await q(p,f).inputValue(),body)});
const checkList=async(p,id,f)=>{await p.locator(f.marker).waitFor();assert.equal(await visit(p),id);await safe(p)};
for(const legacy of [false,true])for(const name of names)for(const follow of ['cancel','clean','save']){
 await run((legacy?'legacy ':'modern ')+name+' real forward-branch truncation, '+follow,async(p,c,dialogs)=>{
  const f=configs[name]; await p.goto(url+f.list);await fresh(p,f);const a=await visit(p);await input(p,f,values[0]);await nav(p,f);const l=await visit(p);await checkList(p,l,f);
  // Repeat forward-branch replacement five times; a different history token each time.
  const cut=[];
  for(let i=0;i<5;i++){
   await fresh(p,f);const b=await visit(p);assert.ok(![a,l,...cut].includes(b));assert.equal(await q(p,f).inputValue(),'');await input(p,f,'TRUNCATED-'+i);cut.push(b);await p.goBack();await checkList(p,l,f);
  }
  await fresh(p,f);const last=await visit(p);assert.ok(![a,l,...cut].includes(last));
  if(follow!=='clean')await input(p,f,values[2]);
  await p.goBack();await checkList(p,l,f);await notice(p).waitFor();
  if(legacy){
   // The next native Forward is exactly the last created editor. The UI
   // must not expose a button for an unknown Forward source claiming Back.
   if(await btn(p).count()){
    await btn(p).click();await check(p,a,f,values[0]);await p.goForward();await checkList(p,l,f);
   } else assert.match(await notice(p).innerText(),/浏览器历史/);
   await p.goForward();await check(p,last,f,follow==='clean'?'':values[2]);
  }else{
   await btn(p).click();await check(p,follow==='clean'?a:last,f,follow==='clean'?values[0]:values[2]);
   if(follow==='clean'){await p.goForward();await checkList(p,l,f);await p.goForward();await check(p,last,f,'')}
  }
  if(follow==='cancel'){
    await p.locator(f.cancel).click();await p.waitForURL(u=>u.hash===(name==='note'?'#articles':'#studio'));await p.goBack();await check(p,last,f,'');await p.goBack();await checkList(p,l,f);
  } else if(follow==='save'){
    const submit=name==='note'?'#editor button[type="submit"]':'#articleSave';await p.locator(submit).click();
    if(name==='note')await p.waitForURL(u=>u.hash.startsWith('#post/'));else await p.waitForURL(u=>u.hash.startsWith('#compose/'));
    if(name==='note')await p.goBack(); // note's saved form leaves via a new history entry
    await p.goBack();await p.locator(f.marker).waitFor();assert.equal(await visit(p),l);
  } else {await p.goBack();await checkList(p,l,f)}
  // At this point A is the only original dirty visit still reachable.
  // Legacy may omit an exact button if direction can't be proven; but
  // a conservative text-only warning must remain on this associated list.
  const after=await notice(p).count(),button=await btn(p).count();
  if(after){
    if(button)await btn(p).click();else{assert.ok(legacy);await p.goBack()}
  }else await p.goBack();
  await check(p,a,f,values[0]);console.log('EVIDENCE',JSON.stringify({name,legacy,follow,replaced:cut.length,notice:after,button,originalRestored:true}));
  assert.equal(after,1);if(!legacy)assert.equal(button,1);
 },legacy);
}
try{}finally{console.log(JSON.stringify({pass,fail}));await browser.close();server.close();if(fail)process.exitCode=1}
})().catch(e=>{console.error(e);process.exit(1)});
