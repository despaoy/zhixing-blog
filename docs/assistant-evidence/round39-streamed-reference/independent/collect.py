"""Summarize synthetic test runs; omit local absolute paths and random ports."""
import re, json, pathlib, sys
for fn in sys.argv[1:]:
 p=pathlib.Path(fn);data=p.read_text().splitlines()
 rows=[]
 def add(obj):rows.append(obj)
 for line in data:
  if line.startswith('REVIEW '):add(json.loads(line[7:]))
  elif line.startswith(('✔ ','✖ ')) and ' (' in line:
   title=line[2:].split(' (')[0]
   if title.startswith('reading '):add({'case':title,'passed':line.startswith('✔ ')})
  elif line.startswith(('ℹ tests ','ℹ pass ','ℹ fail ')):add({'reported':line[2:]})
  elif 'control request trace ' in line and '{' in line and line.startswith('ℹ'):
   obj=json.loads(line[line.index('{'):]);add({'cursor':obj['from'],'totalStarts':obj['total'],'extra':obj['extra']})
  elif 'review the reference controller before accepting a new paint sequence' in line and ('Error:' in line or '[ERR_ASSERTION]' in line):
   add({'pinRejection':'review the reference controller before accepting a new paint sequence'})
 print(json.dumps({'run':p.stem,'facts':rows},ensure_ascii=False))
