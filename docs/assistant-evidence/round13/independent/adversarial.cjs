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
for(const name of names){const f=configs[name];
 await run('two independent new '+name+' visits with identical URL, cancel newer only',async p=>{
  await p.goto(url+f.list);await fresh(p,f);const one=await visit(p);await input(p,f,values[0]);await nav(p,f);await safe(p);
  await fresh(p,f);assert.equal(await q(p,f).inputValue(),'');const two=await visit(p);assert.notEqual(one,two);await input(p,f,values[1]);await nav(p,f);await safe(p);
  await p.goBack();assert.equal(await q(p,f).inputValue(),values[1]);await q(p,f).press('End');await p.keyboard.insertText('!');
  const end=await nativeRapid(p,-1,1);assert.equal(end,f.editor);await p.waitForFunction(([sel,s])=>document.querySelector(sel)?.value===s,[f.f,values[1]+'!']);assert.equal(await visit(p),two);
  await p.locator(f.cancel).click();await p.waitForURL('**/'+(name==='note'?'#articles':'#studio'));await p.goBack();assert.equal(await q(p,f).inputValue(),'');
  await p.goBack();await p.locator(f.marker).waitFor();await p.goBack();assert.equal(await q(p,f).inputValue(),values[0]);assert.equal(await visit(p),one);
 });
}

if(mode==='candidate'){
 const btn=p=>p.getByRole('button',{name:/返回.*编辑|继续编辑|回到.*编辑/}).first();
 const expectWarn=async(p)=>{const b=btn(p);await b.waitFor();assert.ok(await b.isEnabled());const state=await p.evaluate(()=>({txt:document.body.innerText,focus:document.activeElement?.outerHTML.slice(0,500)}));assert.match(state.txt,/刷新/);assert.match(state.txt,/关闭/);return state.focus};
 for(const name of names){const f=configs[name];
  for(const op of ['reload','close'])await run('real '+op+' native Stay, return button and Leave for '+name,async(p,c,dialogs)=>{
   await p.goto(url+f.list);await fresh(p,f);const id=await visit(p);await input(p,f,values[0]);await nav(p,f);await safe(p);const focus=await expectWarn(p);console.log('FOCUS',name,focus);
   p.reviewStay=true;const cdp=await c.newCDPSession(p);let next=p.waitForEvent('dialog',{timeout:3000});await Promise.all([next,op==='reload'?cdp.send('Page.reload'):p.close({runBeforeUnload:true})]);assert.deepEqual(dialogs,['beforeunload']);await expectWarn(p);await btn(p).focus();await p.keyboard.press('Enter');await q(p,f).waitFor();assert.equal(await q(p,f).inputValue(),values[0]);assert.equal(await visit(p),id);await q(p,f).press('End');await p.keyboard.insertText('!');
   await nav(p,f);await expectWarn(p);p.reviewStay=false;next=p.waitForEvent('dialog',{timeout:3000});await Promise.all([next,op==='reload'?p.reload():Promise.all([p.waitForEvent('close'),p.close({runBeforeUnload:true})])]);assert.deepEqual(dialogs,['beforeunload','beforeunload']);
   if(op==='reload'){await p.locator(f.marker).waitFor();assert.equal(await btn(p).count(),0);await safe(p);await p.goBack();assert.equal(await q(p,f).inputValue(),'')}else{const t=await c.newPage();await t.goto(url+f.editor);assert.equal(await q(t,f).inputValue(),'');await t.close()}
  });
  await run('legacy without Navigation API: clicked list, return via real browser history '+name,async p=>{
   await p.goto(url+f.list);await fresh(p,f);const id=await visit(p);await input(p,f,values[2]);await nav(p,f);await expectWarn(p);await btn(p).click();assert.equal(await q(p,f).inputValue(),values[2]);assert.equal(await visit(p),id)
  },true);
  await run('do not carry loss dialog into unrelated routes, fresh editor, or explicit cancel '+name,async(p,c,dialogs)=>{
   await p.goto(url+f.list);await fresh(p,f);await input(p,f,values[0]);await nav(p,f);await expectWarn(p);
   await p.locator('[data-nav=about]').click();await p.getByRole('heading',{name:'关于知行札记'}).waitFor();assert.equal(await btn(p).count(),0);await p.reload();assert.deepEqual(dialogs,[]);
   await p.locator('[data-nav="'+f.listName+'"]').click();await fresh(p,f);await input(p,f,values[2]);await p.locator(f.cancel).click();await p.waitForURL('**/'+(name==='note'?'#articles':'#studio'));assert.equal(await btn(p).count(),0);await p.reload();assert.deepEqual(dialogs,[]);
  });
 }
}

try{}finally{console.log(JSON.stringify({pass,fail}));await browser.close();server.close();if(fail)process.exitCode=1}
})().catch(e=>{console.error(e);process.exit(1)});
