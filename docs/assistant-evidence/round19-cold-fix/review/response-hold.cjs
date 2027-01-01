'use strict';
// Unmodified assets; only the native HTTP body timing is controlled.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const dist=path.resolve(process.argv[2]||'dist'),out=[];
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});try{
for(const width of [320,1280]){
 const ctx=await b.newContext({viewport:{width,height:720},serviceWorkers:'block'}),p=await ctx.newPage();let server,origin,release=()=>{},inFlight=false;
 const gate=new Promise(r=>release=r);let hasRequest;const requestStarted=new Promise(r=>hasRequest=r);
 const events=[],log=(kind,data={})=>events.push({step:events.length+1,kind,...data});
 try{
  server=http.createServer(async(req,res)=>{const u=new URL(req.url,origin),f=path.resolve(dist,'.'+(u.pathname==='/'?'/index.html':u.pathname));
   if(req.method!=='GET'||u.search||!f.startsWith(dist+path.sep)||!fs.existsSync(f)){res.writeHead(404).end();return}
   const bytes=fs.readFileSync(f);res.setHeader('content-type',({'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.webp':'image/webp'})[path.extname(f)]||'application/octet-stream');res.setHeader('content-length',bytes.length);
   if(u.pathname==='/wallpapers/manga.webp'){log('server receives',{method:req.method,path:u.pathname,search:u.search});inFlight=true;res.write(bytes.subarray(0,16));hasRequest();await gate;res.end(bytes.subarray(16));inFlight=false;return}
   res.end(bytes);
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
  await ctx.route(u=>u.origin!==origin,r=>r.abort());
  await p.addInitScript(()=>{window.reviewInputCount=0;document.addEventListener('input',()=>++window.reviewInputCount,true)});
  let starts=0,finishes=0;const wall='/wallpapers/manga.webp';
  p.on('request',r=>{if(new URL(r.url()).pathname===wall){starts++;log('browser request',{path:new URL(r.url()).pathname,query:new URL(r.url()).search,method:r.method(),body:r.postData()})}});
  p.on('requestfinished',r=>{if(new URL(r.url()).pathname===wall){finishes++;log('browser finished')}});
  await p.goto(origin+'/#articles',{waitUntil:'domcontentloaded'});await requestStarted;
  const box=p.getByRole('searchbox',{name:'搜索文章'});await box.waitFor();
  const live={visible:await box.isVisible(),sentFirst16Bytes:inFlight,starts,finishes,inputs:await p.evaluate(()=>window.reviewInputCount),status:await p.locator('#wallStatus').textContent()};
  assert.equal(live.visible,true);assert.equal(live.sentFirst16Bytes,true);assert.ok(live.starts>0);assert.equal(live.finishes,0);assert.equal(live.inputs,0);assert.ok(!live.status.includes('当前壁纸：漫画手账'));log('visible while wall pending',live);
  const ended=p.waitForEvent('requestfinished',r=>new URL(r.url()).pathname===wall);release();await ended;await p.waitForFunction(()=>document.querySelector('#wallStatus').textContent.includes('当前壁纸：漫画手账'));
  const done={inputs:await p.evaluate(()=>window.reviewInputCount),finishes,status:await p.locator('#wallStatus').textContent()};assert.equal(done.inputs,0);assert.ok(done.finishes>=1);log('wall applied with zero input',done);
  out.push({width,events});
 }finally{release();await ctx.close();if(server)await new Promise(r=>server.close(r))}
}console.log(JSON.stringify({browser:b.version(),node:process.version,results:out},null,2))}
finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
