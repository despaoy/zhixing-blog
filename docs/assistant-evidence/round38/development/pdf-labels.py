"""Development-only: inspect rendered labels, measure text boxes, and make an excerpt contact sheet."""
import json
from pathlib import Path
import fitz
from PIL import Image,ImageDraw

out=Path(__file__).resolve().parent
results={}; tiles=[]
for name in ['public38','draft38']:
    doc=fitz.open(out/(name+'-a4.pdf')); rows=[]
    expected='SELECTED38' if name=='public38' else 'UNSAVED38'
    for page in doc:
        assert abs(page.rect.width-595.28)<2 and abs(page.rect.height-841.89)<2
        for block in page.get_text('dict')['blocks']:
            for line in block.get('lines',[]):
                spans=line['spans'];text=''.join(s['text'] for s in spans)
                if not any(k in text for k in ['[Paper.38]','[Absent]','[Twin]']):continue
                box=fitz.Rect(line['bbox']);size=min(s['size'] for s in spans);assert size>=10.5
                assert page.rect.contains(box)
                rec={'page':page.number+1,'line':text,'points':round(size,3),'bbox':[round(v,2) for v in box]}
                rows.append(rec)
                clip=fitz.Rect(44,max(0,box.y0-5),page.rect.width-42,min(page.rect.height,box.y1+5))
                pix=page.get_pixmap(matrix=fitz.Matrix(1.5,1.5),clip=clip,alpha=False)
                tiles.append((name+' / p.'+str(page.number+1),Image.frombytes('RGB',[pix.width,pix.height],pix.samples)))
    assert len(rows)==5 and expected in rows[2]['line']
    assert [r['line'].count('[Paper.38]') for r in rows]==[1,1,1,0,0]
    assert '[Absent]（缺少条目）' in rows[1]['line'] and all('（条目重复）' in rows[i]['line'] for i in [1,3,4])
    results[name]={'pages':len(doc),'producer':doc.metadata['producer'],'rows':rows}
(out/'pdf-labels.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
img=Image.new('RGB',(max(im.width for _,im in tiles)+130,sum(im.height+8 for _,im in tiles)+8),'white')
draw=ImageDraw.Draw(img);y=4
for label,tile in tiles:
    draw.text((8,y+7),label,fill='black');img.paste(tile,(125,y));y+=tile.height+8
img.save(out/'pdf-labels.png')
