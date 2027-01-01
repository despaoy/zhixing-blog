"""Use: CHROMIUM_PATH=<executable> python review.py DIST OUT [--baseline] [--only regex]
Independent entry-point exercise. Local ephemeral HTTP fixtures; doesn't import product or registered tests.
"""
import argparse, functools, hashlib, json, os, re, sys, threading
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
from PIL import Image
import io
ap=argparse.ArgumentParser();ap.add_argument('dist',type=Path);ap.add_argument('out',type=Path);ap.add_argument('--baseline',action='store_true');ap.add_argument('--only',default='');a=ap.parse_args()
a.out.mkdir(parents=True,exist_ok=True)
sha=lambda v:hashlib.sha256(v if isinstance(v,bytes) else v.encode()).hexdigest()
main_title='逐段核对：空间、换行与公式'
code='\tvalue = "'+'xY09'*115+'"  \nprint(value)\n'
formula=' + '.join('x_{'+str(i)+'}' for i in range(61))+' = t'
def para(i,j):
 return f'样本段落{s(i,j)}。观察条件与独立观测量分别记录。'+('依次比较几何尺度、纹理与统计量，然后核对方法是否对误差作出相同解释。'*4)
def s(i,j):return f'【{i:02}-{j:02}】'
long='跨行记录：'+''.join(f'〔第{i:03}组〕点云曲面与文本混排，继续独立阅读。' for i in range(1,101))
raw='\n'.join(f'原始行{i:04}：这是一条在预算外保留的原始输入。' for i in range(6100))
def article(id,title,body):return {'id':id,'title':title,'summary':'本地验收用虚构数据','category':'科研笔记','date':'2027-01-01','tags':['样本'],'body':body}
def section(i):
 p=[para(i,j) for j in range(1,8)]
 if i==5:p[2:2]=[long]
 if i==7:p[1:1]=['$$\n'+formula+'\n$$','```python\n'+code+'```']
 return '## 重排观测 '+str(i)+'\n\n'+'\n\n'.join(p)
PUBLIC=article('review-29',main_title,'\n\n'.join(section(i) for i in range(1,10)))
SHORT=article('review-29-short','两句话','第一段原文。\n\n第二段原文。')
RAW=article('review-29-raw','长纯文本',raw)
PRIV={**SHORT,'id':'private-29','title':'合成私人标题','local':True}
DRAFT={**SHORT,'id':'draft-29','title':'只在草稿中'}
ACTIVE=[]
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
 def do_GET(self):
  if urlsplit(self.path).path!='/app.js':return super().do_GET()
  js=(a.dist/'app.js').read_text();assert js.count('const categories=')==1
  # Only prepend generated catalogue data. Renderer, controls, history and stores untouched.
  b=js.replace('const categories=','initial.unshift(...'+json.dumps(ACTIVE)+');\nconst categories=').encode()
  self.send_response(200);self.send_header('Content-type','text/javascript; charset=utf-8');self.send_header('Content-Length',str(len(b)));self.end_headers();self.wfile.write(b)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(a.dist.resolve())));threading.Thread(target=server.serve_forever,daemon=True).start();origin='http://127.0.0.1:'+str(server.server_port)
INIT="""window.audit={writes:[],clips:[],defer:false};for(const [proto,keys] of [[Storage.prototype,['setItem','removeItem','clear']],[IDBObjectStore.prototype,['add','put','delete','clear']],[IDBDatabase.prototype,['transaction']]])for(const k of keys){const fn=proto[k];proto[k]=function(...v){if(k!=='transaction'||v[1]==='readwrite'||v[1]==='versionchange')audit.writes.push([k,this.name??'',typeof v[0]==='string'?v[0]:'']);return fn.apply(this,v)}}; Object.defineProperty(navigator,'clipboard',{value:{writeText(s){audit.clips.push(s);if(audit.defer)return new Promise((y,n)=>{audit.allow=y;audit.deny=n});return Promise.resolve()}}});"""
def ok(cond,msg,*detail):
 if not cond:raise AssertionError(msg+' '+str(detail))
def locs(p):
 return p.get_by_role('button',name='排版',exact=True),p.get_by_role('combobox',name=re.compile('^字号')),p.get_by_role('combobox',name=re.compile('^行距')),p.get_by_role('button',name='恢复默认',exact=True)
