'use strict';
const {fs,path,assert,sha,A,N,W,keys,old,original,priv,wall,name,raw,initial,source,normalized,runtime}=require('./common.cjs');
const artifact=path.resolve(process.env.REVIEW_OUT||__dirname), files=path.join(artifact,'files'),outputs=path.join(artifact,'downloads');fs.mkdirSync(files,{recursive:true});fs.mkdirSync(outputs,{recursive:true});
const cfg=require('./selectors.cjs');
let count=0;function pass(label,data={}){console.log('PASS '+(++count)+' '+label+' '+JSON.stringify(data));}
function writeFile(name,body,slot='one'){const folder=path.join(files,slot);fs.mkdirSync(folder,{recursive:true});const file=path.join(folder,name);fs.writeFileSync(file,body);return file;}
const select=async(p,file)=>{const input=p.locator(cfg.input);await input.scrollIntoViewIfNeeded();const chooser=await Promise.all([p.waitForEvent('filechooser'),input.click()]).then(x=>x[0]);await chooser.setFiles(file);};
const ready=async p=>{await p.locator(cfg.apply).waitFor({state:'visible',timeout:5000});assert.equal(await p.locator(cfg.apply).isEnabled(),true);};
const getSource=p=>p.locator(cfg.previewBody).evaluate(el=>el.localName==='textarea'?el.value:el.textContent);
async function fit(p,selectors){for(const s of selectors){const v=p.locator(s);await v.scrollIntoViewIfNeeded();assert.ok(await v.evaluate(n=>{const r=n.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1&&r.width>0;}),s+' horizontally operable');} assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'document does not horizontally overflow');}
async function checkErrors(p){await p.locator(cfg.error).filter({hasText:/\S/}).waitFor({timeout:5000});assert.equal(await p.locator(cfg.apply).isVisible(),false);return await p.locator(cfg.error).innerText();}
async function dl(p,at,body){const button=p.locator('#articleMarkdown');await button.scrollIntoViewIfNeeded();const [d]=await Promise.all([p.waitForEvent('download',{timeout:5000}),button.click()]);const folder=path.join(outputs,at),file=path.join(folder,d.suggestedFilename());fs.mkdirSync(folder,{recursive:true});await d.saveAs(file);assert.equal(await d.failure(),null);const got=fs.readFileSync(file);assert.deepEqual(got,Buffer.from(body));return {name:d.suggestedFilename(),bytes:got.length,sha256:sha(got)};}
async function unchanged(p){assert.deepEqual(await raw(p),initial);}
async function seeNew(p,n=2){await p.waitForFunction(([k,n])=>JSON.parse(localStorage.getItem(k)).articles.length===n,[A,n],{timeout:5000});}
const same=(p,body)=>p.evaluate(([k,b])=>JSON.parse(localStorage.getItem(k)).articles.find(a=>a.body===b),[A,body]);
const actual=writeFile(name+'.md',source);
const userFile=name+'.md';
async function flow(f,width){
 const {p,ctx,origin}=f; await p.locator('#articleDraftList a').click();await p.locator('#articleSource').waitFor();assert.equal(await p.locator('#articleSource').inputValue(),old.body);const dirty='旧稿当前标签未保存\n'+width;
 await p.locator('#articleSource').fill(dirty);await p.getByRole('link',{name:'← 返回文章草稿箱'}).click();await p.locator('#articleDraftList').waitFor();await p.locator('#returnEdit').waitFor();
 await select(p,actual);await ready(p);
 const shown=await getSource(p);assert.ok(shown===source||shown===normalized(source),'preview of exact file and full source');assert.match(await p.locator(cfg.container).innerText(),/同题中文 🦉\.md/);
 assert.equal(await p.locator(cfg.previewBody).locator('img,style,link,script,iframe,object,embed,a').count(),0);
 await fit(p,[cfg.input,cfg.previewBody,cfg.apply,cfg.cancel]);await unchanged(p);await p.locator(cfg.cancel).click();await p.locator(cfg.apply).waitFor({state:'hidden'});await unchanged(p);
 pass('preview+cancel '+width,{bytes:fs.statSync(actual).size,sourceHash:sha(source),external:f.rejected.length});
 await select(p,actual);await ready(p);await p.locator(cfg.apply).click();await seeNew(p);
 const [a,n,w]=await raw(p), db=JSON.parse(a), inserted=await same(p,source);assert.ok(inserted);assert.deepEqual(db.articles.find(x=>x.id===old.id),old);assert.equal(inserted.title,name);assert.notEqual(inserted.id,old.id);assert.equal(inserted.revision,1);assert.deepEqual(db.extension,['keep']);assert.equal(n,priv);assert.equal(w,wall);
 await p.locator('#returnEdit').click();await p.locator('#articleSource').waitFor();assert.equal(await p.locator('#articleSource').inputValue(),dirty);assert.equal(await p.locator('#articleTitle').inputValue(),old.title);assert.match(p.url(),/pub-same-keep/);
 const inspect=await ctx.newPage();await inspect.goto(origin);await inspect.getByRole('link',{name:'文章草稿',exact:true}).click();await inspect.locator('#articleDraftList').waitFor();await inspect.locator('#articleDraftList a[href="#compose/'+inserted.id+'"]').click();await inspect.locator('#articleSource').waitFor();assert.equal(await inspect.locator('#articleSource').inputValue(),normalized(source));const saved=await dl(inspect,'roundtrip-'+width,source);
 await inspect.locator('#articlePreview').click();const b=inspect.locator('#articleProof [data-proof=body]');await b.waitFor({state:'visible'});assert.equal(await b.locator('img,style,link,script,iframe,object,embed').count(),0);assert.equal(await b.locator('table').count(),1);assert.equal(await b.locator('pre code').count(),1);assert.match(await b.innerText(),/末行不加换行/);await inspect.locator('#returnToDraft').click();await inspect.locator('#articleSummary').fill('改摘要，不改正文');await inspect.locator('#articleSave').click();await inspect.locator('#studioStatus').filter({hasText:'已保存到当前入口'}).waitFor();
 const saved2=await dl(inspect,'metadata-'+width,source);assert.deepEqual(saved,saved2);assert.equal((await same(inspect,source)).revision,2);assert.equal(await inspect.evaluate(k=>localStorage.getItem(k),N),priv);
 for(const route of ['home','articles','archive','notebook']){await inspect.goto(origin+'/#'+route);await inspect.waitForFunction(id=>!document.getElementById(id),'articleSource');assert.ok(!(await inspect.locator('#content').innerText()).includes('导入练习'));assert.equal(await inspect.locator('#content a[href="#compose/'+inserted.id+'"]').count(),0);}
 pass('commit, duplicate-title + parked edit + rerender, full download before/after metadata-only save '+width,saved);
}
const hold=p=>p.evaluate(k=>new Promise(r=>{navigator.locks.request(k,()=>new Promise(done=>{window.releaseIndependent=done;r();}));}),A);
const waitQ=p=>p.waitForFunction(async k=>(await navigator.locks.query()).pending.some(l=>l.name===k),A,{timeout:5000});
const release=p=>p.evaluate(async k=>{window.releaseIndependent();await navigator.locks.request(k,()=>{});},A);
async function races(f){
 const {p,ctx,origin}=f, other=await ctx.newPage();await other.goto(origin+'/#studio');await other.locator('#articleDraftList').waitFor();
 const test=writeFile('会议笔记.md','会议内容\n');
 for(const mode of ['cancel','away','fastback']){
  await hold(other);await select(p,test);await ready(p);await p.locator(cfg.apply).click();await waitQ(other);
  if(mode==='cancel'){await p.locator(cfg.cancel).click();}
  if(mode==='away'){await p.getByRole('link',{name:'＋ 新建文章草稿'}).click();await p.locator('#articleSource').waitFor();await p.goBack();}
  if(mode==='fastback'){await p.evaluate(()=>{document.querySelector('a[href="#compose"]').click();history.back();});}
  await p.waitForURL(/#studio$/);await p.locator('#articleDraftList').waitFor();await release(other);await unchanged(p);assert.equal(await p.locator(cfg.apply).isVisible(),false);pass('withdraw queued '+mode);
 }
 await hold(other);await select(p,test);await ready(p);await p.locator(cfg.apply).click();await waitQ(other);const winner={...old,body:'另一页最新正文',revision:5},otherRaw=JSON.stringify({version:1,articles:[winner],otherKey:'保留新事务'});await other.evaluate(([k,v])=>localStorage.setItem(k,v),[A,otherRaw]);await release(other);await seeNew(p);const state=JSON.parse((await raw(p))[0]);assert.deepEqual(state.articles.find(x=>x.id===old.id),winner);assert.equal(state.otherKey,'保留新事务');assert.equal(state.articles.filter(a=>a.body==='会议内容\n').length,1);pass('write under lock preserves latest state');
}
async function limits(f){
 const {p}=f; for(const [file,data] of [['invalid.md',Buffer.from([0xc3,0x28])],['utf16.md',Buffer.from([0xff,0xfe,0x41,0])],['empty.md',''],['oversize.md',Buffer.alloc(cfg.max+1,65)]]){
 await select(p,writeFile(file,data));const err=await checkErrors(p);await unchanged(p);pass('no write for '+file,{error:err});}
 for(const v of [cfg.max-1,cfg.max]){
  const exact=writeFile('边界.md',Buffer.from('a'.repeat(v-3)+'末'));await select(p,exact);await ready(p);const src=await getSource(p);assert.equal(src,'a'.repeat(16384));assert.equal(await p.locator('#mdSize').innerText(),String(v));assert.match(await p.locator('#mdPage').innerText(),/第 1 \/ 1024 段/);await p.locator(cfg.cancel).click();await unchanged(p);pass('byte boundary '+v);}
 const valid=writeFile('重试.md','从错误恢复\n');await select(p,valid);await ready(p);const cap=await p.evaluate(()=>{let lo=0,hi=8*1024*1024;while(hi-lo>1){let m=Math.floor((hi+lo)/2);try{localStorage.setItem('review-fill','测'.repeat(m));lo=m;}catch(e){if(e.name!=='QuotaExceededError')throw e;hi=m;}}return lo;});assert.ok(cap>0);await p.locator(cfg.apply).click();await p.locator(cfg.error).filter({hasText:/空间|配额|存储/}).waitFor();await unchanged(p);assert.equal(await getSource(p),'从错误恢复\n');await p.evaluate(()=>localStorage.removeItem('review-fill'));await ready(p);await p.locator(cfg.apply).click();await seeNew(p);assert.ok(await same(p,'从错误恢复\n'));pass('real localStorage quota refusal and retry',{cap});
}
async function noLocks(f){const {p}=f;await select(p,actual);await ready(p);await p.locator(cfg.apply).click();await p.locator(cfg.error).filter({hasText:/[Ll]ock|安全写入/}).waitFor();await unchanged(p);pass('failed closed without locks (controlled feature absence)');}
(async()=>{const r=await runtime(process.argv[2]);try{for(const [tag,w,fn,nolocks] of [['desktop',1280,flow,false],['narrow',320,flow,false],['locks',1280,races,false],['bounds',320,limits,false],['nolocks',320,noLocks,true]]){if(process.env.ONLY&&!process.env.ONLY.split(',').includes(tag))continue;const f=await r.setup(w,nolocks);try{await fn(f,w);assert.deepEqual(f.rejected,[]);assert.deepEqual(f.errors,[]);}catch(e){console.error('FAIL',tag,JSON.stringify({url:f.p.url(),excerpt:(await f.p.locator('#content').innerText()).slice(-950),rejected:f.rejected}));throw e;}finally{await f.finish();}}}finally{await r.close();}console.log('COMPLETE',count);})().catch(e=>{console.error(e);process.exitCode=1;})
