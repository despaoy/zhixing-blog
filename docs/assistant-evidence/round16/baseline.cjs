// Run at the repository root against the original dist, or pass a baseline dist path.
// Inspects only an isolated synthetic file:// session. No network or real notes.
const {chromium}=require('playwright'), fs=require('node:fs'), path=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true});
 try {
  for(const width of [1280,320]){
   const ctx=await browser.newContext({viewport:{width,height:780}}), page=await ctx.newPage();
   const requests=[];await ctx.route(/^https?:/,r=>{requests.push(r.request().url());return r.abort();});
   await page.goto(pathToFileURL(path.resolve(process.argv[2]||'dist','index.html')).href+'#studio');
   await page.getByRole('link',{name:'＋ 新建文章草稿'}).click();
   await page.locator('#articleTitle').fill('合成科研稿');
   await page.locator('#articleSource').fill('复用 $a+b$\n\n结束');
   await page.locator('#articleSave').click();await page.waitForURL(/#compose\/pub-/);await page.locator('#articleTitle').waitFor();
   const buttons=await page.locator('#articleForm button').allTextContents(), downloads=[];
   const dl=page.waitForEvent('download');await page.locator('#articleExport').click();const file=await dl;
   const json=JSON.parse(fs.readFileSync(await file.path(),'utf8'));
   await page.locator('#articleSource').fill('尚未保存\n$z$');
   page.on('download',d=>downloads.push(d.suggestedFilename()));
   await page.locator('#articleExport').click();const rejection=await page.locator('#articleBackupError').innerText();
   console.log(JSON.stringify({width,browser:browser.version(),buttons,markdownActions:await page.getByRole('button',{name:/Markdown/i}).count(),savedDownload:file.suggestedFilename(),format:json.format,records:json.articles.length,dirtyJSON:rejection,dirtyDownloads:downloads,externalRequests:requests}));
   await ctx.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
