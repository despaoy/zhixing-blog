"""Fail on missing rows or broken independent release oracles."""
import json
from pathlib import Path
folder=Path(__file__).resolve().parent
def rows(name):return [json.loads(x) for x in (folder/name).read_text().splitlines()]
cases={'new-new','edit-edit','edit-import'}
want={(m,k,o) for m in ['native','stale'] for k in cases for o in [(0,1),(1,0)]}
tally={}
for ty in ['notes','articles']:
 for src in ['baseline','release']:
  data=rows(f'{src}-{ty}.jsonl')
  assert len(data)==12 and {(r['mode'],r['kind'],tuple(r['order'])) for r in data}==want
  for r in data:
   C=r['checks'];assert not r.get('harnessError') and r['type']==ty and C['bothClients'] and C['receipts'] and C['bothReload'] and C['afterRestart'] and C['openEditors'] and C['portable'] and C['privateRequests'] and C['otherStore']
   forced=src=='baseline' and r['mode']=='stale'
   assert C['contents']!=forced and r['passed']!=forced
   if forced:
    w=r['writers'][r['order'][1]];assert w['trace']['forced']>=1
    assert sum(x['trace']['sets'] for x in r['writers'])==2
   if src=='release':
    assert r['usesIDB'] and C['retiredLegacy'] and C['actualCommits']
    assert not any(w['trace']['sets'] for w in r['writers'])
    assert r['writers'][r['order'][1]]['trace']['forced']==0
    if r['kind']=='edit-edit':
     loser=r['writers'][r['order'][1]]
     assert C['loserRecoverable'] and not any(x in (loser['status'] or '') for x in ['已保存到当前入口','本页已提交保存'])
  tally[f'{src}-{ty}']={'passed':sum(r['passed'] for r in data),'total':len(data)}
 failures=rows(f'release-faults-{ty}.jsonl');assert len(failures)==15 and len(set(r['which'] for r in failures))==15 and all(r['pass'] and all(r['checks'].values()) for r in failures)
 tally[f'faults-{ty}']=len(failures)
notifs=rows('release-routes.jsonl');assert len(notifs)==4 and all(r['pass'] for r in notifs);tally['route-notify']=4
mut=rows('release-mutants.jsonl');assert len(mut)==7 and all(r['detected'] and not r['row'].get('harnessError') and r['row']['checks'][r['expectedFail']]==False for r in mut);tally['mutants-detected']=7
print(json.dumps(tally,indent=2))
