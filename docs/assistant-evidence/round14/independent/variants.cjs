'use strict';
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');const root=path.resolve(process.argv[2],'dist'),mode=process.env.EXPECT_STATUS==='1',run=path.resolve(process.argv[3]);
const handler=(req,res)=>{const f=path.join(root,new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html'));if(!fs.existsSync(f)||!fs.statSync(f).isFile())return res.writeHead(404).end();res.writeHead(200,{'Content-Type':{'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp'}[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);};
const out=[],errs=[];
(async()=>{const servers=[http.createServer(handler),http.createServer(handler)];const origins=await Promise.all(servers.map(s=>new Promise(r=>s.listen(0,'127.0.0.1',()=>r('http://127.0.0.1:'+s.address().port)))));
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||path.resolve(__dirname,'../chrome-headless-shell-linux64/chrome-headless-shell')});
try{const c=await b.newContext({viewport:{width:320,height:750}});const p=await c.newPage();p.setDefaultTimeout(30000);p.on('pageerror',e=>errs.push(e.message));const fence=String.fromCharCode(96).repeat(3);
await p.goto(origins[0]+'/#write');const field=p.locator('#body'),prev=p.locator('#bodyPreview');
async function sample(s,kind){await field.fill(s);await p.waitForTimeout(450);const state=await prev.evaluate((el)=>({whole:el.classList.contains('source-only'),hint:el.previousElementSibling?.matches('.render-status:not([hidden])')?el.previousElementSibling.innerText:null,math:el.querySelectorAll('math').length,raw:el.querySelectorAll('.math-source').length,firstRawTitle:el.querySelector('.math-source')?.title||null,pre:Array.from(el.querySelectorAll('pre code'),el=>[el.className,el.querySelectorAll('.token').length]),w:document.documentElement.scrollWidth}));out.push([kind,state]);assert.equal(state.w,320);return state;}
const tex='x+'.repeat(2048)+'y',row='实验用 '+String.fromCharCode(96)+'mean'+String.fromCharCode(96)+' 记录均值\n$$\nL=a+b\n$$\n';
let x=await sample('$$'+tex+'$$\n\n后文 $n$。','4097-unit valid but too-long formula');assert.equal(x.raw,1);assert.equal(x.math,1);if(mode)assert.match(x.hint||'',/4096/);
x=await sample('$\\NoSuchSyntheticMacro{x}$ 与未支持语言：\n\n'+fence+'xyz\n'+'甲'.repeat(12002)+'\n'+fence,'unknown TeX and language not quota');assert.equal(x.raw,1);assert.equal(x.pre[0][0],'');assert.doesNotMatch(x.hint||'',/128 次|12000|4096/);
x=await sample(row.repeat(480),'scan budget independent of document length');assert.equal(x.whole,true);assert.equal(await prev.textContent(),row.repeat(480));if(mode)assert.match(x.hint,/扫描/);
x=await sample('# 新笔记\n$u$','recover after scan');assert.equal(x.math,1);assert.equal(x.hint,null);
const note='# 双入口合成笔记\n\n'+'第一组观测值。'.repeat(19000)+'  末尾🌱  ';
const manuscript='# 双入口草稿\n\n'+'另一组观测值。'.repeat(19000)+'  文稿末尾🌱  ';
await p.locator('#title').fill('双入口合成笔记');await field.fill(note);await p.locator('#editor button[type=submit]').click();await p.waitForURL('**/#post/*');
async function dl(sel){const q=p.waitForEvent('download');await p.locator(sel).click();return fs.readFileSync(await (await q).path());}
await p.goto(origins[0]+'/#write');const n=await dl('#export');
await p.goto(origins[0]+'/#compose');await p.locator('#articleTitle').fill('双入口草稿');await p.locator('#articleSource').fill(manuscript);await p.locator('#articleSave').click();await p.waitForURL('**/#compose/*');const a=await dl('#articleExport');
const data=()=>p.evaluate(()=>[localStorage.getItem('zx-drafts'),localStorage.getItem('zx-article-drafts-v1')]);const original=await data();
await p.goto(origins[1]+'/#studio');assert.deepEqual(await data(),[null,null]);await p.locator('#articleImport').setInputFiles({name:'文章.json',mimeType:'application/json',buffer:a});await p.locator('#articleImportApply').click();await p.waitForFunction(()=>localStorage.getItem('zx-article-drafts-v1')!==null);
assert.equal((await data())[0],null);assert.deepEqual(JSON.parse((await data())[1]).articles,JSON.parse(a).articles);
await p.goto(origins[1]+'/#write');p.once('dialog',d=>d.accept());await p.locator('#draftImport').setInputFiles({name:'笔记.json',mimeType:'application/json',buffer:n});await p.waitForFunction(()=>localStorage.getItem('zx-drafts')!==null);
const restored=await data();assert.deepEqual(JSON.parse(restored[0]),JSON.parse(n));assert.deepEqual(JSON.parse(restored[1]).articles,JSON.parse(a).articles);
assert.ok(JSON.parse(restored[0])[0].body===note&&JSON.parse(restored[1]).articles[0].body===manuscript);
await p.reload();assert.ok(n.equals(await dl('#export')));await p.goto(origins[1]+'/#studio');assert.ok(a.equals(await dl('#articleExport')));
await p.goto(origins[0]+'/#studio');assert.deepEqual(await data(),original);
out.push(['different loopback ports, same browser; hand carry; byte-identical fresh exports; original store unaltered',{origins,noteUnits:note.length,articleUnits:manuscript.length,noteFileBytes:n.length,articleFileBytes:a.length}]);
await c.route('**/note-render.js',r=>r.abort());await p.goto(origins[0]+'/?missing=1#write');x=await sample('$x$','renderer unavailable not a limit');assert.equal(x.whole,true);if(mode){assert.match(x.hint,/不可用/);assert.doesNotMatch(x.hint,/131072|扫描/);}
assert.deepEqual(errs,[]);console.log('PASS variants');
}catch(e){process.exitCode=1;out.push(['FAIL',String(e.stack).slice(0,1100)]);console.error(String(e.message).slice(0,260));}
finally{await b.close();servers.forEach(s=>s.close());fs.writeFileSync(run,JSON.stringify(out,null,2)+'\n');}})();
