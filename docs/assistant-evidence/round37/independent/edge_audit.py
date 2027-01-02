import fitz,re,json,sys
from pathlib import Path
from PIL import Image,ImageDraw
from subprocess import check_output
folder=Path(sys.argv[1]); f=folder/'edge-table.pdf'
d=fitz.open(f); alltext=lambda s:re.sub(r'\s+','',s)
m=alltext(''.join(p.get_text() for p in d));pp=alltext(check_output(['pdftotext','-layout',str(f),'-'],text=True));assert m.count('𝑔')==1 and 'g_{42}' not in m and 'g_{42}' not in pp and pp.count('𝑔')==1
for text in [pp,m]:
 for i in range(75):assert text.count(f'第{i+1}列：H{i:03}z')==1
 for i in [1,2]:assert f'第1列：VALUE{i}' in text
 assert 'AFTERTABLE37' in text
private={}
for p in sorted(folder.glob('restricted-*.pdf')):
 txt=alltext(check_output(['pdftotext',str(p),'-'],text=True)); assert txt=='请先打开一篇公开文章，或在文章草稿中打开阅读预览，再打印当前文章。';private[p.stem]=txt
im=Image.new('RGB',(len(d)*250,375),'#ececec')
for page in d:
 px=page.get_pixmap(matrix=fitz.Matrix(.395,.395),alpha=False);img=Image.frombytes('RGB',(px.width,px.height),px.samples);im.paste(img,(page.number*250+4,4));ImageDraw.Draw(im).text((page.number*250+8,342),f'Page {page.number+1}',fill='#111')
im.save(folder/'edge-table-contact.png')
results={'formulaHeaderCount':m.count('𝑔'),'rawDuplicate':False,'emptyTableHeaderMatches':75,'pages':len(d),'guardPrintResults':private}
(folder/'audit.json').write_text(json.dumps(results,ensure_ascii=False,indent=2));print(results)
