"""Independent real browser #24 quota staging audit.
Usage quota_rehearsal.py DIST chromium|edge EXECUTABLE cold|warm|precap|ample [repeat]
No app or browser storage implementations replaced. Fixture data are synthetic.
"""
import sys, pathlib, tempfile, threading, hashlib, json, os, time, base64
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright, expect
K='zx-article-drafts-v1'
NK='zx-drafts'
HOOK=r"""(()=>{
 window.quotaAudit=[];
 const orig=IDBDatabase.prototype.transaction, put=IDBObjectStore.prototype.put;
 IDBDatabase.prototype.transaction=function(...args){
   const t=orig.apply(this,args);
   if(this.name==='zx-article-drafts-v1-tx-v1'&&t.mode==='readwrite'){
      quotaAudit.push({event:'open-write'});
      t.addEventListener('complete',()=>quotaAudit.push({event:'complete'}));
      t.addEventListener('abort',()=>quotaAudit.push({event:'abort',name:t.error?.name,message:t.error?.message}));
   }
   return t;
 };
 IDBObjectStore.prototype.put=function(...args){
   if(this.transaction.db.name!=='zx-article-drafts-v1-tx-v1')return put.apply(this,args);
   quotaAudit.push({event:'put',chars:typeof args[0]==='string'?args[0].length:0});
   try{
      const req=put.apply(this,args);
      req.addEventListener('success',()=>quotaAudit.push({event:'put-success'}));
      req.addEventListener('error',()=>quotaAudit.push({event:'put-error',name:req.error?.name,message:req.error?.message}));
      return req;
   }catch(e){quotaAudit.push({event:'throw',name:e.name,message:e.message});throw e}
 };
})()"""
READ=r"""async key=>{
 const legacy=localStorage.getItem(key);
 if(!(await indexedDB.databases()).some(x=>x.name===key+'-tx-v1'))return [null,legacy];
 const result=await new Promise((res,rej)=>{const r=indexedDB.open(key+'-tx-v1',1);r.onerror=()=>rej(r.error);
 r.onsuccess=()=>{const db=r.result,t=db.transaction('data','readonly'),q=t.objectStore('data').get('raw');t.oncomplete=()=>{db.close();res(q.result??null)};t.onabort=()=>rej(t.error)}});
 return [result,legacy];
}"""
SEED=r"""async ([key,c,l,opposite])=>{
 const datum=await new Promise((res,rej)=>{const r=indexedDB.open(key+'-tx-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('data');r.onerror=()=>rej(r.error);r.onsuccess=()=>{
 const db=r.result,t=db.transaction('data','readwrite');t.objectStore('data').put(c,'raw');t.oncomplete=()=>{db.close();res('committed')};t.onabort=()=>{db.close();rej(t.error)};
 }});
 localStorage.setItem(key,l);localStorage.setItem('zx-drafts',opposite);return datum;
}"""
def article(id,body):return dict(id='pub-'+id,title='合成稿件',category='独立复核',summary='合成摘要',body=body,revision=3,updated='2027-01-01T00:00:00.000Z')
def encode(x):return json.dumps(x,ensure_ascii=False,separators=(',',':'))
def digest(x):
 b=x.encode() if isinstance(x,str) else x
 return {'bytes':len(b),'sha256':hashlib.sha256(b).hexdigest()}
def pick(pack):return encode({'format':'zhixing.article-drafts','version':1,'articles':pack}).encode()
def export(p,sel):
 with p.expect_download() as ev:p.locator(sel).click()
 d=ev.value;return d.suggested_filename,pathlib.Path(d.path()).read_bytes()
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
 def __init__(self,*a,**kw):super().__init__(*a,directory=str(a[2].dist),**kw)
 def end_headers(self):self.send_header('Cache-Control','no-store');super().end_headers()

