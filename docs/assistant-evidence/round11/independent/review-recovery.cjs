const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const {chromium}=require(require.resolve('playwright',{paths:[process.cwd()]}));
const exe=process.env.CHROMIUM_PATH||undefined;
const dist=path.resolve(process.argv[2]||'dist'); const plain='http://journal-review.test',locked='http://127.0.0.1:8800';
const note=(id,body='old\r\nworld')=>({id,title:id,body,category:'生活日常',tags:['local'],date:'2027-01-01',summary:'s',local:true,other:{keep:1}});
const original=JSON.stringify([note('local-core')],null,2);
const key='zx-drafts',check=async(p)=>p.evaluate(k=>localStorage.getItem(k),key);
const open=async(p,hash)=>{await p.goto(plain+'/#'+hash);await p.waitForSelector('#editor');};
async function fill(p,title,body){await p.locator('#title').fill(title);await p.locator('#body').fill(body);}
async function copyable(p,expected){const selected=await p.locator('#body').evaluate(n=>{n.focus();n.select();return {blocked:n.disabled||!!n.closest('[inert]'),selected:n.value.slice(n.selectionStart,n.selectionEnd)}});assert.equal(selected.blocked,false);assert.equal(selected.selected,expected);}
async function withDialog(p,accept,fn){const dialogs=[];const cb=async d=>{dialogs.push(d.message());await (accept?d.accept():d.dismiss());};p.on('dialog',cb);try{await fn();await p.waitForTimeout(100);}finally{p.off('dialog',cb);}assert.ok(dialogs.length,'expected native pre-write confirmation');return dialogs;}
async function exportRows(p){const done=p.waitForEvent('download');await p.locator('#export').click();return JSON.parse(fs.readFileSync(await(await done).path(),'utf8'));}
const submit=p=>p.locator('#editor button[type=submit]').click({timeout:2000});
(async()=>{const browser=await chromium.launch({headless:true,executablePath:exe});
try{
const ctx=await browser.newContext();const journal=[];const errors=[];
await ctx.route('**/*',async route=>{const req=route.request(),u=new URL(req.url());
  journal.push([req.method(),u.origin,u.pathname]);if(![plain,locked].includes(u.origin)||req.method()!=='GET')return route.abort();
  const f=path.join(dist,u.pathname==='/'?'index.html':u.pathname.slice(1));if(!fs.existsSync(f))return route.fulfill({status:404,body:''});
  await route.fulfill({body:fs.readFileSync(f),contentType:({'js':'text/javascript','html':'text/html; charset=utf-8','css':'text/css','webp':'image/webp'})[f.split('.').pop()]||'application/octet-stream'});});
const a=await ctx.newPage();ctx.on('page', p=>p.on('pageerror',e=>errors.push(e.message)));a.on('pageerror',e=>errors.push(e.message));
await a.goto(plain);assert.deepEqual(await a.evaluate(()=>[isSecureContext,!!navigator.locks?.request]),[false,false]);await a.evaluate(([k,s])=>localStorage.setItem(k,s),[key,original]);
await open(a,'write/local-core');const notice=await a.locator('main, #content').last().innerText();assert.match(notice,/Web Locks|单页|单标签|同一.*页/);
await fill(a,'待核对','这行必须能复制\n包括换行 ');
for(const [label,f] of [['save',()=>submit(a)],['delete',()=>a.locator('[data-delete="local-core"]').click()],['import',()=>a.locator('#draftImport').setInputFiles({name:'notes.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([note('local-backup')]))})]]){
  const msgs=await withDialog(a,false,f);assert.equal(await check(a),original,label);await copyable(a,'这行必须能复制\n包括换行 ');console.log(label,'cancel protected byte-identical, prewrite:',msgs.join(' | '));
}
assert.deepEqual(await exportRows(a),JSON.parse(original));console.log('ordinary export valid, copy exact');
const txt=a.waitForEvent('download');await a.locator('#keepNoteInput').click();const memo=fs.readFileSync(await(await txt).path(),'utf8');assert.match(memo,/标题：待核对/);assert.ok(memo.endsWith('这行必须能复制\n包括换行 '));console.log('TXT recovery includes exact pending source and title');
console.log('save ok dialogs',await withDialog(a,true,()=>submit(a)));const after=JSON.parse(await check(a));assert.equal(after.length,1);assert.equal(after[0].body,'这行必须能复制\n包括换行 ');assert.deepEqual(after[0].other,{keep:1});await copyable(a,after[0].body);
console.log('solo save, UI after:',await a.locator('#saveStatus').textContent(),'; buttons',await a.locator('#editor button').allTextContents());
const zop=a.waitForEvent('popup');await a.locator('#checkNote').click();const z=await zop;await z.waitForURL('**/#post/local-core');await z.locator('#articleBody').waitFor();assert.match(await z.locator('#articleBody').innerText(),/这行必须能复制/);
await open(z,'write');assert.deepEqual(await exportRows(z),after);await z.close();
await a.locator('#body').fill('old\nworld');await withDialog(a,true,()=>submit(a));assert.equal(JSON.parse(await check(a))[0].body,'old\nworld');console.log('continued edit reverting body uses new base correctly');
await open(a,'write');await fill(a,'single-new','单页后续内容');await withDialog(a,true,()=>submit(a));await copyable(a,'单页后续内容');assert.equal(JSON.parse(await check(a)).length,2);const freshID=JSON.parse(await check(a))[0].id;await a.locator('#title').fill('single-new-v2');await withDialog(a,true,()=>submit(a));const updated=JSON.parse(await check(a));assert.equal(updated.length,2);assert.equal(updated[0].id,freshID);assert.equal(updated[0].title,'single-new-v2');console.log('sole page create + re-save one stable ID and both notes');
await open(a,'write');const backup=[note('local-filler','v'.repeat(1500000))];await withDialog(a,true,()=>a.locator('#draftImport').setInputFiles({name:'large.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))}));assert.equal(JSON.parse(await check(a)).length,3);console.log('solo import:',await a.locator('#draftImportStatus').textContent());
await withDialog(a,true,()=>a.locator('[data-delete="local-filler"]').click());assert.equal(JSON.parse(await check(a)).length,2);assert.equal((await exportRows(a)).length,2);console.log('solo delete and export');
await a.evaluate(k=>localStorage.setItem(k,'{legacy!\r\n'),key);await a.reload();await open(a,'write');const raw=a.waitForEvent('download');await a.getByRole('button',{name:'下载原始笔记数据'}).click();assert.equal(fs.readFileSync(await(await raw).path(),'utf8'),'{legacy!\r\n');console.log('corrupt raw export exact');
const p=await ctx.newPage();await p.goto(locked+'/#write');assert.deepEqual(await p.evaluate(()=>[isSecureContext,!!navigator.locks?.request]),[true,true]);const lockDialogs=[];p.on('dialog',d=>{lockDialogs.push(d.message());d.dismiss()});await fill(p,'锁内','来自锁路径');await submit(p);await p.waitForURL('**/#post/*');assert.equal(JSON.parse(await check(p))[0].title,'锁内');assert.deepEqual(lockDialogs,[]);assert.deepEqual(errors,[]);console.log('lock path navigated, no new prompt; external writes',journal.filter(x=>x[0]!=='GET'));
await ctx.close();
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
