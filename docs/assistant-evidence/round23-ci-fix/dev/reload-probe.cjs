// Synthetic route stress probe, one new isolated Chromium context per attempt.
// Usage CHROMIUM_PATH=... node reload-probe.cjs <dist-dir> <iterations> [original|confirmed|cold]
// 4 s diagnostic deadline for rapid repetitions; permanent browser regression timeout is unchanged.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),http=require('http');
(async()=>{
 const [dir,iterations,mode='original']=process.argv.slice(2),root=path.resolve(dir),count=Number(iterations||30);
 const server=http.createServer((req,res)=>{const f=path.resolve(root,'.'+new URL(req.url,'http://l').pathname.replace(/^\/$/,'/index.html'));if(!fs.existsSync(f)||!f.startsWith(root+'/'))return res.writeHead(404).end();res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.webp':'image/webp'})[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(res)});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});let good=0,failed=0;
 try {
 for(let i=0;i<count;i++){
  const c=await b.newContext(); const p=await c.newPage();const errors=[],events=[];p.on('framenavigated',f=>{if(f===p.mainFrame())events.push(['nav',f.url()])});
  p.on('pageerror',e=>errors.push(e.message));
  try{if(mode!=='cold'){await p.goto(origin);events.push(['home-done',p.url()]);}await p.goto(origin+'/#post/point-dg');events.push(['goto-done',p.url()]);if(mode!=='original'){await p.waitForURL('**/#post/point-dg');await p.locator('.article-title').waitFor({timeout:4000});if((await p.locator('.article-title').textContent())!=='三维点云域泛化：从问题出发')throw Error('unexpected article before reload');}await p.reload();events.push(['reload-done',p.url()]);await p.locator('.article-title').waitFor({timeout:4000});if((await p.locator('.article-title').textContent())!=='三维点云域泛化：从问题出发')throw Error('unexpected article after reload');if((await p.locator('.back').first().getAttribute('href'))!=='#articles')throw Error('wrong fallback href');await p.locator('.back').first().click();await p.locator('#posts').waitFor({timeout:4000});if(!p.url().endsWith('#articles'))throw Error('wrong fallback');good++;console.log(JSON.stringify({i,ok:true,events,}))}
  catch(e){failed++;console.log(JSON.stringify({i,ok:false,error:e.message,url:p.url(),events,errors,state:await p.evaluate(()=>({title:document.querySelector('.article-title')?.textContent||null,contentHeading:document.querySelector('#content h2')?.textContent||null,hash:location.hash,readyState:document.readyState}))}))}
  finally{await c.close()}
 }
 console.log(JSON.stringify({good,failed,count,mode}));
 }finally{await b.close();server.close()}
})().catch(console.error);
