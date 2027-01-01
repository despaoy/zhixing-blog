"""Machine-check independent route and storage evidence."""
import json
from pathlib import Path
d=Path(__file__).resolve().parent
def rows(name):return list(map(json.loads,(d/(name+'.jsonl')).open()))
tally={}
for f,n,passed in [
 ('baseline-native',40,30),('candidate-native',40,40),
 ('traced-baseline-native',35,29),('traced-candidate-native',35,35),
 ('traced-baseline-ready',25,25),('traced-candidate-ready',25,25)
]:
 r=rows(f);assert len(r)==n and len(set(x['i'] for x in r))==n
 assert sum(x.get('pass',False) for x in r)==passed
 for x in r:
  assert x['errors']==[]
  if not x.get('pass'):
   assert 'Timeout 30000ms' in x['failure'] and x['state']['href'].endswith('/') and not x['state']['pending'] and x['state']['heading']=='把喜欢的事，写进手账。'
   if f.startswith('traced'):
    step=next(z for z in x['driver'] if z[0]=='fragment goto returned')
    assert step[1].endswith('/')
  else:assert x['title']=='三维点云域泛化：从问题出发' and x['url'].endswith('#articles')
 tally[f]={'total':n,'passed':passed}
for side in ['baseline','candidate']:
 r=rows(side+'-controlled')+rows(side+'-late');assert len(r)==9 and len({x['kind'] for x in r})==9
 assert all(not x['errors'] for x in r)
 assert sum(x.get('pass',False) for x in r)==(2 if side=='baseline' else 9)
 for x in r:
  if not x.get('pass'):
   assert x['state']['pending'] # actual stranded placeholder, not merely timeout
 tally[side+'-controlled']={'total':9,'passed':sum(x.get('pass',False) for x in r)}
r=rows('stale-write-regression')
assert len(r)==6 and len({(x['type'],x['kind']) for x in r})==6
for x in r:
 assert x.get('passed') and x['checks']['afterRestart'] and x['checks']['contents'] and x['checks']['portable'] and x['checks']['actualCommits'] and all(x['checks'].values())
tally['stale-write-regression']={'total':6,'passed':6}
r=rows('negative-controls');assert len(r)==5 and len({x['name'] for x in r})==5 and all(x['detected'] for x in r)
tally['negative-controls']={'total':5,'passed':5}
print(json.dumps(tally,indent=2))
