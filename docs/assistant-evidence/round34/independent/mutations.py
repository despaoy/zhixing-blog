from pathlib import Path
import os, shutil, json, hashlib, re
src=Path('../review-candidate/dist')
out=Path('../review-mutants')
cases={
'absent-check':('article-studio.js','if (review && (base || !same(db.articles.find(a => a.id === review.id) ?? null, review.row))) fail(changedAgain);','/* mutation: no source CAS */','^locked-cas-edit-to-extension$'),
'reuse-deleted':('article-studio.js','next !== review?.id && !db.articles.some','!db.articles.some','^delete-colliding-ids'),
'copy-old-id':('article-studio.js','save(review ? null : base,data,current,attempt,review)','save(base,data,current,attempt,undefined)','^repeated-confirm'),
'uncancellable':('article-compare.js','if(view?.review && withdraw()===false)','if(false)','^queued-withdraw-button$'),
'normalize-body':('article-studio.js','const candidate = () => ({...values(),title:fields.title.value.trim(),body:source()});','const candidate = () => ({...values(),title:fields.title.value.trim(),body:fields.body.value});','^delete-colliding-ids'),
'weak-row-cas':('article-studio.js','JSON.stringify(a) === JSON.stringify(b)','a.revision === b.revision','^locked-cas-edit-to-extension$')}
man={}
for n,(file,old,new,g) in cases.items():
 d=out/n/'dist';shutil.copytree(src,d,dirs_exist_ok=True)
 p=d/file;s=p.read_text();assert s.count(old)==1,(n,old)
 p.write_text(s.replace(old,new));man[n]=dict(file=file,old=old,new=new,group=g,sha256=hashlib.sha256(p.read_bytes()).hexdigest())
Path('negative-manifest.json').write_text(json.dumps(man,indent=2,ensure_ascii=False))
