"""Check collected run statuses, positive/deliberately-failing controls and sources."""
from pathlib import Path
import json
r={x['run']:x['facts'] for x in map(json.loads,Path(__file__).with_name('browser-results.jsonl').read_text().splitlines())}
def events(run,kind):return [x for x in r[run] if x.get('event')==kind]
for k,n in [('clean',3),('clean-crlf',3),('candidate',2),('original',2),('wrong-source',0),('small-actual',0),('controller-pin',0)]:
 assert any(x.get('reported')==f'pass {n}' for x in r[k]),(k,'missing expected positive count')
 assert any(x.get('reported')==('fail 1' if n==0 else 'fail 0') for x in r[k]),(k,'unexpected pass/fail')
for e in ('clean','clean-crlf'):
 extra=[x for row in r[e] if 'extra' in row for x in row['extra']]
 assert {(x['method'],x['type'],x['path']) for x in extra}=={('GET','image','/wallpapers/night.webp'),('GET','fetch','/wallpapers/sakura.webp')}
 summary=[(x['cursor'],x['totalStarts']) for x in r[e] if 'extra' in x]
 assert len(summary)==2 and all(t==c+1 for c,t in summary)
for run in ('original','candidate'):
 proofs=events(run,'accepted-first-unmodified-proof');assert {x['wall'] for x in proofs}=={'night','sakura'}
 for x in proofs:
  assert x['primary']['ok'] and x['resample']['pixels']==0
 assert len(events(run,'first-withheld-actual-rejected'))==1
for run,count,pixels in [('wrong-source',80,512),('small-actual',1,2)]:
 (f,)=events(run,'real-failure')
 assert (f['stats']['max'],f['stats']['pixels'])==(count,pixels)
 assert not f['primary']['ok'] and [x['status'] for x in f['completed']]==[200,200]
 assert [x['initiator'] for x in f['completed']]==['document','css']
 d,c=(x['bodySHA256'] for x in f['completed'])
 assert d.startswith('fc2fceea') and (c.startswith('2e45c447') if run=='wrong-source' else c==d)
assert any('review the reference controller' in x.get('pinRejection','') for x in r['controller-pin'])
for wall in ('night','sakura'):
 for run in ('original','candidate'):
  img=[x for x in events(run,'response-finished') if x['pn']=='/wallpapers/'+wall+'.webp' and x['type']=='Image']
  shape={role:[{'chunked':x['headers'].get('transfer-encoding')=='chunked','Content-Length':x['headers'].get('content-length'),'encodedWireBytes':x['encodedWireBytes']} for x in img if x['role']==role]for role in ('reference','reader')}
  assert len(shape['reader'])==2 and all(x['chunked'] for x in shape['reader'])
  assert len(shape['reference'])==(1 if wall=='sakura' and run=='original' else 2)
  assert all(x['chunked']==(run=='candidate') for x in shape['reference'])
  print(json.dumps({'run':run,'wall':wall,'transport':shape}))
print('PASS: clean suites, real traffic controls, fixed pixels, reference pin and measured source/delivery asymmetries.')
