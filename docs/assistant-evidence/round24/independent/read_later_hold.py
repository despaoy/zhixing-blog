"""Independent #24 full-suite #22 false-negative diagnosis.
A genuine native hashchange callback is delayed and native shelf read is queued
behind a no-write IDB transaction; neither storage content nor app code mocked.
Usage: CHROMIUM_PATH=... python read_later_hold.py DIST [repeats]
"""
import sys,os,pathlib,json,threading,hashlib
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
from mixed_versions import Serve
HOOK=r"""
(() => {
 window.audit={commits:[],puts:0,sent:0,dropped:0,heldRoutes:0};
 const originalAdd=EventTarget.prototype.addEventListener, put=IDBObjectStore.prototype.put;
 IDBObjectStore.prototype.put=function(...args){
   if(this.transaction.db.name==='zx-read-later-v2'){
      audit.puts++;
      this.transaction.addEventListener('complete',()=>audit.commits.push(structuredClone(args)));
   }
   return put.apply(this,args);
 };
 const send=BroadcastChannel.prototype.postMessage;
 BroadcastChannel.prototype.postMessage=function(msg){
   if(this.name==='zx-read-later-v2'){
      if(window.dropShelfNotification){audit.dropped++;return}
      audit.sent++;
   }
   return send.call(this,msg);
 };
 // Keep original event from actual keyboard navigation. No synthetic event,
 // no intercepted route reads, no replacement of app's output.
 EventTarget.prototype.addEventListener=function(type,listener,...opts){
   if(this===window&&type==='hashchange'&&typeof listener==='function'){
      const callback=function(e){
         if(window.pauseNativeRoute){audit.heldRoutes++;window.releaseRoute=()=>listener.call(window,e)}
         else listener.call(window,e)
      };
      return originalAdd.call(this,type,callback,...opts);
   }
   return originalAdd.call(this,type,listener,...opts);
 };
})()
"""
READ="""()=>new Promise((resolve,reject)=>{
 const req=indexedDB.open('zx-read-later-v2',1);
 req.onerror=()=>reject(req.error);req.onsuccess=()=>{const db=req.result,tx=db.transaction('shelf'),r=tx.objectStore('shelf').get('ids');tx.oncomplete=()=>{db.close();resolve(r.result??null)};tx.onabort=()=>reject(tx.error)};
})"""
HOLD="""()=>new Promise((ready,reject)=>{
 const req=indexedDB.open('zx-read-later-v2',1);
 req.onerror=()=>reject(req.error);req.onsuccess=()=>{
   const db=req.result,tx=db.transaction('shelf','readwrite'),store=tx.objectStore('shelf');
   let release=false;
   window.finishShelfReadGate=()=>{release=true};
   window.gateClosed=false;window.gateReads=0;
   tx.oncomplete=()=>{db.close();window.gateClosed=true};
   tx.onabort=()=>reject(tx.error);
   function read(){const r=store.get('ids');r.onsuccess=()=>{
      gateReads++;if(gateReads===1)ready(r.result);
      if(!release)read(); // genuine transaction, only get requests
   }}read();
 }
})"""
def run(pw,origin,dist,repeat):
  browser=pw.chromium.launch(executable_path=os.environ['CHROMIUM_PATH'],args=['--no-sandbox','--disable-dev-shm-usage'],headless=True)
  try:
   c=browser.new_context(viewport={'width':1280,'height':720})
   c.add_init_script(HOOK)
   journal=[];errors=[];c.on('request',lambda x:journal.append([x.method,x.url,x.post_data]))
   p,q,h=[c.new_page() for _ in range(3)]
   for x in (p,q):x.on('pageerror',lambda ex:errors.append(str(ex)))
   h.goto(origin+'/wallpapers/manga.webp')
   h.evaluate("""()=>{localStorage.setItem('zx-drafts','[]');localStorage.setItem('zx-article-drafts-v1','{"version":1,"articles":[]}');localStorage.setItem('zx-wall-state','{"id":"manga","auto":false}')}""")
   for x in (p,q):x.goto(origin+'/#articles',wait_until='networkidle')
   item='point-dg';selector='a.post[href="#post/'+item+'"]';target='button[data-later="'+item+'"]'
   for x in (p,q):expect(x.locator(target)).to_have_attribute('aria-pressed','false')
   p.evaluate('window.dropShelfNotification=true')
   cursor=len(journal)
   p.locator(target).click();expect(p.locator(target)).to_have_attribute('aria-pressed','true')
   assert q.evaluate(READ)==[item]
   expect(q.locator(target)).to_have_attribute('aria-pressed','false')
   q.evaluate('window.pauseNativeRoute=true')
   assert h.evaluate(HOLD)==[item]
   q.locator('[data-nav=later]').focus();q.keyboard.press('Enter')
   q.wait_for_function("audit.heldRoutes===1")
   q.locator(selector).wait_for()
   # The original test would now proceed, while the generic assertion actually
   # matched the catalogue rather than a single shelf card. Hash alone is insufficient.
   early=q.evaluate('''sel=>({hash:location.hash,oldList:!!document.querySelector('#posts '+sel),shelf:!!document.querySelector('#laterEntries '+sel)})''',selector)
   assert early=={'hash':'#later','oldList':True,'shelf':False}
   q.evaluate('window.pauseNativeRoute=false;window.releaseRoute()')
   q.locator('#laterHeading').wait_for()
   wrong=q.locator('#laterCount').inner_text()
   assert wrong=='0 篇文章' and not q.locator('#laterEntries '+selector).count()
   # The scoped predicate cannot accidentally succeed during this period.
   assert q.locator('#laterEntries a.post').count()==0
   h.evaluate('window.finishShelfReadGate()')
   h.wait_for_function('window.gateClosed')
   q.locator('#laterEntries '+selector).wait_for(timeout=8000)
   final=q.locator('#laterCount').inner_text()
   assert final=='1 篇文章'
   assert q.locator('#laterEntries a.post').count()==1
   assert h.evaluate(READ)==[item] and q.evaluate(READ)==[item]
   assert q.evaluate('audit.puts')==0 and q.evaluate('audit.commits')==[]
   assert p.evaluate('audit.commits')==[[[item],'ids']] and p.evaluate('audit.dropped')==1
   assert h.evaluate('audit.puts')==0
   assert h.evaluate('''()=>[localStorage.getItem('zx-drafts'),localStorage.getItem('zx-article-drafts-v1'),localStorage.getItem('zx-read-later-v1')]''')==['[]','{"version":1,"articles":[]}',None]
   assert not journal[cursor:] and not errors
   print(json.dumps({'case':repeat,'appSHA256':hashlib.sha256((dist/'app.js').read_bytes()).hexdigest(),'browser':browser.version,
      'initialObserverPressed':False,'nativeAuthority':[item],'genericLink':early,'prematureCount':wrong,'readGateOperations':h.evaluate('gateReads'),
      'finalCount':final,'writerCommits':p.evaluate('audit.commits'),'observerCommits':q.evaluate('audit.commits'),'notificationDrops':p.evaluate('audit.dropped'),
      'networkRequestsAfterBoot':len(journal[cursor:]),'privateStoresUnchanged':True,'pass':True},ensure_ascii=False),flush=True)
  finally:browser.close()
if __name__=='__main__':
 dist=pathlib.Path(sys.argv[1]).resolve();s=ThreadingHTTPServer(('127.0.0.1',0),Serve);s.dist=dist
 threading.Thread(target=s.serve_forever,daemon=True).start()
 try:
  with sync_playwright() as pw:
    for i in range(int(sys.argv[2]) if len(sys.argv)>2 else 3):run(pw,'http://127.0.0.1:'+str(s.server_address[1]),dist,i)
 finally:s.shutdown();s.server_close()
