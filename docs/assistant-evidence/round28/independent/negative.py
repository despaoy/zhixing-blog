"""Run reversible negative controls on temporary COPIES only."""
from pathlib import Path
import json,shutil,subprocess,tempfile,sys
dist,out=map(Path,sys.argv[1:3]);out.mkdir(parents=True,exist_ok=True)
cases=[
 ('geometry','matrix-320-light','note-render.css','append','[data-quiet-reader] #articleBody { transform:translateY(130px)!important }','same glyph not restored entering'),
 ('wall-visible','matrix-1280-light','note-render.css','append','[data-quiet-reader] body { background-image:var(--wall)!important }','wall still visible'),
 ('preference-write','matrix-320-dark','reading-chapters.js','replace','root.toggleAttribute("data-quiet-reader",quiet);','flag/selection/storage'),
 ('late-timer','stale-decode','wall.js','replace','epoch !== appearanceEpoch || ','in-flight auto decode clobbered selection')]
results=[]
for name,case,filename,method,sub,expected in cases:
 with tempfile.TemporaryDirectory() as d:
  d=Path(d); clone=d/'dist';shutil.copytree(dist,clone); f=clone/filename;text=f.read_text()
  if method=='append':f.write_text(text+'\n'+sub+'\n')
  else:
   assert text.count(sub)==1
   replacement=sub+"localStorage.setItem('synthetic-toggle-write',String(quiet));" if name=='preference-write' else ''
   f.write_text(text.replace(sub,replacement))
  r=subprocess.run([sys.executable,str(Path(__file__).with_name('review.py')),str(clone),str(d/'run'),'--only',case],stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=90)
  errors=json.loads((d/'run'/'results.json').read_text())['errors'];hit=r.returncode==1 and expected in errors.get(case,'')
  print(f"{name}: detected={hit}",flush=True)
  results.append({'variant':name,'probe':case,'expected_assertion':expected,'detected':hit})
(out/'negative-results.json').write_text(json.dumps(results,indent=2)+'\n');sys.exit(not all(x['detected'] for x in results))
