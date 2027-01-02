import json,re
from pathlib import Path
import sys
h=Path(sys.argv[1])
checks={
'reference-early-extra':['"reference":1','"status":200','first positive reference capture: expected the detached image'],
'reference-css-consumer':['"reference":2','"referer":"/manga.css"','"cdpInitiator":"parser","source":"/manga.css"','expected the detached image'],
'two-real-pixels':['"pixels":2,"channels":[2,0,0,0],"max":1','saved wallpaper was not painted'],
'wrong-css':['"pixels":512','must match these surface properties'],
'unmodified-toggle-extra':['original toggle before injection','no new request starts'],
'reference-first-only':['"reference":1','"max":15','saved wallpaper was not painted in the empty reader gutter'],
'reference-repeat-only':['"reference":2','"max":15','independent reference was not repeatable'],
'last-close-extra':['"phase":"inside context.close after last explicit quiet guard"','"fetch","/wallpapers/night.webp","injected"','"image","/wallpapers/night.webp","unplanned"']
}
for key,need in checks.items():
 s=(h/f'final-{key}.log').read_text()
 assert all(x in s for x in need),(key,need)
 assert all(x in s for x in ['ℹ tests 1','ℹ pass 0','ℹ fail 1','ℹ cancelled 0','ℹ skipped 0']),(key,'incomplete')
 print(key,'caught-by-intended-check')
