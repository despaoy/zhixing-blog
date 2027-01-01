"""Against disposable DIST copies, ensure the independent acceptance oracle detects plausible regressions."""
import json,sys,tempfile,subprocess,shutil
from pathlib import Path
dist=Path(sys.argv[1]);out=Path(sys.argv[2]);out.parent.mkdir(exist_ok=True,parents=True);base=Path(__file__).parent
cases=[
 ('forget visible first paragraph','header','reading-chapters.js','const flow=b.top>1;','const flow=b.top>1;if(flow)return mark;'),
 ('leave hidden keyboard destination','focus-320','reading-chapters.js','if(document.activeElement!==item)return;','return;'),
 ('chapter raw-pixel replay','toc-320','reading-chapters.js','if(mark && layout!==layoutKey(body))','if(false)'),
 ('discard active characters','fallback','reading-chapters.js','if(mark.point){','if(false){'),
 ('persist typography','routes','reading-chapters.js','function apply(){','function apply(){localStorage.setItem("synthetic-reflow",size.value);'),
 ('duplicate post panel','matrix-320-False','reading-chapters.js','bar.append(button,settings,panel);','bar.append(button,settings,panel,panel.cloneNode(true));'),
 ('no change to actual type size','matrix-320-False','note-render.css','font-size:var(--reader-size)','font-size:1rem'),
 ('overflow long formula and code','blocks-320','note-render.css','.article-body .note-table { max-width: 100%; overflow-x: auto;', '.article-body .note-table { max-width: none; overflow-x: visible;'),
]
logs=[]
for name,case,f,old,new in cases:
 if len(sys.argv)>3 and name!=sys.argv[3]:continue
 with tempfile.TemporaryDirectory() as d:
  d=Path(d);shutil.copytree(dist,d/'dist');p=d/'dist'/f;t=p.read_text();assert t.count(old)==1,(f,old,t.count(old));p.write_text(t.replace(old,new));c=subprocess.run([sys.executable,str(base/'review.py'),str(d/'dist'),str(d/'out'),'--only','^'+case+'$'],capture_output=True,text=True)
  j=json.loads((d/'out'/'results.json').read_text())['results'][case];detected=c.returncode==1 and not j['pass'];print(name,detected,j.get('error','')[:160],flush=True)
  logs.append({'mutation':name,'case':case,'detected':detected,'reason':j.get('error','').split('\n')[0]});out.write_text(json.dumps(logs,ensure_ascii=False,indent=2)+'\n')
sys.exit(0 if all(l['detected'] for l in logs) else 1)
