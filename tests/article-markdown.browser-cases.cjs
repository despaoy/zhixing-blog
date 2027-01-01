const {readRaw} = require('./draft-idb-probe.cjs');
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const {createHash} = require('node:crypto');
const title = '前景：椅背与采样', akey = 'zx-article-drafts-v1', nkey = 'zx-drafts';
// Mixed separators, trailing spaces, literal backslashes/indentation, no final newline.
const research = ' \r\n# 复核采样 🌱  \r\n\r\n' + String.raw`行内 $\alpha_i=\frac{1}{n}$。` + '\n\n$$\r\n'
  + String.raw`\sum_{i=1}^{n} x_i^2` + '\r\n$$\r\n\r\n```python\r\nfor x in data:\r\n\tprint(x)  \r\n```\n\n'
  + '| 组别 | 结果 |\n| --- | ---: |\n| 甲 | 0.25 |\r仅限此稿。  ';
const normalized = s => s.replace(/\r\n?/g,'\n');
const article = (id, body, summary) => ({id:'pub-'+id,title,body,summary,category:'观测',revision:1,updated:'2026-12-30'});
const db = [article('red','同名甲稿的唯一正文\n','红组甲稿'), article('blue',research,'蓝组乙稿')];
const stored = page => Promise.all([readRaw(page,akey),readRaw(page,nkey)]);
const button = page => page.getByRole('button',{name:'导出当前正文（Markdown）',exact:true});

