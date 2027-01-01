'use strict';
const {assert,fs,path,sha,A,raw,initial,old,source,normalized,runtime}=require('./common.cjs');
const folder=path.resolve(process.env.REVIEW_OUT||__dirname,'downloads','cross');fs.mkdirSync(folder,{recursive:true});
const chooser=async(p,file)=>{const [fc]=await Promise.all([p.waitForEvent('filechooser'),p.locator('#mdFile').click()]);await fc.setFiles(file);await p.locator('#mdPreview').waitFor();};
const download=async(p,name)=>{const [d]=await Promise.all([p.waitForEvent('download'),p.locator('#articleMarkdown').click()]);const target=path.join(folder,name);await d.saveAs(target);assert.equal(await d.failure(),null);return target;};
(async()=>{
 // Deliberately put the astral pair astride index 16384 and CR|LF astride
 // the next offset, and let both narrow and multi-MiB cases exercise the same path.
 const prefix='a'.repeat(16383)+'🌿'+'中'.repeat(16383)+'\r\n';
 const middle='甲乙丙丁笔记，复核分类。每行约十几字。\r\n'.repeat(23000);
 const large=prefix+middle+source+'\r\n ';const inputBytes=Buffer.from(large);assert.ok(inputBytes.length>1024*1024&&inputBytes.length<16*1024*1024);
 let baselineFile;
 const gen=await runtime(process.argv[2]);try{const f=await gen.setup(1280),{p}=f;try{
  const db={version:1,articles:[{...old,title:'旧版导出真文件',body:large}]};
  await p.evaluate(([k,v])=>localStorage.setItem(k,v),[A,JSON.stringify(db)]);await p.reload();await p.locator('#articleDraftList a').click();await p.locator('#articleSource').waitFor();baselineFile=await download(p,'原版大稿.md');assert.deepEqual(fs.readFileSync(baselineFile),inputBytes);
  console.log('BASELINE REAL DOWNLOAD',inputBytes.length,sha(inputBytes));
 }finally{await f.finish();}}finally{await gen.close();}
 const dest=await runtime(process.argv[3]);try{const f=await dest.setup(320),{p,ctx}=f;try{
  await chooser(p,baselineFile);assert.equal(await p.locator('#mdSize').innerText(),String(inputBytes.length));assert.equal(await p.locator('#mdPrev').isEnabled(),false);
  const pieces=[];do{
   pieces.push(await p.locator('#mdSource').inputValue());
   if(!(await p.locator('#mdNext').isEnabled()))break;
   await p.locator('#mdNext').click();
  }while(pieces.length<=300);assert.equal(pieces.join(''),normalized(large));assert.ok(pieces[0].endsWith('🌿'));assert.ok(pieces[1].endsWith('\n'));assert.ok(!pieces[2].startsWith('\n'));assert.equal(await p.locator('#mdNext').isEnabled(),false);await p.locator('#mdPrev').click();assert.equal(await p.locator('#mdSource').inputValue(),pieces.at(-2));assert.deepEqual(await raw(p),initial);
  await p.locator('#mdApply').click();await p.locator('#mdOpen').click();await p.locator('#articleSource').waitFor();const candidateFile=await download(p,'恢复后输出.md');assert.deepEqual(fs.readFileSync(candidateFile),inputBytes);
  const [a,n,w]=await raw(p);assert.deepEqual([n,w],initial.slice(1));const db=JSON.parse(a);assert.deepEqual(db.articles[1],old);assert.equal(db.articles[0].body,large);
  console.log('CANDIDATE REAL RE-EXPORT',inputBytes.length,sha(fs.readFileSync(candidateFile)),'display segments',pieces.length,'astral intact',pieces[0].slice(-2),'next segment ends LF',pieces[1].endsWith('\n'));
 }finally{await f.finish();}}finally{await dest.close();}
})().catch(e=>{console.error(e);process.exitCode=1;})
