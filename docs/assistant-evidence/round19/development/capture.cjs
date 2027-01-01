// Standalone screenshot/probe for public and private synthetic searches at the file:// entry.
const {chromium}=require('playwright'),{resolve}=require('path'),{pathToFileURL}=require('url'),fs=require('fs');
(async()=>{const root=resolve(process.env.ZHIXING_DIST||'dist'),dir=__dirname,version=process.argv[2];
if(!['before','after'].includes(version))throw Error('Expected before or after');
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined}),reports=[];
for(const width of [320,1280]){
 const ctx=await b.newContext({viewport:{width,height:760}}),page=await ctx.newPage(),url=pathToFileURL(resolve(root,'index.html')).href,out=[];page.on('request',r=>{if(!r.url().startsWith('file:'))out.push(r.url())});
 const pub={id:'pub-fixture',title:'合成文章：午后的观测',category:'科研笔记',summary:'把午后的日常整理成一页。',tags:['样例'],body:'合成段落。'.repeat(70)+'收起旧星图，记下天文测量中的 Orbit+MAP[2]，再整理当日结果。'+'后记。'.repeat(40),date:'2026-12-18'};
 await page.goto(url); await page.evaluate(p=>{localStorage.setItem('zx-drafts',JSON.stringify([{...p,id:'local-fixture',title:'合成私人笔记',local:true,body:p.body.replace('天文测量','私人实验')}]))},pub);
 await page.route('**/app.js',async route=>route.fulfill({contentType:'text/javascript',body:fs.readFileSync(resolve(root,'app.js'),'utf8').replace('const categories=',()=> 'initial.unshift('+JSON.stringify(pub)+');\nconst categories=')}));await page.reload();
 for(const [hash,search] of [['articles','orbit+map[2]'],['notebook','私人实验']]){
  await page.goto(url+'#'+hash);await page.locator('#search').fill(search);const card=page.locator('#posts .post');await card.first().waitFor(); await card.first().scrollIntoViewIfNeeded();
  const summary=await card.first().locator('p').innerText(), count=await card.count();
  reports.push({scope:hash,width,search,count,summary,keywordVisible:summary.toLowerCase().includes(search),marks:await card.locator('mark').allTextContents(),widthOK:await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth),urlHash:new URL(page.url()).hash});
  if(version==='after')await card.first().screenshot({path:resolve(dir,hash+'-'+width+'.png')});
 }
 reports.push({width,nonFileRequests:out});await ctx.close();
}await b.close();fs.writeFileSync(resolve(dir,version+'.json'),JSON.stringify({chromium:b.version(),sha256:Object.fromEntries(['app.js','manga.css'].map(file=>[file,require('node:crypto').createHash('sha256').update(fs.readFileSync(resolve(root,file))).digest('hex')])),observations:reports},null,2)+'\n');console.log(JSON.stringify(reports));})().catch(e=>{console.error(e);process.exit(1)});
