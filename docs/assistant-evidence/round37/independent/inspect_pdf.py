"""Independent print-output proof: not DOM text. Poppler & MuPDF, geometry + raster."""
from pathlib import Path
import argparse,hashlib,json,subprocess,re
import fitz
from PIL import Image, ImageOps, ImageDraw
import numpy as np
from itertools import combinations
ap=argparse.ArgumentParser();ap.add_argument('mode');ap.add_argument('out',nargs='?',default='evidence');a=ap.parse_args()
out=Path(a.out); mode=a.mode; issues=[]; records={}
def verify(cond,msg):
 if not cond:issues.append(msg);print('FAIL',msg)
def compact(t):return re.sub(r'\s+','',t)
def match_endpoints(e,v):return next((i+1 for i,pg in enumerate(e) if v in compact(pg)),None)
for pdf in sorted(out.glob(f'{mode}-*.pdf')):
 if 'position' in pdf.name:continue
 public='public' in pdf.name; o={'pages':[]}; records[pdf.name]=o; d=fitz.open(pdf)
 info=subprocess.check_output(['pdfinfo',str(pdf)],text=True);o['pdfinfo']={k.strip():v.strip() for k,_,v in (x.partition(':') for x in info.splitlines()) if k.strip() in ['Pages','Page size','JavaScript','Form','Tagged','Producer','Title','Encrypted']};
 bbox_info=subprocess.check_output(['pdftotext','-layout',str(pdf),'-'],text=True);mu=[pg.get_text() for pg in d];o['pdfBytes']=pdf.stat().st_size;o['sha256']=hashlib.sha256(pdf.read_bytes()).hexdigest()
 for engine,t in [('poppler',bbox_info),('mupdf',''.join(mu))]:
  s=compact(t)
  # Article body and provenance are content; site chrome, twin, stale and historical
  # manuscript, current other private objects and synthetic URL must never print.
  banned=['PRIVATE_SENTINEL_37','TWIN_SENTINEL_37','PERSISTED_SENTINEL_37','HISTORY_SENTINEL_37','synthetic.invalid','pub-review37','加入收藏','章节目录与引用','返回文章草稿箱','稍后阅读','壁纸','文章版本历史','我的私人笔记','返回编辑','保存文章草稿','知行札记','写笔记','导出当前正文']
  if public:banned+=['未发布','午夜采样','STARTMARK37','ENDMARK37']
  for z in banned:verify(z not in s,f'{pdf.name}/{engine} unwanted {z}')
  if public:
   for z in ['公开文章','三维点云域泛化：从问题出发','从合成点云到真实扫描','如何评估未见域','模型学到了什么','动机。']:verify(z in s,f'{pdf.name}/{engine} missing {z}')
   verify(len(d)==1,f'{pdf.name} public should be 1 page')
  else:
   want=['午夜采样：合成审阅稿','未发布','审稿练习','合成摘要SUM37。','STARTMARK37','ENDMARK37','MISSINGALT37',
     'WCODESTART'+''.join(f'fragment{i:03}tail' for i in range(27))+'WCODEEND',
     'u_{900}='+'+'.join(f'm_{{{i:03}}}' for i in range(43))+'+z_{799}']
   want +=[f'S{i:03}Q' for i in range(87)]+[f'L{i:03}{k}' for i in range(94) for k in 'AZ']
   want +=[f'列{c:02}：V{r:02}{c:02}X' for r in range(5) for c in range(13)]
   want +=[f'{k}{r:03}K' for r in range(52) for k in 'RE']
   for z in want:verify(s.count(z)==1,f'{pdf.name}/{engine} {z[:28]} observed {s.count(z)}')
   o['checkedStringsPerEngine']=len(want); verify(len(d)>4,f'{pdf.name} not genuinely multipage')
   if engine=='mupdf':o['crossPage']={name:[match_endpoints(mu,start),match_endpoints(mu,end)] for name,start,end in [('paragraph','S000Q','S086Q'),('code','L000A','L093Z'),('wideTable','V0000X','V0412X'),('regularTable','R000K','R051K')]}
 if not public:
  starts=[sp for b in d[0].get_text('dict')['blocks'] if b['type']==0 for l in b['lines'] for sp in l['spans'] if 'STARTMARK37' in sp['text']]
  verify(len(starts)==1 and starts[0]['size']>=10.5 and 47<=starts[0]['bbox'][0]<=55,pdf.name+' actual prose size/left margin diverged from 11pt / 18mm column')
 ann=[annot for pg in d for annot in pg.get_links()];verify(not ann,f'{pdf.name}/unexpected PDF links');verify(not d.embfile_names(),pdf.name+' embedded');o['links']=len(ann);o['embeddedFiles']=len(d.embfile_names())
 imgs=[]
 for pg in d:
  seq=pg.number+1; verify(abs(pg.rect.width-595.28)<2 and abs(pg.rect.height-841.89)<2,f'{pdf.name}:{seq} not A4')
  dat=pg.get_text('dict'); lines=[l for b in dat['blocks'] if b['type']==0 for l in b['lines']];
  if not lines:
   verify(False,pdf.name+f'/{seq} no text lines');continue
  rect=fitz.Rect(lines[0]['bbox']);
  for l in lines:rect|=fitz.Rect(l['bbox'])
  verify(rect.x0>43 and rect.x1<pg.rect.width-44 and rect.y0>35 and rect.y1<pg.rect.height-34,f'{pdf.name}/{seq} text outside safe margins: {rect}')
  # Aligned table cells are adjacent, not overlap. Math segments sharing a line
  # are allowed to share pixel-height bounds. Report genuine text/text collisions.
  pairs=[]
  for a1,b1 in combinations(lines,2):
   x=fitz.Rect(a1['bbox']);y=fitz.Rect(b1['bbox']);ov=x&y
   if ov.is_empty:continue
   if ov.width>3 and ov.height>0.55*min(x.height,y.height) and abs(x.y0-y.y0)>3.0:
    pairs.append([list(x),list(y)])
  verify(not pairs,f'{pdf.name}/{seq} overlapping text lines {len(pairs)}')
  pix=pg.get_pixmap(matrix=fitz.Matrix(1,1),colorspace=fitz.csRGB,alpha=False);im=Image.frombytes('RGB',(pix.width,pix.height),pix.samples);ink=np.asarray(im.convert('L'))<180; ys,xs=np.where(ink); verify(len(xs)>400,f'{pdf.name}/{seq} empty or almost blank');verify(xs.min()>40 and xs.max()<im.width-42 and ys.min()>34 and ys.max()<im.height-33,f'{pdf.name}/{seq} raster outside safety band')
  imgHash=hashlib.sha256(im.tobytes()).hexdigest();o['pages'].append({'page':seq,'textLines':len(lines),'spanWidthPts':[round(rect.x0,2),round(rect.x1,2)],'spanHeightPts':[round(rect.y0,2),round(rect.y1,2)],'inkPixels72dpi':len(xs),'rasterBounds72dpi':[int(xs.min()),int(ys.min()),int(xs.max()),int(ys.max())],'rasterSha256':imgHash,'overlapCandidates':len(pairs)})
  thumb=im.copy();thumb.thumbnail((258,366)); canvas=Image.new('RGB',(274,396),'#e8e6e2');canvas.paste(thumb,(8,6));draw=ImageDraw.Draw(canvas);draw.text((10,371),f'Page {seq}/{len(d)}',fill='#151515');imgs.append(canvas)
 if '320' in pdf.name or public:
  n=4 if len(imgs)>4 else len(imgs);mont=Image.new('RGB',(n*274,((len(imgs)+n-1)//n)*396),'#e8e6e2')
  for i,im in enumerate(imgs):mont.paste(im,(i%n*274,i//n*396))
  mont.save(out/(pdf.stem+'-contact.png'))
if not mode.startswith('mutate'):
 for kind in ('public','draft'):
  two=[records[k] for k in records if kind in k];verify(len(two)==2,f'{kind}:missing width')
  if len(two)==2:verify([x['rasterSha256'] for x in two[0]['pages']]==[x['rasterSha256'] for x in two[1]['pages']],f'{kind}:viewport changed print raster')
(out/(mode+'-pdf-audit.json')).write_text(json.dumps({'records':records,'issues':issues},indent=2,ensure_ascii=False));print(json.dumps({n:{'pages':len(d['pages']),'strings':d.get('checkedStringsPerEngine'),'crossPage':d.get('crossPage')}for n,d in records.items()},ensure_ascii=False))
raise SystemExit(bool(issues))
