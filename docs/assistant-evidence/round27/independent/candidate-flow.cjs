'use strict';
// Assert locate against the original normalized textarea, not URL lookup against displayed text.
module.exports=async ({p,origin,w,md,normal,A,res,before,db,download,arm,network,errors,forbidden,sha,marker})=>{
 A.ok(before[1]?.includes(marker),'separate synthetic private note must exist');
 const check=p.locator('#articleCheckRefs'),status=p.locator('#articleRefStatus'),list=p.locator('#articleRefList'),source=p.locator('#articleSource');
 async function scan(){ await check.focus();await p.keyboard.press('Enter');await status.waitFor();await p.waitForFunction(()=>{const t=document.getElementById('articleRefStatus');return t&&t.textContent&&!/正在/.test(t.textContent)}); }
 async function selection(b){await b.focus();await p.keyboard.press('Enter');return source.evaluate(e=>({start:e.selectionStart,end:e.selectionEnd,text:e.value.slice(e.selectionStart,e.selectionEnd),active:e===document.activeElement,inView:e.getBoundingClientRect().bottom>0&&e.getBoundingClientRect().top<innerHeight,hscroll:document.documentElement.scrollWidth-innerWidth}));}
 const matched=(loc,expected,piece=expected)=>{
  const start=normal.indexOf(expected); A.ok(start>=0,expected);
  A.ok(loc.start < start+expected.length && loc.end > start && loc.text.includes(piece),JSON.stringify({expected,piece,loc}));
  A.ok(loc.active&&loc.inView&&loc.hscroll<=0,JSON.stringify(loc));
 };
 const getRows=async()=>{const rr=list.locator('li').filter({has:p.locator('[data-ref-locate]')});return rr;};
 await p.locator('#articlePreview').click();
 const preview=p.locator('#articleProof[open] [data-proof=body]');A.equal(await preview.locator('img').count(),0);A.equal(await preview.locator('pre code').count(),2);A.equal(await p.locator('#articleProof #articleCheckRefs').count(),0);await p.locator('#returnToDraft').click();
 const unchanged=await download(p,'#articleMarkdown');A.deepEqual(unchanged,Buffer.from(md));res.unchangedExportSHA256=sha(unchanged);
 await arm(true);await scan();const rr=await getRows(),n=await rr.count();A.equal(n,15,'exact fixture: 15 source uses/definitions; no examples');res.initialStatus=await status.innerText();
 const records=[];
 for(let i=0;i<n;i++){
 const r=rr.nth(i),b=r.locator('[data-ref-locate]');const hit=await selection(b);
 const cls=await r.getAttribute('data-kind')||await b.getAttribute('data-kind'), ms={...hit,kind:cls,label:await r.innerText()};
 const def=r.locator('[data-ref-def]');if(await def.count())ms.def=await selection(def);records.push(ms);
 }
 // A real locate control, on its own keyboard event, must return to the exact occurrence
 // in the editor. If the product points at a narrower source range, overlap and marker
 // inside the unique syntactic occurrence are enough; both duplicate ranges are checked.
 function find(expected,kind,piece,from=0){
 const start=normal.indexOf(expected,from);A.ok(start>=0,expected);
 const hits=records.filter(z=>z.kind===kind&&z.start<start+expected.length&&z.end>start);
 A.ok(hits.length,JSON.stringify({missing:{expected,start,kind},records}));
 const h=hits[0];A.ok(h.text.length>0&&h.active&&h.inView&&h.hscroll<=0);
 if(piece)A.ok(h.text.includes(piece),JSON.stringify({expected,piece,h}));
 return h;
 }
 const expected=[
 ['[本机](<C:\\Research\\group one\\only.pdf>)','local','only.pdf'],
 ['[文件](file:///C:/Research/paper.pdf)','local','paper.pdf'],
 ['[共享](<\\\\nas\\team\\asset.csv>)','local','asset.csv'],
 ['![几何图](../figs/a%20b.png "合成图")','review','a%20b.png'],
 ['[同页](#结果)','review','#结果'],
 ['[公开](https://example.org/paper?v=2#fig)','web','example.org'],
 ['[路径转义](./data/a\\(b\\).pdf)','review','a\\(b\\)'],
 ['[站点根](/assets/cover.png)','review','/assets/cover.png'],
 ['[内部](https://192.168.4.1/archive)','review','192.168.4.1']
 ];
 for(const row of expected)find(...row);
 // Localhost may be classified local or manual; it must never be presented as a normal external reference.
 {const target='[指回环](https://127.0.0.1/sample)',off=normal.indexOf(target);A.ok(records.some(h=>['local','review'].includes(h.kind)&&h.start<off+target.length&&h.end>off));}
 for(const label of ['[两处][figure]','![另一次][FIGURE]']){
 const h=find(label,'review');A.ok(h.def,'used reference missing definition locate');matched(h.def,'[figure]: diagrams/fig(1).svg "标题"','diagrams/fig(1).svg');
 }
 const dupe='[双份](./dup.png)',first=find(dupe,'review'),second=find(dupe,'review',null,normal.indexOf(dupe)+dupe.length);
 A.notEqual(first.start,second.start);A.ok(first.end<=second.start);
 for(const h of records) for(const s of ['not-real','in-fence','fenced.txt','in-code','in-math','in-equation']){
 A.ok(!h.text.includes(s),'example reported '+s);
 }
 A.equal(await list.locator('a[href],img,iframe,object,embed,script').count(),0);
 res.reported=records.map(h=>({kind:h.kind,range:[h.start,h.end],piece:h.text,definition:h.def?[h.def.start,h.def.end]:undefined}));
 const raw=await db(p);A.deepEqual(raw,before);A.equal(await source.inputValue(),normal);
 // Edit via native selected range; no saving or reopening. The previous result must no longer navigate.
 const r=rr.nth(records.indexOf(first));await selection(r.locator('[data-ref-locate]'));
 // Replace only marker based on measured selection so the fixture remains valid even where link syntax was selected.
 const replacement=first.text.replace('./dup.png','https://example.org/fixed.png');A.notEqual(replacement,first.text);
 await p.keyboard.insertText(replacement);const edited=await source.inputValue();A.notEqual(edited,normal);
 A.equal(await list.locator('[data-ref-locate]:enabled').count(),0,'previous offsets stale after edit');
 res.staleStatus=await status.innerText();await scan();const rer=await getRows();const post=[];
 for(let i=0;i<await rer.count();i++){
 const thisRow=rer.nth(i),s=await selection(thisRow.locator('[data-ref-locate]'));post.push({text:s.text,kind:await thisRow.getAttribute('data-kind')});
 }A.equal(post.filter(z=>z.text.includes('./dup.png')).length,1);
 A.equal(post.filter(z=>z.text.includes('example.org/fixed.png')&&z.kind==='web').length,1);
 A.deepEqual(await db(p),before);res.editedStatus=await status.innerText();
 res.auditOnlyCalls=await p.evaluate(()=>window.events27);A.deepEqual(res.auditOnlyCalls,[]);A.deepEqual(network,[]);res.networkRequests=network.length;await arm(false);
 A.deepEqual(await download(p,'#articleMarkdown'),Buffer.from(edited));res.unsavedExportBytes=Buffer.byteLength(edited);A.deepEqual(await db(p),before);
 // JSON is only saved content. Dirty editor refusal is an existing safety contract, not a disablement of export.
 await p.locator('#articleExport').click();A.match(await p.locator('#articleBackupError').innerText(),/未保存/);
 await p.getByRole('link',{name:'← 返回文章草稿箱'}).click();
 const j=JSON.parse((await download(p,'#articleExport')).toString());A.equal(j.articles.length,1);A.equal(j.articles[0].body,md);A.ok(!JSON.stringify(j).includes(marker));A.deepEqual(await db(p),before);
 res.savedJsonBytes=Buffer.byteLength(j.articles[0].body);res.savedBodySHA256=sha(j.articles[0].body);
 await p.getByRole('link',{name:'文章',exact:true}).click();await p.locator('#posts .post').first().waitFor();A.equal(await p.locator('body').innerText().then(t=>t.includes(marker)||t.includes('合成审核稿-27')),false);
 await p.locator('#posts a.post').first().click();await p.locator('.article-body').first().waitFor();A.equal(await p.locator('#articleRefList,#articleCheckRefs').count(),0);A.ok(!(await p.locator('body').innerText()).includes('only.pdf'));
 await p.getByRole('link',{name:'私人笔记',exact:true}).click();await p.locator('#posts a.post').filter({hasText:marker}).waitFor();A.equal(await p.locator('#articleRefList,#articleCheckRefs').count(),0);
 await p.goto(p.url().split('#')[0]+'#write');await p.locator('#body').waitFor();A.equal(await p.locator('#articleRefList,#articleCheckRefs').count(),0);
 res.publicAndNoteNoAudit=true;A.deepEqual(forbidden,[]);A.deepEqual(errors,[]);
};