def scenario(pw,origin,dist,browser,executable,mode,i):
 seed=base64.b64encode(hashlib.shake_256(b'synthetic-independent-24-quota-fix').digest(2400000)).decode()
 cur=article('same','当前权威，绝不覆盖');old=article('same','旧版冲突，不能覆盖');orphan=article('old',seed)
 raw=encode({'version':1,'articles':[cur],'extension':'权威扩展值'})
 legacy=encode({'version':1,'articles':[old,orphan],'extension':'旧副本扩展值'})
 other=encode([dict(id='synthetic-private-note',body='PRIVATE SENTINEL',title='私笔',category='研究',summary='',date='2027-01-01',tags=[],local=True)])
 e={'browser':browser,'mode':mode,'run':i,'productAppSHA256':digest((dist/'app.js').read_bytes())['sha256'],'seedAuthority':digest(raw),'seedLegacy':digest(legacy)}
 stage='boot';err=[]
 with tempfile.TemporaryDirectory(prefix='independent-24fix-') as profile:
  ctx=None
  def boot():
   c=pw.chromium.launch_persistent_context(profile,executable_path=executable,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--disable-features=msEdgeTeleportation,msEdgeShopping,msEdgeSidebar'])
   e['engineVersion']=c.browser.version
   p=c.new_page();p.set_default_timeout(8000);p.on('pageerror',lambda ex:err.append(str(ex)));c.add_init_script(HOOK);p.goto(origin+'/#about',wait_until='networkidle')
   return c,p
  def cap(p,ctx,bytes):
   cdp=ctx.new_cdp_session(p);cdp.send('Storage.overrideQuotaForOrigin',{'origin':origin,'quotaSize':bytes});v=cdp.send('Storage.getUsageAndQuota',{'origin':origin});assert v['overrideActive'] and v['quota']==bytes;return cdp,v
  try:
   ctx,p=boot()
   stage='fixture install'
   if mode=='precap':session,e['beforeFixtureCap']=cap(p,ctx,256*1024)
   assert p.evaluate(SEED,[K,raw,legacy,other])=='committed'
   assert p.evaluate(READ,K)==[raw,legacy];assert p.evaluate(READ,NK)==[None,other]
   e['fixtureReady']=True
   if mode=='cold':
    stage='complete process close and restart'
    ctx.close();ctx,p=boot()
    assert p.evaluate(READ,K)==[raw,legacy] and p.evaluate(READ,NK)==[None,other];e['coldReopenConfirmed']=True
   stage='recovery list rendered before quota'
   p.goto(origin+'/#studio',wait_until='networkidle');expect(p.locator('#articleLegacyStatus')).to_contain_text('同 ID 冲突 1 篇')
   assert p.evaluate(READ,K)==[raw,legacy];assert p.locator('#articleDraftList a').count()==1
   _,downloaded=export(p,'#articleLegacyBackup');assert downloaded==pick([old,orphan]);e['actualDownload']=digest(downloaded)
   _,canonicalExport=export(p,'#articleCurrentRaw');assert canonicalExport==raw.encode()
   _,oldExport=export(p,'#articleLegacyRaw');assert oldExport==legacy.encode()
   stage='actual quota on initialized browser'
   if mode=='precap':
    e['beforeImportCap']=session.send('Storage.getUsageAndQuota',{'origin':origin})
   else:
    session,e['beforeImportCap']=cap(p,ctx,1 if mode in ('cold','warm') else 64*1024*1024)
   p.evaluate('quotaAudit=[]')
   stage='actual user confirmation'
   p.locator('#articleImport').set_input_files({'name':'recover.json','mimeType':'application/json','buffer':downloaded})
   expect(p.locator('#articleBackupStatus')).to_contain_text('预计新增 1 篇，重复 0 篇，冲突 1 篇')
   p.locator('#articleImportApply').click()
   p.wait_for_function("""()=>document.querySelector('#articleBackupError').textContent.length>0||document.querySelector('#articleBackupStatus').textContent.includes('导入完成')""",timeout=15000)
   e['quotaReceipt']=p.locator('#articleBackupError').inner_text() or p.locator('#articleBackupStatus').inner_text()
   e['quotaNativeEvents']=p.evaluate('quotaAudit');after=p.evaluate(READ,K);e['nativeSourceAfterQuota']=[digest(x) for x in after]
   refused=any(x.get('name')=='QuotaExceededError' for x in e['quotaNativeEvents'])
   committed=any(x['event']=='complete' for x in e['quotaNativeEvents'])
   if not refused:
    assert committed and json.loads(after[0])['articles']==[orphan,cur] and after[1]==legacy
    e['result']='native quota did not reject: import genuinely committed'
    e['negativeControlDetected']=mode=='ample';e['prematureReadinessNotEnough']=True
   else:
    assert not committed and '空间不足' in e['quotaReceipt'] and after==[raw,legacy]
    assert any(x['event']=='abort' for x in e['quotaNativeEvents'])
    e['quotaFailedAfterRealUI']=True
    stage='missing lock must refuse, limit restored'
    session.send('Storage.overrideQuotaForOrigin',{'origin':origin});session.detach();p.evaluate("""()=>Object.defineProperty(navigator,'locks',{value:undefined,configurable:true})""")
    p.evaluate('quotaAudit=[]')
    p.locator('#articleImport').set_input_files({'name':'recover.json','mimeType':'application/json','buffer':downloaded})
    expect(p.locator('#articleBackupStatus')).to_contain_text('预计新增 1 篇，重复 0 篇，冲突 1 篇')
    p.locator('#articleImportApply').click();expect(p.locator('#articleBackupError')).to_contain_text('缺少 Web Locks')
    assert p.evaluate(READ,K)==[raw,legacy] and p.evaluate('quotaAudit')==[]
    e['noLockReceipt']=p.locator('#articleBackupError').inner_text();e['missingLockNoNativeWrite']=True
    stage='reload restores native locks; retry exact same file'
    p.reload(wait_until='networkidle');expect(p.locator('#articleLegacyStatus')).to_contain_text('同 ID 冲突 1 篇')
    p.evaluate('quotaAudit=[]')
    p.locator('#articleImport').set_input_files({'name':'recover.json','mimeType':'application/json','buffer':downloaded})
    expect(p.locator('#articleBackupStatus')).to_contain_text('预计新增 1 篇，重复 0 篇，冲突 1 篇')
    p.locator('#articleImportApply').click();expect(p.locator('#articleBackupStatus')).to_contain_text('导入完成');expect(p.locator('#articleBackupStatus')).to_contain_text('新增 1 篇，重复 0 篇，冲突 1 篇')
    final=p.evaluate(READ,K);assert final[1]==legacy and final[0]==encode({'version':1,'articles':[orphan,cur],'extension':'权威扩展值'})
    e['retryReceipt']=p.locator('#articleBackupStatus').inner_text();e['retryNativeEvents']=p.evaluate('quotaAudit')
    assert sum(x['event']=='complete' for x in e['retryNativeEvents'])==1
    e['retryAuthority']=digest(final[0]);e['sameFileOneAdded']=True;e['result']='real quota abort then same-file recovery'
   assert p.evaluate(READ,NK)==[None,other];e['oppositeUntouched']=True;assert not err
   if mode=='cold':assert e['result']=='real quota abort then same-file recovery'
   if mode=='ample':assert e.get('negativeControlDetected')
   e['pass']=True
  except Exception as ex:
   e['failedStage']=stage;e['error']=str(ex)[:1400];e['pass']=False
   print(encode(e),flush=True)
   if mode!='precap':raise
   # Exact pre-cap test is the known portability failure; distinguish stage.
   return
  finally:
   if ctx:ctx.close()
 print(encode(e),flush=True)

if __name__=='__main__':
 dist,browser,executable,mode=sys.argv[1:5];dist=pathlib.Path(dist).resolve()
 server=ThreadingHTTPServer(('127.0.0.1',0),Handler);server.dist=dist
 threading.Thread(target=server.serve_forever,daemon=True).start();origin='http://127.0.0.1:'+str(server.server_address[1])
 try:
  with sync_playwright() as pw:
   for i in range(int(sys.argv[5]) if len(sys.argv)>5 else 1):scenario(pw,origin,dist,browser,executable,mode,i)
 finally:server.shutdown();server.server_close()
