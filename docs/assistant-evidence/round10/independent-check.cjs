const fs = require('node:fs'), path=require('node:path'), http=require('node:http'), assert=require('node:assert/strict'), crypto=require('node:crypto');
const {chromium}=require('playwright');
const out=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'zx-note-backup-review-')), bin=process.env.CHROMIUM_PATH||undefined;
const base=path.resolve(process.argv[2]), cand=process.argv[3]; const KEY='zx-drafts', ARTICLE='zx-article-drafts-v1';
const servers=[], sum=b=>crypto.createHash('sha256').update(b).digest('hex');
function note(id,extra={}) {return {id, title:'合成 '+id, category:'生活日常',summary:'摘要',tags:['引号"','😀','尾'],body:'头\r\n## 小节\n\t尾。',date:'2027-01-01',local:true,...extra}}
const report=(label,o)=>console.log(label, JSON.stringify(o));
async function host(root){const s=http.createServer((req,res)=>{const f=path.resolve(root,'.'+new URL(req.url,'http://x').pathname.replace(/^\/$/,'/index.html')); if(!fs.existsSync(f)||!f.startsWith(root+'/'))return res.writeHead(404).end(); res.setHeader('content-type',({'.html':'text/html; charset=UTF-8','.js':'application/javascript; charset=UTF-8','.css':'text/css','.webp':'image/webp'})[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(res)}); servers.push(s); await new Promise(r=>s.listen(0,'127.0.0.1',r));return 'http://127.0.0.1:'+s.address().port}
let br;const contexts=new Set();async function profile(origin,hash='#write'){const ctx=await br.newContext({acceptDownloads:true});contexts.add(ctx);const p=await ctx.newPage();p.setDefaultTimeout(12000);await p.goto(origin+'/'+hash);return p}
async function close(p){contexts.delete(p.context());await p.context().close()}
const raw=(p,k=KEY)=>p.evaluate(k=>localStorage.getItem(k),k);
async function seed(p,k,v){await p.evaluate(([k,v])=>localStorage.setItem(k,v),[k,v]);await p.reload()}
async function upload(p,file,selector='#draftImport') {return p.locator(selector).setInputFiles(file)}
async function importFile(p,file){let dlg=[];const handler=async d=>{dlg.push(d.message());await d.accept()};p.on('dialog',handler);await p.locator('#draftImportStatus').evaluate(el=>el.textContent='');await upload(p,file);await p.waitForFunction(()=> !document.querySelector('#draftImport').disabled && /导入完成|导入失败/.test(document.querySelector('#draftImportStatus').textContent));p.off('dialog',handler);return {status:await p.locator('#draftImportStatus').textContent(),dlg:dlg.length}}
async function download(p,id,target){const evt=p.waitForEvent('download');await p.locator(id).click();const d=await evt;await d.saveAs(target);return fs.readFileSync(target)}
async function userSave(p,origin,i){
 await p.goto(origin+'/#write');await p.locator('#title').fill('独立回归·中文笔记'+i);await p.locator('#category').selectOption('技术学习');await p.locator('#summary').fill('独立核验摘要'+i);await p.locator('#tags').fill('回归，中文，😀');
 const char=['测','验'][i-1];
 await p.evaluate(({i,char})=>{const field=document.querySelector('#body');field.value=char.repeat(2047).concat('\n').repeat(432)+'\n独立：尾部'+i+'。';field.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#editor').requestSubmit()}, {i,char});
 await p.waitForURL('**/#post/*');
}
const art={id:'pub-review-ten',title:'文章哨兵',category:'生活日常',summary:'摘要',body:'这是文章草稿的正文。',revision:1,updated:'2027-01-01T00:00:00.000Z'};
const artRaw=JSON.stringify({version:1,articles:[art]}), articleFile=Buffer.from(JSON.stringify({format:'zhixing.article-drafts',version:1,articles:[art]}));
const asFile=(name,buf)=>({name,mimeType:'application/json',buffer:buf});
async function run(){
 br=await chromium.launch({executablePath:bin,headless:true});report('browser',br.version());
 const oldURL=await host(base),newURL=await host(path.resolve(cand)); const oldfile=out+'/actual-old.json',newfile=out+'/actual-new.json';
 let expected, oldbytes;{
  const p=await profile(oldURL);for(const i of [1,2]) await userSave(p,oldURL,i);
  const src=await raw(p);expected=JSON.parse(src);assert.equal(expected.length,2);assert.equal(expected[0].title,'独立回归·中文笔记2');
  await p.goto(oldURL+'/#write');oldbytes=await download(p,'#export',oldfile); assert.deepEqual(JSON.parse(oldbytes),expected);assert(oldbytes.length>5*1024*1024);
  report('baseline source',{rawUnits:src.length,rawBytes:Buffer.byteLength(src),originUnits:await p.evaluate(()=>Object.keys(localStorage).reduce((tot,k)=>tot+k.length+localStorage[k].length,0)),notes:expected.length,backup:oldbytes.length,sha:sum(oldbytes)});
  const fresh=await profile(oldURL),r=await importFile(fresh,oldfile);assert.equal(r.dlg,0);assert.match(r.status,/导入失败/);assert.equal(await raw(fresh),null);report('baseline fresh rejects',r); await close(fresh);await close(p);
 }
 const p=await profile(newURL);assert.equal(await raw(p),null);await seed(p,ARTICLE,artRaw);let r=await importFile(p,oldfile);assert.equal(r.dlg,1);assert.match(r.status,/新增 2 篇/);await p.reload();assert.deepEqual(JSON.parse(await raw(p)),expected);assert.equal(await raw(p,ARTICLE),artRaw);report('candidate imports actual previous pretty file',r);
 const bytes=await download(p,'#export',newfile);assert(bytes.length>5*1024*1024);assert.deepEqual(JSON.parse(bytes),expected);report('candidate actual download',{bytes:bytes.length,sha:sum(bytes),notes:expected.length,bodyLengths:expected.map(n=>n.body.length)});
 const fresh=await profile(newURL);assert.equal(await raw(fresh),null);r=await importFile(fresh,newfile);assert.equal(r.dlg,1);assert.match(r.status,/新增 2 篇/);await fresh.reload();const restored=await raw(fresh);assert.deepEqual(JSON.parse(restored),expected);const dup=await importFile(fresh,newfile);assert.match(dup.status,/重复 2 篇/);assert.equal(await raw(fresh),restored);assert.equal(await raw(fresh,ARTICLE),null);report('new profile exact round trip + duplicate no-write',{...r,shaOfStored:sum(restored),identicalStoredBytesOnDuplicate:true});await close(fresh);
 // One existing local conflict and a third local-only record: importer adds only the other.
 const mix=await profile(newURL);const keep={...expected[0],body:'本机有更新，请保留。'},third=note('local-unrelated');await seed(mix,KEY,JSON.stringify([keep,third]));r=await importFile(mix,newfile);assert.match(r.status,/新增 1 篇，重复 0 篇，冲突 1 篇/);assert.deepEqual(JSON.parse(await raw(mix)),[expected[1],keep,third]);report('non-overwrite',r);await close(mix);
 const a=await p.locator('#draftImportHelp').textContent();report('candidate help',a);
 const m=a.match(/(\d+)\s*MiB/i)||a.match(/(\d+)\s*MB/i);assert(m,'parse cap');const cap=Number(m[1])*1024**2;const small=Buffer.from(JSON.stringify([note('local-edge')]));
 for(const [name,n] of [['at',cap],['over',cap+1]]){const fd=fs.openSync(out+'/'+name+'.json','w');fs.writeSync(fd,small);fs.writeSync(fd,Buffer.alloc(n-small.length,32));fs.closeSync(fd)}
 const boundary=await profile(newURL);await boundary.evaluate(()=>{let orig=File.prototype.arrayBuffer;window.readAudit=0;File.prototype.arrayBuffer=function(){window.readAudit++;return orig.apply(this,arguments)}});
 r=await importFile(boundary,out+'/at.json');assert.equal(r.dlg,1);assert.match(r.status,/新增 1 篇/);assert.equal(await boundary.evaluate(()=>readAudit),1);const untouched=await raw(boundary);
 r=await importFile(boundary,out+'/over.json');assert.equal(r.dlg,0);assert.match(r.status,/导入失败/);assert.equal(await raw(boundary),untouched);assert.equal(await boundary.evaluate(()=>readAudit),1);
 report('threshold valid files',{cap,exact:cap,over:cap+1,beforeDecode:true});
 for(const [label,payload] of [['utf8',Buffer.from([91, 34, 255, 34,93])],['json',Buffer.from('[{"bad":')],['wrong envelope',articleFile]]){const result=await importFile(boundary,asFile(label+'.json',payload));assert.equal(result.dlg,0);assert.match(result.status,/导入失败/);assert.equal(await raw(boundary),untouched);report('invalid '+label,{untouched:true})}
 await seed(boundary,KEY,'[  错坏 JSON');r=await importFile(boundary,newfile);assert.equal(r.dlg,0);assert.equal(await raw(boundary),'[  错坏 JSON');report('existing corrupt',r);await close(boundary);
 // Real storage exhaustion, no prototype mock: largest writable ASCII filler, preserving original sentinel.
 const full=await profile(newURL);await seed(full,KEY,JSON.stringify([third]));await seed(full,ARTICLE,artRaw);const fullBefore=await raw(full);
 const filled=await full.evaluate(()=>{let lo=0,hi=12*1024*1024,err='';while(lo+1<hi){let mid=Math.floor((lo+hi)/2);try{localStorage.setItem('test-quota-filler','x'.repeat(mid));lo=mid}catch(e){hi=mid;err=e.name}}return {units:lo,err}});assert.equal(filled.err,'QuotaExceededError');r=await importFile(full,newfile);assert.equal(r.dlg,1);assert.match(r.status,/导入失败/);assert.equal(await raw(full),fullBefore);assert.equal(await raw(full,ARTICLE),artRaw);report('real quota',Object.assign(filled,r));await close(full);
 const legacy=await profile(newURL);
 // Unknown fields are already valid in baseline; tags and small notes stress pretty vs compact sizes.
 const many=Array.from({length:320},(_,i)=>note('local-mini-'+i,{tags:i%2?['短','']:[]}));let shape=Array(1200).fill('x');for(let i=0;i<50;i++)shape=[shape];many[0].extra={nested:shape,marker:'完整扩展字段'};const compact=JSON.stringify(many),pretty=JSON.stringify(many,null,2);r=await importFile(legacy,asFile('legacy-pretty.json',Buffer.from(pretty)));assert.equal(r.dlg,1);assert.match(r.status,/新增 320 篇/);const file=out+'/many.json',manyBytes=await download(legacy,'#export',file);assert.deepEqual(JSON.parse(manyBytes),many);await close(legacy);const next=await profile(newURL);r=await importFile(next,file);assert.equal(r.dlg,1);assert.deepEqual(JSON.parse(await raw(next)),many);report('legacy extensions + many small notes',{n:many.length,compact:Buffer.byteLength(compact),pretty:Buffer.byteLength(pretty),download:manyBytes.length});await close(next);
 // Article export/import untouched in a separate fresh profile; importing notes there and vice versa never writes.
 await p.goto(newURL+'/#studio');const abuf=await download(p,'#articleExport',out+'/art.json');assert.deepEqual(JSON.parse(abuf),JSON.parse(articleFile));await upload(p,oldfile,'#articleImport');await p.waitForFunction(()=>document.querySelector('#articleBackupError')?.textContent.includes('私人笔记'));assert.equal(await raw(p,ARTICLE),artRaw);assert.deepEqual(JSON.parse(await raw(p)),expected);const af=await profile(newURL,'#studio');await upload(af,out+'/art.json','#articleImport');await af.locator('#articleImportApply').click();await af.waitForFunction(()=>document.querySelector('#articleBackupStatus').textContent.includes('导入完成'));assert.equal(await raw(af,KEY),null);assert.deepEqual(JSON.parse(await raw(af,ARTICLE)).articles,[art]);report('article isolated actual export/restore',{bytes:abuf.length,articleCount:1,privateNotesUntouched:true,bidirectionalFormatRejection:true});await close(af);await close(p);
}
run().then(()=>console.log('INDEPENDENT PASS')).catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{for(const c of contexts)await c.close().catch(()=>{});await br?.close();for(const s of servers)await new Promise(r=>s.close(r));fs.rmSync(out,{recursive:true,force:true})});
