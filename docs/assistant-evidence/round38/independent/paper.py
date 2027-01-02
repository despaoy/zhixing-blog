import fitz,sys,re,pathlib,hashlib,json,math,subprocess,itertools
from PIL import Image,ImageDraw
def check(path,name):
 doc=fitz.open(path); pages=[]; thumbs=[]
 assert 2<=len(doc)<=12,('page count',len(doc))
 for n,page in enumerate(doc,1):
  assert abs(page.rect.width-595.28)<2 and abs(page.rect.height-841.89)<2,page.rect
  chars=[c for b in page.get_text('rawdict')['blocks'] for l in b.get('lines',[]) for s in l['spans'] for c in s['chars'] if not c['c'].isspace()];assert len(chars)>6,('blank page',n)
  boxes=[c['bbox'] for c in chars]; bbox=[min(x[0] for x in boxes),min(x[1] for x in boxes),max(x[2] for x in boxes),max(x[3] for x in boxes)]
  assert bbox[0]>25 and bbox[1]>25 and bbox[2]<page.rect.width-20 and bbox[3]<page.rect.height-20,('text clipped or outside safe page',n,bbox)
  raw=page.get_pixmap(matrix=fitz.Matrix(.46,.46),alpha=False);im=Image.frombytes('RGB',[raw.width,raw.height],raw.samples);th=Image.new('RGB',(im.width+4,im.height+23),'#dddddd');th.paste(im,(2,2));ImageDraw.Draw(th).text((8,im.height+4),f'{name}, p{n}',fill='black');thumbs.append(th)
  pages.append({'page':n,'chars':len(chars),'physical_bounds_pt':[round(k,1) for k in bbox]})
 txt=subprocess.check_output(['pdftotext','-layout',str(path),'-']).decode()
 compact=re.sub(r'\s+','',txt)
 for marker in [name+'DEF38',name+'SECONDTARGET38','END'+name+'38','OCCFIRST38','OCCSECOND38','OCCTHIRD38','OCCMISSING38','OCCDUP38','DUPONE38','DUPTWO38','OCCCASE38']: assert compact.count(marker)==1,marker
 for tag,n in [('FILLER-A',17),('FILLER-B',19),('FILLER-C',14)]:
  for i in range(n):assert compact.count(tag+'-'+str(i).zfill(2))==1,(tag,i)
 for marker,count in [('[Shared38]',3),('[次-2]',2),('[Missing38]',1),('[Dup38]',3),('[shared38]',1)]:assert compact.count(marker)==count,(marker,count,compact.count(marker))
 for expected in ['OCCFIRST38[Shared38]AFTERFIRST38','OCCSECOND38[Shared38]AFTERSECOND38','OCCTHIRD38[次-2]AFTERTHIRD38','[Shared38]'+name+'DEF38','[次-2]'+name+'SECONDTARGET38','[Dup38]（条目重复）DUPONE38','[Dup38]（条目重复）DUPTWO38','[Missing38]（缺少条目）','本机文章草稿·未发布' if name=='DRAFT' else '公开文章','{{cite:Code38}}','{{ref:Shared38}}FAKEFENCED38','{{cite:Indent38}}','{{cite:Fence38}}']:
  assert expected in compact,('wrong correspondence',expected)
 for bad in ['PUBLICBDEF38','SCOPEBONLYTARGET38','HISTORY38','SAVED38','OTHERDRAFT38','PRIVATE38','返回刚才的引用','无标题草稿','http://127.0.0.1','DRAFTDEF38' if name=='PUBLICA' else 'PUBLICADEF38']:assert bad not in compact,('cross scope or UI leak',bad)
 combined=Image.new('RGB',(thumbs[0].width*3,thumbs[0].height*math.ceil(len(thumbs)/3)),'#dddddd')
 for i,t in enumerate(thumbs):combined.paste(t,((i%3)*t.width,(i//3)*t.height))
 combined.save(path.with_suffix('.png'));return {'name':name,'pdf_sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'pages':pages,'filler_paragraphs':50,'pass':True}
if __name__=='__main__':
 base=pathlib.Path(sys.argv[1] if len(sys.argv)>1 else 'results'); rows=[]
 for name in sys.argv[2:] or ['PUBLICA','DRAFT']:rows.append(check(base/('paper-'+name+'.pdf'),name))
 (base/'pdf-audit.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2));print(json.dumps(rows,ensure_ascii=False))
