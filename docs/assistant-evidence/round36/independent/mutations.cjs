'use strict';
// Each isolated mutant uses actual frozen dist assets and one exact one-token/condition change.
// The observer makes a durable/visible assertion before reporting the mutation as killed.
const H=require('./harness.cjs'),U=require('./ui.cjs'),{A,fs,path,os,chromium,exe,art,hist,mk,ser,open,listen,tap,seed,raw,go,reset,facts,hold,queued,release,hash}=H;
const cases=[
 ['conflict-note','["id","source","revision","created","note"].every','["id","source","revision","created"].every', async({p,old})=>{await U.preview(p,U.pack([{...old,note:'different'}]),1);return [await p.locator(U.Apply).isDisabled(),'same-ID changed note blocked'];}],
 ['invalid-utf8','new TextDecoder("utf-8",{fatal:true})','new TextDecoder("utf-8",{fatal:false})',async({p})=>{const bytes=U.pack([mk('v-new',null,'FIXTURE_SAFE_TEXT')]);const x=bytes.indexOf('FIXTURE_SAFE_TEXT');bytes[x]=0xff;await H.file(p,U.input,bytes);await U.wait(p,/无法准备备份|导入预览/);return [(await U.read(p)).includes('有效的 UTF-8'),'invalid byte in otherwise valid new row rejected'];}],
 ['duplicate-incoming','||seen.has(r.id)||','||false||',async({p})=>{const r=mk('v-new');await H.file(p,U.input,U.pack([r,r]));await U.wait(p,/无法准备备份|导入预览/);return [(await U.read(p)).includes('无法准备备份'),'incoming duplicate ID refused'];}],
 ['repeat-put','if(!p.add.length)return;','if(false)return;', async({p,old})=>{await U.preview(p,U.pack([old]),1);await reset(p);await U.apply(p);return [!(await facts(p)).writes.length,'exact reimport causes no durable write'];}],
 ['preview-consent','p.add.some(r=>!t.approved.has(r.id))','false',async({p,q,old})=>{const a=mk('v-next');await U.preview(p,U.pack([old,a]),2);await hold(q);await p.locator(U.Apply).click();await queued(q);await seed(q,hist,ser([]));await release(q);await U.wait(p,/未完成|导入完成/);return [(await raw(q,hist))===ser([]),'disappeared unapproved duplicate never resurrected'];}],
 ['locked-conflict','if(p.conflict||p.add.some','if(false||p.add.some',async({p,q,old})=>{const a=mk('v-new'),b=mk('v-also');const replaced={...a,note:'new other writer'};await U.preview(p,U.pack([a,b]),2);await hold(q);await p.locator(U.Apply).click();await queued(q);await seed(q,hist,ser([replaced,old]));await release(q);await U.wait(p,/未完成|导入完成/);return [(await raw(q,hist))===ser([replaced,old]),'newly conflicting record aborts whole import including unrelated proposed add'];}],
 ['stale-export','if(raw!==t.raw)','if(false)',async({p,q,old})=>{let count=0;p.on('download',()=>count++);await p.locator('#versionExport').click();await U.wait(p,/导出预览/);await seed(q,hist,ser([old,mk('v-new')]));await p.locator(U.Apply).click();await U.wait(p,/未完成|已发起下载/);return [!(await U.read(p)).includes('已发起下载')&&!count,'stale export is not delivered after ledger changed'];}],
 ['scope-filtered-export','t.json=pack(db.rows);','t.json=pack(db.rows.slice(0,1));', async({p,q,old})=>{await seed(q,hist,ser([old,mk('v-diff')]));const d=await U.exportAll(p,2);return [U.unpack(d.bytes).length===2,'export includes all retained versions'];}]
];
const dist=path.resolve(__dirname,'frozen/dist'),mod='article-versions.js',original=fs.readFileSync(path.join(dist,mod),'utf8'),temp=fs.mkdtempSync(path.join(os.tmpdir(),'i36-mut-'));
(async()=>{let browser=await chromium.launch(exe);try{for(const [idx,[name,from,to,test]] of cases.entries()){
 const dir=path.join(temp,name);fs.mkdirSync(dir);for(const entry of fs.readdirSync(dist)){if(entry===mod)continue;fs.symlinkSync(path.join(dist,entry),path.join(dir,entry));}
 A.equal(original.split(from).length,2,name);fs.writeFileSync(path.join(dir,mod),original.replace(from,to));
 const result={name},old=mk('v-stored');
 for(const mutate of [false,true]){
  const {origin,server}=await listen(mutate?dir:dist);const c=await browser.newContext();try{const z=await tap(c,origin),p=await c.newPage(),q=await c.newPage();await go(p,origin,'studio');await go(q,origin,'studio');await seed(q,hist,ser([old]));await open(p);const [ok,assertion]=await test({p,q,old});result[mutate?'mutatedPass':'frozenPass']=ok;result.assertion=assertion;A.deepEqual(z.bad,[]);A.deepEqual(z.errs,[]);}finally{await c.close();server.close();}
 }
 if(result.frozenPass!==true||result.mutatedPass!==false)throw Error('insensitive or false-positive control: '+JSON.stringify(result));
 result.mutantSha256=hash(fs.readFileSync(path.join(dir,mod)));console.log(JSON.stringify(result));
 }}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
