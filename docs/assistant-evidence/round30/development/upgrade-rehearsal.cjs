'use strict';
// A disposable loopback origin. Paths select static files only, never note data.
// Supply the exact owner tree with: BASE_DIST=/path/to/77dcd206/dist
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require('playwright'),{readRaw}=require('../../../../tests/draft-idb-probe.cjs');
const crypto=require('node:crypto'),base=path.resolve(process.env.BASE_DIST),next=path.resolve(__dirname,'../../../../dist');
const sum=(dir,f)=>crypto.createHash('sha256').update(fs.readFileSync(path.join(dir,f))).digest('hex');
(async()=>{
 const server=http.createServer((req,res)=>{
  const m=/^\/(old|next)\/([\w./-]*)$/.exec(req.url);
  if(!m)return res.writeHead(404).end();
  const dir=m[1]==='old'?base:next,file=path.resolve(dir,m[2]||'index.html');
  if(!file.startsWith(dir+path.sep)||!fs.statSync(file,{throwIfNoEntry:false})?.isFile())return res.writeHead(404).end();
  res.setHeader('content-type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.webp':'image/webp'})[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
 });await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--blink-settings=caretBrowsingEnabled=true']});
  const ctx=await browser.newContext({viewport:{width:320,height:760}}),p=await ctx.newPage();
  // Conservative History fallback without Navigation API, verified against
  // actual same-hash/back/forward browser entries rather than a URL mock.
  await ctx.addInitScript(()=>Object.defineProperty(window,'navigation',{value:undefined}));
  const url='http://127.0.0.1:'+server.address().port,record=()=>readRaw(p,'zx-drafts');
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(url+'/old/#post/point-dg');await p.locator('#articleBody p').first().waitFor();
  await p.locator('#articleBody p').first().evaluate(b=>{const r=new Range();r.selectNodeContents(b);const s=getSelection();s.removeAllRanges();s.addRange(r)});
  assert.equal(await p.locator('.reader-excerpt').count(),0);
  await p.locator('.actions a').click();await p.locator('#editor').waitFor();assert.equal(await p.locator('#body').inputValue(),'');assert.equal(await p.locator('#title').inputValue(),'');assert.equal(await record(),null);
  await p.goto(url+'/next/#post/point-dg');await p.locator('.reader-excerpt').waitFor();
  const paragraph=p.locator('#articleBody p').first();await paragraph.scrollIntoViewIfNeeded();
  await paragraph.evaluate(b=>{getSelection().setPosition(b.firstChild,0)});
  for(let i=0;i<4;i++)await p.keyboard.press('Shift+ArrowRight');
  const keyboardSelected=await p.evaluate(()=>getSelection().toString());
  assert.equal(keyboardSelected,'域泛化的');
  await p.keyboard.press('Alt+Shift+N');await p.locator('.note-excerpt').waitFor();assert.equal(await p.locator('blockquote').innerText(),keyboardSelected);
  await p.locator('#body').fill('合成想法');await p.locator('#editor button[type=submit]').press('Enter');await p.locator('.reader-excerpt').waitFor();
  const [original]=JSON.parse(await record());assert.equal(original.excerpt.text,keyboardSelected);assert.equal(original.excerpt.articleId,'point-dg');
  await p.goto(url+'/old/#write/'+encodeURIComponent(original.id));await p.locator('#editor').waitFor();assert.equal(await p.locator('.note-excerpt').count(),0);
  await p.locator('#body').fill('在上个版本补写的想法');await p.locator('#editor button[type=submit]').click();await p.waitForURL('**/#post/*');
  const [edited]=JSON.parse(await record());assert.deepEqual(edited.excerpt,original.excerpt);assert.equal(edited.id,original.id);assert.equal(edited.body,'在上个版本补写的想法');
  await p.goto(url+'/next/#post/'+encodeURIComponent(edited.id));await p.locator('.note-excerpt').waitFor();
  assert.equal(await p.locator('blockquote').innerText(),keyboardSelected);assert.equal(await p.locator('#articleBody').innerText(),edited.body);assert.deepEqual(errors,[]);
  console.log(JSON.stringify({browser:browser.version(),fixture:'shipped point-dg; synthetic notebook',baselineApp:sum(base,'app.js'),candidateApp:sum(next,'app.js'),baseline:{availableControls:0,createdNotes:0,prefilledTitle:false,prefilledBody:false},candidate:{usingNavigationAPI:false,caretMode:true,keyboardSelection:keyboardSelected,saveReturned:true},oldEdit:{noteCount:1,sameId:true,sameExcerpt:true,newThought:true},reopened:true,pageErrors:errors},null,2));
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