module.exports = ({test,assert,getBrowser,getOrigin,note}) => {
  async function setup(t,width,noLocks=false) {
    const origin=getOrigin(),ctx=await getBrowser().newContext({viewport:{width,height:800},acceptDownloads:true});
    t.after(()=>ctx.close());
    const denied=[];
    await ctx.route(/^https?:/, route=>{
      const r=route.request(); if(new URL(r.url()).origin===origin && r.method()==='GET')return route.continue();
      denied.push([r.method(),r.url()]);return route.abort();
    });
    if(noLocks) await ctx.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined}));
    const p=await ctx.newPage();await p.goto(origin);
    const initial=[JSON.stringify({version:1,articles:db}), JSON.stringify([{...note('local-only','私人笔记-不要分享'),body:'私人观察-不要分享'}])];
    await p.evaluate(([a,n,data])=>{localStorage.setItem(a,data[0]);localStorage.setItem(n,data[1]);},[akey,nkey,initial]);
    await p.getByRole('link',{name:'文章草稿',exact:true}).click();
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zx-md-'));
    t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
    return {p,ctx,origin,initial,denied,dir};
  }
  async function exported(t,f,expected,filename,stage) {
    const {p,dir}=f, action=button(p);
    // Check accessibility at real CSS viewport widths, not with force:true.
    await action.scrollIntoViewIfNeeded();
    assert.ok(await action.evaluate(e=>{const box=e.getBoundingClientRect();return box.width>0&&box.left>=0&&box.right<=innerWidth&&document.documentElement.scrollWidth<=innerWidth;}));
    const prompts=[], dismiss=dialog=>{prompts.push(dialog.type());return dialog.dismiss();};
    p.on('dialog',dismiss);
    let d;
    try{[d]=await Promise.all([p.waitForEvent('download',{timeout:5000}),action.click()]);}
    finally{p.off('dialog',dismiss);}
    assert.deepEqual(prompts,[],'a download is not a departure');
    assert.equal(d.suggestedFilename(),filename);
    assert.equal(filename,path.basename(filename));
    // Save different versions in separate directories (a user may choose the same
    // filename twice). Read real downloaded files; no Blob/anchor interception.
    const folder=fs.mkdtempSync(path.join(dir,'v-')), file=path.join(folder,d.suggestedFilename());
    await d.saveAs(file); assert.equal(await d.failure(),null);
    const bytes=fs.readFileSync(file); assert.deepEqual(bytes,Buffer.from(expected,'utf8'));
    assert.equal(bytes.toString('utf8'),expected);
    t.diagnostic(JSON.stringify({stage,filename,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')}));
  }
  for(const width of [1280,320]) test('article markdown: exact current manuscript and same-title isolation at '+width+'px',async t=>{
    const f=await setup(t,width), {p,initial,denied}=f;
    await p.getByRole('link').filter({hasText:'红组甲稿'}).click();
    await exported(t,f,db[0].body,title+'.md','first same-title record');
    await p.getByRole('link',{name:'← 返回文章草稿箱'}).click();
    await p.getByRole('link').filter({hasText:'蓝组乙稿'}).click();
    assert.equal(await p.locator('#articleSource').inputValue(),normalized(research));
    assert.match(await p.locator('#markdownHelp').innerText(),/当前编辑框.*尚未保存.*不写入/);
    await exported(t,f,research,title+'.md','same title, mixed saved separators');
    await p.locator('#articleTitle').fill('论文:甲/乙?');
    await exported(t,f,research,'论文-甲-乙-.md','only title changed, original separators');
    const current=normalized(research)+'\n\n尚未入库的复核结果。  \n\n';
    await p.locator('#articleSource').fill(current);
    await exported(t,f,current,'论文-甲-乙-.md','current edits, terminal blank lines');
    assert.deepEqual(await stored(p),initial); assert.equal(await p.locator('#articleSource').inputValue(),current);
    // Markdown is not a save. The separate whole-library backup still refuses dirty input,
    // and attempting to leave still asks for native confirmation. Stay retains input.
    await p.locator('#articleExport').click();assert.match(await p.locator('#articleBackupError').innerText(),/未保存.*未生成备份/);
    const cdp=await p.context().newCDPSession(p);
    try{await Promise.all([p.waitForEvent('dialog',{timeout:5000}).then(async d=>{assert.equal(d.type(),'beforeunload');await d.dismiss();}),cdp.send('Page.reload')]);}finally{await cdp.detach();}
    assert.equal(await p.locator('#articleSource').inputValue(),current);
    assert.deepEqual(await stored(p),initial);assert.deepEqual(denied,[]);
  });
  test('article markdown: new, unsaved, Windows-safe filenames; no write lock needed',async t=>{
    const f=await setup(t,320,true),{p,initial,denied}=f;await p.getByRole('link',{name:'＋ 新建文章草稿'}).click();
    const body='不带标题行，也不补结尾换行。';await p.locator('#articleSource').fill(body);
    const fields=p.locator('#articleTitle');
    for(const [input,expected] of [ ['', '无标题草稿'],['...  ','无标题草稿'],['CON','_CON'],['aux .结果','_aux .结果'],['lPt².txt','_lPt².txt'],['CONOUT$','_CONOUT$'],['课题<>:"/\\|?*汇总... ','课题-汇总'],['文'.repeat(59)+'🪴'+'末'.repeat(10),'文'.repeat(59)] ]){
      await fields.fill(input);await exported(t,f,body,expected+'.md','filename');
      assert.equal(await fields.inputValue(),input); assert.deepEqual(await stored(p),initial);
    }
    await p.locator('#articleSave').click();await p.locator('#studioError').filter({hasText:'Web Locks'}).waitFor();
    await exported(t,f,body,'文'.repeat(59)+'.md','after refused save');
    assert.match(await p.locator('#studioError').innerText(),/Web Locks/);assert.deepEqual(await stored(p),initial);assert.deepEqual(denied,[]);
  });
  test('article markdown: another tab changes the opened draft; download keeps this edit and the conflict warning',async t=>{
    const f=await setup(t,1280),{p,ctx,origin,denied}=f;await p.getByRole('link').filter({hasText:'蓝组乙稿'}).click();
    await p.locator('#articleSource').fill('本页未保存的版本\n');
    const other=await ctx.newPage();await other.goto(origin+'/#compose/pub-blue');await other.locator('#articleSource').fill('另一页已保存的版本');
    await other.locator('#articleSave').click();await other.locator('#studioStatus').filter({hasText:'已保存到当前入口'}).waitFor();
    const before=await stored(other);assert.equal(JSON.parse(before[0]).articles[0].body,'另一页已保存的版本');
    await p.locator('#studioError').filter({hasText:'其他标签页'}).waitFor();
    await exported(t,f,'本页未保存的版本\n',title+'.md','stale editor');
    assert.match(await p.locator('#studioError').innerText(),/其他标签页/);
    assert.deepEqual(await stored(other),before);assert.deepEqual(denied,[]);
  });
  test('article markdown: do not silently replace malformed UTF-16 on UTF-8 export',async t=>{
    const f=await setup(t,1280),{p,initial}=f;
    const bad=article('surrogate','原文\ud800保存','历史稿含孤立代理项');
    const raw=JSON.stringify({version:1,articles:[bad]});await p.evaluate(([k,v])=>localStorage.setItem(k,v),[akey,raw]);
    await p.reload();await p.getByRole('link').filter({hasText:bad.summary}).click();
    const downloads=[];p.on('download',d=>downloads.push(d.suggestedFilename()));await button(p).click();
    assert.match(await p.locator('#studioStatus').innerText(),/无法无损导出/);assert.deepEqual(await stored(p),[raw,initial[1]]);
    await p.locator('#articleSource').fill('修订后');await exported(t,f,'修订后',title+'.md','valid current field');
    assert.deepEqual(downloads,[title+'.md']);assert.deepEqual(await stored(p),[raw,initial[1]]);
  });
  test('article markdown: empty draft reports no download; nonempty whitespace is exact source',async t=>{
    const f=await setup(t,320),{p,initial,denied}=f;
    await p.getByRole('link',{name:'＋ 新建文章草稿'}).click();
    const names=[];p.on('download',d=>names.push(d.suggestedFilename()));
    await button(p).click();assert.match(await p.locator('#studioStatus').innerText(),/没有正文/);
    const whitespace='  \n\n\t ';await p.locator('#articleSource').fill(whitespace);
    await exported(t,f,whitespace,'无标题草稿.md','whitespace only');
    assert.deepEqual(names,['无标题草稿.md']);assert.deepEqual(await stored(p),initial);assert.deepEqual(denied,[]);
  });
  test('article markdown: a real download does not cancel or apply an article JSON import preview',async t=>{
    const f=await setup(t,320),{p,initial,denied}=f;
    await p.getByRole('link').filter({hasText:'蓝组乙稿'}).click();
    // Hash navigation can finish updating the URL before the app mounts the
    // editor. Both the old list and the new editor contain #articleImport;
    // file selection must belong to this exact draft, not the departed list.
    await p.waitForURL(/#compose\/pub-blue$/);
    const editor=p.locator('.studio-page:has(#articleForm)');
    await editor.locator('#articleSource').waitFor();
    assert.equal(await editor.locator('#articleSummary').inputValue(),'蓝组乙稿');
    assert.equal(await editor.locator('#articleSource').inputValue(),normalized(research));
    const incoming=article('green','待确认导入的另一篇','绿组');
    const file={format:'zhixing.article-drafts',version:1,articles:[incoming]};
    await editor.locator('#articleImport').setInputFiles({name:'green.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
    const counts=editor.locator('#articleBackupStatus');
    try{await counts.filter({hasText:'预计新增 1 篇'}).waitFor();}
    catch(e){
      t.diagnostic(JSON.stringify(await p.evaluate(()=>({hash:location.hash,editor:!!document.querySelector('#articleForm'),
        status:document.querySelector('#articleBackupStatus')?.textContent,error:document.querySelector('#articleBackupError')?.textContent,
        controlsHidden:document.querySelector('#articleImportControls')?.hidden}))));
      throw e;
    }
    const before=await counts.innerText();
    await exported(t,f,research,title+'.md','while JSON import preview pending');
    assert.equal(await counts.innerText(),before);
    const apply=editor.locator('#articleImportApply');
    assert.ok(await apply.isVisible());assert.deepEqual(await stored(p),initial);
    await apply.click();await counts.filter({hasText:'导入完成'}).waitFor();
    const after=await stored(p);assert.deepEqual(JSON.parse(after[0]).articles,[incoming,...db]);
    assert.equal(after[1],initial[1]);assert.deepEqual(denied,[]);
  });
};
