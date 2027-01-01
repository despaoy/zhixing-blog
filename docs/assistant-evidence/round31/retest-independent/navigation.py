"""Independent CI #31 failure triage; browser and synthetic profiles, no registered tests.
Probes the shared DOM selector race on exact archived code under genuine events and
an event-dispatch fixture; checks public content, filters and history after mount.
Dependencies: Python Playwright; set CHROMIUM_PATH.
"""
import os,sys,json,pathlib,threading,hashlib
from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
P=pathlib.Path
MARK='R31_RETEST_PRIVATE_机内'
Q='R31_RETEST_PUBLIC_只在公开'
NEEDLE=MARK+' literal'
A='route31-a'
fx=[dict(id='route31-private-'+str(i),local=True,title=MARK+str(i),category='生活日常',summary=MARK,body=MARK+' original thought',tags=['私人'],date='2026-12-20',
 excerpt={'v':1,'articleId':A,'title':'公开文章甲','text':MARK+' literal '+str(i)}) for i in range(2)]
public=dict(id=A,title='公开文章甲',category='生活日常',body=Q,summary=Q,tags=['公开'],date='2026-12-20')
def j(x):return json.dumps(x,ensure_ascii=False,separators=(',',':'))
def check(ok,msg):assert ok,msg
class Handler(SimpleHTTPRequestHandler):
 def do_GET(self):
  if self.path.split('?')[0]=='/app.js':
   blob=(DIST/'app.js').read_text().replace('const categories=','initial.unshift('+j(public)+');\nconst categories=',1).encode()
   self.send_response(200);self.send_header('Content-Type','text/javascript');self.send_header('Content-Length',str(len(blob)));self.end_headers();self.wfile.write(blob)
  else:super().do_GET()
 def log_message(self,*a):pass
 def end_headers(self):self.send_header('Cache-Control','no-store');super().end_headers()
