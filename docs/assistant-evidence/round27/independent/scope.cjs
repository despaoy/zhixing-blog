'use strict';
// Standalone extra cases through real source input. Offsets are normalized UTF-16 units.
module.exports=async({p,w,A,res,before,db,arm,network})=>{
 const go=p.locator('#articleCheckRefs'),status=p.locator('#articleRefStatus'),list=p.locator('#articleRefList'),source=p.locator('#articleSource');await arm(true);
 const run=async(s,cap=100)=>{await source.fill(s);await go.click();await p.waitForFunction(()=>document.getElementById('articleRefStatus')?.textContent&&!/正在/.test(document.getElementById('articleRefStatus').textContent));const r=list.locator('li').filter({has:p.locator('[data-ref-locate]')});const n=await r.count(),recs=[];
 for(let i=0;i<Math.min(n,cap);i++){const row=r.nth(i);await row.locator('[data-ref-locate]').click();const loc=await source.evaluate(e=>({start:e.selectionStart,end:e.selectionEnd,text:e.value.slice(e.selectionStart,e.selectionEnd),scroll:e.scrollTop,active:e===document.activeElement}));loc.kind=await row.getAttribute('data-kind');const def=row.locator('[data-ref-def]');if(await def.count()){await def.click();loc.def=await source.evaluate(e=>[e.selectionStart,e.selectionEnd,e.value.slice(e.selectionStart,e.selectionEnd)]);}recs.push(loc);}
 return {status:await status.innerText(),n,recs};};
 const out=res.matrix={};const simple=(x)=>x.recs.map(z=>z.kind+' '+z.text);const has=(x,q,k)=>x.recs.some(r=>r.text===q&&(!k||r.kind===k));
 const track=async(name,s,fn)=>{const outRow=await run(s);out[name]={status:outRow.status,located:simple(outRow)};fn?.(outRow);};
 await track('explicit','[a](C:/test/a.md) [b](file:///D:/b.md) [c](<\\\\fileserver\\share\\c.png>)',x=>{
 for(const url of ['C:/test/a.md','file:///D:/b.md','\\\\fileserver\\share\\c.png'])A.ok(has(x,url,'local'),JSON.stringify(x));});
 await track('relative-and-fragment','[a](/assets/a.png) ![b](./chart%20Q3.svg) [b](../data.tsv) [c](#结果) [q](?lang=zh)',x=>{for(const url of ['/assets/a.png','./chart%20Q3.svg','../data.tsv','#结果','?lang=zh'])A.ok(has(x,url,'review'),JSON.stringify(x));});
 await track('web-and-nonpublic','[a](https://example.org/fig) [b](https://127.0.0.2/report) [c](https://[::1]/mesh) [d](https://192.168.1.35/x) [e](https://localhost/n) [f](https://10.2.3.4/y)',x=>{A.ok(has(x,'https://example.org/fig','web'));for(const r of x.recs.filter(z=>!z.text.includes('example.org')))A.ok(['local','review'].includes(r.kind),JSON.stringify(r));A.equal(x.n,6);});
 await track('definitions-and-code','```text\n[a]: ./FAKE-IN-FENCE\n```\n\n[初][a] ![再][A]\n\n[a]: ./main.png\n[a]: file:///C:/unused.png\n\n[unused]: ./no-uses.jpg',x=>{
 const uses=x.recs.filter(r=>r.def);A.equal(uses.length,2);for(const r of uses){A.equal(r.def[2],'./main.png');A.equal(r.kind,'review');}A.ok(!simple(x).join('').includes('FAKE-IN-FENCE'));});
 await track('ignored-example-layers',[
 '> ~~~md','> [one](file:///C:/Q1)','> ~~~','',
 '1. 研究步骤','','       [two](./Q2)','',
 '双标记 `` 此处 ` [three](./Q3) ``、跨行 `示例','[four](./Q4)`。','',
 '$\\text{[five](./Q5)}$','$$','\\text{[six](./Q6)}','$$','',
 '![外部示例](https://example.org/seven)'
 ].join('\n'),x=>{A.ok(has(x,'https://example.org/seven','web'));A.equal(x.n,1,JSON.stringify(x));});
 await track('nested-table-multiline-ref',[
 '> [tag]:','>   <./multi first.svg> "标题"','>','> [另见][tag]','',
 '| 左 | 右 |','|---|---|','| [图](./a\\|b.svg) | [图](./a\\|b.svg) |','',
 '[![图](./thumb.png)](https://example.org/paper)'
 ].join('\n'),x=>{const du=x.recs.filter(r=>r.text==='./a\\|b.svg');A.equal(du.length,2);A.ok(du[0].end<du[1].start);A.ok(has(x,'./thumb.png','review'));A.ok(has(x,'https://example.org/paper','web'));const t=x.recs.find(r=>r.def);A.equal(t.def[2],'./multi first.svg');});
 await track('bracket-escape-autolink','\\[literal](./LITERAL) [a](./alpha\\(n\\).png) [b](<./space ok.svg>) <https://example.org/query?q=a#b>',x=>{
 A.ok(!simple(x).join('').includes('LITERAL'));for(const [q,k] of [['./alpha\\(n\\).png','review'],['./space ok.svg','review'],['https://example.org/query?q=a#b','web']])A.ok(has(x,q,k),JSON.stringify(x));});
 // Useful boundaries in exported Markdown: don't equate lack of an actionable Markdown target to a successful URL check.
 await track('html-math-and-malformed','<img src="./html.png">\n\n<span title="[decor](./decor)">x</span>\n\n$$\\text{[math](./math)}$$\n\n[空]() [坏](./unclosed [悬空][UNKNOWN] [足](#)\n\n[ok](https://example.net/report)');
 await track('protocol-relative-percent-ipv6','[v](//assets.example.org/a) [local](//localhost/a) [ipv6](https://[fd00::8]/work) [zone](https://[fe80::1]/work) [v4](https://172.20.1.9/w) [dns](https://lab.local/w) [esc](%43%3A%5Cprivate%5Cx.pdf)');
 const ss=['[首](./top.png)',...Array(190).fill('短中文。'),'[中](./middle.png)',...Array(190).fill('短中文。'),'[尾](./bottom.png)'].join('\n');
 const long=await run(ss);A.equal(long.n,3);A.ok(long.recs[1].scroll>long.recs[0].scroll+300&&long.recs[2].scroll>long.recs[1].scroll+300,JSON.stringify(long));
 out.scrollReveals={recs:long.recs,status:long.status};
 const many=n=>Array.from({length:n},(_,i)=>'[图'+i+'](./img/'+i+'.png)').join('\n');
 for(const n of [400,401]){const v=await run(many(n),0);if(n===400)A.equal(v.n,400);else {A.equal(v.n,0);A.match(v.status,/超过|未完成/);}out['rows'+n]={count:v.n,status:v.status};}
 // Native input fired in the main flow; this separate case bypasses input so the activation-time snapshot check must do the work.
 await run('[旧](./a)');await source.evaluate(e=>e.value='(changed without input)');await list.locator('[data-ref-locate]').first().click();A.equal(await list.locator('[data-ref-locate]').count(),0);out.changedWithoutInput=await status.innerText();
 const overs='头部\n'+('框'.repeat(131100))+'\n[符](file:///C:/end.pdf)';await source.fill(overs);
 await p.locator('#articlePreview').click();const proof=p.locator('[data-proof=body]');A.ok((await proof.innerText()).includes('file:///C:/end.pdf'));await p.locator('#returnToDraft').click();const z=await run(overs);
 // Complete scan OR conspicuous incomplete/refusal; never validly give a green all-clear after a budget stop.
 A.ok(has(z,'file:///C:/end.pdf','local')||(!z.n&&/上限|过长|未完成|未检查|超出|超过/.test(z.status)));out.renderBudget={status:z.status,n:z.n,bytes:Buffer.byteLength(overs)};
 A.deepEqual(await db(p),before);res.calls=await p.evaluate(()=>window.events27);A.deepEqual(res.calls,[]);A.deepEqual(network,[]);await arm(false);
};
