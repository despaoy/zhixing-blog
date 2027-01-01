"""Negative controls; run at the repository root with Chromium/Playwright installed.
Edits only disposable copies. Each registered test must fail on its specific oracle.
"""
import json, os, shutil, subprocess, tempfile
from pathlib import Path
root=Path.cwd()
mod="dist/excerpt-export.js"
unit="tests/excerpt-export.test.cjs"
browser="tests/app.test.browser.cjs"
checks=[
 ("consent-forced-on",mod,"if(include){parts.push","if(true){parts.push",unit,"byte-exact fenced","doesNotMatch"),
 ("emits-internal-key",mod,'parts.push("本组共 "','parts.push(data.key);parts.push("本组共 "',unit,"byte-exact fenced","doesNotMatch"),
 ("constant-fence",mod,"const f=fence(text);",'const f="~~~";',unit,"byte-exact fenced","strictEqual"),
 ("misses-remaining-pages",mod,"rows:group.notes.map","rows:group.notes.slice(0,12).map",browser,"complete source across pages, real bytes, optional thoughts, keyboard 320","match"),
 ("ignores-authority-on-confirm",mod,"const fresh=snapshot(await read(key));if(!valid(t,key))return;\n    if(!matches(approved,fresh))","const fresh=approved;if(!valid(t,key))return;\n    if(!matches(approved,fresh))",browser,"silent authoritative other-page-quote","重新核对"),
 ("ignores-identity",mod,"r.id===q.id&&","",browser,"silent authoritative same-count-new-id","重新核对"),
 ("scope-by-title", "dist/app.js",'"source:"+x.source;','"source:"+x.title;',browser,"complete source across pages, real bytes, optional thoughts, keyboard 320","共 15 条摘录"),
]
# CI installs may keep node_modules adjacent to the repo; make external paths
# absolute before changing cwd, without writing to the real repository.
env=dict(os.environ)
for key in ['CHROMIUM_PATH','LEGACY_DIST']:
 if key in env: env[key]=str(Path(env[key]).resolve())
results=[]
for label,name,old,new,runner,pattern,oracle in checks:
 with tempfile.TemporaryDirectory() as tmp:
  d=Path(tmp)
  for sub in ('dist','tests'):shutil.copytree(root/sub,d/sub)
  for modules in [root/'node_modules',root.parent/'node_modules']:
   if modules.exists(): (d/'node_modules').symlink_to(modules.resolve());break
  p=d/name;s=p.read_text();assert s.count(old)==1,(name,old);p.write_text(s.replace(old,new))
  cmd=['node','--test','--test-name-pattern='+pattern,runner]
  r=subprocess.run(cmd,cwd=d,env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,timeout=90)
  # Node omits the operator from some human-readable diagnostics; inspect
  # the assertion itself and reject startup/lifecycle failures as evidence.
  out=r.stdout
  valid=r.returncode!=0 and 'tests 1' in out and 'fail 1' in out and 'ERR_ASSERTION' in out and oracle in out
  row={'mutation':label,'test':pattern,'oracle':oracle,'killed':valid};results.append(row);print(json.dumps(row,ensure_ascii=False),flush=True)
  if not valid:
   print(out[-3500:]);raise SystemExit(1)
print('Detected %d/%d negative controls.' % (len(results),len(checks)))
