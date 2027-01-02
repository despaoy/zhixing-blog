// Real Chromium PDF compositor; print dialog buttons/printers are an OS acceptance step.
'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const {readRaw,writeRaw}=require('./draft-idb-probe.cjs');
const appSource=fs.readFileSync(path.join(__dirname,'../dist/app.js'),'utf8');
const key='zx-article-drafts-v1',versionKey='zx-article-versions-v1',priv='zx-drafts';
const sentence='跨页核对观察数据与原始记录，保持样本顺序，逐段比较各组测量结果。';
const runs=Array.from({length:72},(_,i)=>'ROW'+String(i+1).padStart(3,'0')+' '+sentence+sentence);
const wide=Array(39).fill('x_{12}').join('+')+'+Z_{37}';
const code='const STARTCODE37 = "'+'ab'.repeat(116)+'ENDCODE37";';
const tall=String.raw`\begin{matrix}`+Array(60).fill('y').join(String.raw`\\`)+String.raw`\end{matrix}`;
const codeLines=Array.from({length:85},(_,i)=>'// LINE'+String(i).padStart(3,'0')+' '+(i===84?'LASTCODE37':'逐行复核'));
const tableRows=Array.from({length:80},(_,i)=>'| 组 '+i+' | TABLE'+String(i).padStart(3,'0')+' | 复测 |');
const flow='FLOWSTART37'+sentence.repeat(55)+'FLOWMID37'+sentence.repeat(55)+'FLOWEND37';
const source=['## 观测方法','',...runs.map(s=>s+'\n'),flow,'','## 可复算结果','',
  '~~~javascript',code,...codeLines,'~~~','','短式 $x_i^2$。','','$$',wide,'$$','',
  '$$',tall,'$$','','| 量 | RECORDHEADER37 | 结论 |','|:---|:---|---:|','| A37 | TABLEBEGIN37 | **稳定** |',...tableRows,'| 窄列 | $'+wide+'+Q_{37}$ | CELLFORM37 |','| B37 | TABLEEND37 | 可复核 |','',
  '|甲|乙|丙|丁|戊|己|庚|','|-|-|-|-|-|-|-|','|一|二|三|四|五|六|WIDEEND37|','',
  '![缺图说明：校准仪器](https://invalid.example/never37.png)','','最后一段 ENDARTICLE37'].join('\n');
