'use strict';
const H=require('./harness.cjs'),U=require('./ui.cjs'),{A,fs,path,os,chromium,exe,art,hist,priv,mk,draftRaw,noteRaw,ser,open,close,listen,tap,seed,raw,go,reset,facts,hash,hold,queued,release,quota,logCase}=H;
let b,o;const wanted=new Set(process.argv.slice(2));
const selected=x=>!wanted.size||wanted.has(x);
async function withTab(fun,w=320){const c=await b.newContext({viewport:{width:w,height:880}});try{const z=await tap(c,o),p=await c.newPage();await go(p,o,'studio');await p.locator('#articleVersions').waitFor();await fun(c,p,z);A.deepEqual(z.errs,[]);A.deepEqual(z.bad,[]);}finally{await c.close();}}
async function suite(){
 const {origin,server}=await listen(path.resolve(process.env.DIST||path.join(__dirname,'frozen/dist')));o=origin;
 try{
 if(selected('profiles'))await require('./profiles.cjs')(o,U);
 b=await chromium.launch(exe);
 if(selected('integrity'))await withTab(async(c,p)=>{
 const base=mk('v-base'),candidate=mk('v-ok','pub-else'),before=ser([base]),tests=[];
 await seed(p,hist,before);await seed(p,art,draftRaw);await p.evaluate(([k,v])=>localStorage.setItem(k,v),[priv,noteRaw]);await open(p);
 const reversed=Object.fromEntries(Object.entries(base).reverse());reversed.fields=Object.fromEntries(Object.entries(base.fields).reverse());await reset(p);
 let s=await U.preview(p,U.pack([reversed]),1);A(s.includes('完全重复 1 份'));await U.apply(p);A.deepEqual((await facts(p)).writes,[]);A.equal(await raw(p,hist),before);
 for(const [key,fn] of Object.entries({title:r=>r.fields.title+='x',category:r=>r.fields.category+='x',summary:r=>r.fields.summary+='x',eol:r=>r.fields.body=r.fields.body.replace('\r\n','\n'),note:r=>r.note+='x',created:r=>r.created='2027-01-03T01:02:03.004Z',source:r=>r.source='pub-other',revision:r=>r.revision++})){
 const change=structuredClone(base);fn(change);s=await U.preview(p,U.pack([candidate,change]),2);A(s.includes('新增 1 份，完全重复 0 份，编号冲突 1 份'));A(await p.locator(U.Apply).isDisabled());await U.cancel(p);A.equal(await raw(p,hist),before);tests.push(key);}
 const malformed=[['empty',Buffer.alloc(0)],['trunc','{'],['utf8',Buffer.from([0xff])],['valid JSON but invalid UTF8 inside note',Buffer.concat([Buffer.from(U.pack([candidate]).toString().split('说明🧪')[0]),Buffer.from([0xc0,0xaf]),Buffer.from(U.pack([candidate]).toString().split('说明🧪')[1])])],['draft',JSON.stringify({format:'zhixing.article-drafts',version:1,articles:[]})],['note',noteRaw],['disk ledger',before],['top extra',JSON.stringify({[U.K]:[candidate],extra:1})],['version2',JSON.stringify({'zx.articlelog.v2':[candidate]})],['id dup exact',U.pack([candidate,candidate])],['id dup different',U.pack([candidate,{...candidate,note:'另'}])],['top duplicate raw',Buffer.from(U.pack([candidate]).toString().replace('{','{"zx.articlelog.v1":[],'))],['nested duplicate raw',U.pack([candidate]).toString().replace('"revision":4','"revision":3,"revision":4')]];
 for(const [k,fn] of Object.entries({badVersion:r=>r.id='pub-bad',badSource:r=>r.source='gone',sourceNullRevision:r=>r.source=null,nonPositive:r=>r.revision=0,float:r=>r.revision=1.25,unsafe:r=>r.revision=2**53,invalidDate:r=>r.created='2027-02-30T00:00:00.000Z',noteType:r=>r.note=false,noteTooLarge:r=>r.note='中'.repeat(201),badFields:r=>r.fields=[],unknownField:r=>r.fields.metadata=1,extra:r=>r.secret='x',missing:r=>delete r.fields.body,bodyNull:r=>r.fields.body=null})){
 const row=mk('v-checked');fn(row);malformed.push([k,U.pack([candidate,row])]);}
 await reset(p);
 for(const [key,buf] of malformed){await H.file(p,U.input,buf);await U.wait(p,/无法准备备份/);A(await p.locator(U.Apply).isHidden());A.equal(await raw(p,hist),before);tests.push(key);}
 A.deepEqual((await facts(p)).writes,[]);A.equal(await raw(p,art),draftRaw);A.equal(await raw(p,priv),noteRaw);
 const tricky=mk('v-escaped',null,'quotation "\\": escaped, :: : 💬\r\n\u0000\ud800');await U.preview(p,U.pack([tricky,candidate,reversed]),3);await U.apply(p);A.deepEqual(JSON.parse(await raw(p,hist)).rows,[tricky,candidate,base]);const rawAfter=await raw(p,hist);await reset(p);await U.preview(p,U.pack([tricky,candidate,reversed]),3);await U.apply(p);A.deepEqual((await facts(p)).writes,[]);A.equal(await raw(p,hist),rawAfter);logCase('exact/no-op/new/metadata conflicts and malformed batches',{rejectedVariants:tests,validRepeatNoWrites:true,zeroPartial:true,exactBefore:hash(before),validAfter:hash(rawAfter)});});
 if(selected('race'))await withTab(async(c,p,z)=>{
 const q=await c.newPage();await go(q,o,'studio');await seed(p,art,draftRaw);const old=mk('v-same'),a=mk('v-a',null),x=mk('v-x'),b=mk('v-b');await seed(p,hist,ser([old]));await open(p);
 async function queuedRace(initial,latest,want,pass){await seed(q,hist,ser(initial));await U.preview(p,U.pack([a,old]),2);await hold(q);await p.locator(U.Apply).click();await queued(q);await seed(q,hist,ser(latest));await release(q);await U.wait(p,pass?/导入完成/:/未完成/);A.deepEqual(JSON.parse(await raw(q,hist)).rows,want);return U.read(p);}
 let results={};results.unrelated=await queuedRace([old],[x,old],[a,x,old],true);results.newBecameExact=await queuedRace([old],[a,old],[a,old],true);results.newBecameConflict=await queuedRace([old],[{...a,note:'改变'},old],[{...a,note:'改变'},old],false);results.skippedDisappeared=await queuedRace([old],[x],[x],false);
 await seed(q,hist,ser([old]));await U.preview(p,U.pack([a]),1);await hold(q);await p.locator(U.Apply).click();await queued(q);await p.keyboard.press('Escape');await release(q);A.equal(await raw(q,hist),ser([old]));await open(p);
 await U.preview(p,U.pack([a]),1);await hold(q);await p.locator(U.Apply).click();await queued(q);await p.evaluate(()=>{document.querySelector('[data-nav=about]').click();history.back();});await p.waitForURL('**/#studio');await p.locator('#articleVersions').waitFor();await release(q);A.equal(await raw(q,hist),ser([old]));await open(p);
 let downloads=0;p.on('download',()=>downloads++);await p.locator('#versionExport').click();await U.wait(p,/导出预览/);await seed(q,hist,ser([old,x]));await p.locator(U.Apply).click();await U.wait(p,/未完成/);A.equal(downloads,0);
 await open(q);await U.preview(q,U.pack([b]),1);await U.preview(p,U.pack([a]),1);await Promise.all([U.apply(q),U.apply(p)]);A.deepEqual(JSON.parse(await raw(p,hist)).rows.map(r=>r.id).sort(),['v-a','v-b','v-same','v-x'].sort());A.equal(await raw(p,art),draftRaw);logCase('native two-tab race, consent, cancel & Back plus stale export',{...results,afterParallelCount:4,afterLeaveBackCount:1,staleDownloads:downloads});});
 if(selected('limit'))await withTab(async(c,p)=>{
 const cap=32*1024*1024,fixture=mk('v-edge','pub-deleted','界🧪\r\n\u0000'),padding=cap-Buffer.byteLength(ser([fixture]));fixture.fields.body+='x'.repeat(padding);const data=U.pack([fixture]);A.equal(data.length,cap);await seed(p,hist,ser([fixture]));await open(p);
 const before=await raw(p,hist,'digest'),d=await U.exportAll(p,1);A.equal(d.bytes.length,cap);A.equal(hash(d.bytes),hash(data));logCase('exact 32 MiB old ledger exported with correct snapshot bytes',{...before,fileSha:hash(d.bytes),fileBytes:d.bytes.length});
 const cc=await b.newContext();try{await tap(cc,o);const q=await cc.newPage();await go(q,o,'studio');await open(q);const fp=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'ind36-edge-')),'edge.json');fs.writeFileSync(fp,d.bytes);await q.locator(U.input).setInputFiles(fp);await U.wait(q,/导入预览/);A((await U.read(q)).includes('合并后 '+cap+' / '+cap));await U.apply(q);A.deepEqual(await raw(q,hist,'digest'),before);
 const one=mk('v-one',null,'a');await U.preview(q,U.pack([one]),1);A((await U.read(q)).includes('超过 32 MiB'));A(await q.locator(U.Apply).isDisabled());await U.cancel(q);A.deepEqual(await raw(q,hist,'digest'),before);
 fs.appendFileSync(fp,' ');await q.locator(U.input).setInputFiles(fp);await U.wait(q,/最大 32 MiB/);A.deepEqual(await raw(q,hist,'digest'),before);logCase('actual file imported at cap; +1-byte file and merged overhead blocked',{fileLimit:cap,fileRejected:cap+1,newRecordFileBytes:U.pack([one]).length,retainedDigest:before.sha256});
 }finally{await cc.close();}});
 if(wanted.has('warm-override'))await withTab(async(c,p)=>{
 const o1=mk('v-before'),data=U.pack([mk('v-q1',null,'A'.repeat(262144)),mk('v-q2',null,'B'.repeat(262144))]);await seed(p,hist,ser([o1]));await open(p);const before=await raw(p,hist,'digest');await U.preview(p,data,2);const clear=await quota(p,1);await p.locator(U.Apply).click();await U.wait(p,/未完成|导入完成/);logCase('warm override observational only',{status:await U.read(p),before,after:await raw(p,hist,'digest')});await clear();});
 }finally{await b?.close();server.close();}
}
suite().catch(e=>{console.error(e);process.exitCode=1;});
