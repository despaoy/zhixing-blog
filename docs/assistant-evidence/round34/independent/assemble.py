import json, pathlib, hashlib
P=pathlib.Path
inputs=['core.json','serial-repeat.json','extra-run.json','extra-retry.json','semantics.json']
runs=[]
allcases={}
for f in inputs:
    if not P(f).is_file(): continue
    d=json.loads(P(f).read_text())
    ev=d['events']
    runs.append({'file':f,'scenarios':len(ev),'pass':sum(x['ok'] for x in ev),'failed':[x['name'] for x in ev if not x['ok']]})
    for r in ev:
        allcases[r['name']]={'source':f,**r}
mut={}
for f in sorted(P('.').glob('negative-*.json')):
    if f.name=='negative-manifest.json': continue
    r=json.loads(f.read_text())['events']
    name=f.stem[9:];msg=(r[0].get('error') or '');patterns={'absent-check':'stale consent permitted durable addition','weak-row-cas':'stale consent permitted durable addition','reuse-deleted':'deleted source ID revived','copy-old-id':'queued new row did not commit','uncancellable':'Expected one holder and 0 distinct pending','normalize-body':'body'}
    mut[name]={'source':f.name,'detected':any(not a['ok'] for a in r) and patterns.get(name,'NO_EXPECTATION') in msg and 'page.goto: Timeout' not in msg,'firstError':msg.split('\n')[0]}
summary={'owner':{'sha':'c3167ae70fdbfeacee6c836c13e70c892a16b339','tree':'2a332212fd787adc028cd2ba2dcb5a3acf159e28'},'candidate':{'sha':'a94bb37bbe2ae5375ddb45167a515d42dad4a389','tree':'62e6d2742c61df7ef49098bfb74077fae6e0865a'},'browser':'Chromium 151.0.7922.34 / headless Linux','baseline':json.loads(P('baseline.json').read_text()),'runs':runs,'latest_status':{k:('passed' if v['ok'] else 'FAILED')+' ['+v['source']+']' for k,v in allcases.items()},'latestPassed':sum(x['ok'] for x in allcases.values()),'latestTotal':len(allcases),'negative':mut}
P('summary.json').write_text(json.dumps(summary,indent=2,ensure_ascii=False)+'\n')
print('unique completed',summary['latestPassed'],'/',summary['latestTotal'],'negative',sum(x['detected'] for x in mut.values()),'/',len(mut),'runs',runs)
