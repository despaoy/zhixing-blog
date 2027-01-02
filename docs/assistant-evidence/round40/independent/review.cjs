'use strict';
const a=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const root=path.resolve(process.env.PRODUCT||'dist'), helpers=path.resolve(process.env.TESTS||'tests');
const appSHA=require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(root,'app.js'))).digest('hex');
const {writeRaw,readRaw}=require(path.join(helpers,'draft-idb-probe.cjs'));
const {staticGet,assets}=require(path.join(helpers,'static-traffic.cjs'));
const filtered=(process.env.CASES||'').split(',').filter(Boolean),mode=process.env.MODE||'product',mut=process.env.MUTANT||'';
const results=[],diagnostics={};let browser,server,origin;
function proof(x,steps){results.push(x);Object.assign(diagnostics,steps||{});}
const K=i=>i.toString(16).padStart(32,'0'),E=(id,key,blocked)=>({id,key:K(key),...(blocked?{blocked:true}:{})});
const R=(id,title,key,to=[],body='合成正文')=>({id,title,category:'合成分类',date:'2026-12-16',tags:['合成私签'],summary:'私测摘要',body,local:true,...(key===null?{}:{noteLinks:{v:1,key:K(key),to}})});
const N='synthetic-private-',A=N+'A',B=N+'B',T=N+'T',C=N+'C',D=N+'D',X=N+'X',Z=N+'x-hidden', same='同名审阅样本';
const src=R(A,'审阅用起点',1,[E(B,2),E(T,3),E(D,99),E(X,5,true)],Array.from({length:92},(_,i)=>'长段落 '+i+'。').join('\n\n'));
const b=R(B,same,2,[E(A,1),E(C,4)]),t=R(T,same,3),c=R(C,'二跳不能误算',4,[E(T,3)]),d=R(D,same,7),x=R(X,'屏蔽出向但有效入向',5,[E(A,1)]),z=R(Z,'哨兵：完全不相邻',6);const rows=[src,b,t,c,d,x,z],allMarkers=[N,src.title,same,z.title,'noteLinks'];
const key='zx-drafts',pathn=p=>new URL(p.url()).hash, box=p=>p.locator('dialog:modal#noteGraph'),sp=p=>box(p).locator('.graph-spokes > li'),
 center=p=>box(p).locator('.graph-center'), leaf=(p,id)=>box(p).getByRole('button',{name:new RegExp('编号：'+id+'；')});
