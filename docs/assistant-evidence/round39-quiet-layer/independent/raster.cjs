'use strict';
// Designed to tell four independent things apart: wrong bytes, a CSS request
// not painted yet, a body/gradient raster difference, and capture-path drift.
// No alternate comparison is ever used to turn a failed primary verdict green.
const fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path'),{createHash}=require('node:crypto'),assert=require('node:assert/strict');
const {chromium}=require('playwright'),{PNG}=require('playwright-core/lib/utilsBundle');
const root=path.resolve(process.argv[2]),dist=path.join(root,'dist');const {wallPixels}=require(path.join(root,'tests/wall-pixels.cjs'));
const sha=b=>createHash('sha256').update(b).digest('hex'),clip={x:1,y:32,width:4,height:128};
function profile(a,b){
 const primary=wallPixels(a,b),channels=[0,0,0,0],bounds=[4,128,-1,-1],max=[0,0,0,0],deltas={},rows={},examples=[];let pixels=0;
 for(let i=0;i<a.data.length;i+=4){
  let changed=false;const x=(i/4)%4,y=Math.floor(i/16);
  for(let c=0;c<4;c++){const d=b.data[i+c]-a.data[i+c];if(!d)continue;changed=true;channels[c]++;deltas[d]=(deltas[d]||0)+1;max[c]=Math.max(max[c],Math.abs(d));if(examples.length<4)examples.push({x,y,c,d});}
  if(changed){pixels++;bounds[0]=Math.min(bounds[0],x);bounds[1]=Math.min(bounds[1],y);bounds[2]=Math.max(bounds[2],x);bounds[3]=Math.max(bounds[3],y);rows[y]=(rows[y]||0)+1;}
 }
 return {primary,pixels,channels,max,bounds:pixels?bounds:null,deltas,rowsAffected:Object.keys(rows).length,examples,a:sha(a.data),b:sha(b.data)};
}
async function shot(p){const b=PNG.sync.read(await p.screenshot({clip,scale:'css'}));const v=PNG.sync.read(await p.screenshot({scale:'css'})),c=new PNG({width:clip.width,height:clip.height});PNG.bitblt(v,c,1,32,4,128,0,0);return {b,c};}
const gate=()=>Promise.withResolvers(),wait=(p,n,m)=>{let t;return Promise.race([p,new Promise((_,j)=>t=setTimeout(()=>j(new Error(m)),n))]).finally(()=>clearTimeout(t))};
async function pair(browser,wall,color){
 const rec=[];const servers=[],contexts=[];
 try{
  for(const role of ['ref','reader']){
   let opened,unblock=gate(),pending=gate(),rows=[];
   const target='/wallpapers/'+wall+'.webp';
   const server=http.createServer(async(req,res)=>{
    try{
     const u=new URL(req.url,'http://localhost').pathname,ref=req.headers.referer?new URL(req.headers.referer).pathname:null;if(u===target&&ref==='/manga.css'){pending.resolve();await unblock.promise;}
     const file=path.join(dist,u==='/'?'index.html':u);assert.ok(file.startsWith(dist+path.sep));let body=await fs.readFile(file);
     // Reference alone has controller replaced with our simple independent,
     // deterministic transition from disk; no evaluated product result or
     // captured site screenshot is used to construct expected pixels.
     if(role==='ref'&&u==='/wall.js')body=Buffer.from('(async()=>{const s="wallpapers/'+wall+'.webp",i=new Image();i.crossOrigin="anonymous";i.src=s;await i.decode();document.documentElement.style.setProperty("--wall",\'url("\'+s+\'")\')})();');
     if(u===target)rows.push({ref,digest:sha(body),bytes:body.length});
     const mime={'.css':'text/css','.js':'application/javascript','.html':'text/html; charset=utf-8','.webp':'image/webp'}[path.extname(file)]||'application/octet-stream';res.writeHead(200,{'Content-Type':mime,'Cache-Control':'no-store'}).end(body);
    }catch{res.writeHead(404).end()}
   });servers.push(server);await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
   const ctx=await browser.newContext({viewport:{width:320,height:760},serviceWorkers:'block',deviceScaleFactor:1,reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin,localStorage:[{name:'zx-wall-state',value:JSON.stringify({id:wall,auto:false,interval:10,excluded:[]})},{name:'zx-theme',value:color}]}]}});contexts.push(ctx);
   try{
    if(role==='reader')await ctx.addInitScript(()=>{const I=Image;window.Image=class extends I{constructor(...args){super(...args);this.crossOrigin='anonymous'}}});
    let p=await ctx.newPage();p.setDefaultTimeout(30000);let ltree;const c=await ctx.newCDPSession(p);await c.send('Network.enable');await c.send('Network.setCacheDisabled',{cacheDisabled:true});
    const layers=[];c.on('LayerTree.layerTreeDidChange',e=>ltree=e.layers);await c.send('LayerTree.enable');
    await p.goto(origin+'/#articles',{waitUntil:'commit'});await p.locator('a.post[href="#post/lora"]').click();await p.locator('.reader-toggle').waitFor();
    await wait(pending.promise,20000,'no actual CSS request');await p.waitForFunction(w=>getComputedStyle(document.body).backgroundImage.includes(w+'.webp'),wall);
    const held=await shot(p);unblock.resolve();await p.waitForLoadState('load');
    await p.waitForFunction(url=>performance.getEntriesByName(url).some(e=>e.initiatorType==='css'&&e.responseEnd>0&&e.decodedBodySize>0),origin+target);
    const normal=await shot(p);assert.equal(profile(held.b,normal.b).primary.ok,false);
    const layerSnapshot=await Promise.all((ltree||[]).map(async it=>{let r;try{r=(await c.send('LayerTree.compositingReasons',{layerId:it.layerId})).compositingReasonIds}catch{r=[]}return {draws:it.drawsContent,size:[it.width,it.height],origin:[it.offsetX,it.offsetY],reasons:r}}));
    const geom=await p.evaluate(()=>{const d=document.documentElement,b=document.body,els=[b,document.querySelector('.shell'),document.querySelector('.reading-sheet')];return {viewport:[innerWidth,innerHeight,visualViewport.scale,devicePixelRatio],scroll:[scrollX,scrollY,d.scrollWidth,d.scrollHeight],boxes:els.map(e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]}),css:getComputedStyle(b).backgroundImage.replace(/url\([^)]*\)/g,'<asset>')}});
    rec.push({role,p,rows,normal,held,geom,layerSnapshot});
   }finally{unblock.resolve();}
  }
  const [ref,reader]=rec;
  assert.deepEqual(ref.geom,reader.geom);assert.deepEqual(ref.rows,reader.rows);assert.deepEqual(ref.rows.map(r=>r.ref),['/','/manga.css']);
  for(const x of ref.rows)assert.equal(x.digest,sha(await fs.readFile(path.join(dist,'wallpapers',wall+'.webp'))));
  const principal=profile(ref.normal.b,reader.normal.b),refPaths=profile(ref.normal.b,ref.normal.c),readerPaths=profile(reader.normal.b,reader.normal.c);
  console.log(JSON.stringify({wall,color,rows:ref.rows,geom:ref.geom,primary:principal,within:{ref:refPaths,reader:readerPaths},heldRejected:!profile(ref.normal.b,reader.held.b).primary.ok,layers:{ref:ref.layerSnapshot,reader:reader.layerSnapshot}}));
  // After pristine calibration only: freeze known wallpaper reference, alter
  // one component in BOTH pages using the same rule, never recover acceptance.
  for(const [name,css] of [['without-gradient','body{background-image:var(--wall)!important}'],['only-gradient','body{background-image:linear-gradient(color-mix(in srgb,var(--paper) 66%,transparent),color-mix(in srgb,var(--paper) 81%,transparent))!important}']]){
   const imgs=[];for(const {p} of rec){const tag=await p.addStyleTag({content:css});imgs.push((await shot(p)).b);await tag.evaluate(e=>e.remove())}
   console.log(JSON.stringify({wall,diagnostic:name,profile:profile(...imgs)}));
  }
  // Synthetic changes to the raw captured reader gutter; not a substitute
  // positive. Both coordinates (including each actual Windows report) fail.
  const a=ref.normal.b;for(const positions of [[17,33],[1,4]]){const b={...a,data:Buffer.from(a.data)};for(const i of positions)b.data[i]+=(b.data[i]===255?-1:1);const z=profile(a,b);assert.equal(z.primary.ok,false);assert.equal(z.pixels,2);console.log(JSON.stringify({wall,negativeTwoPoints:positions,profile:z}));}
  assert.ok(principal.primary.ok,'unaltered independently rendered site/reference differ');
 }finally{for(const ctx of contexts)await ctx.close();for(const server of servers)await new Promise(r=>server.close(r));}
}
(async()=>{let failed=0;const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true});try{for(const [wall,color] of [['night','dark'],['sakura','light']]){try{await pair(browser,wall,color)}catch(e){failed++;console.error(JSON.stringify({wall,error:e.message.replace(/http:\/\/127\.0\.0\.1:\d+/g,'<loopback>')}))}}}finally{await browser.close()}process.exitCode=failed?1:0})().catch(e=>{console.error(e);process.exitCode=1});
