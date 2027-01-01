"""Run original and repaired REGISTERED exact test on disposable archived copies.
The wrapper delays the real route callback after real pointer click/hash navigation
for one second. Private data never leaves loopback or generated fixtures.
A mutation adds private records to public search to prove the revised test isn't a skip.
"""
import os,sys,pathlib,tempfile,shutil,subprocess,json,hashlib
P=pathlib.Path
orig=P(sys.argv[1]).resolve();fix=P(sys.argv[2]).resolve();out=P(sys.argv[3]).resolve()
obs="""window.__qaRouteEvents=[];
const prior=window.addEventListener;
window.addEventListener=function(type,listener,opts){
 if(type!=='hashchange'||listener.name!=='route')return prior.call(this,type,listener,opts);
 return prior.call(this,type,e=>{
  const h=location.hash;
  if(h!=='#articles')return listener(e);
  window.__qaRouteEvents.push({before:document.querySelector('#count')?.textContent,search:document.querySelector('#search')?.getAttribute('aria-label'),hash:h});
  setTimeout(()=>listener(e),1000);
 },opts);
};"""
# Injection anchor is in both versions' test fixture and keeps registered product test actions intact.
anchor='window.mutations=[];'
pattern='^excerpt review: exact same-title'
variants=[('original-unmodified',orig,False,False),('original-route-delay',orig,True,False),
 ('revised-unmodified',fix,False,False),('revised-route-delay',fix,True,False),
 ('revised-real-public-catalogue-privacy-violation',fix,True,True),
 ('revised-query-only-private-leak',fix,True,'query')]
if len(sys.argv)>4:variants=[v for v in variants if v[0]==sys.argv[4]]
report=[]
for name,src,delay,leak in variants:
 with tempfile.TemporaryDirectory(prefix='round31-ci-ind-') as dd:
  d=P(dd);shutil.copytree(src/'dist',d/'dist');shutil.copytree(src/'tests',d/'tests')
  (d/'node_modules').symlink_to(orig/'node_modules',target_is_directory=True)
  t=d/'tests/excerpt-review.browser-cases.cjs';before=t.read_text()
  if delay:
   assert before.count(anchor)==1;t.write_text(before.replace(anchor,anchor+'\n'+obs))
  if leak:
   # Product mutation deliberately reintroduces scoped search isolation violation. No real data.
   app=d/'dist/app.js';raw=app.read_text()
   a='const listRecords=()=>listScope==="private"?drafts:initial;';assert raw.count(a)==1
   if leak=='query':
    b='const prefix=[p.title,p.summary,p.category,...p.tags,""].join(" ").toLowerCase();';assert raw.count(b)==1
    raw=raw.replace(b,'const prefix=[p.title,p.summary,p.category,...p.tags,p.excerpt?.text||"",""].join(" ").toLowerCase();')
    app.write_text(raw.replace(a,'const listRecords=()=>listScope==="private"?drafts:query==="PRIVATE-R31"?[...initial,...drafts]:initial;'))
   else:app.write_text(raw.replace(a,'const listRecords=()=>listScope==="private"?drafts:[...initial,...drafts];'))
  p=subprocess.run(['node','--test','--test-name-pattern='+pattern,str(d/'tests/app.test.browser.cjs')],
   capture_output=True,text=True,env=os.environ)
  log=p.stdout+p.stderr;(out.parent/(name+'.log')).write_text(log)
  if name=='original-route-delay':
   passok=p.returncode!=0 and '0 篇笔记' in log and '0 篇文章' in log and 'fail 2' in log
  elif leak=='query':
   passok=p.returncode!=0 and 'fail 2' in log and '0 篇文章' in log and '0 篇笔记' not in log and 'AssertionError' in log
  elif leak:
   passok=p.returncode!=0 and 'fail 2' in log and ('篇文章' in log) and ('AssertionError' in log)
  else:passok=p.returncode==0 and 'pass 2' in log and 'fail 0' in log
  report.append({'variant':name,'passed_expected_result':passok,'returncode':p.returncode,'test_file_sha256':hashlib.sha256(before.encode()).hexdigest(),'product_modified_for_negative_only':leak,'delay_ms':1000 if delay else 0})
  print(name,passok,flush=True)
  out.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
assert all(x['passed_expected_result'] for x in report),report
