#!/usr/bin/env python3
"""Mutate isolated copies one at a time; production checkout never receives a mutation."""
import argparse, json, shutil, tempfile
import review as r
a=argparse.ArgumentParser();a.add_argument('--dist',required=True,type=r.P);a.add_argument('--chrome',type=r.P,required=True);a.add_argument('--out',required=True,type=r.P);o=a.parse_args()
chapter='reading-chapters.js';app='app.js'
rows=[
 ('post-Prism DOM loses NBSP',chapter,'await writeText(payloads[i])','await writeText(code.textContent)','320','clipboard mismatch'),
 ('trimEnd removes trailing whitespace/newlines',chapter,'await writeText(payloads[i])','await writeText(payloads[i].trimEnd())','320','clipboard mismatch'),
 ('first block used instead of clicked neighbor',chapter,'await writeText(payloads[i])','await writeText(payloads[0])','1280','clipboard mismatch'),
 ('read-only recovery grabs post-Prism DOM',chapter,'field.value=payloads[i]','field.value=code.textContent','no','manual not current full logical code'),
 ('remove write exclusion',chapter,'if(copying)return "busy"','if(false)return "busy"','code-chapter','clipboard mismatch'),
 ('remove generation check across chapter/code',chapter,'return ticket===generation?result:"stale"','return result','chapter-code','stale success on either component'),
 ('report success without a recipient thenable',chapter,'if(write && typeof write.then==="function"){await write;result="copied";}','if(true){await write;result="copied";}','void','已复制'),
 ('left focus alone shows textarea inside live article drag','note-render.css','.code-tools:not(:focus-within) .code-manual { display:none }','.code-tools:not(:focus-within) .code-manual { display:block }','pointer320','late denial changed selected text'),
 ('check selection endpoints only, missing whole-document Ctrl+A',chapter,'sel.getRangeAt(0).intersectsNode(body)','(body.contains(sel.anchorNode)||body.contains(sel.focusNode))','selectAll320','Ctrl+A whole-document selection stolen'),
 ('expose controls in private proofs',app,'codeBlocks=publicArticle?[]:undefined','codeBlocks=[]','private','AssertionError'),
]
base=json.loads((r.P(__file__).resolve().parent/'baseline.json').read_text())['evidence']
with tempfile.TemporaryDirectory(prefix='round26-mut-') as tmp,r.sync_playwright() as pw:
    br=pw.chromium.launch(executable_path=str(o.chrome.resolve()),args=['--disable-dev-shm-usage']);results=[]
    for i,(name,file,old,new,case,why) in enumerate(rows):
        d=r.P(tmp)/str(i);shutil.copytree(o.dist.resolve(),d);f=d/file;s=f.read_text()
        assert s.count(old)==1,(name,s.count(old));f.write_text(s.replace(old,new))
        with r.serve(d) as site: checked=r.read_all(br,site,base,{case})
        err=checked['failed'].get(case,'')
        assert why in err,(name,why,err)
        results.append({'mutation':name,'case':case,'file':file,'before':old,'after':new,'rejected':True,'expectedReason':why,'error':err[:350]})
    br.close()
out={'browser':br.version,'dist':r.manifest(o.dist),'rejected':len(results),'cases':results}
o.out.write_text(json.dumps(out,indent=2,ensure_ascii=False)+'\n')
