"""Nonshipping single-defect copies. Usage: python controls.py PATH/TO/dist"""
import json, os, pathlib, shutil, subprocess, sys, tempfile
here=pathlib.Path(__file__).resolve().parent
cases=[
 ("unconfirmed clipboard result","reading-chapters.js","await write;","void write.catch(()=>{});","copy receipt: success","premature success"),
 ("include current search","reading-chapters.js","location.origin+location.pathname","location.href.split('#')[0]","scope: private filters","private-needle"),
 ("reset progress on traversal","app.js","if(citation&&!known){","if(citation){","progress and cold reload at 320","back"),
 ("suppress missing-section notice","app.js","if(citation&&!land){","if(false&&citation&&!land){","route parsing:","no notice"),
 ("reverse same-named destination","reading-chapters.js","byKey.set(entry.key,entry.h);","byKey.set(entry.key,headings.find(x=>x.name===entry.name).h);","same-name Chinese and TeX: separate public links, target visible and keyboard reading at 320","duplicate first"),
]
out=[]
for name,file,old,new,focus,flag in cases:
 with tempfile.TemporaryDirectory() as tmp:
  dest=pathlib.Path(tmp)/'dist';shutil.copytree(sys.argv[1],dest);p=dest/file;s=p.read_text();assert s.count(old)==1,(name,'transform marker');p.write_text(s.replace(old,new))
  r=subprocess.run(['node',str(here/'candidate.cjs'),str(dest)],env={**os.environ,'ONLY':focus},capture_output=True,text=True,timeout=90)
  data=json.loads(r.stdout);assert r.returncode!=0 and len(data["problems"])==1,(name,'not detected',r.stdout[-400:])
  msg=data["problems"][0]["message"];assert flag in msg,(name,msg,flag)
  out.append(dict(nonshippingMutation=name,check=data["problems"][0]["name"],detected=True,assertion=msg[:270]));print(name,file=sys.stderr,flush=True)
print(json.dumps(out,ensure_ascii=False,indent=2))
