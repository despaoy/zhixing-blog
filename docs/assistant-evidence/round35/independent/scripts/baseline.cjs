const {setup,A,B,key,privateKey,notes,mark,raw,sha,readRaw,assert,fs,path}=require('./helpers.cjs');
(async()=>{
const env=await setup(process.argv[2]||path.resolve(__dirname,'../review-base'));
const {page:p,other:b,go,down,close,version,requests}=env,stats={tree:'fe94e8ca32cfd848cdbd9de8c8175f8243b20e05',version};
try{
 await Promise.all([go(p,'#compose/'+A.id),go(b,'#compose/'+A.id)]);let before=await readRaw(p,key);
 const txt=await p.locator('#articleForm').innerText();assert.ok(txt.includes('对照未保存修改'));assert.ok(!/保留.*版本|版本备注|历史版本/.test(txt));
 await p.locator('#articleSource').fill('重写中未保存 '+mark);await p.locator('#articleCompare').click();
 await p.locator('#articleDiffAuthority').filter({hasText:'仍一致'}).waitFor();assert.match(await p.locator('#articleDiffRows').innerText(),/重写中未保存/);
 assert.equal(await p.locator('#articleDiffFork').isVisible(),false);await p.locator('#articleDiffClose').click();
 assert.equal(await readRaw(p,key),before);stats.before={buttons:txt.split('\n').map(x=>x.trim()).filter(x=>x.length&&x.length<18),compareOnly:true,articleSHA:sha(before)};
 await b.locator('#articleSource').fill('来自第二页的正式改稿');await b.locator('#articleSave').click();await b.locator('#studioStatus').filter({hasText:'已保存到当前入口'}).waitFor();
 const changed=JSON.parse(await readRaw(b,key));assert.equal(changed.articles.find(x=>x.id===A.id).revision,8);assert.equal(changed.articles.find(x=>x.id===B.id).body,B.body);
 await p.locator('#articleCompare').click();await p.locator('#articleDiffForkConfirm').waitFor();await p.locator('#articleDiffClose').click();
 await b.reload();await b.locator('#articleSource').waitFor();assert.equal(await b.locator('#articleSource').inputValue(),'来自第二页的正式改稿');
 const data=JSON.parse(await down(b,'#articleExport'));assert.equal(data.articles.length,2);assert.ok(!JSON.stringify(data).includes(A.body.slice(1,12)));assert.equal(data.articles.filter(x=>x.body===A.body).length,0);
 stats.after={sourceVersion:8,rows:2,newerPageShows:'来自第二页的正式改稿',sourceV7InExport:false,previousVersionRestorable:false,privateNoteIntact:(await readRaw(b,privateKey))===notes,recordKeys:Object.keys(data.articles[0]),forkOnlyAfterConflict:true};
 console.log(JSON.stringify(stats,null,2));
}finally{await close();}
})().catch(e=>{console.error(e);process.exitCode=1});
