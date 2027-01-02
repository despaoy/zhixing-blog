'use strict';
const {chromium}=require('playwright'),{test,before,after}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const repo=path.resolve(process.env.REVIEW_REPO||'../../review'), {staticServer}=require(repo+'/tests/reader-http.cjs'), {writeRaw,readRaw,waitQueue}=require(repo+'/tests/draft-idb-probe.cjs');
const key='zx-drafts',K=n=>n.toString(16).padStart(32,'0'),e=(id,n,b)=>({id,key:K(n),...(b?{blocked:true}:{})});
const opaque='PRIVATE-41-CANARY',doc=(id,n,to=[],title='一模一样')=>({id,title,category:'生活日常',body:opaque+' 正文 '+id+'\r\n\r\n第二段 <能完整备份>',summary:opaque,date:'2027-01-02',local:true,tags:['合成标签'],odd:{arr:[0,false,'中文']},...(n?{noteLinks:{v:1,key:K(n),to}}:{})});
const S='private-src-41',D='private-old-41',N='private-other-41',G='private-gone-41',T='private-match-41',U='private-absentkey-41';
const rows=()=>[doc(S,1,[e(D,3),e(G,7),e(N,9,true),e(T,10)],'核对来源'),doc(D,22),doc(N,9,[e(S,1)]),doc(T,10,[e(S,1)]),doc(U,null),doc('private-spare-41',13,[e(U,30)])];
const json=JSON.stringify,read=p=>readRaw(p,key),seed=(p,r)=>writeRaw(p,key,json(r)),btn=(p,n)=>p.getByRole('button',{name:n,exact:true}),review=p=>p.locator('#noteLinkReview'),line=(p,id)=>p.locator('#repairRows li').filter({hasText:'原目标编号：'+id+' ·'}),status=async(p,re)=>p.locator('#repairStatus').filter({hasText:re}).waitFor(),keys=async(p,b,k='Enter')=>{await b.focus();await p.keyboard.press(k)},title=(p,n)=>p.locator('.article-title').filter({hasText:n}).waitFor(),list=async p=>{await p.locator('#noteLinkReview').waitFor();if(!await review(p).evaluate(e=>e.open))await keys(p,review(p).locator('summary'));await p.locator('#repairRows').waitFor()};
const go=(p,h)=>p.goto(origin+'/'+h),narrow=async p=>assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
async function pick(p,id){await p.locator('#repairQuery').fill(id);const select=p.locator('#repairTarget'),label=await select.locator('option').allTextContents();const index=label.findIndex(x=>x.endsWith('编号：'+id));assert.ok(index>0,'exact target accessible '+id);assert.equal(await select.inputValue(),'');await select.selectOption({index});await keys(p,btn(p,'预览更换目标'))}
const begin=async(p,id)=>{await keys(p,line(p,id).getByRole('button',{name:'处理这条关联'}));await p.locator('#repairQuery').waitFor()};
const start=async(p,r)=>{await seed(p,r);await go(p,'#notebook');await list(p)};
let srv,origin,browser;
before(async()=>{srv=staticServer(repo+'/dist');await new Promise(r=>srv.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+srv.address().port;browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})});
after(async()=>{await browser?.close();if(srv)await new Promise(r=>srv.close(r))});
async function profile(t,width=320){const c=await browser.newContext({viewport:{width,height:700},reducedMotion:'reduce'}),errs=[];t.after(async()=>{await c.close();assert.deepEqual(errs,[])});c.on('page',p=>{p.setDefaultTimeout(4300);p.on('pageerror',e=>errs.push(e.message))});const p=await c.newPage();await go(p,'#home');return {c,p}};
const getFile=async(p,id)=>{const target=p.waitForEvent('download');await p.locator(id).click();return fs.readFileSync(await (await target).path(),'utf8')};
async function hold(q){await q.evaluate(k=>new Promise(resolve=>{void navigator.locks.request(k,()=>new Promise(release=>{window.resume41=release;resolve()}))}),key)}
async function silent(q,r){await q.evaluate(data=>new Promise((resolve,reject)=>{const req=indexedDB.open('zx-drafts-tx-v1',1);req.onsuccess=()=>{const db=req.result,tx=db.transaction('data','readwrite');tx.objectStore('data').put(data,'raw');tx.oncomplete=()=>{db.close();resolve()};tx.onabort=()=>reject(tx.error)}}),json(r))}
for(const width of [320,1280])test('notebook keyboard review, distinct causes, exact source visit, repair/read/graph/restore '+width,async t=>{
 const {p}=await profile(t,width),r=rows();await start(p,r);const before=await read(p),items=await p.locator('#repairRows li').allTextContents();assert.equal(items.length,4);
 assert.match(items[0],/身份不同/);assert.match(items[1],/已删除或不在本机/);assert.match(items[2],/备份目标有冲突/);await narrow(p);await review(p).screenshot({path:path.join(process.env.REVIEW_OUTPUT||__dirname,'synthetic-list-'+width+'.png')});
 const launch=line(p,D).getByRole('button',{name:'查看来源'});await launch.focus();const y=await p.evaluate(()=>scrollY);await p.keyboard.press('Enter');await title(p,r[0].title);
 assert.equal(new URL(p.url()).hash,'#notelink');const st=await p.evaluate(()=>history.state);assert.deepEqual(Object.keys(st),['zxVisit']);assert.ok(!json(st).includes('private-'));assert.equal(await p.locator('[data-note-jump=out]').count(),1);assert.equal(await p.locator('[data-note-jump=in]').count(),2);
 await keys(p,p.locator('[data-link-return]').first());await list(p);assert.equal(await launch.evaluate(e=>e===document.activeElement),true);assert.ok(Math.abs(await p.evaluate(()=>scrollY)-y)<=2);assert.equal(await read(p),before);
 await begin(p,D);await pick(p,T);await status(p,'已有另一条');assert.equal(await read(p),before);await keys(p,btn(p,'取消'));await begin(p,D);await pick(p,U);await narrow(p);await review(p).screenshot({path:path.join(process.env.REVIEW_OUTPUT||__dirname,'synthetic-preview-'+width+'.png')});await keys(p,btn(p,'取消'));assert.equal(await read(p),before);
 await begin(p,D);await pick(p,U);await keys(p,btn(p,'确认更换目标'));await status(p,'已更换');const out=JSON.parse(await read(p)),target=out.find(n=>n.id===U);
 assert.match(target.noteLinks.key,/^[a-f0-9]{32}$/);const expected=structuredClone(r);expected[0].noteLinks.to[0]={id:U,key:target.noteLinks.key};expected[4].noteLinks={v:1,key:target.noteLinks.key,to:[]};assert.deepEqual(out,expected);assert.equal(await line(p,D).count(),0);
 await keys(p,line(p,N).getByRole('button',{name:'查看来源'}));await title(p,r[0].title);assert.equal(await p.locator('[data-note-jump=out]').count(),2);assert.equal(await p.locator('[data-note-jump=in]').count(),2);
 await keys(p,p.locator('#noteGraphTop'));const graph=p.locator('#noteGraph[open]');await graph.waitFor();assert.equal(await graph.locator('li.graph-broken').count(),2);assert.match(await graph.innerText(),/备份目标有冲突/);await p.keyboard.press('Escape');await keys(p,p.locator('[data-link-return]').first());await list(p);
 await begin(p,N);await keys(p,btn(p,'预览解除关联'));await keys(p,btn(p,'确认解除关联'));await status(p,'已解除');expected[0].noteLinks.to.splice(2,1);assert.deepEqual(JSON.parse(await read(p)),expected);await p.reload();await list(p);assert.equal(await p.locator('#repairRows li').count(),2);assert.equal(await read(p),json(expected));t.diagnostic('source private route, exact return: '+y+'px; rows 4 → 3 → 2; reciprocal preserved');
});
test('exact ID behind 44 earlier same-title prefixed IDs remains reachable without automatic selection',async t=>{
 const {p}=await profile(t),target=doc('pick',50),r=[...rows(),...Array.from({length:44},(_,i)=>doc('pick-'+i,60+i)),target];await start(p,r);await begin(p,D);await pick(p,'pick');assert.match(await review(p).innerText(),/新目标：.*编号：pick ·/);await keys(p,btn(p,'确认更换目标'));await status(p,'已更换');const expected=structuredClone(r);expected[0].noteLinks.to[0]=e('pick',50);assert.deepEqual(JSON.parse(await read(p)),expected);
});
test('queued writer rejects silent native changes to old/new/source vs unrelated writer retained',async t=>{
 const {p,c}=await profile(t),q=await c.newPage();await go(q,'#home');
 for(const index of [0,1,4,5]){
  const r=rows();await seed(q,r);await go(p,'#articles');await go(p,'#notebook');await list(p);await begin(p,D);await pick(p,U);await hold(q);
  await keys(p,btn(p,'确认更换目标'));await waitQueue(p,key,1);r[index].odd.arr.push('written in other renderer');await silent(q,r);await q.evaluate(()=>resume41());
  await status(p,index===5?'已更换':'已变化');const raw=await read(p);
  if(index!==5)assert.equal(raw,json(r));else{const expected=structuredClone(r),newKey=JSON.parse(raw)[4].noteLinks.key;expected[0].noteLinks.to[0]={id:U,key:newKey};expected[4].noteLinks={v:1,key:newKey,to:[]};assert.equal(raw,json(expected))}
 }
});
test('cancel after real IDB put while native transaction remains active; injected write failure, no partial records, retry succeeds',async t=>{
 const {p}=await profile(t),r=rows();await start(p,r);await begin(p,D);await pick(p,U);
 await p.evaluate(()=>{const proto=IDBObjectStore.prototype,put=proto.put;proto.put=function(...args){const req=put.apply(this,args);if(this.transaction.db.name==='zx-drafts-tx-v1'){proto.put=put;window.postPut41=1;const more=()=>{const q=this.get('raw');q.onsuccess=()=>{if(!window.release41)more()}};more()}return req}});
 await keys(p,btn(p,'确认更换目标'));await p.waitForFunction(()=>window.postPut41===1);await keys(p,btn(p,'取消'));await status(p,'已取消');await p.evaluate(()=>window.release41=true);assert.equal(await read(p),json(r));
 await begin(p,D);await pick(p,U);await p.evaluate(()=>{const proto=IDBObjectStore.prototype,put=proto.put;proto.put=function(...args){const req=put.apply(this,args);if(this.transaction.db.name==='zx-drafts-tx-v1'){proto.put=put;this.transaction.abort();window.didAbort41=true}return req}});await keys(p,btn(p,'确认更换目标'));await status(p,'未保存');assert.equal(await p.evaluate(()=>window.didAbort41),true);assert.equal(await read(p),json(r));
 await begin(p,D);await pick(p,U);await keys(p,btn(p,'确认更换目标'));await status(p,'已更换');assert.notEqual(await read(p),json(r));
});
test('forward parked editor retains unsaved input; review refuses pruning history and does not overwrite stalled draft',async t=>{
 const {p}=await profile(t);await start(p,rows());await p.getByRole('link',{name:'写私人笔记',exact:true}).first().click();await p.locator('#body').fill('PARK41 unsaved 中文');await p.locator('#body').evaluate(e=>{e.focus();e.setSelectionRange(2,9)});await p.goBack();await list(p);
 const raw=await read(p);await keys(p,line(p,D).getByRole('button',{name:'查看来源'}));await status(p,'未保存的编辑');assert.equal(new URL(p.url()).hash,'#notebook');
 await begin(p,D);await keys(p,btn(p,'预览解除关联'));await keys(p,btn(p,'确认解除关联'));await status(p,'已解除');await p.goForward();assert.equal(await p.locator('#body').inputValue(),'PARK41 unsaved 中文');const persisted=JSON.parse(await read(p));const exp=JSON.parse(raw);exp[0].noteLinks.to.shift();assert.deepEqual(persisted,exp);
});
test('backup conflict from actual imported file, explicit same-id repair, private backup roundtrip to clean context',async t=>{
 const {p}=await profile(t),src=doc(S,1,[e(D,2)],'核对来源'),dst=doc(D,2),existing={...dst,body:'LOCAL version '+opaque};await seed(p,[existing]);await go(p,'#write');
 const upload=async(p,notes)=>{p.once('dialog',d=>d.accept());await p.locator('#draftImport').setInputFiles({name:'generated.json',mimeType:'application/json',buffer:Buffer.from(json(notes))});await p.locator('#draftImportStatus').filter({hasText:/新增|导入/}).waitFor();await p.locator('#draftImport:not([disabled])').waitFor()};
 await upload(p,[src,dst]);await go(p,'#notebook');await list(p);assert.match(await line(p,D).innerText(),/备份目标有冲突/);await begin(p,D);await pick(p,D);await keys(p,btn(p,'确认更换目标'));await status(p,'已更换');assert.deepEqual(JSON.parse(await read(p)),[src,existing]);await go(p,'#write');const exported=await getFile(p,'#export');
 const {p:q}=await profile(t);await go(q,'#write');await upload(q,JSON.parse(exported));await q.reload();await go(q,'#notebook');await keys(q,review(q).locator('summary'));await review(q).getByText('没有发现失效的关联。').waitFor();assert.deepEqual(JSON.parse(await read(q)),[src,existing]);
});
test('public searches, article Markdown/JSON and real Chromium PDF, notebook print, requests/history exclude synthetic markers',async t=>{
 const {p,c}=await profile(t),r=rows(),deny=[];let audited=0,sockets=0;
 const root=repo+'/dist',walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(dir+'/'+e.name):[dir+'/'+e.name]),allow=new Set(walk(root).map(f=>f.slice(root.length)));allow.add('/');
 await c.route(/^https?:/,async route=>{const req=route.request(),u=new URL(req.url());audited++;if(u.origin!==origin||u.search||!allow.has(u.pathname)||req.method()!=='GET'||req.postDataBuffer()||req.url().includes(opaque)){deny.push([u.protocol,req.method(),req.resourceType()]);return route.abort()}return route.continue()});
 await c.routeWebSocket(/.*/,ws=>{sockets++;ws.close()});await p.reload();await start(p,r);await begin(p,G);await keys(p,btn(p,'预览解除关联'));await keys(p,btn(p,'确认解除关联'));await status(p,'已解除');
 await p.emulateMedia({media:'print'});assert.equal(await p.locator('#content').isVisible(),false);await p.emulateMedia({media:'screen'});
 for(const h of ['#home','#articles','#archive','#studio']){await go(p,h);await p.waitForFunction(()=>!document.querySelector('#content')?.textContent.includes('正在打开…'));assert.equal(await p.locator('#noteLinkReview').count(),0);assert.ok(!(await p.locator('#content').textContent()).includes(opaque))}
 await go(p,'#post/point-dg');await p.locator('[data-article-print]').waitFor();await p.evaluate(()=>{window.print=()=>window.dispatchEvent(new Event('beforeprint'))});await p.locator('[data-article-print]').click();await p.locator('#articlePrintSheet').waitFor({state:'attached'});const pdf=await p.pdf({format:'A4',displayHeaderFooter:false}),txt=cp.execFileSync('pdftotext',['-','-'],{input:pdf}).toString();assert.ok(txt.trim().length>100);assert.ok(![opaque,S,D,N,G,T,U].some(x=>txt.includes(x)));await p.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
 await go(p,'#compose');await p.locator('#articleTitle').fill('PUBLIC REVIEW');await p.locator('#articleSource').fill('PUBLIC synthetic Markdown');assert.equal(await getFile(p,'#articleMarkdown'),'PUBLIC synthetic Markdown');await p.locator('#articleSave').click();await p.waitForURL('**/#compose/pub-*');await go(p,'#studio');const af=await getFile(p,'#articleExport');assert.ok(af.includes('PUBLIC REVIEW'));assert.ok(![opaque,S,D,N,G,T,U,'noteLinks'].some(x=>af.includes(x)));assert.equal(sockets,0);assert.deepEqual(deny,[]);t.diagnostic(audited+' static GETs incl. reload, 0 unexpected, 0 WS; public PDF bytes '+pdf.length);
});
test('list pagination, cancel keyboard/scroll at 320, live selection invalidation, open source refuses same-id recycled after tab change',async t=>{
 const {p,c}=await profile(t,320),q=await c.newPage();await go(q,'#home');const many=Array.from({length:18},(_,i)=>e('gone-many-'+i,220+i));const r=rows();r[0].noteLinks.to.push(...many);await start(p,r);
 await keys(p,btn(p,'下一页断链'));await keys(p,btn(p,'下一页断链'));const last=line(p,'gone-many-17'),trigger=last.getByRole('button',{name:'处理这条关联'});await trigger.focus();const y=await p.evaluate(()=>scrollY);await p.keyboard.press('Enter');await p.locator('#repairQuery').waitFor();await pick(p,U);await keys(p,btn(p,'取消'));assert.equal(await trigger.evaluate(e=>document.activeElement===e),true);assert.ok(Math.abs(await p.evaluate(()=>scrollY)-y)<=2);
 await keys(p,trigger);await pick(p,U);r[4].summary+=' 远端更新';await seed(q,r);await status(p,'已取消');assert.equal(await btn(p,'确认更换目标').count(),0);assert.equal(await read(q),json(r));await keys(p,last.getByRole('button',{name:'查看来源'}));await title(p,r[0].title);
 r[0].noteLinks.key=K(9889);await seed(q,r);await p.getByRole('heading',{name:'关联的私人笔记无法打开'}).waitFor();assert.equal(await p.locator('#articleBody').count(),0);await keys(p,p.locator('[data-link-return]').first());await list(p);await narrow(p);assert.equal(await read(q),json(r));
});
test('single-page no-Web-Locks mode: actual confirm dismissed leaves raw exact; accepted change uses canonical IDB',async t=>{
 const {p}=await profile(t);await p.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined,configurable:true}));await p.reload();const r=rows();await start(p,r);const attempt=async yes=>{await begin(p,G);await keys(p,btn(p,'预览解除关联'));const prompt=p.waitForEvent('dialog');const act=keys(p,btn(p,'确认解除关联'));const d=await prompt;assert.match(d.message(),/只有本页写入/);await (yes?d.accept():d.dismiss());await act};
 await attempt(false);await status(p,'已取消');assert.equal(await read(p),json(r));await attempt(true);await status(p,'已解除');r[0].noteLinks.to.splice(1,1);assert.equal(await read(p),json(r));assert.equal(await p.evaluate(()=>localStorage.getItem('zx-drafts')),null);
});