def active(l):return l.evaluate('e=>e===document.activeElement')
def settle(p):p.evaluate('()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
def start(br,width,dark,id=PUBLIC):
 global ACTIVE
 ACTIVE=[id]
 wall='night' if dark else 'sakura'; keys={'zx-theme':'dark' if dark else 'light','zx-wall-state':json.dumps({'id':wall,'auto':False,'interval':10,'excluded':['summer']}),'zx-drafts':json.dumps([PRIV],ensure_ascii=False),'zx-article-drafts-v1':json.dumps([DRAFT],ensure_ascii=False)}
 ctx=br.new_context(viewport={'width':width,'height':750},reduced_motion='reduce' if dark else 'no-preference',storage_state={'cookies':[],'origins':[{'origin':origin,'localStorage':[{'name':k,'value':v} for k,v in keys.items()]}]});ctx.add_init_script(INIT)
 p=ctx.new_page();p.set_default_timeout(30000);log={'requests':[],'external':[],'errors':[]}
 def route(r):
  u=urlsplit(r.request.url)
  if u.netloc!=urlsplit(origin).netloc:log['external'].append(u.netloc);return r.abort()
  log['requests'].append([r.request.method,u.path]);r.continue_()
 ctx.route('**/*',route);p.on('pageerror',lambda e:log['errors'].append(str(e)));p.goto(origin+'/#articles');p.locator('#search').fill(id['title']);p.locator('#posts .post').filter(has_text=id['title']).first.click();p.wait_for_selector('#articleBody');p.wait_for_function("file=>document.documentElement.style.getPropertyValue('--wall').includes(file)&&performance.getEntriesByType('resource').some(e=>e.name.endsWith(file)&&e.responseEnd>0)",arg='/'+wall+'.webp');p.evaluate('document.fonts.ready');settle(p);return ctx,p,log
def snapshot(p):
 state=p.evaluate("""()=>({href:location.href,history:[history.length,history.state],stores:[localStorage,sessionStorage].map(s=>Object.keys(s).sort().map(k=>[k,s[k]])),wall:document.documentElement.style.getPropertyValue('--wall'),theme:document.documentElement.dataset.theme})""")
 # Snapshot the real isolated browser DB before/after the UI interaction as well
 # as the write journal. The digest only contains generated fixtures.
 state['allStoresSHA256']=sha(json.dumps(p.context.storage_state(indexed_db=True),sort_keys=True,ensure_ascii=False))
 return state
def clean(p,log,prev,n):
 ok(prev==snapshot(p),'changed URL/history/storage/wall/theme');ok(log['requests'][n:]==[] and not log['external'] and not log['errors'],'request/errors',log['requests'][n:],log['external'],log['errors']);ok(not p.evaluate('audit.writes'),'storage write',p.evaluate('audit.writes'))
def ref(p,text,pos=None,at=200):
 # Exact rendered Text offset, not DOM block index or a pre/post pixel scroll.
 p.evaluate("""([text,pos,y])=>{const b=document.querySelector('#articleBody'),walk=document.createTreeWalker(b,NodeFilter.SHOW_TEXT);let t;while(t=walk.nextNode()){let at=t.data.indexOf(text);if(at<0)continue;at+=pos||0;let r=document.createRange();r.setStart(t,at);r.setEnd(t,at+1);window.reviewRange=r;const g=r.getBoundingClientRect();window.scrollBy(0,g.top-y);return;}throw Error('missing text marker:'+text)}""",[text,pos,at]);settle(p);return metrics(p)
def metrics(p):
 return p.evaluate("""()=>{let r=reviewRange,g=r.getBoundingClientRect(),n=r.startContainer.parentElement,bar=document.querySelector('.reading-sheet > .chapter-nav,.reader-appearance'),bg=bar.getBoundingClientRect(),h=document.elementFromPoint(g.x+g.width/2,g.y+g.height/2);return {top:Math.round(g.top*10)/10,h:g.height,bar:Math.round(bg.bottom),inReading:g.top+g.height/2>Math.max(0,bg.bottom)&&g.top+g.height/2<innerHeight,hit:n===h||n.contains(h),wide:document.documentElement.scrollWidth-innerWidth,y:scrollY,offset:r.startOffset}}""")
def style(p):
 return p.locator('#articleBody').evaluate("e=>{let s=getComputedStyle(e);return [parseFloat(s.fontSize),parseFloat(s.lineHeight),s.color]}")
def stylecheck(m,f=''):
 ok(m['inReading'] and m['hit'] and m['wide']==0,'reading character covered, outside viewport, or page overflow '+f,m)
def adjust(p,field,key):
 layout,size,spacing,reset=locs(p)
 if layout.get_attribute('aria-expanded')!='true':layout.press('Enter')
 t=size if field=='size' else spacing
 t.focus();t.press(key);settle(p);ok(active(t),'select lost focus')
 # Escape = user closes popup, never scroll to body from a different article.
 p.keyboard.press('Escape');settle(p)
 if layout.get_attribute('aria-expanded')=='true':layout.press('Space')
 ok(layout.get_attribute('aria-expanded')=='false','cannot collapse tools');return style(p)
def reset(p):
 layout,font,lines,clear=locs(p)
 if layout.get_attribute('aria-expanded')!='true':layout.press('Enter')
 clear.press('Enter');settle(p)
 if layout.get_attribute('aria-expanded')=='true':p.keyboard.press('Escape')
 if layout.get_attribute('aria-expanded')=='true':layout.press('Space')
def quiet(p):p.locator('.reader-toggle').press('Space');settle(p)
def shot(p,name):
 im=Image.open(io.BytesIO(p.screenshot(caret="initial"))).convert('RGB');im.save(a.out/(name+'.webp'),'WEBP',lossless=True,method=4)
def matrix(br,w,d):
 ctx,p,l=start(br,w,d)
 try:
  layout,font,spacing,restore=locs(p);base=style(p);quick=p.locator('.reader-toggle');prev=snapshot(p);n=len(l['requests']);p.evaluate("audit.writes=[];window.reviewBody=document.getElementById('articleBody');window.reviewHTML=()=>{const c=reviewBody.cloneNode(true);c.querySelectorAll('input[style]').forEach(e=>{if(!e.style.length)e.removeAttribute('style')});return c.innerHTML};window.reviewMarkup=reviewHTML();")
  ok(layout.count()==1 and p.locator('#readerTypePanel').count()==1 and p.locator('.code-tools #readerTypePanel').count()==0,'duplicate typography chrome')
  records=[]
  for mode in ('normal','quiet'):
   if mode=='quiet':quiet(p)
   ok(p.locator('html[data-quiet-reader]').count()==int(mode=='quiet'),'did not enter expected reader mode')
   if d:ok(p.evaluate("matchMedia('(prefers-reduced-motion:reduce)').matches&&getComputedStyle(document.querySelector('.reading-head')).animationName==='none'"),'reduced motion lost')
   m=ref(p,s(5,5),at=230);stylecheck(m);st=style(p);ok(base[:2]==st[:2],'unexpected default');vals=[]
   # Keyboard only: Tab from the chapter summary until the layout control.
   p.locator('.chapter-nav summary').focus()
   for _ in range(5):
    p.keyboard.press('Tab')
    if active(layout):break
   ok(active(layout),'cannot reach typography by Tab');layout.press('Space');ok(layout.get_attribute('aria-expanded')=='true','no expansion')
   for ctl in [font,spacing,restore]:
    ok(ctl.evaluate("e=>{const r=e.getBoundingClientRect(),h=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return (e===h||e.contains(h))&&r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight}"),'typography option clipped or covered')
   stylecheck(metrics(p),'open settings')
   if (w==320 and d and mode=='normal') or (w==1280 and not d and mode=='quiet'):shot(p,f'{w}-{mode}-controls')
   p.keyboard.press('Escape');ok(active(layout),'Escape focus did not return to opener')
   for field,key in [('size','End'),('line','End'),('size','Home'),('line','Home'),('size','End'),('line','End')]:
    val=adjust(p,field,key);m=metrics(p);stylecheck(m,mode+' '+field+' '+key);vals.append((field,key,val,m['top'],m['y']))
   ok(vals[0][2][0]>base[0] and vals[1][2][1]>vals[0][2][1] and vals[2][2][0]<base[0] and vals[3][2][1]<vals[2][2][1],'controls did not change actual text metrics',base,vals)
   if (w==320 and d) or (w==1280 and not d):shot(p,f'{w}-{"dark" if d else "light"}-{mode}-large')
   reset(p);stylecheck(metrics(p));ok(base[:2]==style(p)[:2],'reset failed',base,style(p));records.append({'mode':mode,'changes':vals,'restored':style(p)})
  ok(p.evaluate("document.getElementById('articleBody')===reviewBody&&reviewHTML()===reviewMarkup"),'replaced or edited article');clean(p,l,prev,n);return {'width':w,'dark':d,'initial':base,'reading':records,'newRequests':0,'writes':0}
 finally:ctx.close()
def toc(br,w):
 ctx,p,l=start(br,w,w==320)
 try:
  # Pick a unique intra-paragraph marker in the middle of long prose, then
  # jump 2 sections away BEFORE changing typography. Returning to the old pixel
  # scroll would miss this actual text by many screenfuls on mobile.
  token='〔第042组〕';m=ref(p,token,at=180);stylecheck(m);summary=p.locator('.chapter-nav summary');nav=p.locator('.chapter-nav')
  summary.press('Enter');nav.get_by_role('button',name=re.compile('^第 7 节')).press('Enter');h=p.locator('#articleBody h2').nth(6)
  ok(not nav.locator('details').evaluate('e=>e.open') and active(h) and h.evaluate("e=>e.getBoundingClientRect().top>=document.querySelector('.chapter-nav').getBoundingClientRect().bottom-1"),'landed under sticky navigation')
  adjust(p,'size','End');adjust(p,'line','End');quiet(p);p.locator('.chapter-back').press('Enter');settle(p);new=metrics(p);stylecheck(new,'chapter return');ok(new['y']!=m['y'],'test did not distinguish semantic return from y return',m,new)
  # Second sequence starts in the middle of a tall paragraph. No directory or
  # heading factor; a paragraph-top anchor alone cannot recover this marker.
  b=ref(p,token,at=230);adjust(p,'size','Home');adjust(p,'line','Home');e=metrics(p);stylecheck(e,'deep long paragraph')
  return {'width':w,'return':{'before':m,'after':new},'longParagraph':{'before':b,'after':e}}
 finally:ctx.close()
def blocks(br,w):
 ctx,p,l=start(br,w,True)
 try:
  adjust(p,'size','End');adjust(p,'line','End')
  b=p.locator('#articleBody');ms=b.locator('.math-block');cs=b.locator('pre');c=b.locator('.code-copy')
  sizes=[]
  for obj in [ms,cs]:
   obj.evaluate("el=>el.scrollIntoView({block:'center'})");settle(p)
   z=obj.evaluate("""e=>{let r=e.getBoundingClientRect(),h=document.elementFromPoint(Math.max(r.left+3,1),r.top+r.height/2);e.scrollLeft=e.scrollWidth;return {w:e.clientWidth,s:e.scrollWidth,x:e.scrollLeft,page:document.documentElement.scrollWidth-innerWidth,hit:e===h||e.contains(h)}}""")
   ok(z['page']==0 and z['hit'] and z['s']>z['w'] and z['x']>1,'long expression did not scroll locally',z);sizes.append(z)
  c.evaluate("e=>e.scrollIntoView({block:'center'})");settle(p);ok(c.evaluate("e=>{const r=e.getBoundingClientRect(),h=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return h===e&&r.left>=0&&r.right<=innerWidth}"),'copy button covered after horizontal scroll')
  p.evaluate('audit.defer=true');c.click();settle(p);ok(p.evaluate('audit.clips.at(-1)')==code,'code bytes changed')
  layout,size,lines,default=locs(p);layout.press('Space');size.focus();size.press('Home');p.evaluate('audit.deny(Error("synthetic delayed refusal"))');p.wait_for_function("document.querySelector('.code-copy-status').textContent.includes('手动复制')")
  ok(active(size),'delayed clipboard stole focus');p.keyboard.press('Escape');p.evaluate('audit.defer=false');c.press('Enter');p.wait_for_function("document.querySelector('.code-copy-status').textContent.includes('已复制')");ok(p.evaluate('audit.clips.at(-1)')==code,'retry lost original')
  summary=p.locator('.chapter-nav summary');summary.press('Enter');sh=p.locator('.chapter-copy').nth(6);sh.scroll_into_view_if_needed();settle(p)
  ok(sh.evaluate("e=>{const r=e.getBoundingClientRect(),h=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return h===e||e.contains(h)}"),'copy chapter control covered');sh.click();link=p.locator('.chapter-share input').input_value();ok(bool(re.search('/#post/review-29/s1-[a-f0-9]+$',link)),'wrong citation URL',link)
  p.keyboard.press('Escape');summary.press('Enter');jump=p.locator('.chapter-nav li').nth(5).locator('button').first;jump.scroll_into_view_if_needed();settle(p)
  ok(jump.evaluate("e=>{const r=e.getBoundingClientRect(),h=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return h===e||e.contains(h)}"),'chapter jump control covered');jump.click();settle(p)
  ok(p.locator('#articleBody h2').nth(5).evaluate("e=>{const r=e.getBoundingClientRect(),h=document.elementFromPoint(r.left+10,r.top+r.height/2);return (h===e||e.contains(h))&&e===document.activeElement&&r.top>=document.querySelector('.chapter-nav').getBoundingClientRect().bottom}"),'jump target obscured')
  quiet(p);layout.press('Space')
  ok(layout.evaluate('e=>e.getBoundingClientRect().right<=innerWidth') and p.evaluate('document.documentElement.scrollWidth===innerWidth'),'overflow after opening');p.keyboard.press('Escape')
  return {'width':w,'formulaAndCode':sizes,'sourceSHA256':sha(code),'deferredDenialFocus':'remains on size select','copyRetry':'original source','chapterCopy':link.split('#')[-1]}
 finally:ctx.close()
def fallback(br):
 ctx,p,l=start(br,320,True,RAW)
 try:
  ok(p.locator('#articleBody.source-only').count()==1 and p.locator('#articleBody').text_content()==raw,'not exact fallback text');m=ref(p,'原始行4096',at=220);stylecheck(m);adjust(p,'size','End');adjust(p,'line','End');e=metrics(p);stylecheck(e,'fallback changed position');reset(p);stylecheck(metrics(p),'fallback reset');ok(p.locator('#articleBody').text_content()==raw,'fallback source changed')
  return {'sourceChars':len(raw),'sourceSHA256':sha(raw),'before':m,'after':e}
 finally:ctx.close()
def keyfocus(br,w):
 fixture={**PUBLIC,'id':'review-29-focus','body':PUBLIC['body'].replace('## 重排观测 7','[本地校对甲](https://example.invalid/alpha) [本地校对乙](https://example.invalid/beta)\n\n## 重排观测 7')}
 ctx,p,l=start(br,w,w==320,fixture)
 try:
  adjust(p,'size','End');adjust(p,'line','End');layout,size,spacing,clear=locs(p);layout.press('Enter')
  one=p.get_by_role('link',name='本地校对甲');two=p.get_by_role('link',name='本地校对乙')
  two.evaluate('e=>e.focus({preventScroll:true})');settle(p);one.evaluate("e=>window.scrollBy(0,e.getBoundingClientRect().top-15)");settle(p)
  coords="e=>{const r=e.getBoundingClientRect(),h=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return {top:r.top,bar:document.querySelector('.chapter-nav').getBoundingClientRect().bottom,hit:h===e||e.contains(h),focused:e===document.activeElement}}"
  before=one.evaluate(coords);ok(not before['hit'] and before['top']<before['bar'],'test target not hidden under sticky panel',before)
  p.keyboard.press('Shift+Tab');settle(p);after=one.evaluate(coords)
  ok(after['hit'] and after['focused'] and after['top']>=after['bar'],'Shift+Tab preserved invisible focus',before,after)
  ok(not l['external'],'external destination requested while merely focusing')
  if w==320:shot(p,'320-keyboard-link-focus')
  return {'width':w,'before':before,'after':after,'externalRequests':0}
 finally:ctx.close()
def header(br):
 ctx,p,l=start(br,320,False)
 try:
  # Use the actual initial route position. At 0px the first paragraph (not
  # just the heading) is readable, but the controls are not yet sticky.
  m=ref(p,s(1,1),at=750);stylecheck(m,'first paragraph');ok(m['y']==0 and m['top']>535,'test did not start at the visible-first-paragraph boundary',m)
  layout,size,spacing,default=locs(p);before=style(p);layout.press('Space');settle(p);opened=metrics(p);stylecheck(opened,'open controls at natural article entry')
  size.press('End');spacing.press('End');settle(p);large=metrics(p);stylecheck(large,'still reading first paragraph while adjusting')
  p.keyboard.press('Escape');settle(p);stylecheck(metrics(p));reset(p);ok(style(p)[:2]==before[:2],'first paragraph reset did not restore metrics')
  return {'width':320,'viewportHeight':750,'before':m,'open':opened,'large':large,'restored':metrics(p)}
 finally:ctx.close()
def routes(br):
 ctx,p,l=start(br,320,False,SHORT)
 try:
  prev=snapshot(p);n=len(l['requests']);before=style(p);p.evaluate('audit.writes=[]');adjust(p,'size','End');quiet(p);ok(p.locator('.chapter-nav').count()==0 and p.locator('#articleBody').inner_text()=='第一段原文。\n\n第二段原文。','short content changed');clean(p,l,prev,n)
  p.locator('.reading-end a.back').press('Enter');p.locator('#search').wait_for();ok(p.locator('#search').input_value()==SHORT['title'] and locs(p)[0].count()==0,'short article exit leaked controls/search');p.go_forward();p.locator('#articleBody').wait_for();ok(style(p)[:2]==before[:2] and not p.locator('html[data-quiet-reader]').count(),'new mount inherits private styling')
  p.goto(origin+'/#post/'+PRIV['id']);p.locator('#articleBody').wait_for();ok(p.locator('.article-title').inner_text()==PRIV['title'],'private route missing');n=len(l['requests']);prev=snapshot(p);p.evaluate('audit.writes=[]');adjust(p,'line','Home');reset(p);clean(p,l,prev,n);ok(not p.locator('.chapter-copy').count(),'private link copy')
  p.goto(origin+'/#compose');p.locator('#articleSource').fill('未保存核对用数据。');p.locator('#articlePreview').click();ok(locs(p)[0].count()==0,'article controls leaked into proof');p.locator('#returnToDraft').click();ok(p.locator('#articleSource').input_value()=='未保存核对用数据。','changed unsaved input')
  return {'short':'no TOC; history forward opens at default','private':'no writes or share buttons','compose':'preview isolated; unsaved text unchanged'}
 finally:ctx.close()
def baseline(br):
 ctx,p,l=start(br,320,False)
 try:
  html=p.locator('.chapter-nav').inner_text();ok(locs(p)[0].count()==0 and p.locator('.reader-toggle').count()==1,'baseline already provides feature');return {'readerBar':html,'layoutControls':0,'computedFontSpacing':style(p)[:2]}
 finally:ctx.close()
out={'distSHA256':{x.name:sha(x.read_bytes()) for x in sorted(a.dist.glob('*')) if x.is_file()},'results':{}}
with sync_playwright() as pw:
 br=pw.chromium.launch(executable_path=os.environ['CHROMIUM_PATH'],headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 out['engine']=br.version
 work=[('baseline',lambda:baseline(br))] if a.baseline else ([(f'matrix-{w}-{d}',lambda w=w,d=d:matrix(br,w,d)) for w in [320,1280] for d in [False,True]]+[(f'toc-{w}',lambda w=w:toc(br,w)) for w in [320,1280]]+[(f'blocks-{w}',lambda w=w:blocks(br,w)) for w in [320,1280]]+[('fallback',lambda:fallback(br)),('routes',lambda:routes(br)),('header',lambda:header(br))]+[(f'focus-{w}',lambda w=w:keyfocus(br,w)) for w in [320,1280]])
 for name,task in work:
  if not re.search(a.only,name):continue
  try:r=task();out['results'][name]={'pass':True,**r}
  except Exception as e:out['results'][name]={'pass':False,'error':str(e)}
  print(name,out['results'][name]['pass'],out['results'][name].get('error',''),flush=True)
  (a.out/'results.json').write_text(json.dumps(out,indent=2,ensure_ascii=False)+'\n')
 br.close()
server.shutdown()
sys.exit(0 if all(v['pass'] for v in out['results'].values()) else 1)
