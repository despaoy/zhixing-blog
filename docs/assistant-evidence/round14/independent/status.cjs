'use strict';
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const root=path.resolve(process.argv[2],'dist'),outFile=path.resolve(process.argv[3]);
const s=http.createServer((req,res)=>{let f=path.join(root,new URL(req.url,'http://loopback').pathname.replace(/^\/$/,'/index.html'));if(!fs.existsSync(f))return res.writeHead(404).end();res.writeHead(200,{'Content-Type':{'.js':'text/javascript; charset=utf-8','.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp'}[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);});
const records=[],errors=[];
(async()=>{await new Promise(r=>s.listen(0,'127.0.0.1',r));const o='http://127.0.0.1:'+s.address().port;
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||path.resolve(__dirname,'../chrome-headless-shell-linux64/chrome-headless-shell')});
try{
 const c=await b.newContext({viewport:{width:320,height:720},hasTouch:true,isMobile:true});const p=await c.newPage();p.setDefaultTimeout(40000);p.on('pageerror',e=>errors.push(e.message));
 const f=String.fromCharCode(96).repeat(3),formula=Array.from({length:129},(_,i)=>'$q_{'+i+'}$').join('，'),code='let x=1; // ' + 'a'.repeat(12000)+'\n';
 const mixed='# 混合预算\n\n'+formula+'\n\n'+f+'js\n'+code+f;
 const modes={mixed,clean:'# 恢复正常\n\n$q$\n\n'+f+'js\nlet x=2;\n'+f,empty:''};
 async function inspect(sel,mode){let body=p.locator(sel);await p.waitForFunction(({sel,mode})=>{const e=document.querySelector(sel);return mode==='mixed'?e?.querySelectorAll('math').length===128&&e.querySelector('.math-source'):mode==='clean'?e?.querySelectorAll('math').length===1&&e.querySelector('h1')?.textContent==='恢复正常':/尚未撰写正文|输入正文后/.test(e?.textContent||'');},{sel,mode});
 const data=await body.evaluate(el=>{const x=el.previousElementSibling,n=x?.classList.contains('render-status')?x:null,rect=n?.getBoundingClientRect(),matches=el.parentElement.querySelectorAll(':scope > p.render-status');return {visible:n?.checkVisibility()||false,role:n?.getAttribute('role')||null,inside:el.contains(n),count:matches.length,text:n?.innerText||'',layout:rect&&[rect.left,rect.right,rect.width,rect.height],whole:el.classList.contains('source-only'),math:el.querySelectorAll('math').length,raw:el.querySelectorAll('.math-source').length,codeTokens:el.querySelectorAll('pre .token').length,doc:document.documentElement.scrollWidth,inner:innerWidth,openDialog:el.closest('dialog')?.open??null};});
 assert.equal(data.doc,data.inner);assert.equal(data.inner,320);assert.ok(data.count<=1);assert.equal(data.inside,false);assert.equal(data.whole,false);assert.equal(data.visible,mode==='mixed');if(mode==='mixed'){assert.equal(data.role,'status');assert.ok(data.text.includes('128')&&data.text.includes('12000')&&data.text.includes('高亮'));assert.equal(data.count,1);assert.ok(data.layout[0]>=0&&data.layout[1]<=320&&data.layout[2]>0&&data.layout[3]>0);assert.ok((await body.textContent()).includes(data.text)===false);assert.equal(data.codeTokens,0);assert.equal(data.raw,1);assert.equal(await body.locator('.math-source').textContent(),'$q_{128}$');assert.equal(await body.locator('pre code').textContent()===code,true);}else{assert.equal(data.text,'');if(mode==='clean')assert.ok(data.codeTokens>0);}records.push([sel,mode,data]);}
 await p.goto(o+'/#write');await p.locator('#title').fill('合成混合边界');for(const m of ['mixed','clean','mixed','empty','mixed']){await p.locator('#body').fill(modes[m]);await inspect('#bodyPreview',m);}
 await p.locator('#editor button[type=submit]').click();await p.waitForURL('**/#post/*');await inspect('#articleBody','mixed');
 assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('zx-drafts'))[0].body)===mixed,true);
 const id=await p.evaluate(()=>JSON.parse(localStorage.getItem('zx-drafts'))[0].id);
 await p.goto(o+'/#compose');for(const m of ['mixed','clean','mixed','empty','mixed']){await p.locator('#articleSource').fill(modes[m]);await p.locator('#articlePreview').click();await inspect('#articleProof [data-proof=body]',m);await p.keyboard.press('Escape');}
 assert.equal(await p.evaluate(()=>localStorage.getItem('zx-article-drafts-v1')),null);
 // Missing asset goes through same user reader, without injected app errors or monkeypatched renderer.
 await c.route('**/note-render.js',r=>r.abort());await p.goto(o+'/?renderer-missing#post/'+id);const v=p.locator('#articleBody.source-only');await v.waitFor();const rendererText=await v.evaluate(el=>el.previousElementSibling.innerText);
 assert.match(rendererText,/不可用/);assert.doesNotMatch(rendererText,/131072|128 次|12000|扫描/);assert.equal(await v.textContent()===mixed,true);records.push(['missing renderer',rendererText]);assert.deepEqual(errors,[]);
 console.log('PASS touch/no-hover status transitions, paired limits, scoped reasons and missing asset ('+records.length+' observations)');
}catch(e){records.push(['FAIL',String(e.stack).slice(0,800)]);console.error(String(e.message).slice(0,260));process.exitCode=1;}
finally{await b.close();s.close();fs.writeFileSync(outFile,JSON.stringify(records,null,2)+'\n');}})();
