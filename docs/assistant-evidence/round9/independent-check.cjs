'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||'.','dist');
const portRoot='zx-article-drafts-v1',secret='only-synthetic-private-review9';
const privateRaw=JSON.stringify([{id:'local-only-review9',title:secret,body:'合成私人正文九',summary:'私人示例',category:'私人',local:true,date:'2026-12-31',tags:[]}]);
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp'};
const server=http.createServer((req,res)=>{let pth=new URL(req.url,'http://localhost').pathname;if(pth==='/blank'){res.setHeader('content-type','text/html;charset=utf-8');return res.end('<!doctype html><title>fixture</title>');}const f=path.join(root,pth==='/'?'index.html':pth);if(!f.startsWith(root+'/')||!fs.existsSync(f)){res.statusCode=404;return res.end();}res.setHeader('content-type',mime[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(res);});
let browser,checks=0;
(async()=>{
await new Promise(r=>server.listen(0,'127.0.0.1',r));const u='http://127.0.0.1:'+server.address().port;
browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
const ctx=await browser.newContext({viewport:{width:320,height:710}}), ctl=await ctx.newPage();await ctl.goto(u+'/blank');
const {limit,chars,num}=await ctl.evaluate(({key,privateRaw})=>{
 localStorage.setItem('zx-drafts',privateRaw);
 localStorage.setItem('zx-wall-state',JSON.stringify({id:'manga',auto:false,interval:30,excluded:[]}));
 let lo=0,hi=8*1024*1024;
 const fits=n=>{try{localStorage.setItem(key,'山'.repeat(n)); return true;}catch(e){if(e.name!=='QuotaExceededError')throw e;return false;}};
 if(fits(hi))throw Error('need larger upper bound');while(hi-lo>1){let n=(lo+hi)>>1;if(fits(n))lo=n;else hi=n;}
 const N=128,target=Math.floor(lo*.93),fields=i=>({id:'pub-independent-'+i,title:i===4?'OnlySuffix':'合成条目'+i,summary:i===4?'PrefixOnly':i%7?'':('四季'+i),category:i===4?'外':i%3===0?' 南 ':'北',body:'',updated:'2026-12-01',revision:1});
 const docs=Array.from({length:N},(_,i)=>fields(i));
 const payload={version:1,articles:docs};
 const per=Math.floor((target-JSON.stringify(payload).length)/N)-42;
 for(let i=0;i<N;i++){const tail=i%12===1?'终章水獭':i%9===0?'终章海潮':i===4?'末段İSTANBUL':'分支'; docs[i].body='X山y海Z河'.repeat(Math.ceil(per/6)).slice(0,per)+tail;}
 const raw=JSON.stringify(payload);localStorage.setItem(key,raw);return {limit:lo,chars:raw.length,num:N};
},{key:portRoot,privateRaw});
console.log('seed',JSON.stringify({chrome:browser.version(),limitUTF16:limit,actualUTF16:chars,pct:(100*chars/limit).toFixed(2),num}));
const p=await ctx.newPage();p.setDefaultTimeout(6000);const requests=[],errors=[];p.on('pageerror',e=>errors.push(String(e)));
await p.addInitScript(()=>{
 const oldGet=Storage.prototype.getItem;
 window.privateReads=0;window.articleWrites=0;window.inputs=[];
 Storage.prototype.getItem=function(k){if(k==='zx-drafts'&&location.hash==='#studio')window.privateReads++;return oldGet.apply(this,arguments);};
 for(const op of ['setItem','clear','removeItem']){const orig=Storage.prototype[op];Storage.prototype[op]=function(k){if((op==='clear'||k==='zx-drafts'||k==='zx-article-drafts-v1')&&location.hash==='#studio')window.articleWrites++;return orig.apply(this,arguments);};}
 window.addEventListener('input',e=>{if(e.target.id==='studioQuery')window.inputs.push([e.isTrusted,e.inputType,e.isComposing,e.target.value]);},true);
});
await p.goto(u+'/#studio');await p.locator('.studio-row').first().waitFor();p.on('request',r=>requests.push(r.url()));
const meta=()=>ctl.evaluate(k=>JSON.parse(localStorage.getItem(k)).articles.map(a=>({id:a.id,title:a.title,summary:a.summary,category:a.category,body:a.body.slice(-90)})),portRoot);let md=await meta();
const want=(q,c=null)=>md.filter(a=>(c===null||a.category===c)&&['title','summary','category','body'].some(k=>a[k].toLowerCase().includes(q.trim().toLowerCase()))).map(a=>a.id);
const list=()=>p.locator('.studio-row').evaluateAll(ns=>ns.map(a=>a.hash.slice(9)));
const f=p.locator('#studioQuery'),sel=p.locator('#studioCategory'),rst=p.locator('#studioReset'),rows=p.locator('.studio-row');
const check=async(q,c=null)=>{let exp=want(q,c);let expected={q,ids:exp,count:'显示 '+exp.length+' / '+md.length+' 篇本机文章草稿'};
 await p.waitForFunction(({q,ids,count})=>{const rows=Array.from(document.querySelectorAll('#articleDraftList .studio-row'),n=>n.hash.substring(9));return document.querySelector('#studioQuery')?.value===q&&document.querySelector('#studioCount')?.textContent===count&&JSON.stringify(rows)===JSON.stringify(ids);},expected,{timeout:3200});checks++;};
await check('');
for(const q of ['  i\u0307sTaNbUl ','\u0130STANBUL','suffix外',secret,'中','山','四季']){await f.fill(q);await check(q);}
await f.fill('');await f.focus();const cdp=await ctx.newCDPSession(p);
await cdp.send('Input.imeSetComposition',{text:'zhong',selectionStart:5,selectionEnd:5});
await cdp.send('Input.imeSetComposition',{text:'终章',selectionStart:2,selectionEnd:2});
await cdp.send('Input.insertText',{text:'终章水獭'});await check('终章水獭');
await f.press('ControlOrMeta+a');await f.press('Backspace');await check('');
await cdp.send('Input.imeSetComposition',{text:'拼音',selectionStart:2,selectionEnd:2});
await cdp.send('Input.imeSetComposition',{text:'',selectionStart:0,selectionEnd:0});await check('');
// No arbitrary sleep between repeated trusted inputs and clear, then settle independently.
for(const text of ['终','章','水','獭'])await p.keyboard.insertText(text);
await f.press('ControlOrMeta+a');await p.keyboard.insertText('海潮');await check('海潮');
// Real second-tab update while IME preedit is open: changing search cache must not replace the input element, selection or final query.
await f.press('ControlOrMeta+a');await cdp.send('Input.imeSetComposition',{text:'终章',selectionStart:2,selectionEnd:2});
await ctl.evaluate(k=>{const db=JSON.parse(localStorage.getItem(k));db.articles[5].title='并发输入后的新题';db.articles[5].body+='海潮';localStorage.setItem(k,JSON.stringify(db));},portRoot);
md=await meta();await cdp.send('Input.insertText',{text:'海潮'});await check('海潮');
await sel.selectOption(': 南 ');await check('海潮',' 南 ');
let chosen=want('海潮',' 南 ')[0];await rows.first().focus();
// In a real other tab change matched/unmatched identity but NOT record count or revision.
// Existing focus must fall back to search; rows and cards must reflect new data.
await ctl.evaluate(({key,id})=>{const db=JSON.parse(localStorage.getItem(key));const old=db.articles.find(a=>a.id===id);old.body=old.body.slice(0,-2)+'山川';const newA=db.articles.find(a=>a.id==='pub-independent-3');newA.body+='海潮';newA.summary='新增外页摘要';db.articles.reverse();localStorage.setItem(key,JSON.stringify(db));},{key:portRoot,id:chosen});
md=await meta();await check('海潮',' 南 ');assert.equal(await f.evaluate(n=>n===document.activeElement),true);assert.equal(await p.locator('[href="#compose/pub-independent-3"] p').textContent(),'新增外页摘要');
// Actual focus on retained card while metadata changes with same ID/count/order.
await p.locator('[href="#compose/pub-independent-3"]').focus();
await ctl.evaluate(k=>{const db=JSON.parse(localStorage.getItem(k));db.articles.find(a=>a.id==='pub-independent-3').summary='同 ID 第二次修改';localStorage.setItem(k,JSON.stringify(db));},portRoot);
await p.getByText('同 ID 第二次修改',{exact:true}).waitFor();assert.equal(await p.evaluate(()=>document.activeElement.hash),'#compose/pub-independent-3');checks++;
await p.keyboard.press('Enter');await p.locator('#articleTitle').waitFor();await p.goBack();await check('海潮',' 南 ');assert.equal(await p.evaluate(()=>document.activeElement.hash),'#compose/pub-independent-3');
const good=await ctl.evaluate(k=>localStorage.getItem(k),portRoot);
await ctl.evaluate(k=>localStorage.setItem(k,'!'),portRoot);await p.locator('#articleDraftList[role=alert]').waitFor();await f.fill('恢复');assert.equal(await rows.count(),0);
await ctl.evaluate(({k,v})=>localStorage.setItem(k,v),{k:portRoot,v:good});await check('恢复',' 南 ');await rst.focus();await p.keyboard.press('Enter');await check('');
assert.equal(await f.evaluate(n=>n===document.activeElement),true);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
// Check filtered export against precise full source and complete ordered set (never private).
await f.fill('水獭');await check('水獭');assert.equal(await rows.first().isVisible(),true);assert.equal(await p.locator('#studioCount').isVisible(),true);const download=p.waitForEvent('download');await p.locator('#articleExport').click();const dbExp=JSON.parse(fs.readFileSync(await(await download).path(),'utf8'));assert.deepEqual(dbExp.articles,JSON.parse(good).articles);assert.ok(!JSON.stringify(dbExp).includes(secret));
const status=await p.evaluate(()=>({priv:window.privateReads,writes:window.articleWrites,realIme:window.inputs.some(([trust,type,composing])=>trust&&composing&&type==='insertCompositionText')}));
assert.equal(status.priv,0);assert.equal(status.writes,0);assert.equal(status.realIme,true);assert.deepEqual(errors,[]);assert.deepEqual(requests.filter(url=>!url.startsWith('blob:')),[]);
const stored=await ctl.evaluate(k=>[localStorage.getItem(k),localStorage.getItem('zx-drafts')],portRoot);assert.equal(stored[0],good);assert.equal(stored[1],privateRaw);
console.log('PASS',JSON.stringify({checks,status,requests:requests.length,errors,fullExport:dbExp.articles.length,viewport:320,ime:'CDP composition replacement, commit and cancellation; grapheme-exact Unicode lowercasing',scope:'isolated fresh localhost profile, synthetic inert fixture only'}));
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{await browser?.close();server.close();});
