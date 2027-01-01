'''#30 independent native-browser review. All content is synthetic. See README.md.'''
import argparse, unicodedata, functools, hashlib, io, json, os, re, sys, threading, traceback
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
from urllib.parse import unquote,urlsplit
from playwright.sync_api import sync_playwright
from PIL import Image
ap=argparse.ArgumentParser();ap.add_argument('dist',type=Path);ap.add_argument('out',type=Path);ap.add_argument('--baseline',action='store_true');ap.add_argument('--only',default='');a=ap.parse_args();a.out.mkdir(parents=True,exist_ok=True)
def sha(x):return hashlib.sha256(x if isinstance(x,bytes) else x.encode()).hexdigest()
TITLE='同题 · 摘录与我的思考'; ID='review-quote-a'; TWIN='review-quote-b'; SECRET='合成私人想法琥珀石23'; DIRTY='未保存的既有札记青梨97'; OLD='旧笔记原字符'; PAR1='前置不摘。甲段：粒度不同，边界仍可比较。';PAR2='乙段：先保留原句，再补自己的解释。后文不摘。'; QUOTE=PAR1[5:]+'\n\n'+PAR2[:-5]
LITERAL='[字面链接](https://example.invalid/never-clipped) **粗体标记** <观察> $a+b$'; CODE='\tvalue = "Q007"  '; CODE2='\tvalue = "Z908"  '; FORM='x_{17}+q'; PAD=lambda i:f'第{i:02}段，'+('观察两个形状的局部差异。注意遮挡和密度，再记录类别边界。'*5)
BODY='\n\n'.join(['## 先读这章']+[PAD(i) for i in range(8)]+['## 正文',PAR1,PAR2,'符号试读：$'+FORM+'$，带下标。','`'+LITERAL+'`','```python\n'+CODE+'\n```','```python\n'+CODE2+'\n```','## 继续读']+[PAD(i) for i in range(8,15)])
def art(id,body):return dict(id=id,title=TITLE,summary='完全合成的公开目录项目',category='科研笔记',date='2027-01-01',tags=['公开夹具'],body=body)
PRIVATE={**art('old-quote-private',OLD),'local':True,'title':'旧私人笔记'}; STUDIO={**art('old-quote-studio','未发布稿'), 'title':'合成文章草稿'};FAKE=[art(ID,BODY),art(TWIN,BODY.replace('粒度不同','形状不同'))]; ACTIVE=FAKE
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
 def do_GET(self):
  if urlsplit(self.path).path!='/app.js':return super().do_GET()
  js=(a.dist/'app.js').read_text();assert js.count('const categories=')==1
  js=js.replace('const categories=','initial.unshift(...'+json.dumps(ACTIVE)+');\nconst categories=');b=js.encode();self.send_response(200);self.send_header('Content-type','text/javascript; charset=utf-8');self.send_header('Content-Length',str(len(b)));self.end_headers();self.wfile.write(b)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(a.dist.resolve())));threading.Thread(target=server.serve_forever,daemon=True).start();origin='http://127.0.0.1:'+str(server.server_port)
INIT="""window.aud={writes:[],clips:[],hist:[],bc:[]};for(const [proto,keys] of [[Storage.prototype,['setItem','removeItem','clear']],[IDBObjectStore.prototype,['add','put','delete','clear']],[IDBFactory.prototype,['deleteDatabase']]])for(const k of keys){const f=proto[k];proto[k]=function(...args){aud.writes.push([k,this.name||'',k==='put'?String(args[1]):typeof args[0]==='string'?args[0]:'']);return f.apply(this,args)}};for(const k of ['pushState','replaceState']){const f=History.prototype[k];History.prototype[k]=function(...args){aud.hist.push([k,args[0],args[2]??'']);return f.apply(this,args)}};const pm=BroadcastChannel.prototype.postMessage;BroadcastChannel.prototype.postMessage=function(v){aud.bc.push([this.name,v]);return pm.call(this,v)};Object.defineProperty(navigator,'clipboard',{value:{writeText(t){aud.clips.push(t);return Promise.reject(Error('unused synthetic clipboard'));},readText(){aud.clips.push('READ');return Promise.resolve('unused');}}});"""
def require(x,msg,*details):
 if not x:raise AssertionError(msg+' '+str(details))