async function set(p,list){await writeRaw(p,key,JSON.stringify(list))}
async function visit(p,h){await p.goto(origin+'/'+h)}
async function note(p,r){await visit(p,'#post/'+encodeURIComponent(r.id));await p.getByRole('heading',{name:r.title,exact:true}).waitFor()}
async function keypress(p,b){await b.focus();await p.keyboard.press('Enter')}
async function show(p,which='noteGraphTop'){await keypress(p,p.locator('#'+which));await box(p).waitFor()}
const snap=p=>p.evaluate(()=>({y:scrollY,len:history.length,url:location.hash,st:JSON.stringify(history.state),focus:document.activeElement.id}));
async function bytes(p,selector){const wait=p.waitForEvent('download');await p.locator(selector).click();const f=await wait;return fs.readFileSync(await f.path(),'utf8')}
async function scenario(tag,width,fn){if(filtered.length&&!filtered.includes(tag))return;
 const ctx=await browser.newContext({viewport:{width,height:630},reducedMotion:'reduce'});const err=[],events=[],ws=[],blocked=[],host=assets('sakura');
 try{
  ctx.on('page',q=>q.on('pageerror',e=>err.push(e.message)));
  await ctx.addInitScript(()=>{if(location.protocol==='http:'&&location.hostname==='127.0.0.1')localStorage.setItem('zx-wall-state',JSON.stringify({id:'manga',auto:false}))});
  ctx.on('request',r=>events.push(r));await ctx.routeWebSocket(/.*/,s=>{ws.push(true);s.close()});
  await ctx.route(/^https?:\/\//,r=>{const v=r.request();if(!staticGet(v,origin,host)||host.get(new URL(v.url()).pathname)!==v.resourceType()){blocked.push(v.resourceType());return r.abort()}return r.continue()});
  const p=await ctx.newPage();p.setDefaultTimeout(7500);await visit(p,'');await set(p,rows);await note(p,src);
  await fn(p,ctx,events);a.deepEqual(err,[],'uncaught UI error');a.deepEqual(ws,[],'no socket');a.deepEqual(blocked,[],'no external, unapproved URL or mutating request');proof(tag);
 }finally{await ctx.close()}
}
function mutate(file,s){
 const ch=(old,newer)=>{a.equal(s.split(old).length,2,'mutation anchor '+mut);s=s.replace(old,newer)};
 if(file==='note-links.js'&&mut==='loose')ch('meta(n)?.key===e.key','true');
 if(file==='note-links.js'&&mut==='reciprocal')ch('return {neighbors:[...unique.values()],loop};','return {neighbors:[...unique.values(),...[...unique.values()].filter(n=>n.in&&n.out)],loop};');
 if(file==='note-links.js'&&mut==='stale')ch('notes.find(n=>matches(n,g.center))','notes.find(n=>n.id===g.center.id)');
 if(file==='note-links.js'&&mut==='deleted')ch('notes.find(n=>matches(n,g.center)):source','(notes.find(n=>matches(n,g.center))||source):source');
 if(file==='app.js'&&mut==='dirty')ch('if(forwardDraftAtRisk()||!roomForPrivateVisit())','if(!roomForPrivateVisit())');
 if(file==='app.js'&&mut==='public')ch('p.local?\'<button class="smallbutton" id="noteGraphTop"','true?\'<button class="smallbutton" id="noteGraphTop"');
 if(file==='note-links.js'&&mut==='history')ch('g.center=null;g.scroll=0;g.page=0;g.term="";render();dialog.showModal();','history.replaceState({...history.state,localGraph:source.title},"");g.center=null;g.scroll=0;g.page=0;g.term="";render();dialog.showModal();');
 if(file==='note-links.js'&&mut==='network')ch('g.center=null;g.scroll=0;g.page=0;g.term="";render();dialog.showModal();','void fetch("/?independent-synthetic-negative-control").catch(()=>{});g.center=null;g.scroll=0;g.page=0;g.term="";render();dialog.showModal();');
 if(file==='article-backup.js'&&mut==='export')ch('return JSON.stringify({format,version:1,articles:articles.map(project)});','return JSON.stringify({format,version:1,articles:articles.map(project),noteLinks:"synthetic-control-only"});');
 if(file==='note-links.js'&&mut==='scroll')ch('window.scrollTo(0,y||0);','window.scrollTo(0,0);');
 return s;
}
(async()=>{
 server=http.createServer((req,res)=>{const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html',p=path.resolve(root,f);if(!p.startsWith(root+'/')||!fs.existsSync(p))return res.writeHead(404).end();
 const ext=path.extname(f);res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp'})[ext]||'application/octet-stream');
 const s=fs.readFileSync(p);return res.end(mut&&['note-links.js','app.js','article-backup.js'].includes(f)?mutate(f,s.toString()):s)});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true});
 if(mode==='baseline'){await scenario('baseline',320,async p=>{a.equal(await p.locator('#noteGraphLaunch,#noteGraphTop,#noteGraph').count(),0);a.equal(await p.locator('[data-note-jump=out]').count(),2)});return}
 for(const width of [320,1280])await scenario('geometry'+width,width,async(p,ctx,events)=>{
  const mid=p.locator('#articleBody p').nth(45);await mid.evaluate(el=>el.scrollIntoView({block:'center'}));
  const middle=await snap(p),shown=await p.locator('#noteGraphTop').evaluate(el=>{
   const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
   return r.y>=0&&r.bottom<=innerHeight&&r.x>=0&&r.right<=innerWidth&&(hit===el||el.contains(hit));
  });a.ok(shown,'mid-paragraph graph trigger unobscured');
  await p.locator('#noteGraphTop').click();await box(p).waitFor();await p.keyboard.press('Escape');
  const middleRet=await snap(p);a.equal(middleRet.st,middle.st,'history opaque');a.equal(middleRet.len,middle.len);a.equal(middleRet.focus,'noteGraphTop');a.ok(Math.abs(middleRet.y-middle.y)<=1,'mid-paragraph return');
  proof('sticky'+width,{['sticky'+width]:{startY:middle.y,returnY:middleRet.y}});
  await p.locator('#noteGraphLaunch').focus();const from=await snap(p),raw=await readRaw(p,key),start=events.length;
  await p.evaluate(()=>{window.reviewWrites=[];for(const [type,proto,methods] of [
   ['Storage',Storage.prototype,['setItem','removeItem','clear']],['IDB',IDBObjectStore.prototype,['add','put','delete','clear']]]){
   for(const name of methods){const prior=proto[name];proto[name]=function(...v){reviewWrites.push(type+'.'+name);return prior.apply(this,v)}}}
  });a.ok(from.y>500);await p.keyboard.press('Enter');await box(p).waitFor();const local=await snap(p);
  a.equal(local.st,from.st,'history opaque');a.equal(local.url,from.url);a.equal(local.len,from.len);
  a.equal(await sp(p).count(),4,'one node per identity, reciprocal collapsed');a.equal(await leaf(p,B).count(),1);a.equal(await leaf(p,T).count(),1);a.match(await leaf(p,B).getAttribute('aria-label'),/双向/);a.match(await leaf(p,T).getAttribute('aria-label'),/中心引用它/);
  a.equal(await leaf(p,D).count(),0,'no wrong-incarnation neighbor');a.equal(await leaf(p,C).count(),0);a.equal(await leaf(p,Z).count(),0);a.match(await leaf(p,X).getAttribute('aria-label'),/它引用中心/);a.equal(await sp(p).filter({hasText:X}).locator('.graph-warning').count(),1);
  a.deepEqual(await box(p).evaluate(el=>[matchMedia('(prefers-reduced-motion: reduce)').matches,el.getAnimations({subtree:true}).length,el.scrollWidth-el.clientWidth,document.documentElement.scrollWidth-innerWidth]),[true,0,0,0]);
  for(let i=0;i<12;i++){await p.keyboard.press('Tab');a.ok(await p.evaluate(()=>!!document.activeElement.closest('#noteGraph')||document.activeElement===document.body&&document.hasFocus()===false),'modal keyboard containment')}
  for(const id of [B,C,T,A]){await keypress(p,leaf(p,id));a.ok((await center(p).innerText()).includes(id))}
  a.equal((await snap(p)).len,from.len);await p.keyboard.press('Escape');await p.locator('dialog:modal').waitFor({state:'detached'});
  const to=await snap(p);a.equal(to.focus,'noteGraphLaunch');a.ok(Math.abs(to.y-from.y)<=1,'scroll restoration');a.equal(await readRaw(p,key),raw);a.deepEqual(events.slice(start).map(r=>r.resourceType()),[],'graph interaction generates zero request starts');a.deepEqual(await p.evaluate(()=>reviewWrites),[],'no local/sessionStorage or IndexedDB store mutations');
  proof('measure'+width,{['bounds'+width]:{startY:from.y,endY:to.y,rows:4,adjacentReachable:3,newRequests:events.length-start,historyDelta:to.len-from.len}});
 });
 await scenario('live',320,async(p,ctx)=>{
  const q=await ctx.newPage();await visit(q,'#notebook');await show(p);await keypress(p,leaf(p,B));
  await visit(q,'#write/'+B);await q.locator('#title').fill('他页更名');await q.locator('#editor button[type=submit]').click();await center(p).filter({hasText:'他页更名'}).waitFor();
  const newer=JSON.parse(await readRaw(q,key)).map(n=>n.id===B?{...n,title:same,noteLinks:{v:1,key:K(77),to:[]}}:n);await set(q,newer);
  await box(p).getByText(/中心已删除或身份已变/).waitFor();a.equal(await center(p).count(),0);a.equal(await box(p).getByRole('button',{name:'阅读中心笔记'}).count(),0);
  await keypress(p,box(p).getByRole('button',{name:'回到起点笔记'}));a.equal(await leaf(p,B).count(),0);a.equal(await leaf(p,T).count(),1);
  await set(q,newer.filter(n=>n.id!==A));await p.locator('#content').getByText(/关联的私人笔记无法打开/).waitFor();a.equal(await p.locator('#noteGraph').count(),0);
  await set(q,[{...src,noteLinks:{v:1,key:K(88),to:[]}},...newer.filter(n=>n.id!==A)]);await q.locator('body').waitFor();a.equal(await p.locator('#noteGraph').count(),0);
  await set(q,rows);await p.locator('#noteGraphTop').waitFor();a.equal(await box(p).count(),0);
  const iso=R(N+'legacy','无身份起点',null);await set(q,[iso,...rows]);await note(p,iso);await show(p);let copy={...iso,title:'其他旧笔记'};
  await set(q,[copy,...rows]);await box(p).getByText(/起点身份无法核对/).waitFor();a.equal(await center(p).count(),0);
  await p.keyboard.press('Escape');await show(p);await center(p).filter({hasText:'其他旧笔记'}).waitFor();await p.keyboard.press('Escape');
 });
 await scenario('deleted',1280,async(p,ctx)=>{
  const q=await ctx.newPage();await visit(q,'#notebook');await show(p);await keypress(p,leaf(p,B));
  await visit(q,'#write');q.once('dialog',d=>d.accept());await q.locator('[data-delete="'+B+'"]').click();
  await box(p).getByText(/中心已删除或身份已变/).waitFor();a.equal(await center(p).count(),0);
 });
 await scenario('dirty',1280,async(p)=>{
  const raw=await readRaw(p,key);
  await p.getByRole('link',{name:'编辑笔记'}).click();await p.locator('#body').fill('仅缓冲区，不丢任何字符🪴');await p.goBack();await p.locator('#noteGraphTop').waitFor();
  await show(p);await keypress(p,leaf(p,B));await keypress(p,box(p).getByRole('button',{name:'阅读中心笔记'}));await p.locator('#noteLinkStatus').filter({hasText:'尚有未保存的编辑'}).waitFor();a.equal(pathn(p),'#post/'+A);
  await p.goForward();a.equal(await p.locator('#body').inputValue(),'仅缓冲区，不丢任何字符🪴');a.equal(await readRaw(p,key),raw);
 });
 await scenario('read',320,async p=>{
  await p.locator('#noteGraphLaunch').focus();const from=await snap(p);await p.keyboard.press('Enter');await keypress(p,leaf(p,B));await keypress(p,box(p).getByRole('button',{name:'阅读中心笔记'}));await p.getByRole('heading',{name:same,exact:true}).waitFor();
  const away=await snap(p);a.equal(away.url,'#notelink');a.deepEqual(Object.keys(JSON.parse(away.st)),['zxVisit']);await keypress(p,p.locator('[data-link-return]').first());await p.getByRole('heading',{name:src.title,exact:true}).waitFor();
  const ret=await snap(p);a.equal(ret.focus,from.focus);a.ok(Math.abs(ret.y-from.y)<=1);
 });
 await scenario('high',320,async p=>{
  const peers=Array.from({length:199},(_,i)=>R(N+'peer'+i,i===198?'末页里唯一的只读同伴':'重名',100+i,[E(A,1)])),main=R(A,'高入度中心',1);
  await visit(p,'#articles');await p.locator('#search').waitFor();await set(p,[main,...peers]);await note(p,main);await show(p);await box(p).getByText(/相邻节点 199/).waitFor();
  a.equal(await sp(p).count(),6);await keypress(p,box(p).getByRole('button',{name:'下一页节点'}));a.match(await box(p).innerText(),/第 2 \/ 34 页/);
  await p.locator('#noteGraphQuery').fill('末页里唯一');a.equal(await sp(p).count(),1);await keypress(p,leaf(p,peers.at(-1).id));a.match(await center(p).innerText(),/末页里唯一/);
  await p.keyboard.press('Escape');a.equal(await p.locator('[data-note-jump=in]').count(),40);await keypress(p,p.getByRole('button',{name:'下一组来源'}));a.ok((await p.locator('[data-note-jump=in]').first().innerText()).includes('peer40'));
 });
 await scenario('focus-refresh',320,async(p,ctx)=>{
  const q=await ctx.newPage();await visit(q,'#write/'+A);await q.locator('#title').fill('库更新的原始笔记');
  await p.locator('#noteGraphTop').focus();a.equal((await snap(p)).focus,'noteGraphTop');
  await q.locator('#editor button[type=submit]').click();await p.getByRole('heading',{name:'库更新的原始笔记',exact:true}).waitFor();
  a.equal((await snap(p)).focus,'noteGraphTop','cross-tab refresh preserves focus on unopened sticky trigger');
  await p.keyboard.press('Enter');await box(p).waitFor();await p.keyboard.press('Escape');a.equal((await snap(p)).focus,'noteGraphTop');
 });
 await scenario('fallback',320,async p=>{
  await p.addInitScript(()=>{HTMLDialogElement.prototype.showModal=undefined});await p.reload();await p.getByRole('heading',{name:src.title,exact:true}).waitFor();
  a.equal(await p.locator('#noteGraphTop').isVisible(),false);a.equal(await p.locator('#noteGraphLaunch').count(),0);
  const out=p.locator('[data-note-jump=out]').filter({hasText:B});a.equal(await out.count(),1);
  await keypress(p,out);await p.getByRole('heading',{name:same,exact:true}).waitFor();a.equal(pathn(p),'#notelink');await keypress(p,p.locator('[data-link-return]').first());
  await p.getByRole('heading',{name:src.title,exact:true}).waitFor();a.equal(await p.evaluate(()=>document.activeElement.dataset.noteJump),'out');
 });
 await scenario('surface',1280,async(p,ctx)=>{
  await show(p);await keypress(p,leaf(p,X));await p.evaluate(()=>window.dispatchEvent(new Event('beforeprint')));await p.emulateMedia({media:'print'});
  a.equal(await p.locator('#noteGraph').isVisible(),false);a.equal(await p.locator('#content').isVisible(),false);a.equal(await p.locator('#articlePrintSheet').count(),0);await p.emulateMedia({media:'screen'});
  await p.keyboard.press('Escape');await p.locator('[data-nav=articles]').click();await p.locator('#search').fill(src.title);a.equal(await p.locator('#posts .post').count(),0);
  await visit(p,'#post/point-dg');await p.locator('#articleBody').waitFor();a.equal(await p.locator('#noteGraph,#noteGraphTop,#noteGraphLaunch').count(),0,'no graph controls on a public article');
  await p.evaluate(()=>window.print=()=>window.dispatchEvent(new Event('beforeprint')));await p.locator('[data-article-print]').click();
  const printed=await p.locator('#articlePrintSheet').textContent();a.match(printed,/三维点云/);allMarkers.forEach(x=>a.ok(!printed.includes(x)));await p.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
  await visit(p,'#compose');await p.locator('#articleTitle').fill('公开哨兵');await p.locator('#articleSource').fill('PUBLIC-SENTINEL');a.equal(await bytes(p,'#articleMarkdown'),'PUBLIC-SENTINEL');await p.locator('#articleSave').click();await p.waitForURL('**/#compose/pub-*');await visit(p,'#studio');
  const art=await bytes(p,'#articleExport');a.ok(art.includes('PUBLIC-SENTINEL'));allMarkers.forEach(x=>a.ok(!art.includes(x),'article export excludes private graph fields'));
  await visit(p,'#write');a.deepEqual(JSON.parse(await bytes(p,'#export')),rows,'private backup retains requested edges');
 });
})().catch(e=>{process.exitCode=1;console.error(e.stack)}).finally(async()=>{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));console.log(JSON.stringify({mode,appSHA,mutant:mut||null,result:process.exitCode?'fail':'pass',results,diagnostics}))});
