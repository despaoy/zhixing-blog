"""Independent browser acceptance. Usage: python review.py DIST OUTPUT [--baseline].
CHROMIUM_PATH must point to an actual executable. Only generated public copy/images,
a disposable localhost server, and isolated in-browser clipboard/storage fixtures.
"""
import argparse, functools, hashlib, io, json, os, re, sys, threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
from PIL import Image, ImageDraw, ImageChops
from playwright.sync_api import sync_playwright
P=argparse.ArgumentParser();P.add_argument('dist',type=Path);P.add_argument('out',type=Path);P.add_argument('--baseline',action='store_true');P.add_argument('--only',default='');A=P.parse_args()
A.out.mkdir(parents=True,exist_ok=True)
title='可见性研究：段落、公式与复现实验'
seg='我们保留每行的实验条件；在相同样本上对照两次测量，记录差异及其解释。'
code='\tmean = sum(values) / len(values)  \nprint("样本", mean)\n'
def section(i):
 return f'## 观测 {i}：'+['输入','方法','误差分析','结果'][i-1]+'\n\n'+'\n\n'.join([f'观察 {i}.{n}。'+seg*2 for n in range(1,5)]+(['逐行核对：同一段落应留在视口中。'+seg*3,'公式对照：$L(x)=x^2+2x+1$，其中 $x$ 是本次输入。','```python\n'+code+'```'] if i==3 else [])+[f'记录 {i}.{n}。'+seg*2 for n in range(5,8)])
article={'id':'focus-review','title':title,'body':'\n\n'.join(section(i) for i in range(1,5)),'summary':'同一段阅读实验','category':'科研笔记','tags':['复现'],'date':'2027-01-01'}
private={**article,'id':'private-paper','title':'不公开的合成笔记','body':'本机合成唯一标记。\n\n'+article['body'],'local':True}
def walls():
 out={}
 for dark in [False,True]:
  cols=['#101a32','#7b366c','#3b6d86','#775136'] if dark else ['#ffd7ef','#fff3a4','#a9e1ca','#bacdf2']
  img=Image.new('RGB',(530,307),cols[0]); dr=ImageDraw.Draw(img)
  for y in range(-20,340,35):
   for x in range(-35,550,35):
    j=(x//35+2*y//35)%4; dr.polygon([(x,y),(x+31,y-7),(x+31,y+19),(x+14,y+29)],fill=cols[j]);dr.line([(x,y+7),(x+25,y+8)],fill=cols[(j+1)%4],width=2)
  f=io.BytesIO();img.save(f,format='PNG');out[dark]=f.getvalue()
 return out
IMAGES=walls()
def digest(b):return hashlib.sha256(b).hexdigest()
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
 def do_GET(self):
  if self.path.split('?')[0]=='/app.js':
   raw=(A.dist/'app.js').read_text();spot='const categories=';assert raw.count(spot)==1
   data=raw.replace(spot,'initial.unshift('+json.dumps(article)+');\n'+spot).encode()
   self.send_response(200); self.send_header('Content-type','text/javascript; charset=utf-8'); self.send_header('Content-length',str(len(data))); self.end_headers();self.wfile.write(data)
  else:super().do_GET()
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(A.dist)))
threading.Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
INIT="""window.rx={writes:[],clipboard:[],mode:'ok'}; for(const [proto,keys] of [[Storage.prototype,['setItem','removeItem','clear']],[IDBObjectStore.prototype,['add','put','delete','clear']]])for(const k of keys){const fn=proto[k];proto[k]=function(...args){rx.writes.push([this instanceof Storage?'storage':this.transaction.db.name,k,this instanceof Storage?args[0]:this.name]);return fn.apply(this,args)}} Object.defineProperty(navigator,'clipboard',{value:{writeText(text){rx.clipboard.push(text);if(rx.mode==='wait')return new Promise(ok=>window.finishReviewCopy=ok);if(rx.mode==='deny')return Promise.reject(Error('synthetic denial'));return Promise.resolve()}}});"""
bgjs="""()=>({bg:getComputedStyle(document.body).backgroundImage,wall:document.documentElement.style.getPropertyValue('--wall'),theme:document.documentElement.dataset.theme,storage:[...Object.keys(localStorage)].sort().map(k=>[k,localStorage.getItem(k)]),hash:location.hash,history:history.length,visit:JSON.stringify(history.state)})"""
geom="""p=>{const t=p.firstChild,r=document.createRange();r.setStart(t,7);r.setEnd(t,8);const g=r.getBoundingClientRect(),h=document.elementFromPoint(g.x+g.width/2,g.y+g.height/2);return{x:g.x,y:g.y,width:g.width,height:g.height,hit:p===h||p.contains(h),scroll:scrollY,overflow:document.documentElement.scrollWidth-innerWidth};}"""
def verify(x,s,*values):
 if not x:raise AssertionError(s+' '+str(values))
