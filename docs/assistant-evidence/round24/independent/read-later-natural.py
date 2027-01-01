"""Build natural probe in a disposable checkout copy; no product or test modification in repo.
Usage python read-later-natural.py REPO (with Node/Playwright/CHROMIUM_PATH).
"""
import pathlib,sys,tempfile,shutil,subprocess
repo=pathlib.Path(sys.argv[1]).resolve()
with tempfile.TemporaryDirectory(prefix='zx24-read-later-natural-') as td:
 root=pathlib.Path(td)
 for d in ('dist','tests'):shutil.copytree(repo/d,root/d)
 p=root/'tests/read-later.browser-cases.cjs';s=p.read_text()
 old=" test('read later: missed live notification rechecks on real navigation without rewriting any shelf bytes',async t=>{"
 assert old in s
 s=s.replace(old," for(let repeat=0;repeat<30;repeat++)test('read later: missed live notification audit natural '+repeat,async t=>{")
 i=s.index("  // Recovery is not dependent on fake storage events or an extra write.");a=s.index('  await press(q,',i);b=s.index('  assert.deepEqual(await commits(q)',a)
 s=s[:a]+"""  await press(q,q.locator('[data-nav=later]'),'Enter');await link(q,a).waitFor();const premature=await q.locator('#laterCount').innerText();
  const recovered=q.locator('#laterEntries a.post[href="#post/'+a+'"]');
  await recovered.waitFor();assert.equal(await q.locator('#laterCount').innerText(),'1 篇文章');
  assert.deepEqual(await inspect(q),{exists:true,ids:[a]});
  assert.deepEqual(await q.locator('#laterEntries a.post').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('href'))),['#post/'+a]);
  t.diagnostic('READ_LATER_AUDIT '+JSON.stringify({repeat,premature,eventual:'1 篇文章',persisted:[a]}));
"""+s[b:]
 p.write_text(s)
 subprocess.run(['node','--test','--test-name-pattern=^read later: missed live notification audit natural','tests/app.test.browser.cjs'],cwd=root,check=True)
