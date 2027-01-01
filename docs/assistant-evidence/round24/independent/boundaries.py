"""Independent native IDB/LS boundary fixtures for #24; setup is not a real old writer.
Quota failure uses Chromium origin override; denial/late event are explicitly controlled.
Usage: CHROMIUM_PATH=... python boundaries.py DIST notes|articles [single-case]
"""
from mixed_versions import Serve, nav, inspect, rows, getfile, digest, summary, backup, j
from playwright.sync_api import sync_playwright,expect
from http.server import ThreadingHTTPServer
import sys, os, tempfile, threading, pathlib, re, json, random, string
kinds=['pre-migration','no-old','identical','format-diff','old-malformed','old-utf16','current-malformed','missing-current-row','denied-old','stale-notice','delayed-notification','native-quota']
def record(n,who,body=None):
    x=dict(id=('local-' if n else 'pub-')+who,title='Fixture '+who,category='合成',summary='',body=body or 'SYN24-'+who+'\r\n末尾',extra={'opaque':1})
    if n:x.update(tags=['甲'],local=True,date='2026-01-01')
    else:x.update(revision=1,updated='2026-01-01T00:00:00Z')
    return x
def wrapped(n,items):return items if n else {'version':1,'articles':items,'wrapperField':'kept'}
def inject(p,key,c,l,missing=False):
    p.evaluate('''async payload=>{const [k,c,l,missing]=JSON.parse(payload);
      if(l!==null)localStorage.setItem(k,l);
      if(c!==null||missing)await new Promise((res,rej)=>{const r=indexedDB.open(k+'-tx-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('data');
      r.onerror=()=>rej(r.error);r.onsuccess=()=>{const db=r.result,t=db.transaction('data','readwrite');if(!missing)t.objectStore('data').put(c,'raw');t.oncomplete=()=>{db.close();res()};t.onabort=()=>{db.close();rej(t.error)}}});
    }''',json.dumps([key,c,l,missing],ensure_ascii=True))