def ss(page,name):
 im=Image.open(io.BytesIO(page.screenshot())).convert('RGB');im.save(A.out/(name+'.webp'),'WEBP',lossless=True,method=4)
 return im
def vfile(b):return b.encode() if isinstance(b,str) else b
def bsig(s):
 return {k:(digest(str(v).encode()) if k in ('storage','wall','visit','bg') else v) for k,v in s.items()}
def darkstyle(p,t):return p.locator('#theme').click() if (p.evaluate('document.documentElement.dataset.theme')=='dark')!=t else None
def opt(p):return p.get_by_role('button',name=re.compile('专注|恢复外观'))
def state(p):
 b=opt(p); v=b.get_attribute('aria-pressed');return v if v is not None else ('true' if re.search('恢复|退出',b.inner_text()) else 'false')
def mark(p):return p.locator('#articleBody p').filter(has_text='逐行核对').first
def ready(p):
 p.wait_for_function("()=>document.querySelector('#wallStatus')?.textContent.length>0");p.evaluate('document.fonts.ready')
def seed(ctx):
 ctx.add_init_script(INIT)
def setup(ctx,rich=True):
 seed(ctx);logs={'requests':[],'blocked':[],'errors':[]};p=ctx.new_page();p.on('pageerror',lambda err:logs['errors'].append(str(err)))
 def network(r):
  u=urlsplit(r.request.url)
  if u.scheme in ('http','https'):
   if u.netloc!=urlsplit(origin).netloc:logs['blocked'].append(u.netloc);r.abort();return
   logs['requests'].append([r.request.method,u.path])
  r.continue_()
 ctx.route('**/*',network);p.goto(origin+'/#articles'); ready(p)
 # Seed only disposable, explicitly synthetic collections; do not use app internals.
 p.evaluate("""args=>{localStorage.setItem('zx-drafts',args[0]);localStorage.setItem('zx-article-drafts-v1',args[1]);}""",[json.dumps([private],ensure_ascii=False),'{"version":1,"articles":[]}'])
 return p,logs
def open_article(p):
 p.locator('#search').fill(title);p.locator('a.post[href="#post/focus-review"]').click();p.locator('#articleBody').wait_for();ready(p)
def wall(p,dark,auto=False):
 p.locator('#wallSettings').click();p.locator('#wallAuto').set_checked(auto);p.locator('#wallInterval').select_option('10');name='观测-'+('暗' if dark else '明')+'.png';p.locator('#wallUpload').set_input_files({'name':name,'mimeType':'image/png','buffer':IMAGES[dark]})
 p.locator('.wall-option.active').filter(has_text=name).wait_for();p.locator('#wallClose').click()
def settle(p):
 p.evaluate('()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)))')
def clean(p,logs):
 verify(not logs['blocked'] and not logs['errors'],'network / uncaught errors',logs)
