const {assert,nav,row,st,openContext,launch,dlBytes,title,bodyB,dirtyA,records,bodyA}=require('./common.cjs');
launch(async (browser,port)=>{
 for(const width of [1280,320]){
 const {context,p,requests,blocked,errors,downloads}=await openContext(browser,port,width);
 try{
 await nav(p).click();await row(p,'pub-a').waitFor();assert.equal(await p.getByRole('button',{name:/Markdown|\.md/i}).count(),0);
 await row(p,'pub-a').click();assert.equal(await p.locator('#articleTitle').inputValue(),title);
 assert.equal(await p.locator('#articleSource').inputValue(),bodyA.replace(/\r\n/g,'\n'));
 const buttons=await p.locator('#content button:visible').allTextContents();assert(!buttons.some(n=>/Markdown|\.md/i.test(n)));
 const initial=await st(p), whole=await dlBytes(p,()=>p.locator('#articleExport').click());
 const json=JSON.parse(whole.bytes);assert.deepEqual(json.articles,records);assert.equal(json.articles[0].body,bodyB);
 await p.locator('#articleSource').fill(dirtyA);await p.locator('#articleExport').click();
 const note=await p.locator('#articleBackupError').innerText();assert(note.includes('未保存'));assert.equal(downloads.length,1);
 await nav(p).click();await p.locator('#returnEdit').click();assert.equal(await p.locator('#articleSource').inputValue(),dirtyA);
 assert.deepEqual(await st(p),initial);assert.deepEqual(blocked,[]);assert.deepEqual(errors,[]);
 console.log(JSON.stringify({width,buttons,jsonDownload:[whole.file,whole.len,whole.sha256],articleIds:json.articles.map(a=>a.id),dirtyMessage:note,afterHistory:'restored',blocked,errors}));}finally{await context.close();}
 }
}).catch(e=>{console.error(e);process.exitCode=1;});
