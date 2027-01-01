"""#27 behavior discrimination, disposable copies only; see README for invocation."""
import hashlib, json, os, pathlib, shutil, subprocess, tempfile
from concurrent.futures import ThreadPoolExecutor
HERE=pathlib.Path(__file__).resolve().parent
root=pathlib.Path(os.getenv("DIST",HERE.parents[3]/"dist")).resolve()
file='article-reference-check.js'; src=(root/file).read_text()
shots=[
 ('duplicate-jumps-to-first','candidate','field.setSelectionRange(row.start,row.end);','{const j=src.indexOf(src.slice(row.start,row.end));field.setSelectionRange(j,j+row.end-row.start);}','./dup.png'),
 ('old-results-survive-edit','candidate','if(checked)clear("正文已修改','if(false)clear("正文已修改','previous offsets stale after edit'),
 ('inner-network-marked-normal','candidate','[kind,reason]=classify(dest,raw)','[kind,reason]=dest.includes("192.168.")?["web","ordinary first"]:classify(dest,raw)','192.168.4.1'),
 ('first-definition-replaced','scope','if(first)defs.set(label,row);','defs.set(label,row);','./main.png'),
 ('checking-writes-storage','candidate','const rows=inspect(src), ticket=checked','localStorage.setItem("independent27Mutation","synthetic");const rows=inspect(src), ticket=checked','Storage.setItem'),
 ('checking-reads-file','candidate','const rows=inspect(src), ticket=checked','new File(["synthetic"],"local-only").text();const rows=inspect(src), ticket=checked','Blob.text'),
 ('checking-requests-page','candidate','const rows=inspect(src), ticket=checked','void fetch("./index.html");const rows=inspect(src), ticket=checked','Window.fetch'),
 ('code-ref-reported','candidate','if(token.type!=="inline" || !token.content)continue;','if(token.type==="fence" && token.content.includes("fenced.txt")){const i=src.indexOf("file:///C:/demo/fenced.txt");add(i,i+26,"示例","file:///C:/demo/fenced.txt");}if(token.type!=="inline" || !token.content)continue;','exact fixture: 15'),
]
def run(shot):
 name,mode,needle,change,expect=shot
 if src.count(needle)!=1: raise ValueError((name,'needle count',src.count(needle)))
 with tempfile.TemporaryDirectory(prefix="blog27-control-") as temp:
  d=pathlib.Path(temp)/"dist";shutil.copytree(root,d);patch=src.replace(needle,change);(d/file).write_text(patch)
  proc=subprocess.run(['node',str(HERE/'flow.cjs'),mode],cwd=HERE,env={**os.environ,'WIDTH':'320','DIST':str(d)},capture_output=True,text=True,timeout=100)
  ok=proc.returncode!=0 and expect in proc.stderr
  item=dict(name=name,detected=ok,requiredWitness=expect,mutantSHA256=hashlib.sha256(patch.encode()).hexdigest(),exitCode=proc.returncode)
  if not ok: item['unexpected']=proc.stderr[-1350:];item['stdout']=proc.stdout[-210:]
  return item
pool=int(os.getenv('JOBS','2'))
with ThreadPoolExecutor(max_workers=pool) as ex:checks=list(ex.map(run,shots))
print(json.dumps({'scope':'isolated synthetic dist copies','candidateModuleSHA256':hashlib.sha256(src.encode()).hexdigest(),'checks':checks},ensure_ascii=False,indent=2))
if not all(r['detected']for r in checks):raise SystemExit(1)