def matrix(b,w,dark):
 ctx=b.new_context(viewport={'width':w,'height':760},reduced_motion='reduce' if w==320 else 'no-preference');p,logs=setup(ctx)
 try:
  wall(p,dark); darkstyle(p,dark);open_article(p); para=mark(p);para.evaluate("p=>scrollBy(0,p.getBoundingClientRect().top-205)");settle(p);base=para.evaluate(geom)
  verify(base['hit'] and base['overflow']<=1,'precondition',base)
  tag=f'{w}-'+('dark' if dark else 'light')
  if A.baseline:
   verify(opt(p).count()==0,'baseline unexpectedly has a focus mode');return {'viewport':w,'dark':dark,'toggle':0,'coords':base}
  control=opt(p);verify(control.count()==1 and state(p)=='false','discoverability/semantics',control.count()); before=p.evaluate(bgjs); req0=len(logs['requests'])
  node=p.evaluate("""()=>{window.origNode=document.querySelector('#articleBody');window.origPara=[...origNode.querySelectorAll('p')].find(x=>x.textContent.includes('逐行核对'));window.rx.writes=[];return window.origPara.textContent;}""")
  # screenshot/focus by keyboard without browser autocentering a detached control.
  initial=ss(p,tag+'-before')
  reach=control.evaluate("b=>{let r=b.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight&&b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}");verify(reach,'toggle not clickable mid-paper',base)
  control.click();settle(p)
  mid=para.evaluate(geom);mode=p.evaluate(bgjs)
  verify(state(p)=='true' and mode['wall']==before['wall'] and mode['storage']==before['storage'],'flag/selection/storage')
  verify(mid['hit'] and mid['overflow']<=1 and abs(mid['y']-base['y'])<=3,'same glyph not restored entering',base,mid)
  verify(mode['bg']!=before['bg'] and 'url(' in before['bg'],'backdrop not changed')
  # An opaque gradient covering a still-cached image is valid. Verify actual pixels.
  probe=Image.open(io.BytesIO(p.screenshot())).convert('RGB'); strip=probe.crop((0,150,3,600));verify(len(strip.getcolors(2000) or [])==1,'wall still visible on exposed background',strip.getextrema())
  focused=ss(p,tag+'-focus')
  verify(initial.tobytes()!=focused.tobytes(),'no visual change')
  verify(p.evaluate('origNode===document.querySelector("#articleBody") && origPara.isConnected'),'article re-created')
  if w==320:verify(p.evaluate("document.getAnimations().filter(a=>a.playState==='running').length===0"),'running animation in reduce')
  p.keyboard.press('Space');settle(p);after=para.evaluate(geom);rest=p.evaluate(bgjs)
  verify(state(p)=='false' and before==rest,'wall/history/private/theme not restored',bsig(before),bsig(rest))
  verify(after['hit'] and abs(after['y']-base['y'])<=3,'same glyph not restored exiting',base,after)
  restored=ss(p,tag+'-restored')
  # Exclude a keyboard focus indicator from the visual equality check.
  cut=(0,130,w,750);dr,dg,db=ImageChops.difference(initial.crop(cut),restored.crop(cut)).split()
  dif=ImageChops.lighter(ImageChops.lighter(dr,dg),db);peak=dif.getextrema()[1]
  count=sum(dif.histogram()[1:]); nr=p.locator('.code-copy').evaluate("b=>b.getBoundingClientRect().toJSON()")
  # Headless rasterization may round isolated border pixels by 1–2/255.
  # No drift whatsoever in the text, formula, wallpaper or code area.
  if count:
   ys=range(cut[3]-cut[1]);xs=range(w)
   pts=[(x,y+cut[1]) for y in ys for x in xs if dif.getpixel((x,y))]
   allowed=all(min(abs(x-nr['left']),abs(x-nr['right']))<=5 and min(abs(y-nr['top']),abs(y-nr['bottom']))<=12 for x,y in pts)
   verify(peak<=2 and count<=16 and allowed,'restored pixels differ outside antialiased border',count,peak,nr)
  verify(logs['requests'][req0:]==[] and p.evaluate('rx.writes')==[],'writes or requests from toggling',logs['requests'][req0:],p.evaluate('rx.writes'))
  clean(p,logs);return {'viewport':w,'theme':before['theme'],'complex_wall_source_sha256':digest(IMAGES[dark]),'text_sha256':digest(node.encode()),'normal':base,'focus':mid,'restored':after,'writes':0,'requests_during_toggle':0,'restored_pixel_check':{'area':list(cut),'changed_pixels':count,'max_channel_difference':peak,'outside_copy_button_corners':0}}
 finally:ctx.close()