MON=r"""(()=>{
const a=window.probe31={writes:[],events:[],frames:[]}
const inspect=(event)=>({event,hash:location.hash,scope:document.querySelector('#content h2')?.textContent||null,
 label:document.querySelector('#search')?.getAttribute('aria-label')||null,
 count:document.querySelector('#count')?.textContent||null,priv:!!document.querySelector('#excerptReview'),
 marker:document.querySelector('#content')?.innerHTML.includes('R31_RETEST_PRIVATE_')||false})
window.probeRead=inspect;
for(const [proto,n] of [[Storage.prototype,'setItem'],[Storage.prototype,'removeItem'],[Storage.prototype,'clear'],[IDBObjectStore.prototype,'put'],[IDBObjectStore.prototype,'add'],[IDBObjectStore.prototype,'delete'],[IDBObjectStore.prototype,'clear']]){
 const old=proto[n];proto[n]=function(...args){a.writes.push([n,args[0]===undefined?null:String(args[0]).slice(0,16)]);return old.apply(this,args)}
}
addEventListener('hashchange',()=>a.events.push(inspect('hashchange-before-router')),true);
const observer=new MutationObserver(()=>{if(document.querySelector('#content'))a.events.push(inspect('DOM'))})
observer.observe(document,{subtree:true,childList:true})
let go=false;let i=0;
addEventListener('load',()=>{go=true;function frame(){if(!go)return;if(++i<8000)a.frames.push(inspect('rAF'));requestAnimationFrame(frame)}requestAnimationFrame(frame)})
})()"""
def new(b,wp,fixture=True,gate=False):
 ctx=b.new_context(viewport={'width':wp,'height':800},storage_state={'cookies':[],'origins':[{'origin':url,'localStorage':[
  *([{'name':'zx-drafts','value':j(fx)}] if fixture else []),
  {'name':'zx-wall-state','value':j({'id':'manga','auto':False})}]}]})
 ctx.add_init_script(MON);req=[];errors=[]
 ctx.on('request',lambda r:req.append((r.method,r.url,r.post_data)))
 ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url+'/') else r.abort())
 # This fixture registers a listener *before* application scripts. Navigation is real;
 # only delivery of one hashchange listener is held. The timer value is not a proposed fix.
 if gate:ctx.add_init_script("""(()=>{const orig=window.addEventListener;window.qaRelease=null;window.qaHold=true;
 window.addEventListener=function(name,fn,opts){if(name==='hashchange' && fn.name==='route'){return orig.call(this,name,e=>{if(window.qaHold&&location.hash==='#articles'){window.qaRelease=()=>{window.qaHold=false;fn(e)};return}fn(e)},opts)}return orig.call(this,name,fn,opts)}})()""")
 p=ctx.new_page();p.on('pageerror',lambda e:errors.append(str(e)));p.set_default_timeout(12000);p.set_default_navigation_timeout(45000)
 p.goto(url+'/#notebook');ready(p,'notebook')
 p.locator('#wallStatus').filter(has_text='当前壁纸：漫画手账').wait_for(state='attached')
 p.evaluate('()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
 return ctx,p,req,errors
def ready(p,route):
 # Distinct heading + navigation state + exact URL: none are shared between old and new route.
 heading={'articles':'全部文章','notebook':'我的私人笔记','home':'最近文章','archive':'文章归档','later':'稍后阅读','studio':'文章草稿箱'}[route]
 p.wait_for_function("""([h,r])=>location.hash==='#'+r &&
  [...document.querySelectorAll('#content h2')].some(el=>el.textContent===h) &&
  document.querySelector('[data-nav="'+r+'"]').getAttribute('aria-current')==='page'""",arg=[heading,route])
 if route=='articles':p.get_by_role('searchbox',name='搜索文章',exact=True).wait_for()
 if route=='notebook':p.get_by_role('searchbox',name='搜索私人笔记',exact=True).wait_for()
def start(p):
 p.get_by_role('searchbox',name='搜索私人笔记',exact=True).fill('not-matching')
 p.locator('#excerptReview summary').press('Enter');p.wait_for_function('document.querySelector("#excerptSource").options.length===2')
 p.locator('#excerptSource').select_option('0')
 check(p.locator('#excerptReviewRows blockquote').count()==2,'missing review fixture')
def after_public(p,raw_before,req_before):
 ready(p,'articles')
 check(p.locator('#excerptReview,#excerptGroupStatus,.excerpt-review-row').count()==0,'private review in mounted public view')
 check(MARK not in p.locator('#content').inner_html(),'private marker in public DOM')
 search=p.get_by_role('searchbox',name='搜索文章',exact=True)
 search.fill(NEEDLE);check(p.locator('#count').text_content()=='0 篇文章','private marker search did not produce zero public rows')
 check(p.locator('#posts a.post').count()==0,'private hit')
 search.fill(Q);check(p.locator('#count').text_content()=='1 篇文章' and p.locator('#posts a.post').get_attribute('href')=='#post/'+A,'public positive search failed')
 p.locator('#clearFilters').click()
 return p.evaluate('()=>({writes:probe31.writes.length,legacy:localStorage.getItem("zx-drafts"),history:JSON.stringify(navigation.entries().map(e=>[e.url,e.getState()]))})')
def genuine(b,width,repetitions):
 c,p,req,err=new(b,width);out=[];seed_req=len(req)
 initial=p.evaluate('probe31.writes.length')
 for i in range(repetitions):
  start(p)
  p.locator('[data-nav=articles]').click()
  # exact failing setup: generic locator may still belong to outgoing private route.
  p.locator('#search').fill(NEEDLE)
  immediate=p.evaluate('probeRead("generic-search-filled")')
  ready(p,'articles');after=p.evaluate('probeRead("public-ready")')
  snap=after_public(p,None,None)
  check(snap['writes']==initial,'route browse unexpectedly wrote storage')
  check(snap['legacy']==j(fx),'legacy fixture altered')
  check(MARK not in snap['history'],'history private marker')
  p.go_back();ready(p,'notebook');p.wait_for_function("document.querySelector('#excerptSource').options.length===2")
  resumed=p.get_by_role('searchbox',name='搜索私人笔记',exact=True).input_value()
  # Diagnostic race can change the outgoing private filter in memory; that's the precise reason
  # a shared search id is not a route-specific mount signal. Later safe fill never targets it.
  out.append({'iteration':i,'generic_result':immediate,'mounted_result':after,'back_query':resumed})
  # Fresh notebook history uses its own previous query; close disclosure for next iteration.
  if p.locator('#excerptReview').evaluate('e=>e.open'):p.locator('#excerptReview summary').press('Enter')
  p.wait_for_function("!document.querySelector('#excerptReview').open")
 check(len(req)==seed_req,'unexpected navigation requests')
 check(not err,err)
 seq=p.evaluate('probe31')
 # A pre-render event may still observe previous view. Record separately; all committed target samples
 # and frames after the target heading appears must contain no private data.
 frames=[f for f in seq['frames'] if f['hash']=='#articles'];viol=[f for f in frames if f['scope']=='全部文章' and (f['priv'] or f['marker'])]
 pre=[f for f in frames if f['scope']=='我的私人笔记'];check(not viol,'mounted public frame contains private data')
 c.close()
 return {'width':width,'iterations':out,'natural_old_selector':sum(r['generic_result']['count']=='0 篇笔记' for r in out),'public_frames':len(frames),'old-frame-before-mount':len(pre),'mounted_private_frames':len(viol),'notes_writes':0,'new_requests':0}
def delayed(b,width):
 c,p,req,err=new(b,width,gate=True);start(p);before=p.evaluate('probe31.writes.length');r0=len(req)
 p.locator('[data-nav=articles]').click()
 p.wait_for_function("Boolean(window.qaRelease)")
 # This guaranteed scheduling gap is a test fixture. It is not a normal user's delay.
 p.locator('#search').fill(NEEDLE);stale=p.evaluate('probeRead("generic-fill-before-release")')
 check(stale['hash']=='#articles' and stale['count']=='0 篇笔记' and stale['label']=='搜索私人笔记','did not reproduce old generic selector error: '+str(stale))
 p.evaluate('window.qaRelease()')
 s=after_public(p,None,None)
 check(s['writes']==before and s['legacy']==j(fx),'delayed route browse wrote')
 check(len(req)==r0,'delayed route browse requested network')
 check(not err,err);c.close()
 return {'width':width,'controlled_old_result':stale,'after_release_search':'0 篇文章','public_positive_search':1,'writes':0,'new_requests':0}
def main():
 global DIST,url
 DIST=P(sys.argv[1]);out=P(sys.argv[2]);server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(DIST)));threading.Thread(target=server.serve_forever,daemon=True).start()
 url='http://127.0.0.1:'+str(server.server_port)
 result={'app_sha256':hashlib.sha256((DIST/'app.js').read_bytes()).hexdigest(),'natural':[],'delayed':[]}
 try:
  with sync_playwright() as pw:
   b=pw.chromium.launch(executable_path=os.environ['CHROMIUM_PATH'],args=['--no-sandbox','--disable-dev-shm-usage'])
   result['browser']=b.version
   for w in (320,1280):
    result['natural'].append(genuine(b,w,5));print('natural',w,result['natural'][-1]['natural_old_selector'],flush=True)
    result['delayed'].append(delayed(b,w));print('delayed',w,result['delayed'][-1]['controlled_old_result']['count'],flush=True)
   b.close()
  result['pass']=True
 except Exception as exc:
  result['pass']=False;result['error']=repr(exc);raise
 finally:out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');server.shutdown()
if __name__=='__main__':main()