def test(pw,srv,origin,typ,case):
    n=typ=='notes'; key='zx-drafts' if n else 'zx-article-drafts-v1';other='zx-article-drafts-v1' if n else 'zx-drafts'; ux='#write' if n else '#studio'
    panel='#noteLegacyRecovery' if n else '#articleLegacyRecovery'; status='#noteLegacySummary' if n else '#articleLegacyStatus'
    oldbtn='#noteLegacyRaw' if n else '#articleLegacyRaw';curbtn='#noteCurrentRaw' if n else '#articleCurrentRaw';oldPortable=oldbtn if n else '#articleLegacyBackup'
    e={'kind':typ,'case':case}; cwrap=wrapped(n,[record(n,'current')]);canon=j(cwrap); legacy=j(wrapped(n,[record(n,'old')]))
    if case=='pre-migration':canon=None
    if case=='no-old':legacy=None
    if case=='identical':legacy=canon
    if case=='format-diff':legacy=json.dumps(cwrap,indent=3,ensure_ascii=False)
    if case in ('old-malformed','old-utf16'):legacy='{not valid' if case=='old-malformed' else 'broken\ud802原文'
    if case=='current-malformed':canon='bad-authority'
    if case=='missing-current-row':canon=None
    if case=='native-quota':
        r=random.Random(24); raw=''.join(r.choices(string.ascii_letters+string.digits,k=3200000));legacy=j(wrapped(n,[record(n,'old',raw)]))
    # Opposite collection genuinely holds synthetic but distinct, never eligible for recovery here.
    foreign=j(wrapped(not n,[record(not n,'opposite-kind','PRIVATE-FOREIGN-COLLECTION')]))
    temp=tempfile.TemporaryDirectory(); configuration=dict(executable_path=os.environ['CHROMIUM_PATH'],args=['--no-sandbox','--disable-dev-shm-usage'],headless=True,viewport={'width':320 if n else 1280,'height':780});c=pw.chromium.launch_persistent_context(temp.name,**configuration);h=c.new_page();p=c.new_page();p.set_default_timeout(5500)
    errs=[];p.on('pageerror',lambda ex:errs.append(str(ex)))
    try:
        h.goto(origin+'/index.html#about',wait_until='networkidle');inject(h,key,canon,legacy,case=='missing-current-row');inject(h,other,foreign,foreign)
        if case=='native-quota':
            # Start a NEW browser process to discard any unused transient quota reservations left by seeding.
            c.close();c=pw.chromium.launch_persistent_context(temp.name,**configuration);h=c.new_page();p=c.new_page();p.set_default_timeout(5500)
            p.on('pageerror',lambda ex:errs.append(str(ex)));h.goto(origin+'/index.html#about',wait_until='networkidle')
        ahead=inspect(h,key); assert ahead=={'legacy':legacy,'authority':canon}
        if case=='denied-old':p.add_init_script("(()=>{const f=Storage.prototype.getItem;Storage.prototype.getItem=function(k){if(k==="+j(key)+")throw new DOMException('synthetic inaccessible legacy','SecurityError');return f.apply(this,arguments)}})()")
        if case=='delayed-notification':
            p.add_init_script("""(()=>{window.heldEvents=0;for(const type of ['storage','focus','visibilitychange'])window.addEventListener(type,e=>{if(window.hold&&e.target!==document.querySelector('input')){if(type==='storage')window.heldEvents++;e.stopImmediatePropagation()}},true)})();""")
        nav(p,ux,'#draftManager' if n else '#articleImport',origin)
        if case in ('pre-migration','no-old'):
            expect(p.locator(panel)).to_be_hidden()
            # No re-import, no new schema in pre-migration case.
            present=h.evaluate('async k=>(await indexedDB.databases()).some(x=>x.name===k+"-tx-v1")',key)
            assert present==(case=='no-old');e['dbExistedAfterRead']=present
        else:
            p.locator(panel).wait_for();txt=p.locator(status).inner_text()
            assert 'PRIVATE-FOREIGN-COLLECTION' not in p.locator('body').inner_text()
            assert re.search('无法|不能|没有|不是|未保存|覆盖',p.locator(panel).inner_text())
            e['message']=txt
            if case=='identical':assert re.search('完全相同',txt)
            if case=='format-diff':
                assert '不同' in txt and ('相同记录 1 篇' in txt if n else '同 ID 同内容 1 篇' in txt)
            if case.startswith('old-'):assert re.search('损坏|异常',txt)
            if case=='current-malformed':assert re.search('损坏|异常',txt)
            if case=='missing-current-row':
                assert re.search('未能|不可|暂不',txt);expect(p.locator(curbtn)).to_be_hidden()
            if case=='denied-old':assert re.search('无法|不能',txt);expect(p.locator(oldbtn)).to_be_hidden()
            if case!='denied-old':
                name,b=getfile(p,oldbtn)
                raw=(legacy.encode('utf-16le','surrogatepass') if case=='old-utf16' else legacy.encode())
                assert b==raw;e['legacyDownload']={'name':name,**summary(b)}
            if canon:
                cb='#articleRaw' if not n and case=='current-malformed' else curbtn
                _,b=getfile(p,cb);assert b==canon.encode()
            if case=='stale-notice':
                # Nonsensical, unrelated event payload must never be projected as a recovery file.
                forged=j(wrapped(n,[record(n,'decoy','STALE-EVENT-MUST-NOT-APPEAR')]))
                p.evaluate('([key,payload])=>window.dispatchEvent(new StorageEvent("storage",{key,newValue:payload,storageArea:localStorage}))',[key,forged]);_,b=getfile(p,oldbtn)
                assert b==legacy.encode() and 'STALE-EVENT-MUST-NOT-APPEAR' not in p.locator('body').inner_text();e['forgedPayloadIgnored']=True
            if case=='delayed-notification':
                # Only suspend delivery to application handlers. Both old/new bytes, IDB,
                # permission, and the storage writer itself remain native and unmodified.
                p.evaluate("window.hold=true");updated=j(wrapped(n,[record(n,'old','NEWER-NATIVE-LEGACY')]))
                h.evaluate("([k,v])=>localStorage.setItem(k,v)",[key,updated]);p.wait_for_function("window.heldEvents>=1")
                resources=[];p.on('download',lambda d:resources.append(d.suggested_filename))
                if n:_,raw=getfile(p,oldbtn)
                else:
                    p.locator(oldbtn).click();expect(p.locator('#articleRescueResult')).to_contain_text('变化')
                    assert len(resources)==0;_,raw=getfile(p,oldbtn)
                assert raw==updated.encode()
                ahead={'legacy':updated,'authority':canon};e['suppressedNativeEvents']=p.evaluate('window.heldEvents');e['fileMatchesNewSource']=True;e['oldAuthorityNoWrite']=inspect(h,key)==ahead
            if case=='native-quota':
                name,b=getfile(p,oldPortable);assert json.loads(b)==backup(legacy,n)
                cdp=c.new_cdp_session(p);cdp.send('Storage.overrideQuotaForOrigin',{'origin':origin,'quotaSize':1})
                e['browserQuota']=cdp.send('Storage.getUsageAndQuota',{'origin':origin})
                e['estimate']=p.evaluate('async()=>{const {quota,usage}=await navigator.storage.estimate();return {quota,usage}}')
                p.on('dialog',lambda d:d.accept())
                p.locator('#draftImport' if n else '#articleImport').set_input_files({'name':name,'buffer':b,'mimeType':'application/json'})
                if not n:p.locator('#articleImportApply').click()
                statusBox=p.locator('#draftImportStatus' if n else '#articleBackupError')
                expect(statusBox).to_contain_text('失败',timeout=10000);e['quotaFailure']=statusBox.inner_text()
                assert re.search('空间|配额|存储|不足',p.locator('body').inner_text())
                assert inspect(h,key)==ahead;e['failedImportKeptBoth']=True;e['quotaBytes']=1
                cdp.send('Storage.overrideQuotaForOrigin',{'origin':origin});cdp.detach()
                # Recovery retry remains possible with the very same downloaded old file.
                if n:p.locator('#draftImport').set_input_files({'name':name,'buffer':b,'mimeType':'application/json'})
                else:
                    if p.locator('#articleImportApply').is_visible():p.locator('#articleImportApply').click()
                    else:
                        p.locator('#articleImport').set_input_files({'name':name,'buffer':b,'mimeType':'application/json'});p.locator('#articleImportApply').click()
                expect(p.locator('#draftImportStatus' if n else '#articleBackupStatus')).to_contain_text('导入完成')
                final=inspect(h,key);assert final['legacy']==legacy and sorted(rows(final['authority'],n),key=lambda x:x['id'])==sorted(rows(canon,n)+(rows(legacy,n) if n else backup(legacy,n)['articles']),key=lambda x:x['id'])
                e['successfulRetryRows']=2
        if case!='native-quota':assert inspect(h,key)==ahead
        assert inspect(h,other)=={'authority':foreign,'legacy':foreign};e['oppositeUntouched']=True
        assert not errs;e['pass']=True
    except Exception as ex:
        e['error']=str(ex)[:1100];print(json.dumps(e,ensure_ascii=True),flush=True);raise
    finally:c.close();temp.cleanup()
    print(json.dumps(e,ensure_ascii=False),flush=True)
if __name__=='__main__':
    dist,typ=sys.argv[1:3];s=ThreadingHTTPServer(('127.0.0.1',0),Serve);s.dist=pathlib.Path(dist).resolve()
    threading.Thread(target=s.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as pw:
            for case in sys.argv[3:] or kinds:test(pw,s,'http://127.0.0.1:'+str(s.server_address[1]),typ,case)
    finally:s.shutdown();s.server_close()