def flows(b,w):
 ctx=b.new_context(viewport={'width':w,'height':700});p,logs=setup(ctx)
 try:
  open_article(p);ctrl=opt(p); para=mark(p);para.evaluate("p=>scrollBy(0,p.getBoundingClientRect().top-190)");settle(p)
  # Real Tab to focus via the previous summary, then Space to enter.
  summary=p.locator('.chapter-nav summary');summary.focus();p.keyboard.press('Tab')
  verify(ctrl.evaluate("b=>b===document.activeElement"),'Tab does not reach control')
  p.keyboard.press('Space');verify(state(p)=='true','Space keyboard entry')
  saved_y=p.evaluate('scrollY');summary.press('Enter');verify(p.locator('.chapter-nav details').get_attribute('open') is not None,'Enter does not open outline')
  share=p.locator('.chapter-copy').nth(2);p.evaluate("rx.mode='deny'");share.press('Enter')
  manual=p.locator('.chapter-share input');p.wait_for_function("document.activeElement===document.querySelector('.chapter-share input')")
  link=manual.input_value();verify(re.match(re.escape(origin)+'/#post/focus-review/s1-[0-9a-f]{16}$',link),'unsafe/nonportable link',link)
  p.keyboard.press('Escape');verify(state(p)=='true' and summary.evaluate("b=>b===document.activeElement"),'Escape should close open outline first')
  summary.press('Enter');p.locator('.chapter-citable').nth(2).locator('button').first.press('Enter')
  h=p.locator('#articleBody h2').nth(2);h.wait_for();verify(h.evaluate("e=>e===document.activeElement&&e.getBoundingClientRect().top>=document.querySelector('.chapter-nav').getBoundingClientRect().bottom-1"),'heading hidden')
  p.locator('.chapter-back').press('Enter');verify(abs(p.evaluate('scrollY')-saved_y)<=3,'outline cannot restore prior point',saved_y,p.evaluate('scrollY'))
  p.evaluate("rx.mode='ok'");p.locator('.code-copy').press('Enter');p.locator('.code-copy-status').filter(has_text='已复制').wait_for()
  verify(p.evaluate('rx.clipboard.at(-1)')==code,'altered source bytes')
  p.evaluate("rx.mode='deny'");p.locator('.code-copy').press('Enter');f=p.locator('.code-manual');f.wait_for();verify(f.input_value()==code and f.evaluate("e=>e===document.activeElement&&e.selectionEnd===e.value.length"),'manual fallback')
  # Toggle, preserving manual field as the same node with same source payload.
  p.evaluate('window.manualNode=document.querySelector(".code-manual")');ctrl.click();verify(f.evaluate('e=>e===manualNode') and state(p)=='false','copy manual field replaced')
  ctrl.press('Enter');p.evaluate("rx.mode='wait'");p.locator('.code-copy').press('Enter');p.locator('[data-return]').last.click();p.wait_for_selector('#search')
  verify(p.locator('#search').input_value()==title,'return lost list search');verify(opt(p).count()==0 and not p.evaluate("document.documentElement.hasAttribute('data-quiet-reader')"),'mode leaked onto list')
  p.evaluate('finishReviewCopy()');verify(not p.locator('.code-copy-status').count(),'late copy paints list')
  p.go_forward();p.wait_for_selector('#articleBody');verify(state(p)=='false','mode leaked upon new mount')
  other=ctx.new_page();other.goto(link);other.wait_for_selector('#articleBody');other.wait_for_function("document.activeElement===document.querySelectorAll('#articleBody h2')[2]");verify(state(other)=='false','mode leaked to shared link')
  p.goto(origin+'/#post/private-paper');p.wait_for_selector('#articleBody');verify(p.locator('.chapter-copy').count()==0 and '本机合成唯一标记' in p.locator('#articleBody').inner_text(),'private route fixture')
  if opt(p).count(): opt(p).click()
  p.goto(origin+'/#post/private-paper/s1-0000000000000000');p.get_by_role('heading',name='文章不存在').wait_for()
  verify('本机合成唯一标记' not in p.locator('#content').inner_text() and opt(p).count()==0,'private deep link resolved')
  p.goto(origin+'/#compose');p.wait_for_selector('#articleSource');p.locator('#articleSource').fill('未保存输入\n\n## 预览');p.locator('#articlePreview').click()
  verify(p.locator('.chapter-copy').count()==0 and not opt(p).count(),'private proof exposed sharing or route controls');p.locator('#returnToDraft').click();verify(p.locator('#articleSource').input_value()=='未保存输入\n\n## 预览','lost unsaved text')
  clean(p,logs);return {'viewport':w,'keyboard':'Tab/Space/Enter, Escape closes outline','clipboard':'exact original and denied-selection; late completion ignored after leave','share':'cold tab reached intended heading','return':'search retained','privacy':'note-only citation rejected; compose proof has no public control'}
 finally:ctx.close()
