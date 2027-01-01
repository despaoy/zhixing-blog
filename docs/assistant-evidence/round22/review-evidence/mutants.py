#!/usr/bin/env python3
"""Real frozen candidate harness. Only isolated tmp dirs are mutated. Output independent TAP files."""
from pathlib import Path
from tempfile import TemporaryDirectory
from concurrent.futures import ThreadPoolExecutor
import hashlib, shutil, subprocess, json, sys, os, re
repo=Path(sys.argv[1]).resolve(); out=Path(sys.argv[2]).resolve()
test='tests/read-later.browser-cases.cjs'; app='dist/app.js'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
cases={
'clean': None,
'lost-second':(app,'if(ids.size!==oldSize){if(ids.size)localStorage.setItem(', 'if(ids.size!==oldSize&&ids.size<2){if(ids.size)localStorage.setItem('),
'ignore-event':(app,'if(event.key===LATER_KEY||event.key===null){refreshLater();','if(event.key===LATER_KEY||event.key===null){if(event.key!==LATER_KEY)refreshLater();'),
'blind-toggle':(app,'else if(add)ids.add(p.id);else ids.delete(p.id);','else if(ids.has(p.id))ids.delete(p.id);else ids.add(p.id);'),
'rewrite-noop':(app,'if(ids.size!==oldSize){if(ids.size)localStorage.setItem(', 'if(true){if(ids.size)localStorage.setItem('),
'bad-queue':(test,'await Promise.all([button(p,x).click(),button(q,y).click()]);','await button(p,x).click();'),
'extra-request':(app,'const add=!clean&&b.getAttribute','fetch("wallpapers/manga.webp");const add=!clean&&b.getAttribute')
}
def run(z):
 name,mutation=z
 with TemporaryDirectory(prefix="zx22-reviewed-") as tmp:
  pwd=Path(tmp)
  for d in ['tests','dist']:shutil.copytree(repo/d,pwd/d)
  base=sha(pwd/test);assert base=='9e5eea6268704772fbabe331ac59fc13fd1631fe9ec5bfdde47e4e85fff8feb8',base
  data={'testBaseline':base,'appBaseline':sha(pwd/app)}
  if mutation:
   fname,old,new=mutation;p=pwd/fname;src=p.read_text();assert src.count(old)==1,(name,old)
   p.write_text(src.replace(old,new));data.update(modified=fname,variant=sha(p))
  a=subprocess.run(['node','--test','--test-name-pattern=^read later: real two-tab','tests/app.test.browser.cjs'],cwd=tmp,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=60)
  data['exit']=a.returncode
  outtext=a.stdout.decode('utf-8','replace').replace(tmp,'[temporary-checkout]')
  (out/f'mutant-{name}.tap').write_text(outtext)
  # Failures from startup or missing dependencies cannot count as killing a mutant.
  diag=next((l.split('ℹ ',1)[1] for l in outtext.splitlines() if l.startswith('ℹ {"queue":')),None)
  x=json.loads(diag) if diag else None
  data['diagnostic']=bool(x)
  if x:
   data.update(raw=[p['raw'] for p in x['pages']],pressed=[p['pressed'] for p in x['pages']],
               queueSizes=[[len(held),len(wait)] for held,wait in x['queue']],writes=[len(p['writes']) for p in x['pages']],events=[len(p['events']) for p in x['pages']])
  if name=='clean':ok=a.returncode==0 and 'ℹ pass 1' in outtext
  else:
   ok=a.returncode!=0 and 'ℹ fail 1' in outtext and x and len(x['pages'])==2
   if ok and name=='bad-queue':ok=data['queueSizes']==[[1,1]]
   if ok and name=='lost-second':ok=all(len(json.loads(r or '[]'))==1 for r in data['raw']) and data['queueSizes']==[[1,2]]
   if ok and name=='ignore-event':ok=any('true' in p for p in data['pressed']) and ('Timeout' in outtext or 'timed out' in outtext)
   if ok and name=='blind-toggle':ok=len(data['queueSizes'])>=2 and sum(data['writes'])>=4
   if ok and name=='rewrite-noop':ok='one real write per changed intent' in outtext and sum(data['writes'])>=4
   if ok and name=='extra-request':ok='wallpapers/manga.webp' in outtext and len(data['queueSizes'])==4
  data['ok']=bool(ok)
  print(name,data['ok'],a.returncode,data.get('raw'),data.get('queueSizes'),flush=True)
  return name,data
with ThreadPoolExecutor(max_workers=2) as pool: values=dict(pool.map(run,cases.items()))
(out/'candidate-mutants.json').write_text(json.dumps(values,indent=1)+'\n')
assert all(r['ok'] for r in values.values()),'inspect TAP failures, do not count automatically'
