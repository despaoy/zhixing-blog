"""Opt-in #26 registration checks. Run with Node Playwright installed and CHROMIUM_PATH.
From the repo root: python3 docs/assistant-evidence/round26/development/negative.py
All mutation targets are temporary, never the checkout or a personal clipboard.
"""
import os,shutil,tempfile,subprocess,pathlib,json,tarfile,io
p=pathlib.Path.cwd()
names=[
 ('old-production-no-action',None,None,'exact per-block public reader payload, layout and selection at 320','0 !== 7'),
 ('copy-rendered-text','await writeText(payloads[i])','await writeText(code.textContent)','exact per-block public reader payload, layout and selection at 320','unexpected code payload'),
 ('drop-terminal-LF-in-manual','field.value=payloads[i]','field.value=payloads[i].trimEnd()','missing, denied, thrown or unconfirmed','unexpected code payload'),
 ('first-block-every-time','await writeText(payloads[i])','await writeText(payloads[0])','exact per-block public reader payload, layout and selection at 320','unexpected code payload')]
env={**os.environ,'NODE_PATH':str(pathlib.Path(subprocess.check_output(['node','-p',"require.resolve('playwright/package.json')"],text=True).strip()).parent.parent)}
rows=[]
for name,old,new,pat,expected in names:
 with tempfile.TemporaryDirectory(prefix='zx26-isolated-') as base:
  base=pathlib.Path(base)
  shutil.copytree(p/'tests',base/'tests')
  if old:shutil.copytree(p/'dist',base/'dist')
  else:
   owner='5077a4b39f2dfbb69a8754e0df47a48636ef3cae'
   data=subprocess.check_output(['git','archive',owner,'dist'],cwd=p)
   with tarfile.open(fileobj=io.BytesIO(data)) as archive:archive.extractall(base,filter='data')
  if old:
   f=base/'dist/reading-chapters.js';src=f.read_text();assert src.count(old)==1;f.write_text(src.replace(old,new))
  r=subprocess.run(['node','--test','--test-name-pattern=^code copy: '+pat,'tests/app.test.browser.cjs'],cwd=base,env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,timeout=75)
  assert r.returncode and expected in r.stdout,(name,r.returncode,r.stdout[-1800:])
  rows.append({'case':name,'test':pat,'reason':expected,'exit':r.returncode})
print(json.dumps(rows,ensure_ascii=False,indent=2))
