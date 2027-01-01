"""Deliberate functional regressions in ephemeral copies; no external traffic or private data.
Each copy must fail an expected black-box assertion, NOT initialization/timeouts. Run with:
CHROMIUM_PATH=... python negative.py /path/to/dist result.json"""
import json, os, pathlib, shutil, subprocess, sys, tempfile
P=pathlib.Path
ORACLE=P(__file__).parent/'review.py'
mutations=[
 ('combine-by-saved-title','const key=x.source===null?','const key=x.title || (x.source===null?', '"source:"+x.source;', '"source:"+x.source);','not grouped by exact valid v1 IDs'),
 ('omit-last-row','group.notes.slice(page*pageSize,(page+1)*pageSize)','group.notes.slice(page*pageSize,Math.max(page*pageSize,Math.min(group.notes.length,(page+1)*pageSize)-1))','','','not grouped by exact valid v1 IDs'),
 ('replace-verbatim-thought','make("p",note.body||"尚未填写想法。","excerpt-thought")','make("p",note.body.trim()||"尚未填写想法。","excerpt-thought")','','','personal thought whitespace/ownership changed'),
 ('hide-missing-message','else info.textContent="来源无法核对，已保留摘录原文；不会跳转到其他文章。"','else info.textContent="。"','','','missing source not signalled'),
 ('touch-session-canary-on-view','visit.reviewOpen=box.open;','visit.reviewOpen=box.open;sessionStorage.setItem("round31-qa-canary","1");','','','review produced history/storage/network side effect'),
]
if __name__=='__main__':
    source=P(sys.argv[1]);report=[]
    for name,a,b,a2,b2,signal in mutations:
        with tempfile.TemporaryDirectory(prefix='r31-qa-') as dd:
            d=P(dd);shutil.copytree(source,d/'site')
            f=d/'site/app.js';s=f.read_text();assert s.count(a)==1,(name,'anchor-count',s.count(a));s=s.replace(a,b)
            if a2:assert s.count(a2)==1;s=s.replace(a2,b2)
            f.write_text(s)
            proc=subprocess.run([sys.executable,str(ORACLE),str(d/'site'),str(d/'out.json'),'--only','negative'],capture_output=True,text=True)
            data=json.loads((d/'out.json').read_text());error=data.get('error','')
            detected=proc.returncode!=0 and signal in error
            report.append(dict(variant=name,detected=detected,expected=signal,actual=error[:256]));print(name,detected,flush=True)
            P(sys.argv[2]).write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    assert all(r['detected'] for r in report),report
