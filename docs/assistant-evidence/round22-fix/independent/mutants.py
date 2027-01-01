#!/usr/bin/env python3
"""One mutation per independent disposable copy; negative must fail at targeted assertion."""
import sys,os,re,json,shutil,subprocess,hashlib
from pathlib import Path
from tempfile import TemporaryDirectory
from concurrent.futures import ThreadPoolExecutor
base=Path(sys.argv[1]).resolve(); dest=Path(sys.argv[2]).resolve(); probe=Path(__file__).with_name('candidate-browser.cjs').resolve()
cases={
 'drop-second':('store.put([...result.ids],LATER_RECORD);','if(result.ids.size<3)store.put([...result.ids],LATER_RECORD);','normal-pq',r'Error: different add: AssertionError'),
 'legacy-rmw':('result=req.result===undefined?legacyLater():{ids:laterIds(req.result)};','result=legacyLater();','normal-pq',r'Error: different add: AssertionError'),
 'blind-toggle':('else if(add)ids.add(p.id);else ids.delete(p.id);','else if(ids.has(p.id))ids.delete(p.id);else ids.add(p.id);','normal-pq',r'Error: same remove: AssertionError'),
 'extra-noop-put':('if(changed){\n       store.put','if(true){\n       store.put','normal-pq',r'Error: same remove: AssertionError'),
 'blind-notify':('try{laterChannel?.postMessage("changed")}catch{}','try{/* deliberate signal loss */}catch{}','normal-pq',r'Error: different add: AssertionError'),
 'early-cleanup':('if(changed){\n       store.put','if(changed){\n       if(result.legacyRaw!=null)localStorage.removeItem(LATER_KEY);\n       store.put','abort-first',r'AssertionError'),
 'reimport-empty':('result=req.result===undefined?legacyLater():{ids:laterIds(req.result)};','result=req.result===undefined||req.result.length===0?legacyLater():{ids:laterIds(req.result)};','cleanup-fail',r'Error: remove last: AssertionError'),
 'late-read':('ticket!==laterReadEpoch||view!==visit','view!==visit','delayed-read',r'locator.waitFor: Timeout'),
}
def run(it):
 name,(old,new,mode,pattern)=it
 with TemporaryDirectory(prefix='zx22-mutant-') as d:
  d=Path(d)
  shutil.copytree(base/'dist',d/'dist')
  app=d/'dist/app.js';b=app.read_bytes();s=b.decode();assert s.count(old)==1,(name,old,s.count(old))
  app.write_bytes(s.replace(old,new).encode());out=dest/f'mutation-{name}.json'
  p=subprocess.run(['node',str(probe),str(d/'dist'),str(out),mode],stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=100)
  cases=json.loads(out.read_text())['cases'];assert len(cases)==1
  case=cases[0];err=case.get('error','');expected=bool(p.returncode==1 and not case.get('ok') and re.search(pattern,err) and not case.get('errors'))
  z={'mode':mode,'expected':pattern,'appBaseline':hashlib.sha256(b).hexdigest(),'mutantSHA':hashlib.sha256(app.read_bytes()).hexdigest(),'returncode':p.returncode,'killed':expected,'error':err.splitlines()[:8]}
  print(name,expected,err.splitlines()[:1],flush=True)
  return name,z
with ThreadPoolExecutor(max_workers=2) as e: result=dict(e.map(run,cases.items()))
(dest/'mutation-summary.json').write_text(json.dumps(result,indent=1)+'\n')
assert all(x['killed'] for x in result.values()),'inspect failures; never count a startup error'
