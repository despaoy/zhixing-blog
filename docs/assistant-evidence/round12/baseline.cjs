const {chromium}=require('playwright'), fs=require('fs'),path=require('path'),http=require('http'),assert=require('node:assert/strict');
// Point at the original 44b5492 dist (see README.md). With a fixed build
// this intentionally fails as soon as it encounters a real leave prompt.
if(!process.env.EXIT_BASELINE_DIST)throw Error('set EXIT_BASELINE_DIST to the original dist');
const root=path.resolve(process.env.EXIT_BASELINE_DIST);
const srv=http.createServer((r,s)=>{const f=path.join(root,new URL(r.url,'http://localhost').pathname.replace(/^\/$/,'index.html'));fs.readFile(f,(e,b)=>{if(e)return s.writeHead(404).end();s.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':f.endsWith('.html')?'text/html;charset=utf-8':'application/octet-stream');s.end(b)})});
(async()=>{await new Promise(r=>srv.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+srv.address().port,browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true});
try{
 console.log('Chromium',browser.version(),require('playwright/package.json').version);
 for(const article of [false,true])for(const existing of [false,true])for(const queued of [false,true])for(const close of [false,true]){
 const ctx=await browser.newContext();
 try{
 const n={id:'local-base',title:'已存笔记',body:'note baseline',category:'生活日常',summary:'笔记',tags:[],date:'2026-12-31',local:true},a={id:'pub-base',title:'已存文章',body:'article baseline',category:'测试',summary:'文章',revision:1,updated:'2026-12-31'};
 const stores=['zx-drafts','zx-article-drafts-v1'],raw=[JSON.stringify([n]),JSON.stringify({version:1,articles:[a]})],key=stores[+article];
 const observer=await ctx.newPage();await observer.goto(url);await observer.evaluate(([k,v])=>k.forEach((s,i)=>localStorage.setItem(s,v[i])),[stores,raw]);
 const route=url+'/#'+(article?'compose':'write')+(existing?'/'+(article?a.id:n.id):'');
 let p=await ctx.newPage();await p.goto(route);const src=article?'#articleSource':'#body',title=article?'#articleTitle':'#title';
 await p.locator(title).click();await p.locator(title).fill('uncommitted');await p.locator(src).fill('unsaved marker');
 assert.ok(await p.evaluate(()=>navigator.userActivation.hasBeenActive));
 if(queued){
 await observer.evaluate(k=>{navigator.locks.request(k,()=>new Promise(r=>window.release=r))},key);
 await observer.waitForFunction(()=>typeof window.release==='function');
 await p.locator(article?'#articleSave':'#editor button[type=submit]').click();
 await observer.waitForFunction(async k=>(await navigator.locks.query()).pending.some(x=>x.name===k),key);
 }
 const dlg=[];p.on('dialog',async d=>{dlg.push(d.type());await d.accept()});
 if(close){const done=p.waitForEvent('close');await p.close({runBeforeUnload:true});await done;p=await ctx.newPage();await p.goto(route)}
 else {await p.reload()}
 if(queued){await observer.evaluate(()=>window.release());await observer.evaluate(k=>navigator.locks.request(k,()=>{}),key)}
 const actual=await p.locator(src).inputValue(),expected=existing?(article?a.body:n.body):'';
 assert.equal(actual,expected);assert.deepEqual(dlg,[]);assert.deepEqual(await observer.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),stores),raw);
 console.log(article?'article':'note',existing?'edit':'new',queued?'queued':'dirty',close?'close':'reload','native dialogs=0; input lost; stores unchanged');
 }finally{await ctx.close()}
 }
}finally{await browser.close();await new Promise(r=>srv.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1})
