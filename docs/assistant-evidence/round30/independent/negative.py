'''Deliberately broken local copies: functional negative controls, no live data.'''
import json,sys,tempfile,subprocess,shutil
from pathlib import Path
dist=Path(sys.argv[1]);out=Path(sys.argv[2]);out.parent.mkdir(exist_ok=True,parents=True);base=Path(__file__).parent
cases=[('write on opening editor','320-normal','app.js','const excerpt={v:1,articleId:article.id,title:article.title,text};','localStorage.setItem("fixture-opens","1");const excerpt={v:1,articleId:article.id,title:article.title,text};'),
('wrong source with same title','1280-normal','app.js','const article=publicArticles.get(x.articleId);','const article=[...publicArticles.values()].reverse().find(a=>a.title===x.title);'),
('flatten paragraph break','320-normal','reading-chapters.js','const text=sel.toString();','const text=sel.toString().replace(/\\n+/g," ");'),
('forget resume appearance','undo-redo-then-save','reading-chapters.js','setAppearance(s.quiet);button.textContent','setAppearance(false);button.textContent'),
('prune forward dirty edit','dirty-existing-forward','app.js','if(!entries || (owner && owner.index>current))','if(false)'),
('strip provenance on original edit','edit-saved-literal','app.js','written={...p,id:p.id||newDraftId(current),...fields};','written={...p,id:p.id||newDraftId(current),...fields};if(p.id)delete written.excerpt;'),
('include hidden math metadata','literal-math-code','reading-chapters.js','const text=sel.toString();','const text=sel.toString()+(range.cloneContents().querySelector("annotation")?.textContent||"");')]
logs=[]
for label,case,file,old,new in cases:
 with tempfile.TemporaryDirectory() as temp:
  d=Path(temp);shutil.copytree(dist,d/'dist');p=d/'dist'/file;s=p.read_text();assert s.count(old)==1,(file,old,s.count(old));p.write_text(s.replace(old,new));r=subprocess.run([sys.executable,str(base/'review.py'),str(d/'dist'),str(d/'out'),'--only','^'+case+'$'],capture_output=True,text=True);j=json.loads((d/'out/results.json').read_text())['results'][case];hit=r.returncode==1 and not j['ok'];logs.append(dict(mutation=label,case=case,detected=hit,reason=j.get('detail','').splitlines()[0][:160]));print(label,hit,flush=True);out.write_text(json.dumps(logs,ensure_ascii=False,indent=2)+'\n')
sys.exit(0 if all(x['detected'] for x in logs) else 1)
