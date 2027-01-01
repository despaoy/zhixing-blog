from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess,json
txt=Path('dist/article-compare.js').read_text()
mutations=[('ignore-line-endings','if(x.eol!==y.eol)change("正文",x,y);',';'),('drop-added-empty-line','rows.push({kind,field,before,after});','if(!(kind==="add"&&after.value===""))rows.push({kind,field,before,after});'),('omit-source-limit','length>MAX_TEXT','length>MAX_TEXT+1'),('omit-line-limit','out.length===MAX_LINES','out.length===MAX_LINES+1'),('reject-exact-table-budget','cells>MAX_CELLS','cells>=MAX_CELLS'),('remove-suffix-optimization','while(head<ae&&head<be&&a[ae-1].token===b[be-1].token)','while(false)')]
out=[]
for name,a,b in mutations:
 assert a in txt,name
 with TemporaryDirectory() as d:
  d=Path(d);(d/'dist').mkdir();(d/'tests').mkdir();(d/'dist/article-compare.js').write_text(txt.replace(a,b));(d/'tests/article-compare.test.cjs').write_bytes(Path('tests/article-compare.test.cjs').read_bytes())
  res=subprocess.run(['node','--test','tests/article-compare.test.cjs'],cwd=d,text=True,capture_output=True)
  out.append(dict(mutation=name,detected=bool(res.returncode),failedCases=[line.strip() for line in res.stdout.splitlines() if line.startswith('✖ ') and 'failing tests' not in line][:1]))
print(json.dumps(out,ensure_ascii=False,indent=2))
assert all(i['detected'] for i in out)
