// Independent #39 development-only controls. Run with node independent.cjs <repo> baseline|candidate.
// Chromium and Playwright 1.62.1; optional CHROMIUM_PATH. Only synthetic local readers;
// all pathname/bytes fault injections are at the observed, loopback HTTP server.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),
 http=require('node:http'),crypto=require('node:crypto'),{chromium}=require('playwright'),{PNG}=require('playwright-core/lib/utilsBundle');
const root=path.resolve(process.argv[2]),version=process.argv[3],runs=[],pick=(title)=>({normal:/paragraph, clipboard, keyboard and list at 320 dark/,decoded:/decoded image is not a painted CSS background/,err503:/503/,late:/late saved night restore/,savedWrong:/painted but wrong shipped wallpaper/,delaySakura:/trace delayed sakura/})[title];
assert.ok(['baseline','candidate'].includes(version));process.env.READING_TYPE_TRACE='1';let server,browser,origin,mode='none',entries=[],served=[],mutations=0,holdCheck=null,positive=0;
const file=s=>path.join(root,s);
const digest=s=>crypto.createHash('sha256').update(fs.readFileSync(file(s))).digest('hex');
const note=(id,title=id)=>({id,title,body:'正文',category:'生活日常',summary:'摘要',tags:['生活'],date:'2026-12-18',local:true});
const paintReason=x=>{const r=JSON.parse(x.reason.slice(x.reason.indexOf(': ')+2));return {sample:r.sample||r,...(r.details?{referenceCapturePaths:r.details.referenceCapturePaths,readerCapturePaths:r.details.readerCapturePaths,viewportComparison:r.details.viewportComparison}:{})}};
const sources=(r,label)=>{const d=r.diagnostics.find(x=>x.startsWith(label+' '));assert.ok(d,'source diagnostics: '+label);const rec=JSON.parse(d.slice(label.length+1));return rec.images||rec};
const checkedHashes=(row,names)=>{const hashes=names.map(name=>digest('dist/wallpapers/'+name+'.webp'));assert.equal(row.shipped,digest('dist/wallpapers/night.webp'));assert.deepEqual(row.completed.map(x=>[x.source,x.status,x.sha256]),[['document',200,hashes[0]],['css',200,hashes[1]]]);return row};
const seen=(label,extra={})=>{positive++;console.log(JSON.stringify({ok:true,label,...extra}))};
const own=async opts=>{
 const actual=opts.storageState?.origins?.[0]?.localStorage?.some(x=>x.name==='zx-wall-state')||false;
 const ctx=await browser.newContext(opts),entry={actual,events:[],cssDone:false};entries.push(entry);
 const describe=r=>new URL(r.headers().referer||origin).pathname==='/manga.css'?'css':'img';
 ctx.on('request',r=>{if(new URL(r.url()).pathname==='/wallpapers/night.webp')entry.events.push('start:'+describe(r))});
 ctx.on('response',r=>{if(new URL(r.url()).pathname==='/wallpapers/night.webp')entry.events.push('response:'+describe(r.request())+':'+r.status())});
 ctx.on('requestfinished',r=>{if(new URL(r.url()).pathname==='/wallpapers/night.webp'){entry.events.push('end:'+describe(r));if(describe(r)==='css')entry.cssDone=true}});
 ctx.on('page',p=>{
  entry.page=p;
  if(!actual&&mode==='nearControl'){const capture=p.screenshot.bind(p);p.screenshot=async opts=>{
   const out=await capture(opts);if(!opts.clip)return out;
   if(!entry.cssDone){entry.held=Buffer.from(out);return out}
   assert.ok(entry.held,'expected stylesheet-held capture before release');
   const img=PNG.sync.read(entry.held);for(const y of [1,2]){const i=(y*4)*4+1;img.data[i]+=img.data[i]===255?-1:1}mutations++;return PNG.sync.write(img);
  }}
  if(actual&&mode==='pair'){const capture=p.screenshot.bind(p);p.screenshot=async opts=>{
   const out=await capture(opts);if(!entry.cssDone||!opts.clip)return out;
   const img=PNG.sync.read(out);assert.equal(img.width,4);assert.equal(img.height,128);
   for(const y of [1,2]){const i=(y*4)*4+1;assert.ok(img.data[i]>0);img.data[i]--}mutations++;return PNG.sync.write(img);
  }}
 });
 return ctx;
};
async function checkUnit(){
 const {wallPixels,width,height}=require(file('tests/wall-pixels.cjs')),exp={width,height,data:Buffer.alloc(width*height*4,255)};
 const g=y=>(y*width)*4+1;exp.data[g(1)]=42;exp.data[g(2)]=41;const obs={...exp,data:Buffer.from(exp.data)};
 obs.data[g(1)]=41;assert.equal(wallPixels(exp,obs).ok,true);obs.data[g(2)]=40;
 const fail=wallPixels(exp,obs);assert.equal(fail.ok,false);assert.deepEqual([fail.first,fail.at],[
  {x:0,y:1,channel:1,expected:42,actual:41},{x:0,y:2,channel:1,expected:41,actual:40}]);
 seen('literal owner night RGBA replay: one allowed; pair rejected', {first:fail.first,second:fail.at});
}
async function run(title,newMode='none',reject=false){
 const test=runs.find(x=>pick(title).test(x.name));assert.ok(test,'registered '+title);mode=newMode;
 const idx=entries.length;served=[];mutations=0;holdCheck=null;const after=[],diagnostics=[];let err=null;
 try{await test.fn({after:fn=>after.push(fn),diagnostic:s=>diagnostics.push(s)})}catch(e){err=e}
 finally{for(const fn of after.reverse())await fn()}
 if(reject){assert.ok(err);assert.match(err.message,/saved wallpaper was not painted/)}else if(err)throw err;
 const slice=entries.slice(idx),actual=slice.find(x=>x.actual),ref=slice.filter(x=>!x.actual);
 assert.ok(actual,'observed loopback page');return {actual,ref,served:served.map(e=>e.kind+':'+e.wall),diagnostics,mutations,holdCheck,reason:err?.message};
}
async function main(){
 await checkUnit();
 const testDir='tests/';console.log(JSON.stringify({mode:version,playwright:require('playwright/package.json').version,sha256:Object.fromEntries(['painted-wall.cjs','wall-pixels.cjs','reading-appearance.browser-cases.cjs'].map(s=>[s,digest(testDir+s)]))}));
 server=http.createServer(async(req,res)=>{
  const p=new URL(req.url,'http://localhost').pathname,referer=new URL(req.headers.referer||'http://localhost').pathname;
  let local=p==='/'?'index.html':p.slice(1);if(p==='/wallpapers/night.webp'){
   const kind=referer==='/manga.css'?'css':'img';let wall=(mode==='wrongCSS'&&kind==='css')||(mode==='wrongDetached'&&kind==='img')?'sakura':'night';local='wallpapers/'+wall+'.webp';served.push({kind,wall});
   if(mode==='holdDetached'&&kind==='img'){
    try{const row=entries.findLast(e=>e.actual),page=row.page;await page.locator('.reader-toggle').waitFor();
     const pending=await page.evaluate(()=>({wall:document.documentElement.style.getPropertyValue('--wall'),text:document.querySelector('#wallStatus').textContent,toggle:document.querySelector('.reader-toggle').textContent}));
     assert.ok(!pending.wall.includes('night.webp'));assert.ok(!pending.text.includes('深夜小屋'));assert.match(pending.toggle,/专注阅读/);
     assert.ok(!row.events.includes('start:css'));holdCheck='reader usable; saved status absent and no saved CSS start before detached response';
    }catch(e){holdCheck='FAIL: '+e.message}
   }
  }
  const disk=path.resolve(root,'dist',local),allowed=file('dist')+path.sep;
  if(!disk.startsWith(allowed)||!fs.existsSync(disk)){res.writeHead(404);res.end();return}
  res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.webp':'image/webp'})[path.extname(disk)]||'application/octet-stream');fs.createReadStream(disk).pipe(res);
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});console.log(JSON.stringify({chromium:browser.version()}));
 const register=()=>require(file('tests/reading-appearance.browser-cases.cjs'))({test:(name,fn)=>runs.push({name,fn}),assert,note,getOrigin:()=>origin,getBrowser:()=>({newContext:own})});register();
 const norm=await run('normal');assert.equal(norm.ref.length,1);seen('ordinary 320 dark passes and constructs its own reference',{expected:norm.ref[0].events,actual:norm.actual.events});
 const decoded=await run('decoded');
 assert.deepEqual(decoded.served,['img:night','css:night']);
 if(version==='baseline'){
  assert.equal(decoded.ref.length,0);assert.deepEqual(norm.ref[0].events,['start:css','response:css:200','end:css']);
  seen('baseline witness: ordinary CSS-only expected frame reused for independent img and held-CSS run', {expected:norm.ref[0].events,actual:decoded.actual.events});
 }else{
  assert.equal(decoded.ref.length,1,'split operation must not reuse the ordinary expected frame');
  const order=['start:img','response:img:200','end:img','start:css','response:css:200','end:css'];
  assert.deepEqual(decoded.ref[0].events,order);assert.deepEqual(decoded.actual.events,order);
  seen('candidate: split path built a different reference with matching two actual consumers', {expected:decoded.ref[0].events,actual:decoded.actual.events});
 }
 const wc=await run('decoded','wrongCSS',true);assert.deepEqual(wc.served,['img:night','css:sakura']);seen('actual CSS returned wrong bytes, detached decoded night: rejected after release', {actualServer:wc.served,paint:paintReason(wc),...(version==='candidate'?{sources:checkedHashes(sources(wc,'decoded image completed source evidence'),['night','sakura'])}:{})});
 const wd=await run('decoded','wrongDetached');assert.deepEqual(wd.served,['img:sakura','css:night']);seen('actual detached decoded sakura, assigned night CSS painted correctly: accepted', {actualServer:wd.served,...(version==='candidate'?{sources:checkedHashes(sources(wd,'decoded image paint evidence'),['sakura','night'])}:{})});
 const hd=await run('decoded','holdDetached');assert.match(hd.holdCheck,/^reader usable/);seen('holding actual detached response cannot establish saved paint',{observed:hd.holdCheck,actual:hd.actual.events});
 const pair=await run('decoded','pair',true);assert.ok(pair.mutations>0);const pd=paintReason(pair);if(version==='candidate'){assert.equal(pd.viewportComparison.ok,true);assert.equal(pd.readerCapturePaths.ok,false)}seen('two green channel differences remain an effective hard failure at the browser proof', {freshMutatedActualSamples:pair.mutations,paint:pd});
 const late=await run('late');seen('saved restore starts after reader visible in untouched delayed-start test',{actual:late.actual.events});
 const ng=await run('err503');let d=ng.diagnostics.find(s=>s.startsWith('control request trace '));assert.ok(d);
 const tr=JSON.parse(d.replace(/^control request trace /,''));assert.equal(tr.extra.length,1);assert.ok(tr.requests.some(e=>e.status===503));seen('extra same-path GET of type image (503) after cursor remains detectable', {from:tr.from,total:tr.total,extra:tr.extra});
 await run('savedWrong');seen('unmixed shipped wrong image under correct URL fails before actual toggles');
 await run('delaySakura');seen('delayed sakura/leading-change request control passes');
 if(version==='candidate'){
  runs.length=0;register();const idx=entries.length;let e;try{await run('decoded','nearControl')}catch(x){e=x}
  assert.ok(e);assert.match(e.cause?.message||e.message,/releasing stylesheet pixels must visibly change the reference/);
  assert.ok(mutations>0);assert.equal(entries.slice(idx).filter(e=>e.actual).length,0);
  seen('reference-only adversary: 2 x one-level pixels from held frame cannot certify a saved wallpaper',{
   attemptedReferenceSamples:mutations,observedContextsOpened:0,reason:e.message});
  if(fs.readFileSync(file('tests/reading-appearance.browser-cases.cjs'),'utf8').includes('stale, already-rejected promise')){
   const fresh=await run('decoded');assert.equal(fresh.ref.length,1,'failed reference promise must not poison independent next test');
   assert.equal(fresh.actual.events.filter(x=>x.startsWith('start:')).length,2);
   seen('reference preparation failed in one test; next independent test rebuilds once and passes',{referenceContexts:fresh.ref.length,actual:fresh.actual.events});
  }
 }
 console.log(JSON.stringify({checks:positive,result:'PASS'}));
}
main().catch(e=>{console.error('FAIL:',e.message);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r))});
