"""Optional repeatability check using only temporary copies of the exact final harness."""
import shutil,pathlib,sys,tempfile,subprocess
repo=pathlib.Path(sys.argv[1]).resolve()
for mode in ['warm','ample','omit-legacy']:
 with tempfile.TemporaryDirectory(prefix='synthetic-quota-negative-') as tmp:
  root=pathlib.Path(tmp)
  for d in ['dist','tests']:shutil.copytree(repo/d,root/d)
  p=root/'tests/article-legacy.browser-cases.cjs';s=p.read_text()
  if mode=='warm':
   x='  await ctx.close();ctx=null;\n  p=await open();await assertInitial(p);'
   assert s.count(x)==1;s=s.replace(x,'  await assertInitial(p); // temporary warm negative control')
  elif mode=='ample':
   x="await quota.send('Storage.overrideQuotaForOrigin',{origin,quotaSize:1});"
   assert s.count(x)==1
   s=s.replace(x,"await quota.send('Storage.overrideQuotaForOrigin',{origin,quotaSize:64*1024*1024});").replace('assert.equal(limited.quota,1);','assert.equal(limited.quota,64*1024*1024);')
  else:
   x='await install(p,c,l);await assertInitial(p);'
   assert s.count(x)==1
   s=s.replace(x,"await install(p,c,l);await p.evaluate(k=>localStorage.removeItem(k),key);await assertInitial(p);")
  p.write_text(s)
  output=subprocess.run(['node','--test','--test-name-pattern=^article legacy: real quota','tests/app.test.browser.cjs'],cwd=root,capture_output=True,text=True)
  print(mode,output.returncode,output.stdout,output.stderr)
  assert output.returncode!=0
  assert ('Expected real storage refusal' in output.stdout and 'event":"complete' in output.stdout) if mode!='omit-legacy' else 'AssertionError' in output.stdout