def auto(b):
 ctx=b.new_context(viewport={'width':900,'height':800});p,logs=setup(ctx)
 try:
  # Time advances inside page only; no background task or actual user preference touched.
  p.clock.install();wall(p,True,True);open_article(p)
  before=p.evaluate(bgjs); log0=len(logs['requests']);p.evaluate('rx.writes=[]')
  opt(p).press('Enter');p.clock.fast_forward(35000);p.wait_for_timeout(60)
  verify(state(p)=='true' and p.evaluate(bgjs)['storage']==before['storage'],'rotation wrote under quiet')
  verify(p.evaluate('rx.writes')==[] and logs['requests'][log0:]==[],'timer-induced writes/requests',p.evaluate('rx.writes'),logs['requests'][log0:])
  opt(p).press('Enter');verify(p.evaluate(bgjs)==before,'user-selected wall not restored after elapsed interval')
  p.clock.fast_forward(10500);p.wait_for_function("!JSON.parse(localStorage.getItem('zx-wall-state')).id.startsWith('local-') && !document.documentElement.style.getPropertyValue('--wall').includes('blob:')")
  verify(before['wall']!=p.evaluate(bgjs)['wall'],'timer never restarted after exit');clean(p,logs);return {'virtual_ms_in_quiet':35000,'interval_ms':10000,'writes_during_quiet':0,'resumed':True}
 finally:ctx.close()
def stale_decode(b):
 ctx=b.new_context(viewport={'width':800,'height':720});p,logs=setup(ctx)
 try:
  p.clock.install();p.locator('#wallSettings').click();p.locator('#wallAuto').check();p.locator('#wallInterval').select_option('10');p.locator('#wallClose').click();open_article(p)
  p.evaluate("""()=>{let old=HTMLImageElement.prototype.decode;HTMLImageElement.prototype.decode=async function(){await old.call(this);if(this.src.endsWith('/sakura.webp')&&!window.releaseOnce)await new Promise(ok=>window.releaseOnce=ok)};rx.writes=[];}""")
  before=p.evaluate(bgjs);p.clock.fast_forward(10500);p.wait_for_function('Boolean(window.releaseOnce)')
  opt(p).press('Enter');opt(p).press('Space');p.evaluate('releaseOnce()');settle(p)
  verify(before==p.evaluate(bgjs) and not p.evaluate('rx.writes'),'in-flight auto decode clobbered selection after entry->exit',p.evaluate('rx.writes'))
  p.clock.fast_forward(10500);p.wait_for_function("document.documentElement.style.getPropertyValue('--wall').includes('sakura.webp')")
  clean(p,logs);return {'preexisting_auto_decode':'released AFTER entry and exit','stale_writes':0,'subsequent_eligible_tick':'changed to sakura'}
 finally:ctx.close()
