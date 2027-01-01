"""Apply isolated negative controls, never modify a checkout. Run python mutants.py DIST EVIDENCE_DIR.
Requires NODE_PATH and CHROMIUM_PATH as for matrix.cjs. Reuses the unchanged independent oracles."""
from pathlib import Path
import subprocess,tempfile,shutil,sys,json
source,dest=map(Path,sys.argv[1:3]);dest=dest.resolve()
cases=[
 ("stale-authority","draft-store.js","apply(get.result,store,false);","apply(edit ? undefined : get.result,store,false);","matrix","articles","new-new","stale","contents"),
 ("accept-stale-note","app.js","if(p.id&&!sameDraft(current.find(x=>x.id===p.id),p))return {error:draftConflict};","if(false)return {error:draftConflict};","matrix","notes","edit-edit","native","loserRecoverable"),
 ("accept-stale-article","article-studio.js","if (base && !same(db.articles.find(a => a.id === base.id), base)) fail(conflict);","if (false) fail(conflict);","matrix","articles","edit-edit","native","loserRecoverable"),
 ("discard-unrelated-import","article-backup.js","p.add.concat(db.articles)","p.add","matrix","articles","edit-import","native","contents"),
 ("delete-before-commit","draft-store.js","store.put(next,row);","if (first) localStorage.removeItem(key); store.put(next,row);","faults","notes","abort-first","","rawUntouched"),
 ("ack-aborted-put","draft-store.js","tx.onabort = () => finish(problem || tx.error || Error(\"Draft transaction aborted\"));","tx.onabort = () => finish();","faults","articles","abort-existing","","noSuccess"),
 ("quiet-cleanup-failure","draft-store.js","catch { cleanupPending = true; }","catch { cleanupPending = false; }","faults","notes","cleanup-throws","","warning"),
]
# The cleanup-presence check on read still independently re-detects a leftover. Suppress BOTH warnings in this deliberately silent mutant.
for name,file,old,new,kind,typ,test,mode,flag in cases:
 with tempfile.TemporaryDirectory(prefix='zx23-mut-') as tmp:
  d=Path(tmp)/'dist';shutil.copytree(source,d);p=d/file;s=p.read_text();assert s.count(old)==1
  s=s.replace(old,new)
  if name=='quiet-cleanup-failure':
   old2='cleanupPending = Object.prototype.hasOwnProperty.call(localStorage,key)';assert s.count(old2)==1;s=s.replace(old2,'cleanupPending = false')
  p.write_text(s)
  log=Path(tmp)/'result.jsonl'
  if kind=='matrix': cmd=['node',str(dest/'matrix.cjs'),str(d),mode,typ,str(log),test,'ab']
  else: cmd=['node',str(dest/'faults.cjs'),str(d),str(log),typ,test]
  result=subprocess.run(cmd,capture_output=True,text=True,timeout=45)
  row=json.loads(log.read_text()) if log.exists() else {'harnessError':result.stderr[:300]}
  target=row.get('checks',{}).get(flag)
  print(json.dumps({'mutant':name,'method':kind,'case':test,'type':typ,'expectedFail':flag,'detected':target is False,'row':row},ensure_ascii=False),flush=True)