def paint(p):p.evaluate('()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
def state(p):return p.context.storage_state(indexed_db=True)
def openreader(p,id=ID):
 p.goto(origin+'/#articles');p.locator('a.post[href="#post/'+id+'"]').click();p.locator('#articleBody').wait_for();paint(p)
def sess(br,w,empty=False):
 keys={'zx-theme':'dark' if w==320 else 'light','zx-wall-state':json.dumps({'id':'sakura','auto':False,'interval':10,'excluded':[]})}
 if not empty:keys.update({'zx-drafts':json.dumps([PRIVATE],ensure_ascii=False),'zx-article-drafts-v1':json.dumps([STUDIO],ensure_ascii=False)})
 ctx=br.new_context(viewport={'width':w,'height':750},reduced_motion='reduce',storage_state={'cookies':[],'origins':[{'origin':origin,'localStorage':[{'name':k,'value':v} for k,v in keys.items()]}]});ctx.add_init_script(INIT)
 p=ctx.new_page();p.set_default_timeout(6500);J={'requests':[],'errors':[],'downloads':[]};log_page=lambda q:(q.on('pageerror',lambda e:J['errors'].append(str(e))),q.on('download',lambda d:J['downloads'].append(d.suggested_filename)))
 ctx.on('page',log_page);log_page(p)
 def route(r):
  u=urlsplit(r.request.url);J['requests'].append([r.request.method,u.netloc,u.path,u.query,r.request.post_data]);
  if u.netloc!=urlsplit(origin).netloc:return r.abort()
  return r.continue_()
 ctx.route('**/*',route);openreader(p);p.evaluate('document.fonts.ready');p.wait_for_function("performance.getEntriesByType('resource').some(e=>e.name.endsWith('/sakura.webp')&&e.responseEnd>0)");paint(p);p.evaluate('aud.writes=[]');return ctx,p,J
SELECT="""([start,sOff,end,eOff,reverse,container])=>{const el=document.querySelector(container),walk=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let n,x,y,ix,iy;while(n=walk.nextNode()){let i=n.data.indexOf(start),j=n.data.indexOf(end);if(!x&&i>=0){x=n;ix=i+sOff}if(!y&&j>=0){y=n;iy=j+eOff}}if(!x||!y)throw Error('missing text markers');const r=new Range();r.setStart(x,ix);r.setEnd(y,iy);let pos=r.getClientRects()[0];if(container==='#articleBody')scrollBy(0,pos.top-245);const s=getSelection();if(reverse)s.setBaseAndExtent(y,iy,x,ix);else{s.removeAllRanges();s.addRange(r)};return s.toString()}"""
def select(p,start=PAR1,end=PAR2,so=5,eo=None,reverse=False,container='#articleBody'):
 if eo is None:eo=len(end)-5
 got=p.evaluate(SELECT,[start,so,end,eo,reverse,container]);paint(p);return got
def hist(p):return p.evaluate('()=>({href:location.href,state:history.state,events:aud.hist,entries:window.navigation?.entries().map(e=>[e.url,e.getState()])})')
def private_boundary(p,J):
 h=unquote(json.dumps(hist(p),ensure_ascii=False)); req=unquote(json.dumps(J['requests'],ensure_ascii=False));bc=json.dumps(p.evaluate('aud.bc'),ensure_ascii=False)
 for token in (SECRET,DIRTY,PAR1[5:],PAR2[:6],LITERAL[:10]):require(token not in h+req+bc,'private field in URL/history/request/broadcast',token)
 require(not p.evaluate('aud.clips') and not J['errors'] and not J['downloads'],'unexpected clipboard/runtime/download',p.evaluate('aud.clips'),J)
def quiet(p):p.locator('.reader-toggle').press('Enter');paint(p);require(p.locator('html[data-quiet-reader]').count(),'focus mode not active')
def shot(p,name):Image.open(io.BytesIO(p.screenshot())).convert('RGB').save(a.out/(name+'.webp'),'WEBP',lossless=True,method=4)
def baseline(br):
 c,p,J=sess(br,320)
 try:
  b=state(p);n=len(J['requests']);got=select(p);buttons=p.get_by_role('button').all_text_contents();require(got==QUOTE,'native cross-paragraph selection differs',got,QUOTE);require(not any('摘录' in t for t in buttons),'baseline unexpectedly has clip action');quiet(p);select(p);require(state(p)==b and not p.evaluate('aud.writes'),'baseline persisted during selection');private_boundary(p,J)
  return {'owner':'77dcd2060de1a7d29834644c17507d4e3d0216b8','tree':'0995ec6ff11f14f91e5352326c95c18e6309846c','selection':got,'normalAndQuiet':True,'excerptButtons':0,'afterEntryWrites':len(p.evaluate('aud.writes')),'afterEntryRequests':len(J['requests'])-n}
 finally:c.close()
# Candidate scenarios are defined below.
RESULTS={}
def main(cases):
 with sync_playwright() as pw:
  br=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox']);
  caret=None
  for name,fn in cases.items():
   if a.only and not re.search(a.only,name):continue
   try:
    if name=='cancel-forward-keyboard':caret=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--blink-settings=caretBrowsingEnabled=true'])
    RESULTS[name]={'ok':True,'details':fn(caret if name=='cancel-forward-keyboard' else br)};print('PASS '+name,flush=True)
   except Exception as e:RESULTS[name]={'ok':False,'detail':str(e),'trace':traceback.format_exc(limit=4)};print('FAIL '+name+' '+str(e)[:650],flush=True)
  if caret:caret.close()
  ver=br.version;br.close()
 rep={'chromium':ver,'fixture':'synthetic loopback only','distSHA':{f.name:sha(f.read_bytes()) for f in a.dist.glob('*') if f.is_file()},'results':RESULTS};(a.out/'results.json').write_text(json.dumps(rep,ensure_ascii=False,indent=2)+'\n');server.shutdown();return 0 if all(v['ok'] for v in RESULTS.values()) else 1
if a.baseline:sys.exit(main({'baseline-owner':baseline}))
btn=lambda p:p.locator('.reader-excerpt')
block=lambda p:p.locator('.note-excerpt blockquote')
source=lambda p:p.locator('.note-excerpt a')
submit=lambda p:p.locator('#editor button[type=submit]')
def y(p):return p.evaluate('scrollY')
def begin(p,method='mouse'):
 if method=='keys':p.keyboard.press('Alt+Shift+n')
 else:btn(p).click()
 p.locator('#editor').wait_for();block(p).wait_for();paint(p)
def records(p):
 return p.evaluate('''async()=>{const k='zx-drafts',ds=await indexedDB.databases();if(!ds.some(d=>d.name===k+'-tx-v1'))return JSON.parse(localStorage.getItem(k)||'[]');return new Promise((y,n)=>{const o=indexedDB.open(k+'-tx-v1',1);o.onerror=()=>n(o.error);o.onsuccess=()=>{const d=o.result,t=d.transaction('data'),r=t.objectStore('data').get('raw');t.oncomplete=()=>{d.close();y(JSON.parse(r.result))};t.onabort=()=>{d.close();n(t.error)}}})}''')
def check_source(p,id=ID):
 s=source(p);require(s.count()==1,'missing or duplicate link',p.locator('.note-excerpt').all_text_contents());require(s.get_attribute('href')=='#post/'+id,'not the static article identity',s.get_attribute('href'));require(TITLE in p.locator('.note-excerpt').inner_text(),'source title not retained')
def arrow_select(p):
 # Native browser caret mode. Reach the chapter control by Tab, jump by Enter,
 # then advance from the actual focused heading into the first paragraph.
 for i in range(45):
  p.keyboard.press('Tab')
  if p.locator('.chapter-nav summary').evaluate('e=>e===document.activeElement'):break
 else:raise AssertionError('Tab did not reach chapter list')
 p.keyboard.press('Enter')
 for i in range(15):
  p.keyboard.press('Tab')
  if p.get_by_role('button',name=re.compile('^第 2 节')).evaluate('e=>e===document.activeElement'):break
 else:raise AssertionError('Tab did not reach target chapter button')
 p.keyboard.press('Enter')
 for i in range(15):
  p.keyboard.press('ArrowRight')
  if p.evaluate('s=>getSelection().focusNode?.textContent===s&&getSelection().focusOffset===5',PAR1):break
 else:raise AssertionError('Keyboard caret did not reach source text')
 for i in range(5):p.keyboard.press('Shift+ArrowRight')
 s=p.evaluate('getSelection().toString()');require(s==PAR1[5:10],'native keyboard selection failed',s);return s
def safe_reader(p):return p.evaluate("""()=>({y:scrollY,quiet:document.documentElement.hasAttribute('data-quiet-reader'),w:document.documentElement.scrollWidth-innerWidth,hash:location.hash,title:document.querySelector('.article-title')?.textContent})""")
def explicit_return(p,id=ID):p.wait_for_url('**/#post/'+id);p.locator('#articleBody').wait_for();paint(p)
def matrix(br,w,focus):
 c,p,J=sess(br,w)
 try:
  if focus:quiet(p)
  n=len(J['requests']);s0=state(p);expected=select(p,reverse=w==320);require(expected==QUOTE,'selected range differs');before=safe_reader(p);require(before['y']>700,'need nontrivial scroll');
  if w==320 and not focus:shot(p,'320-selected-reader')
  begin(p,'keys' if focus else 'mouse');require(block(p).inner_text()==QUOTE and not block(p).locator('*').count(),'not exact, plain-text quote',block(p).inner_text(),block(p).inner_html());check_source(p);require(p.locator('#title').input_value()==TITLE,'wrong seed title');require(not p.locator('#body').input_value(),'comment not initially empty');p.locator('#body').fill(SECRET);p.locator('#title').fill('自定标题-'+SECRET)
  require(state(p)==s0 and not p.evaluate('aud.writes'),'opening/typing wrote storage');require(len(J['requests'])==n,'request during opening/typing');require(p.evaluate('document.documentElement.scrollWidth===innerWidth'),'editor wider than screen');private_boundary(p,J)
  if w==320 and focus:shot(p,'320-quote-editor')
  submit(p).press('Enter');explicit_return(p);after=safe_reader(p);require(abs(after['y']-before['y'])<=2,'did not return to same reading position',before,after);require(before==after,'mode or reader changed',before,after);
  if w==1280 and focus:shot(p,'1280-saved-reader');
  rr=records(p);require(len(rr)==2 and PRIVATE in rr,'existing note changed/not exactly one addition',rr);v=[v for v in rr if v.get('excerpt')][0];require(v['excerpt']=={'v':1,'articleId':ID,'title':TITLE,'text':QUOTE} and v['body']==SECRET,'stored excerpt or comment differs',v)
  require(len(J['requests'])==n,'unexpected request after save',J['requests'][n:]);private_boundary(p,J);saved=v['id'];p.locator('nav [href="#notebook"]').click();p.locator('#search').fill(SECRET);p.locator('#posts .post').first.click();block(p).wait_for();require(block(p).inner_text()==QUOTE and SECRET in p.locator('#articleBody').inner_text(),'persisted private reader mismatch');check_source(p);require(not btn(p).count(),'public clipping in private reader');p.reload();block(p).wait_for();check_source(p);require(block(p).inner_text()==QUOTE,'reload changed quote');source(p).click();explicit_return(p);require('粒度不同' in p.locator('#articleBody').inner_text(),'source incorrectly resolved to same-title twin');p.locator('nav [href="#articles"]').click();p.locator('#search').fill(SECRET);require(p.locator('#posts .post').count()==0,'private text in public search');private_boundary(p,J)
  return {'width':w,'quiet':focus,'atSelection':before,'afterSave':after,'noteCountAfterSave':len(rr),'sameTitleSourceVerified':True,'beforeSaveWrites':0,'transitionRequests':0,'clipboard':0,'reloaded':True}
 finally:c.close()
def cancel_forward(br):
 c,p,J=sess(br,320)
 try:
  s0=state(p);n=len(J['requests']);wanted=arrow_select(p);before=safe_reader(p);begin(p,'keys');require(block(p).inner_text()==wanted,'native selection not preserved');p.locator('#body').fill(SECRET);p.locator('#cancelEdit').press('Enter');explicit_return(p);require(safe_reader(p)==before,'cancel lost position',safe_reader(p),before);require(state(p)==s0,'cancel mutated notes');p.go_forward();p.locator('#editor').wait_for();require(not block(p).count() and not p.locator('#body').input_value() and not p.locator('#title').input_value(),'cancelled excerpt resurrected on Forward');require(not p.evaluate('aud.writes') and len(J['requests'])==n,'cancel/forward wrote or fetched');private_boundary(p,J);return {'nativeShiftArrowChars':wanted,'cancelWrites':0,'cancelForwardEmpty':True,'position':before['y']}
 finally:c.close()
def literal_ranges(br):
 c,p,J=sess(br,1280)
 try:
  s0=state(p);n=len(J['requests']);results=[]
  for kind,i in [('literal',0),('codeB',0),('math',0),('bothCode',0)]:
   if kind=='literal':select(p,LITERAL,LITERAL,0,len(LITERAL));expected=LITERAL
   if kind=='codeB':
    p.locator('#articleBody pre code').nth(1).evaluate("e=>{e.scrollIntoView({block:'center'});const r=document.createRange();r.selectNodeContents(e);let s=getSelection();s.removeAllRanges();s.addRange(r)}");expected=CODE2
   if kind=='math':
    p.locator('#articleBody p').filter(has_text='符号试读').evaluate("e=>{e.scrollIntoView({block:'center'});const r=document.createRange();r.selectNodeContents(e);const s=getSelection();s.removeAllRanges();s.addRange(r)}");expected=None
   if kind=='bothCode':
    p.locator('#articleBody').evaluate("e=>{const a=e.querySelectorAll('pre > code');a[0].scrollIntoView({block:'center'});const r=document.createRange();r.setStartBefore(a[0]);r.setEndAfter(a[1]);const s=getSelection();s.removeAllRanges();s.addRange(r)}");expected=None
   paint(p);native=p.evaluate('getSelection().toString()');begin(p,'keys');txt=block(p).inner_text();require(not block(p).locator('a,img,math,b,strong,input,button').count(),'quote interpreted as formatting');
   if kind=='literal':require(txt==expected,'Markdown-like text changed',txt,expected)
   if kind=='codeB':require(txt==native or txt==expected or txt==expected+'\n','code B not preserved',repr(txt),repr(native));require('Q007' not in txt and 'Z908' in txt,'wrong code object')
   if kind=='math':require('符号试读' in txt and '带下标。' in txt and txt.count('17')==1 and unicodedata.normalize('NFKC',txt).count('q')==1,'math metadata duplicated or missing',txt)
   if kind=='bothCode':require(txt.count('Q007')==1 and txt.count('Z908')==1 and '复制' not in txt,'collated wrong codes or tool text',txt)
   results.append({'kind':kind,'selected':native,'excerpt':txt});p.locator('#cancelEdit').click();explicit_return(p)
  require(s0==state(p) and not p.evaluate('aud.writes') and len(J['requests'])==n,'cancelled examples persisted or fetched');private_boundary(p,J);return results
 finally:c.close()
def stale_tabs(br):
 c,p,J=sess(br,1280)
 try:
  second=c.new_page();openreader(second,TWIN);select(p);begin(p,'keys');p.locator('#body').fill(SECRET);two=select(second,PAR1.replace('粒度不同','形状不同'));begin(second,'keys');second.locator('#body').fill('同题另一篇的想法');submit(second).click();explicit_return(second,TWIN);check_source(p);require(p.locator('#body').input_value()==SECRET and block(p).inner_text()==QUOTE,'another tab write replaced live input');submit(p).click();explicit_return(p);rr=records(p);require(len(rr)==3 and PRIVATE in rr,'concurrent/stale note loss',rr);r=[x for x in rr if 'excerpt' in x];require({v['excerpt']['articleId'] for v in r}=={TWIN,ID} and len(set(x['id'] for x in r))==2,'identities conflated',r);private_boundary(p,J);private_boundary(second,J);return {'noteCount':len(rr),'independentSourceIds':sorted(x['excerpt']['articleId'] for x in r),'oldNoteIntact':True,'staleInputKept':True}
 finally:c.close()
def queued(br):
 c,p,J=sess(br,320)
 try:
  s0=state(p);holder=c.new_page();openreader(holder);n=len(J['requests']);holder.evaluate("""()=>{navigator.locks.request('zx-drafts',()=>new Promise(r=>window.releaseReviewLock=r))}""");holder.wait_for_function('typeof releaseReviewLock==="function"');select(p);begin(p,'keys');p.locator('#body').fill(SECRET);submit(p).click();p.wait_for_function("async()=>(await navigator.locks.query()).pending.some(l=>l.name==='zx-drafts')");require(submit(p).is_disabled(),'queued save not disabled');p.locator('#cancelEdit').click();explicit_return(p);holder.evaluate('releaseReviewLock()');p.wait_for_function("async()=>!(await navigator.locks.query()).held.some(l=>l.name==='zx-drafts')");paint(p);require(state(p)==s0 and not p.evaluate('aud.writes'),'cancelled queued write committed');select(p);begin(p,'keys');require(not p.locator('#body').input_value(),'cancelled thought resurfaced');submit(p).dblclick();explicit_return(p);rr=records(p);require(len(rr)==2 and rr[0]['excerpt']['text']==QUOTE and rr[0]['body']=='','double activation/optional thought error',rr);private_boundary(p,J);return {'queuedCancelWrites':0,'nativeLockExercised':True,'rapidSaveActivations':2,'newNotes':1,'emptyThoughtAllowed':True}
 finally:c.close()
def dirty(br):
 c,p,J=sess(br,320)
 try:
  p.goto(origin+'/#write/'+PRIVATE['id']);p.locator('#body').fill(DIRTY);p.locator('nav [href="#articles"]').click();p.locator('a.post[href="#post/'+ID+'"]').click();p.locator('#articleBody').wait_for();select(p);begin(p,'keys');p.locator('#body').fill(SECRET);submit(p).click();explicit_return(p);p.go_back();p.locator('#posts').wait_for();p.go_back();p.locator('#body').wait_for();require(p.locator('#body').input_value()==DIRTY and p.locator('#title').input_value()==PRIVATE['title'],'original edited note lost');require(PRIVATE in records(p) and len(records(p))==2,'old note unexpectedly overwritten');private_boundary(p,J);return {'historyTraversals':2,'oldEditRestored':True,'oldPersistedNoteIntact':True}
 finally:c.close()
def scope(br):
 c,p,J=sess(br,320)
 try:
  s0=state(p);n=len(J['requests']);p.locator('.article-title').evaluate("e=>{let r=new Range();r.selectNodeContents(e);getSelection().removeAllRanges();getSelection().addRange(r)}");p.keyboard.press('Alt+Shift+n');paint(p);require(not p.locator('#editor').count(),'accepted article header selection');p.keyboard.press('Control+a');p.keyboard.press('Alt+Shift+n');paint(p);require(not p.locator('#editor').count(),'accepted whole-page selection');select(p);p.locator('#articleBody p').first.click();paint(p);p.keyboard.press('Alt+Shift+n');paint(p);require(not p.locator('#editor').count(),'accepted stale collapsed range');
  for route,ready in [('#post/'+PRIVATE['id'],'#articleBody'),('#write/'+PRIVATE['id'],'#body'),('#compose/'+STUDIO['id'],'#articleBodyInput'),('#post/missing-quote-source','.page h2')]:
   p.evaluate('(h)=>location.hash=h',route);p.wait_for_function("h=>location.hash===h&&!!document.querySelector('.page')&&!document.querySelector('.reader-excerpt')",arg=route);require(not btn(p).count(),'clip control outside catalogue',route)
  require(state(p)==s0 and not p.evaluate('aud.writes'),'scope guard persisted');private_boundary(p,J);return {'headerWholePageCollapsed':'ignored','privateAndMissing':'no entry','scopeWrites':0}
 finally:c.close()
def invalidsource(br):
 c,p,J=sess(br,1280)
 try:
  sel=select(p);begin(p,'keys');p.locator('#body').fill(SECRET);submit(p).click();explicit_return(p);v=[v for v in records(p) if 'excerpt' in v][0];h='#post/'+v['id'];p.goto(origin+'/'+h);block(p).wait_for();check_source(p)
  # Model a later deploy removing only the static public entry, with the other
  # identically titled article and the committed private note left intact.
  global ACTIVE
  try:
   ACTIVE=[FAKE[1]];p.reload();p.locator('.article-title').wait_for();require(SECRET in p.locator('#content').inner_text() and QUOTE in p.locator('#content').inner_text(),'missing source erased saved note');require(not source(p).count(),'unavailable source still linked',source(p).get_attribute('href') if source(p).count() else '');require(not btn(p).count(),'private fallback exposes clip');require(v in records(p),'missing source mutated note');private_boundary(p,J);return {'removedId':ID,'presentSameTitle':TWIN,'activeSourceLinks':0,'quoteThoughtPreserved':True}
  finally:ACTIVE=FAKE
 finally:c.close()
def reedit(br):
 c,p,J=sess(br,1280)
 try:
  select(p,LITERAL,LITERAL,0,len(LITERAL));begin(p,'keys');p.locator('#body').fill(SECRET);submit(p).click();explicit_return(p);v=[v for v in records(p) if v.get('excerpt')][0];p.goto(origin+'/#post/'+v['id']);block(p).wait_for();require(LITERAL==block(p).inner_text() and not block(p).locator('a,strong,math,观察').count(),'persisted literal text formatted');p.get_by_role('link',name='编辑笔记').click();p.locator('#body').fill('后来补充');submit(p).click();p.wait_for_url('**/#post/'+v['id']);block(p).wait_for();rr=records(p);new=next(z for z in rr if z['id']==v['id']);require(len(rr)==2 and new['body']=='后来补充' and new['excerpt']==v['excerpt'],'edit dropped quote or duplicated');private_boundary(p,J);return {'literalOnReload':True,'addedOnEdit':0,'sourceAndQuotePreserved':True,'privateEdit':True}
 finally:c.close()
def dirty_forward(br):
 c,p,J=sess(br,1280)
 try:
  # The forward history entry itself is the only parked copy. A new ordinary
  # #write navigation normally prunes it; refusal or an explicit return to the
  # still reachable dirty editor are both valid, but silent loss is not.
  p.locator('a[href="#write"]').first.click();p.locator('#body').fill(DIRTY);p.locator('#title').fill('前进历史的旧输入');p.go_back();explicit_return(p);select(p);p.keyboard.press('Alt+Shift+n');paint(p)
  if p.locator('#editor').count() and p.locator('#body').input_value()==DIRTY:how='explicit pull-forward of original'
  elif not p.locator('#editor').count():
   p.go_forward();p.locator('#editor').wait_for();require(p.locator('#body').input_value()==DIRTY,'forward entry replaced');how='refused prune; Forward retrieved original'
  else:
   p.locator('#cancelEdit').click();explicit_return(p);p.go_forward();p.locator('#editor').wait_for();require(p.locator('#body').input_value()==DIRTY,'forward dirty editor silently pruned');how='parked original remains reachable after cancel'
  require(records(p)==[PRIVATE],'unsaved content reached DB');private_boundary(p,J);return {'outcome':how,'oldDraft':True,'writes':0}
 finally:c.close()
def malformed(br):
 c,p,J=sess(br,1280)
 try:
  # A real malformed legacy value, supplied by test setup only; actual writer
  # is exercised through the normal button, never a simulated storage failure.
  p.evaluate("localStorage.setItem('zx-drafts','{unreadable')");p.evaluate('aud.writes=[]');select(p);begin(p,'keys');p.locator('#body').fill(SECRET);submit(p).click();p.wait_for_function("document.querySelector('#editor button[type=submit]')?.disabled===false");require(p.locator('#body').input_value()==SECRET and block(p).inner_text()==QUOTE and p.evaluate("localStorage.getItem('zx-drafts')")== '{unreadable','malformed DB damaged, changed route or withdrew input');require(not p.evaluate('aud.writes'),'storage changed on rejection');private_boundary(p,J);return {'rawUnmodified':True,'quoteAndThoughtRetained':True,'withheldSave':True}
 finally:c.close()
def restored_retry(br):
 c,p,J=sess(br,320)
 try:
  quiet(p);typ=p.get_by_role('button',name='排版',exact=True);typ.press('Enter');p.get_by_role('combobox',name='字号').select_option('largest');p.get_by_role('combobox',name='行距').select_option('loose');p.keyboard.press('Escape')
  select(p);before=safe_reader(p);begin(p,'keys');p.locator('#body').fill(SECRET);p.go_back();explicit_return(p);first=safe_reader(p);require(before==first,'first Back lost reading context',before,first)
  p.go_forward();block(p).wait_for();require(p.locator('#body').input_value()==SECRET and block(p).inner_text()==QUOTE,'Forward failed to restore quote+comment');submit(p).press('Enter');explicit_return(p);after=safe_reader(p);size=p.locator('.reading-sheet').get_attribute('data-read-size')
  require(before==after and size=='largest','resumed excerpt save lost reading context',before,after,size);require(len(records(p))==2,'resumed excerpt save count');private_boundary(p,J);return {'source':before,'afterBack':first,'afterResumedSave':after,'size':size}
 finally:c.close()

def singlepage(br):
 c,p,J=sess(br,320)
 try:
  p.evaluate("Object.defineProperty(navigator,'locks',{configurable:true,value:undefined})");s0=state(p);select(p);before=safe_reader(p);begin(p,'keys');p.locator('#body').fill(SECRET)
  p.once('dialog',lambda d:d.dismiss());submit(p).click();require(state(p)==s0 and p.locator('#body').input_value()==SECRET,'fallback confirmation decline wrote or lost input');
  p.once('dialog',lambda d:d.accept());submit(p).click();p.locator('#checkNote:not([hidden])').wait_for();rr=records(p);require(len(rr)==2 and rr[0]['excerpt']['text']==QUOTE and rr[0]['body']==SECRET,'canonical single-page save failed');require(p.locator('#body').input_value()==SECRET,'single-page mode cleared confirmation input');p.locator('#cancelEdit').click();explicit_return(p);require(before==safe_reader(p) and rr==records(p),'return affected confirmed note or place');private_boundary(p,J);return {'maskedWebLocks':True,'realIDB':True,'declinedWrites':0,'confirmedNew':1,'samePosition':before['y']}
 finally:c.close()
def raw_fallback(br):
 c,p,J=sess(br,1280)
 global ACTIVE
 try:
  # Cross the documented full-body render budget to exercise the application's
  # real plaintext fallback; no missing-resource or renderer mock is used.
  marker='大文本第5717条：没有 Markdown 解释。';raw=''.join('大文本第%04d条：没有 Markdown 解释。'%i+'\n' for i in range(6200));ACTIVE=[art(ID,raw),FAKE[1]];p.reload();p.locator('#articleBody.source-only').wait_for();paint(p);n=len(J['requests']);p.evaluate('aud.writes=[]');sel=select(p,marker,marker,2,len(marker)-1);begin(p,'keys');require(block(p).inner_text()==sel and sel==marker[2:-1],'plaintext fallback clipped wrong range');p.locator('#cancelEdit').click();explicit_return(p);require(not p.evaluate('aud.writes') and n==len(J['requests']),'plaintext clip/cancel changed storage/network');private_boundary(p,J);return {'sourceUnits':len(raw),'sourceOnly':True,'selected':sel,'cancelWrites':0}
 finally:ACTIVE=FAKE;c.close()
def drag_mouse(br,w):
 c,p,J=sess(br,w)
 try:
  n=len(J['requests']);s0=state(p);pos=p.evaluate("""([s,e])=>{function caret(txt,at){let node=[...document.querySelectorAll('#articleBody p')].find(p=>p.textContent===txt).firstChild;let r=new Range();r.setStart(node,at);r.collapse(true);return r.getBoundingClientRect()}let g=caret(s,5);scrollBy(0,g.top-255);return [[s,5],[e,e.length-5]].map(([t,i])=>{const b=caret(t,i);return [b.x+.15,b.y+b.height/2]})}""",[PAR1,PAR2]);p.mouse.move(*pos[0]);p.mouse.down();p.mouse.move(*pos[1],steps=12);p.mouse.up();paint(p);got=p.evaluate('getSelection().toString()');require(got==QUOTE,'real pointer drag extent unexpectedly different',pos,got);require(not p.evaluate('aud.writes'),'selection wrote before button');before=safe_reader(p);btn(p).click();block(p).wait_for();require(QUOTE==block(p).inner_text(),'pointer handler collapsed selection');p.locator('#cancelEdit').click();explicit_return(p);require(state(p)==s0 and safe_reader(p)==before and n==len(J['requests']),'pointer path altered state or place');private_boundary(p,J);return {'width':w,'startEnd':pos,'quote':got,'selectedOnlyWrites':0,'cancelPosition':before['y']}
 finally:c.close()

def committed_forward(br):
 c,p,J=sess(br,1280)
 try:
  select(p);begin(p,'keys');p.locator('#body').fill(SECRET);submit(p).click();explicit_return(p);require(len(records(p))==2,'save count');p.go_forward();p.locator('#body').wait_for();require(not p.locator('#body').input_value() and not p.locator('#title').input_value() and not block(p).count(),'committed seed/secret revived on Forward');fresh=records(p);submit(p).click();require(records(p)==fresh,'blank Forward created duplicate');private_boundary(p,J);return {'existingPrivate':1,'newPrivate':1,'forwardEmpty':True,'newAfterBlankSubmit':0}
 finally:c.close()
def traversal_failure(br):
 c,p,J=sess(br,320)
 try:
  select(p);before=safe_reader(p);begin(p,'keys');p.locator('#body').fill(SECRET)
  # Fail only the same-document Navigation API completion. The submit click,
  # transaction, retained input and subsequent browser Back are real.
  p.evaluate("""()=>{window.realTraverse=navigation.traverseTo.bind(navigation);Object.defineProperty(navigation,'traverseTo',{configurable:true,value:(key)=>{window.rejectedTraverse=key;return {finished:Promise.reject(new DOMException('synthetic denied traversal','AbortError'))}}})}""");n=len(J['requests']);submit(p).click();p.wait_for_function("document.querySelector('#saveStatus')?.textContent.includes('暂不可达')");got=p.locator('#saveStatus').inner_text();rr=records(p);require(len(rr)==2 and rr[0]['body']==SECRET and rr[0]['excerpt']['text']==QUOTE and PRIVATE in rr,'failed traversal lost committed data');require('已保存' in got and p.locator('#body').input_value()==SECRET,'denied traversal not clearly distinguished from failed save',got);p.keyboard.press('Enter');require(rr==records(p),'denied traversal enabled repeat commit');p.evaluate("delete navigation.traverseTo");p.go_back();explicit_return(p);require(rr==records(p) and p.url.endswith('#post/'+ID),'manual Back created duplicate/stranded reader');require(n==len(J['requests']),'denied navigation made a network request');private_boundary(p,J);return {'injected':'Navigation API traversal rejection only','observed':got,'committedCopies':1,'recoverableViaBrowserBack':True}
 finally:c.close()

CASES={**{f'{w}-'+('focus' if q else 'normal'):(lambda br,w=w,q=q:matrix(br,w,q)) for w in (320,1280) for q in (False,True)},'cancel-forward-keyboard':cancel_forward,'literal-math-code':literal_ranges,'cross-tab-stale':stale_tabs,'queued-cancel-double-save':queued,'undo-redo-then-save':restored_retry,'dirty-existing-backward':dirty,'dirty-existing-forward':dirty_forward,'scope-stale-selection':scope,'missing-source-same-title':invalidsource,'edit-saved-literal':reedit,'malformed-authority':malformed,'single-page-no-locks':singlepage,'full-source-fallback':raw_fallback,'pointer-drag-320':lambda br:drag_mouse(br,320),'pointer-drag-1280':lambda br:drag_mouse(br,1280),'committed-forward':committed_forward,'failed-traversal-after-commit':traversal_failure}
sys.exit(main(CASES))
