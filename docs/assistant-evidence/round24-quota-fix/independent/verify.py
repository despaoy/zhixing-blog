import hashlib,json,pathlib,re
here=pathlib.Path(__file__).resolve().parent;repo=here.parents[3]
for kind in ['cold','warm','precap','ample']:
 rows=[json.loads(x) for x in (here/'logs'/f'ind-chrome-{kind}.jsonl').read_text().splitlines()]
 assert len(rows)==2 and all(x['pass'] and x['fixtureReady'] and x['oppositeUntouched'] for x in rows)
 for r in rows:
  if kind in ('cold','precap'):
   assert r['quotaFailedAfterRealUI'] and r['sameFileOneAdded'] and r['missingLockNoNativeWrite']
   assert [r['seedAuthority'],r['seedLegacy']]==r['nativeSourceAfterQuota']
   assert any(x.get('name')=='QuotaExceededError' and x['event']=='abort' for x in r['quotaNativeEvents'])
   assert not any(x['event']=='complete' for x in r['quotaNativeEvents'])
   assert sum(x['event']=='complete' for x in r['retryNativeEvents'])==1
  else:
   assert any(x['event']=='complete' for x in r['quotaNativeEvents']) and not any(x['event']=='abort' for x in r['quotaNativeEvents'])
for variant,count in [('base',5),('release',5),('frozen',3)]:
 items=sorted((here/'logs').glob(variant+'-chrome-*.tap'));assert len(items)==count
 for p in items:
  data=p.read_text();assert 'ℹ pass 1' in data and 'ℹ fail 0' in data
  if variant!='base':
   diag=next(json.loads(x[2:]) for x in data.splitlines() if x.startswith('ℹ {'))
   assert diag['coldProfile'] and diag['nativeTransactions']==[{'event':'abort','error':'QuotaExceededError'}] and diag['afterRetryRows']==2
for line in (here/'candidate.sha256').read_text().splitlines():
 want,filename=line.split();assert hashlib.sha256((repo/filename).read_bytes()).hexdigest()==want
for variant in ['warm','ample','omit-legacy']:
 text=(here/'logs'/('mutant-'+variant+'.tap')).read_text();assert 'ℹ fail 1' in text
 if variant!='omit-legacy':assert 'Expected real storage refusal' in text and 'native=[{"event":"complete"}]' in text
 else:assert 'AssertionError' in text
print('independent evidence checks passed')
