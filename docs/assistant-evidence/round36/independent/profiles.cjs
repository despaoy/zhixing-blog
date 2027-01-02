'use strict';
const H=require('./harness.cjs'),{A,chromium,fs,path,os,exe,art,hist,priv,mk,draft,draftRaw,noteRaw,ser,open,close,restore,listen,tap,raw,seed,go,settle,reset,facts,hash,logCase}=H;
module.exports=async function profiles(o,U){
 const parent=fs.mkdtempSync(path.join(os.tmpdir(),'ind36-prof-')),ctxs=[];
 const make=async(n,width)=>{const c=await chromium.launchPersistentContext(path.join(parent,n),{...exe,viewport:{width,height:870},acceptDownloads:true});ctxs.push(c);const z=await tap(c,o);const p=await c.newPage();return {c,p,z};};
 try{
 const a=await make('A',320);await go(a.p,o,'studio');
 const rows=[mk('v-gone'),mk('v-twin','pub-twin','other same title\r\n'),mk('v-null',null,'no source\n\ud800','null source')];
 rows.push(...Array.from({length:31},(_,i)=>mk('v-z'+i,'pub-other','表格'+i+'\n','批次'+i)));
 await seed(a.p,hist,ser(rows));await seed(a.p,art,draftRaw);await a.p.evaluate(([k,v])=>localStorage.setItem(k,v),[priv,noteRaw]);
 await go(a.p,o,'compose/pub-twin');await a.p.locator('#articleSource').fill('SECRET_PARKED_DO_NOT_EXPORT');await open(a.p);const matches=await a.p.locator('#versionPick option').count();A.equal(matches,1);await settle(a.p);
 const n=a.z.req.length;await reset(a.p);const d=await U.exportAll(a.p,rows.length);const t=await facts(a.p);
 A.deepEqual(a.z.req.slice(n),[]);A.deepEqual(t.writes,[]);A(t.opens.filter(v=>/zx-drafts|article-drafts/.test(v)).length===0);
 for(const s of ['SECRET_PARKED','SECRET_SAVED_DRAFT','FORBIDDEN_PRIVATE_NOTE','SECRET_PRIVATE_NOTE','ownerExtension'])A(!d.bytes.includes(s),s);
 const decoded=U.unpack(d.bytes);A.deepEqual(decoded,rows);A(!U.extraKeys(d.bytes));A.equal(await raw(a.p,hist),ser(rows));await close(a.p);A.equal(await a.p.locator('#articleSource').inputValue(),'SECRET_PARKED_DO_NOT_EXPORT');A.deepEqual(a.z.bad,[]);A.deepEqual(a.z.errs,[]);
 logCase('320px filtered editor: all durable history exported, not its one displayed row, zero request/write/private-draft reads',{displayed:matches,exported:decoded.length,bytes:d.bytes.length,sha256:hash(d.bytes),preview:d.preview,filename:d.name});
 await a.c.close();
 const b=await make('fresh-B',1280);await go(b.p,o,'studio');A.equal(await raw(b.p,hist),null);A.equal(await raw(b.p,art),null);await seed(b.p,art,draftRaw);await b.p.evaluate(([k,v])=>localStorage.setItem(k,v),[priv,noteRaw]);await open(b.p);
 await U.preview(b.p,d.bytes,rows.length);A.equal(await raw(b.p,hist),null);await U.cancel(b.p);A.equal(await raw(b.p,hist),null);
 const plan=await U.preview(b.p,d.bytes,rows.length);await settle(b.p);const n2=b.z.req.length;await reset(b.p);const confirm=await U.apply(b.p);const tb=await facts(b.p);A.deepEqual(tb.writes.filter(x=>!x.includes('article-versions')),[]);A.deepEqual(b.z.req.slice(n2),[]);A.equal(await raw(b.p,priv),noteRaw);A.equal(await raw(b.p,art),draftRaw);A.deepEqual(JSON.parse(await raw(b.p,hist)).rows,rows);A.deepEqual(b.z.bad,[]);A.deepEqual(b.z.errs,[]);await b.c.close();
 const b2=await make('fresh-B',1280);await go(b2.p,o,'studio');await open(b2.p);const rawBefore=await raw(b2.p,hist);A.deepEqual(JSON.parse(rawBefore).rows,rows);await b2.p.locator('#versionQuery').fill('v-gone');await b2.p.evaluate(()=>{let n=0;crypto.randomUUID=()=>['other','gone','twin','copy-after-restart'][n++];});
 const id=await restore(b2.p,'v-gone');A.equal(id,'pub-copy-after-restart');
 const db=JSON.parse(await raw(b2.p,art));A.deepEqual(db.articles.slice(1),[draft]);A.deepEqual(db.ownerExtension,['keep as-is']);const a0=db.articles[0];A.equal(a0.id,id);A.equal(a0.revision,1);for(const [k,v] of Object.entries(rows[0].fields))A.equal(a0[k],v);A(!Object.hasOwn(a0,'source'));A(!Object.hasOwn(a0,'note'));A.equal(await raw(b2.p,hist),rawBefore);A.equal(await raw(b2.p,priv),noteRaw);
 await close(b2.p);const old=b2.c.newPage();const q=await old;await go(q,o,'compose/pub-twin',true);await open(q);A.equal(await q.locator('#versionPick option').count(),1);await q.locator('#versionScope').selectOption('all');await q.locator('#versionQuery').fill('v-gone');A.equal(await q.locator('#versionPick').inputValue(),'v-gone');await q.locator('#versionInspect').click();A.equal(await q.locator('#versionOld').textContent(),rows[0].fields.body);await H.capture(q,'old app appended');const added=JSON.parse(await raw(q,hist)).rows;A.equal(added.length,rows.length+1);A.deepEqual(added.slice(1),rows);
 logCase('independent new profile, cancel / import / clean process restart / restore absent source / old-client read & append',{newRows:rows.length,confirm,plan,restored:id,draftCount:db.articles.length,bodySha:hash(rows[0].fields.body),storedByteIdenticalBeforeAfterRestore:true,oldV35Count:added.length});
 await close(q);await go(b2.p,o,'articles');await settle(b2.p);const publicP=await b2.c.newPage();await go(publicP,o,'articles');await settle(publicP);const pf=await facts(publicP);A(!pf.opens.some(x=>x.includes('article-')));A(!pf.reads.some(x=>x.includes('article-')));A(!((await publicP.locator('#content').innerText()).includes('SECRET') ||(await publicP.locator('#content').innerText()).includes('旧标题')));A.deepEqual(b2.z.bad,[]);A.deepEqual(b2.z.errs,[]);logCase('public route no history/draft open/read or network transfer',{opens:pf.opens,forbiddenRequests:b2.z.bad,errors:b2.z.errs});
 }finally{for(const c of ctxs)await c.close().catch(()=>{});}
};