def cross_tab(b):
 ctx=b.new_context(viewport={'width':320,'height':720});p,logs=setup(ctx)
 try:
  wall(p,True);open_article(p);opt(p).press('Enter');p.evaluate('rx.writes=[]');other=ctx.new_page();other.goto(origin+'/#articles');ready(other)
  other.locator('#wallSettings').click();other.locator('.wall-option').filter(has_text='深夜小屋').click()
  other.wait_for_function("JSON.parse(localStorage.getItem('zx-wall-state')).id==='night'");changed=other.evaluate("localStorage.getItem('zx-wall-state')"); p.wait_for_function("document.documentElement.style.getPropertyValue('--wall').includes('night.webp')")
  verify(state(p)=='true' and p.evaluate("rx.writes")==[],'reader changed remote choice or unexpectedly exited')
  opt(p).press('Space');verify(p.evaluate("localStorage.getItem('zx-wall-state')")==changed and p.evaluate("(getComputedStyle(document.body).backgroundImage).includes('night.webp')"),'restored stale custom wall')
  clean(p,logs);return {'change':'other tab chose built-in, initially uploaded image in reader','hidden_during_update':True,'showed_latest_on_exit':True,'reader_writes':0}
 finally:ctx.close()
def no_outline(b):
 ctx=b.new_context(viewport={'width':320,'height':720},reduced_motion='reduce');p,logs=setup(ctx)
 try:
  p.goto(origin+'/#post/reading');p.wait_for_selector('#articleBody');verify(not p.locator('.chapter-nav').count(),'not headingless')
  opt(p).press('Enter');verify(state(p)=='true','headingless control fails');opt(p).press('Space');verify(state(p)=='false','headingless exit fails')
  # Original rendering-budget fallback: long text remains raw on screen.
  big='一条保持完整的超长合成文本。\n' * 14000
  rec={**private,'id':'raw-review','body':big}
  p.evaluate("v=>localStorage.setItem('zx-drafts',v)",json.dumps([rec],ensure_ascii=False))
  p.goto(origin+'/#post/raw-review');raw=p.locator('#articleBody.source-only');raw.wait_for();verify(raw.text_content()==big and not p.locator('.chapter-nav').count(),'raw fixture truncated')
  p.evaluate('scrollTo(0,1900);rx.writes=[]');settle(p);y=p.evaluate('scrollY');opt(p).click();opt(p).press('Enter')
  delta=abs(p.evaluate('scrollY')-y);verify(delta<=2 and raw.text_content()==big and not p.evaluate('rx.writes'),'raw text lost, moved or persisted')
  p.goto(origin+'/#home');p.wait_for_selector('.hero');verify(not opt(p).count(),'no-TOC leaked into home')
  clean(p,logs);return {'short':'real reading article without headings','raw_utf16_units':len(big),'raw_return_px_delta':delta,'writes_during_toggle':0}
 finally:ctx.close()
def main():
 result={'baseline':A.baseline,'results':{},'errors':{}}
 manifest={f.name:digest(f.read_bytes()) for f in A.dist.iterdir() if f.is_file() and f.name in ['index.html','app.js','note-render.css','wall.js','reading-chapters.js']};result['production_files']=manifest
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.environ['CHROMIUM_PATH'],args=['--no-sandbox']);result['browser_version']=b.version
  todo=[(f'matrix-{w}-{tone}',lambda w=w,tone=tone:matrix(b,w,tone=='dark')) for w in [320,1280] for tone in ['light','dark']]
  if not A.baseline:todo+=[(f'flow-{w}',lambda w=w:flows(b,w)) for w in [320,1280]]+[('timer',lambda:auto(b)),('stale-decode',lambda:stale_decode(b)),('cross-tab',lambda:cross_tab(b)),('no-outline',lambda:no_outline(b))]
  for name,run in todo:
   if A.only and A.only not in name:continue
   try: result['results'][name]=run(); print('OK',name,flush=True)
   except Exception as e:
    import traceback;traceback.print_exc();result['errors'][name]=str(e).replace(origin,'<local-origin>')[:1700]
  b.close()
 server.shutdown(); (A.out/'results.json').write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n');sys.exit(1 if result['errors'] else 0)
if __name__=='__main__':main()
