"""Run isolated route-negative controls. Product tree untouched."""
import json,subprocess,sys,tempfile,shutil
from pathlib import Path
src,ev=map(lambda x:Path(x).resolve(),sys.argv[1:3])
app=src/'app.js'
mutations=[
('public-coupled-to-private','const readNotes=page==="write"||isNotebook(page)||(page==="post"&&!publicArticles.has(id));','const readNotes=page!=="studio"&&page!=="compose"&&page!=="later";','public-held-fallback'),
('ignore-new-entry','return route(refresh);','return;','private-held-key,article-held-key,same-hash-traverse'),
('late-remount-public','if(!view.noteScoped){reloadDrafts(before);return}','if(!view.noteScoped){const changed=lastNoteSnapshot?.error!==before.error;reloadDrafts(before);if(changed&&view.page==="post")return route(true);return}','late-diagnostic'),
('obsolete-diagnostic','if(detached||ticket!==noteReadEpoch||owner!==view||view.hash!==(location.hash||"#home"))return;','if(detached||view.hash!==(location.hash||"#home"))return;','obsolete-diagnostic'),
('retain-private-controls','el.innerHTML=\'<p class="muted" role="status">正在打开…</p>\';showDraftNotice();','/* deliberately keep outgoing private DOM */ showDraftNotice();','note-detach,article-detach')
]
for name,old,new,selected in mutations:
 if len(sys.argv)>3 and name not in sys.argv[3].split(','):continue
 with tempfile.TemporaryDirectory(prefix='zx23ci-mutant') as t:
  dest=Path(t)/'dist';shutil.copytree(src,dest);p=dest/'app.js';text=p.read_text();assert text.count(old)==1,name;p.write_text(text.replace(old,new));output=Path(t)/'out.jsonl';
  proc=subprocess.run(['node',str(ev/'route-audit.cjs'),str(dest),str(output),'controlled','1',selected],capture_output=True,text=True,timeout=90)
  rows=list(map(json.loads,output.open())) if output.exists() else []
  detections=[]
  for r in rows:
   if name in ['public-coupled-to-private','ignore-new-entry']:detected=not r.get('pass') and r.get('state',{}).get('pending')==True and not r.get('errors')
   elif name=='late-remount-public':detected=r['checks'].get('sameTitleNode') is False
   elif name=='obsolete-diagnostic':detected=r['checks'].get('oldDiagnosticIgnored') is False
   else:detected=not r.get('pass') and str(r.get('state',{}).get('editor','')).startswith('SYNTHETIC-private-typing') and r.get('state',{}).get('pending')==False
   detections.append(bool(detected))
  print(json.dumps({'name':name,'detected':len(detections)==len(selected.split(',')) and all(detections),'individual':detections,'rows':rows,'stderr':proc.stderr[:250]},ensure_ascii=False),flush=True)