const article={id:'pub-selected',title:'中文试验手记',category:'研究记录',summary:'用于校审的合成稿',body:'SAVEDBASE37',revision:2,updated:'2027-01-02'};
const banned=['SAVEDBASE37','OTHERDRAFT37','PRIVATE37','HISTORY37','我的壁纸','返回编辑','稍后阅读','复制代码','文章草稿箱','个人博客 /'];
module.exports=({test,assert,getBrowser,getOrigin,note})=>{
  async function setup(t,width=320){
    const origin=getOrigin(),ctx=await getBrowser().newContext({viewport:{width,height:780},serviceWorkers:'block'});t.after(()=>ctx.close());
    const p=await ctx.newPage(),attempts=[],errs=[];p.on('pageerror',e=>errs.push(e.message));
    await ctx.addInitScript(()=>{if(!localStorage.getItem('zx-wall-state'))localStorage.setItem('zx-wall-state',JSON.stringify({id:'manga',auto:false}));});
    await ctx.route('**/*',async r=>{
      const q=r.request(),u=new URL(q.url());
      if(u.origin!==origin||u.search||q.method()!=='GET'||q.postData()!==null){attempts.push(q.method()+' '+q.url());return r.abort();}
      if(u.pathname==='/app.js'){
        const pub={...note('review37',article.title),category:article.category,summary:article.summary,body:source};delete pub.local;
        return r.fulfill({contentType:'text/javascript; charset=utf-8',body:appSource.replace('const categories=',()=>'initial.unshift('+JSON.stringify(pub)+');\nconst categories=')});
      }
      return r.continue();
    });
    await p.goto(origin);const twin={...article,id:'pub-other',body:'OTHERDRAFT37'};
    await writeRaw(p,key,JSON.stringify({version:1,articles:[article,twin]}));
    await writeRaw(p,priv,JSON.stringify([note('local-hidden','PRIVATE37')]));
    await writeRaw(p,versionKey,JSON.stringify({version:1,rows:[{id:'v-paper',source:article.id,revision:2,created:'2027-01-02T00:00:00.000Z',note:'HISTORY37',fields:{title:article.title,category:'',summary:'',body:'HISTORY37'}}]}));
    t.after(()=>{assert.deepEqual(errs,[]);assert.deepEqual(attempts,[]);});
    return {p,url:h=>origin+'/#'+h};
  }
  const snap=async p=>Promise.all([readRaw(p,key),readRaw(p,priv),readRaw(p,versionKey),p.evaluate(()=>[location.href,history.length,JSON.stringify(history.state),JSON.stringify({...localStorage})])]);
  // Capture the actual beforeprint tree during Page.printToPDF, not a second
  // implementation. A screen snapshot or emulateMedia('print') alone is not a PDF.
  async function pdf(p,t,name,draft){
    await p.evaluate(()=>{addEventListener('beforeprint',()=>{
      const sheet=document.getElementById('articlePrintSheet'),body=sheet?.querySelector('.print-body');
      window.paper=sheet?{text:sheet.textContent,code:body.querySelector('pre code')?.textContent,tex:[...body.querySelectorAll('.print-tex')].map(e=>e.textContent),
        math:body.querySelectorAll('math').length,source:body.classList.contains('print-source'),interactive:sheet.querySelectorAll('button,input,textarea,nav,dialog,iframe,img').length}:null;
    },{once:true});});
    const buffer=await p.pdf({preferCSSPageSize:true,printBackground:true,displayHeaderFooter:false});
    const raw=buffer.toString('latin1'),pages=(raw.match(/\/Type\s*\/Page\b/g)||[]).length;
    assert.ok(raw.startsWith('%PDF-'));assert.ok(pages>=1);
    const box=/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)/.exec(raw);
    assert.ok(box&&Math.abs(595.28-Number(box[1]))<2&&Math.abs(841.89-Number(box[2]))<2,'A4 MediaBox');
    if(process.env.ARTICLE_PRINT_EVIDENCE)fs.writeFileSync(path.join(process.env.ARTICLE_PRINT_EVIDENCE,name+'.pdf'),buffer);
    const paper=await p.evaluate(()=>window.paper);
    assert.equal(await p.locator('#articlePrintSheet').count(),0,'afterprint cleared disposable copy');
    if(draft!==null){
      assert.ok(pages>=3&&pages<16,'multipage A4');assert.ok(paper.text.includes(draft?'本机文章草稿 · 未发布':'公开文章'));
      assert.equal(paper.interactive,0);assert.equal(paper.source,false);assert.equal(paper.math,1);assert.equal(paper.code,[code,...codeLines,''].join('\n'));
      assert.equal(paper.tex.length,3);assert.ok(paper.tex.some(s=>s.endsWith(wide)));assert.ok(paper.tex.some(s=>s.endsWith(tall)));assert.ok(paper.tex.some(s=>s.endsWith('+Q_{37}')));for(const s of banned)assert.ok(!paper.text.includes(s),s);
      // Poppler is optional for local Windows Node runs. The evidence run has
      // it installed and also inspects each page's physical glyph boxes + pixels.
      const extracted=cp.spawnSync('pdftotext',['-layout','-','-'],{input:buffer,maxBuffer:8*1024*1024});
      if(!extracted.error){
        assert.equal(extracted.status,0);const text=extracted.stdout.toString('utf8').replace(/\s/g,'');
        for(const run of runs)assert.ok(text.includes(run.slice(0,6)),run.slice(0,6));
        for(const s of [article.title,'观测方法',code,'TABLEBEGIN37','TABLEEND37','LASTCODE37','FLOWEND37','CELLFORM37',wide+'+Q_{37}',tall,'WIDEEND37','缺图说明：校准仪器','ENDARTICLE37',
                          draft?'本机文章草稿·未发布':'公开文章'])assert.ok(text.includes(s.replace(/\s/g,'')),s);
        for(const s of banned)assert.ok(!text.includes(s.replace(/\s/g,'')),s);
        const xs=extracted.stdout.toString('utf8').split('\f');if(!xs.at(-1).trim())xs.pop();assert.equal(xs.length,pages);assert.ok(xs.every(x=>x.trim().length>0));
        const pageOf=s=>xs.findIndex(x=>x.includes(s));
        for(const [a,b] of [['FLOWSTART37','FLOWEND37'],['LINE000','LASTCODE37'],['TABLEBEGIN37','TABLEEND37']]){assert.ok(pageOf(a)>=0&&pageOf(a)<pageOf(b),a+' actually spans a page break');}
        assert.ok(xs.filter(x=>x.includes('RECORDHEADER37')).length>=2,'repeated table headings');
      }else assert.equal(extracted.error.code,'ENOENT');
    }
    if(draft===null){
      assert.equal(pages,1);assert.equal(paper,null);
      const x=cp.spawnSync('pdftotext',['-','-'],{input:buffer});
      if(!x.error){assert.equal(x.status,0);const printed=x.stdout.toString('utf8').replace(/\s/g,'');assert.ok(printed.includes('请先打开一篇公开文章'));for(const s of banned)assert.ok(!printed.includes(s.replace(/\s/g,'')),s);}
    }
    t.diagnostic(name+': actual Chromium PDF, '+pages+' pages, '+buffer.length+' bytes');return paper;
  }
  // Test the accessible print entry calling the native hook without opening an
  // unattended system dialog. The next step independently generates PDF bytes.
  async function button(p){
    const btn=p.getByRole('button',{name:'打印 / 另存 PDF',exact:true});
    await btn.waitFor();let tabs=0;while(++tabs<=45&&!(await btn.evaluate(e=>document.activeElement===e)))await p.keyboard.press('Tab');
    assert.ok(tabs<=45,'Tab reaches the action');assert.ok(await btn.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&document.activeElement===e}));
    await p.evaluate(()=>{window.__calls37=0;window.print=()=>{++window.__calls37;};});
    await btn.press('Enter');assert.equal(await p.evaluate(()=>__calls37),1);
  }
  test('article print: public reader at 320px; real multipage A4 and stable reading position',async t=>{
    const {p,url}=await setup(t);await p.goto(url('post/review37'));await button(p);
    await p.locator('#articleBody p').nth(33).scrollIntoViewIfNeeded();const state=await snap(p),y=await p.evaluate(()=>scrollY);assert.ok(y>100);
    await pdf(p,t,'public-a4',false);
    assert.deepEqual(await snap(p),state);assert.ok(Math.abs((await p.evaluate(()=>scrollY))-y)<=1);
  });
  test('article print: dirty same-title selection, real draft PDF and cancel return to exact original Markdown',async t=>{
    const {p,url}=await setup(t,320);await p.goto(url('compose/'+article.id));
    const field=p.locator('#articleSource');await field.fill(source);await field.evaluate(e=>{e.setSelectionRange(77,93,'backward');e.scrollTop=31;});
    await p.locator('#articlePreview').click();await button(p);const dlg=p.locator('#articleProof');
    await dlg.evaluate(e=>{e.scrollTop=1632;});const y=await dlg.evaluate(e=>e.scrollTop),f=await field.evaluate(e=>[e.selectionStart,e.selectionEnd,e.selectionDirection,e.scrollTop]);assert.ok(y>500);
    const before=await snap(p);await pdf(p,t,'unpublished-a4',true);
    assert.deepEqual(await snap(p),before);assert.equal(await dlg.evaluate(e=>e.open),true);assert.equal(await dlg.evaluate(e=>e.scrollTop),y);
    await p.keyboard.press('Escape');await dlg.waitFor({state:'hidden'});assert.equal(await field.inputValue(),source);
    assert.deepEqual(await field.evaluate(e=>[e.selectionStart,e.selectionEnd,e.selectionDirection,e.scrollTop]),f);
    const [dl]=await Promise.all([p.waitForEvent('download'),p.locator('#articleMarkdown').click()]);assert.deepEqual(fs.readFileSync(await dl.path()),Buffer.from(source));
    await field.fill(source+'\n接着写。');await p.locator('#articlePreview').click();assert.ok((await dlg.innerText()).includes('接着写。'));assert.deepEqual(await snap(p),before);
  });
  test('article print: saved proof prints math headers once and header-only wide tables legibly',async t=>{
    const {p,url}=await setup(t,1280),names=Array.from({length:75},(_,i)=>'HEADER'+String(i).padStart(3,'0')+'X');
    const table=(head,rows)=>[head.map(x=>'|'+x).join('')+'|',head.map(()=>'|---').join('')+'|',...rows].join('\n');
    const body=table(['$g_{42}$','B','C','D','E','F','G'],['|VALUEHEAD37|2|3|4|5|6|7|'])+'\n\n'+table(names,[]);
    await writeRaw(p,key,JSON.stringify({version:1,articles:[{...article,body}]}));await p.goto(url('compose/'+article.id));
    await p.locator('#articlePreview').click();await p.evaluate(()=>window.addEventListener('beforeprint',()=>{
      const r=document.querySelector('#articlePrintSheet');window.edge37=[r.querySelectorAll('.print-records').length,r.querySelectorAll('math').length,r.textContent.includes('本机文章草稿 · 未发布')];
    },{once:true}));const output=await p.pdf({preferCSSPageSize:true,displayHeaderFooter:false});
    assert.deepEqual(await p.evaluate(()=>window.edge37),[2,1,true]);
    const x=cp.spawnSync('pdftotext',['-layout','-','-'],{input:output});if(!x.error){
      assert.equal(x.status,0);const printed=x.stdout.toString('utf8').replace(/\s/g,'');for(const h of [...names,'VALUEHEAD37'])assert.equal(printed.split(h).length-1,1,h);
      assert.ok(!printed.includes('g_{42}'),'no hidden annotation emitted alongside formatted label');
    }
    if(process.env.ARTICLE_PRINT_EVIDENCE)fs.writeFileSync(path.join(process.env.ARTICLE_PRINT_EVIDENCE,'table-headers-a4.pdf'),output);
  });
  test('article print: ineligible scopes fail closed; oversize body prints all raw source',async t=>{
    const {p,url}=await setup(t,1280);
    for(const route of ['notebook','post/local-hidden','studio','compose/'+article.id]){
      await p.goto(url(route));await p.locator('#content h2').first().waitFor();assert.equal(await p.getByRole('button',{name:'打印 / 另存 PDF'}).count(),0);
      await p.evaluate(()=>dispatchEvent(new Event('beforeprint')));assert.equal(await p.locator('#articlePrintSheet').count(),0);
    }
    const big='STARTSOURCE37\n'+'x'.repeat(131072)+'\nENDSOURCE37';
    await p.locator('#articleSource').fill(big);await p.locator('#articlePreview').click();
    await p.evaluate(()=>dispatchEvent(new Event('beforeprint')));const raw=p.locator('#articlePrintSheet .print-source');assert.equal(await raw.textContent(),big);
    assert.ok((await p.locator('#articlePrintSheet header').textContent()).includes('完整 Markdown'));
    await p.evaluate(()=>dispatchEvent(new Event('afterprint')));assert.equal(await p.locator('#articlePrintSheet').count(),0);
    await p.keyboard.press('Escape');await p.goto(url('post/review37'));await p.locator('#wallSettings').click();await p.locator('#wallDialog[open]').waitFor();
    assert.equal(await pdf(p,t,'nonarticle-safe',null),null);
  });
};
