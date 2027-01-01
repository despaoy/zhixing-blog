const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  const p=await browser.newPage();const t=performance.now();
  const handle=await p.waitForFunction(async()=>false,null,{timeout:8000});
  const resolved=await handle.jsonValue();console.log(JSON.stringify({
   chromium:browser.version(),playwright:require('playwright/package.json').version,
   node:process.version,input:'async () => false',returnedRatherThanTimedOut:true,resolved,elapsedMs:Math.round(performance.now()-t)
  }));assert.equal(resolved,false);await handle.dispose();
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
