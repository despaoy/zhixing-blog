'use strict';
// Report the matched CSSOM declarations via CDP, not from a stylesheet text
// search. Only load known, packaged assets and a synthetic reader preference.
const {chromium}=require('playwright'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises'),assert=require('node:assert/strict');
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.webp':'image/webp'};
async function run(browser,src,mode){
 const dir=path.resolve(src,'dist');
 const server=http.createServer(async(req,res)=>{try{
  const u=new URL(req.url,'http://localhost'),f=path.resolve(dir,'.'+(u.pathname==='/'?'/index.html':u.pathname));assert.ok(f.startsWith(dir+path.sep));
  const b=await fs.readFile(f);res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}).end(b);
 }catch{res.writeHead(404).end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const ctx=await browser.newContext({viewport:{width:320,height:760},reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin,localStorage:[
  {name:'zx-theme',value:'dark'},{name:'zx-wall-state',value:'{"id":"night","auto":false,"interval":30,"excluded":[]}'}]}]}});
 try{
  const p=await ctx.newPage(),d=await ctx.newCDPSession(p),sheets=new Map(),starts=[];
  d.on('CSS.styleSheetAdded',({header:h})=>sheets.set(h.styleSheetId,h.sourceURL.startsWith(origin)?new URL(h.sourceURL).pathname:'other'));
  d.on('Network.requestWillBeSent',e=>{if(e.request.url===origin+'/wallpapers/night.webp')starts.push({source:e.initiator.url?new URL(e.initiator.url).pathname:e.initiator.type})});
  await d.send('Network.enable');await d.send('Network.setCacheDisabled',{cacheDisabled:true});await d.send('DOM.enable');await d.send('CSS.enable');
  await p.goto(origin+'/#post/lora');const btn=p.locator('.reader-toggle');await btn.waitFor();
  await p.waitForFunction(()=>getComputedStyle(document.body).backgroundImage.includes('night.webp')&&document.querySelector('#wallStatus').textContent==='当前壁纸：深夜小屋');
  async function inspect(){
   const {root}=await d.send('DOM.getDocument'),{nodeId}=await d.send('DOM.querySelector',{nodeId:root.nodeId,selector:'body'});
   const {matchedCSSRules,pseudoElements}=await d.send('CSS.getMatchedStylesForNode',{nodeId});
   const images=matchedCSSRules.map(x=>x.rule).flatMap(r=>r.style.cssProperties.filter(p=>p.name==='background-image'&&!p.implicit&&p.text?.includes('var(--wall)')).map(v=>({sheet:sheets.get(r.styleSheetId),selector:r.selectorList.text,value:v.value})));
   const pseudo=(pseudoElements||[]).filter(x=>x.pseudoType==='before').flatMap(x=>x.matches).map(x=>x.rule).filter(r=>r.selectorList.text.includes('data-quiet-reader')).map(r=>({sheet:sheets.get(r.styleSheetId),selector:r.selectorList.text}));
   const css=await p.evaluate(()=>({image:getComputedStyle(document.body).backgroundImage.replace(/url\(".*?"\)/,'url(<same-wall>)'),cover:getComputedStyle(document.body,'::before').backgroundColor}));
   return {images,pseudo,css};
  }
  const normal=await inspect(),cursor=starts.length;await btn.press('Enter');const quiet=await inspect();await btn.press('Space');const restored=await inspect();
  assert.deepEqual(restored,normal);assert.ok(normal.images.some(r=>r.sheet==='/manga.css'&&r.value.includes('color-mix')));
  if(mode==='baseline'){assert.notDeepEqual(normal.css,quiet.css);assert.ok(quiet.images.some(r=>r.sheet==='/note-render.css'&&r.selector==='[data-quiet-reader] body'&&r.value.includes('var(--quiet-desk)')))}
  else{assert.deepEqual(quiet.images,normal.images);assert.equal(quiet.css.image,normal.css.image);assert.equal(quiet.css.cover,'rgb(25, 27, 30)');assert.ok(quiet.pseudo.some(r=>r.sheet==='/note-render.css'))}
  return {mode,normal,quiet,restoreIdentical:true,startup:starts.slice(0,cursor),newActualTargetStarts:starts.slice(cursor)};
 }finally{await ctx.close();await new Promise(r=>server.close(r))}
}
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});try{
 console.log(browser.version());for(const [root,mode] of [[process.argv[2],'baseline'],[process.argv[3],'candidate']])console.log(JSON.stringify(await run(browser,root,mode)));
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
