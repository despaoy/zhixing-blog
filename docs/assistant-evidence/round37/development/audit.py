"""Audit only the synthetic A4 fixtures produced by the registered browser cases."""
from pathlib import Path
import hashlib, json, re, subprocess
from tempfile import TemporaryDirectory
import fitz
from PIL import Image, ImageOps, ImageChops, ImageDraw
out=Path(__file__).resolve().parent
sentence="跨页核对观察数据与原始记录，保持样本顺序，逐段比较各组测量结果。"
def clean(s): return re.sub(r'\s+', '', s)
results={}
for key,label in [('public-a4','公开文章'),('unpublished-a4','本机文章草稿·未发布')]:
 p=out/(key+'.pdf'); doc=fitz.open(p)
 text=subprocess.check_output(['pdftotext','-layout',p,'-'],text=True).split('\f')[:-1]
 assert len(text)==len(doc)
 info=subprocess.check_output(['pdfinfo',p],text=True)
 record={'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'bytes':p.stat().st_size,'pdfinfo':{k:v.strip() for k,_,v in (x.partition(':') for x in info.splitlines()) if k in ('Pages','Page size','Form','JavaScript','Encrypted','Producer','Title')},'pages':[]}
 for s in (clean(''.join(text)),clean(''.join(x.get_text() for x in doc))):
  for token in ['中文试验手记',label,'ENDARTICLE37','缺图说明：校准仪器','WIDEEND37','STARTCODE37','ENDCODE37','Z_{37}','Q_{37}']+['ROW%03d'%i for i in range(1,73)]+['LINE%03d'%i for i in range(85)]+['TABLE%03d'%i for i in range(80)]:
   assert (token in s), (key,token)
  for token in ['公开文章' if key!='public-a4' else '未发布','SAVEDBASE37','OTHERDRAFT37','PRIVATE37','HISTORY37','我的壁纸','稍后阅读','保存文章草稿','返回编辑','复制代码','https://invalid.example','pub-selected','知行札记']:
   assert token not in s,(key,token)
  assert s.count(sentence)==254,(key,s.count(sentence))
 record['sourceChecks']='72 prose markers, exact 254 intact Chinese sentences, 85 code markers, 80 table row markers, wide and tall math tails, selected title/status, missing image’s alt, manuscript end, and forbidden content scanned in Poppler and MuPDF'
 record['pagesByContent']={s:[i+1 for i,page in enumerate(text) if s in page] for s in ['FLOWSTART37','FLOWMID37','FLOWEND37','LINE000','LINE084','RECORDHEADER37','TABLE000','TABLE079','ENDARTICLE37']}
 assert record['pagesByContent']['FLOWSTART37'][0]<record['pagesByContent']['FLOWEND37'][0]
 assert not doc.embfile_names()
 with TemporaryDirectory() as d:
  # Render every page through Poppler, a separate engine from Chromium.
  stem=Path(d)/'page'
  subprocess.run(['pdftoppm','-r','83','-png',str(p),str(stem)],check=True)
  thumbs=[]
  for pg,txt,raster in zip(doc,text,sorted(Path(d).glob('*.png'),key=lambda f:int(f.stem.split('-')[-1]))):
   assert 594<pg.rect.width<597 and 840<pg.rect.height<844
   words=pg.get_text('words');assert words
   rect=fitz.Rect(words[0][:4])
   for word in words: rect|=fitz.Rect(word[:4])
   assert rect.x0>45 and rect.y0>32 and rect.x1<550 and rect.y1<811,(p,pg.number,rect)
   assert not pg.get_links() and not pg.get_images() and not list(pg.annots() or [])
   im=Image.open(raster).convert('L');mask=im.point(lambda x:255 if x<185 else 0); ink=mask.getbbox()
   assert ink and ink[0]>50 and ink[1]>40 and ink[2]<im.width-45 and ink[3]<im.height-40,(p,pg.number,ink)
   pixelcount=mask.histogram()[-1];assert pixelcount>1400
   lines=[line for b in pg.get_text('dict')['blocks'] if 'lines' in b for line in b['lines']]
   # Find large overlaps between separate text lines in the same column.
   collisions=[]
   for i,a in enumerate(lines):
    A=fitz.Rect(a['bbox'])
    for b in lines[i+1:]:
     B=fitz.Rect(b['bbox']); overlap=A&B
     if overlap.width>12 and overlap.height>0.6*min(A.height,B.height):
      collisions.append([list(A),list(B)])
   assert not collisions,(key,pg.number,collisions[:2])
   record['pages'].append({'n':pg.number+1,'textBoundsPt':[round(x,1) for x in rect],'inkBoundsPx83DPI':ink,'darkPixels':pixelcount,'words':len(words),'overlappingLargeTextLines':len(collisions)})
   im.thumbnail((190,265));thumb=Image.new('RGB',(200,291),'#ddd');thumb.paste(im,((200-im.width)//2,5));ImageDraw.Draw(thumb).text((8,274),str(pg.number+1),fill='#222');thumbs.append(thumb)
  if key=='unpublished-a4':
   contact=Image.new('RGB',(800,291*((len(thumbs)+3)//4)),'white')
   for i,im in enumerate(thumbs):contact.paste(im,((i%4)*200,(i//4)*291))
   contact.save(out/'a4-contact.png',optimize=True)
 results[key]=record
(out/'pdf-audit.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')
for k,r in results.items():print(k,r['pdfinfo']['Pages'],r['pdfinfo']['Page size'],r['pagesByContent'])
