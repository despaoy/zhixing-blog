"""Independent #24 mixed-version audit. Pass two exact, extracted dist directories.
Saves and import/downloads use real UI, not storage writes. Probe is read only.
CHROMIUM_PATH=... python mixed_versions.py OLD_DIST MODERN_DIST baseline|release notes|articles
"""
import argparse, functools, hashlib, json, os, pathlib, tempfile, threading, re
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright, expect

def digest(b): return hashlib.sha256(b).hexdigest()
def summary(b): return {'bytes':len(b),'sha256':digest(b)}
def j(x): return json.dumps(x,ensure_ascii=False,separators=(',',':'))

class Serve(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs): super().__init__(*args,directory=str(args[2].dist),**kwargs)
    def log_message(self,*args): pass
    def end_headers(self): self.send_header('Cache-Control','no-store'); super().end_headers()
def rows(raw,n): return json.loads(raw) if n else json.loads(raw)['articles']
def backup(raw,n):
    if n: return rows(raw,n)
    return {'format':'zhixing.article-drafts','version':1,'articles':[{k:x[k] for k in ('id','title','category','summary','body','revision','updated')} for x in rows(raw,n)]}
def inspect(p,key):
    return json.loads(p.evaluate('''async key=>{
       const legacy=localStorage.getItem(key), dbname=key+'-tx-v1';
       if(!(await indexedDB.databases()).some(x=>x.name===dbname)) return JSON.stringify({legacy,authority:null});
       const authority=await new Promise((res,rej)=>{const req=indexedDB.open(dbname);req.onerror=()=>rej(req.error);req.onsuccess=()=>{
          const db=req.result, tx=db.transaction('data'),r=tx.objectStore('data').get('raw');tx.oncomplete=()=>{db.close();res(r.result??null)};tx.onabort=()=>{db.close();rej(tx.error)};
       }});return JSON.stringify({legacy,authority});
    }''',key))

def nav(p,frag,anchor,mode='soft'):
    if mode=='soft':p.evaluate('h=>location.hash=h',frag)
    else:p.goto(mode+'/'+frag,wait_until='networkidle')
    p.locator(anchor).wait_for()
def getfile(p,sel):
    with p.expect_download(timeout=5500) as event:p.locator(sel).click()
    d=event.value;return d.suggested_filename,pathlib.Path(d.path()).read_bytes()
def run(opts):
    old=pathlib.Path(opts.old).resolve(); modern=pathlib.Path(opts.modern).resolve()
    n=opts.kind=='notes'; baseline=opts.mode=='baseline'
    result=dict(mode=opts.mode,kind=opts.kind,distAppSHA256=digest((modern/'app.js').read_bytes()),oldAppSHA256=digest((old/'app.js').read_bytes()),evidence={})
    e=result['evidence']; last='start'; srv=ThreadingHTTPServer(('127.0.0.1',0),Serve);srv.dist=old
    t=threading.Thread(target=srv.serve_forever,daemon=True);t.start()
    origin='http://127.0.0.1:'+str(srv.server_address[1])
    editor='#write' if n else '#compose'; manager='#write' if n else '#studio'
    title='#title' if n else '#articleTitle'; body='#body' if n else '#articleSource'
    key='zx-drafts' if n else 'zx-article-drafts-v1'; other='zx-article-drafts-v1' if n else 'zx-drafts'
    form='#editor' if n else '#articleForm'; submit='#editor button[type=submit]' if n else '#articleSave'
    loaded='#draftManager' if n else '#articleImport'; exp='#export' if n else '#articleExport'
    panel='#noteLegacyRecovery' if n else '#articleLegacyRecovery'; status='#noteLegacySummary' if n else '#articleLegacyStatus'
    oldRaw='#noteLegacyRaw' if n else '#articleLegacyRaw'; curRaw='#noteCurrentRaw' if n else '#articleCurrentRaw'
    oldPortable=oldRaw if n else '#articleLegacyBackup'; curPortable=curRaw if n else '#articleCurrentBackup'
    fixture='SYNTH24/'+opts.kind+'-'; oldSeed=fixture+'SHARED-v0\n行一 🪶'; nowSeed=fixture+'SHARED-v1\n行二'; oldOnly=fixture+'OLD-ONLY'; nowOnly=fixture+'CURRENT-ONLY'
    events=[];reqs=[]
    def watch(p):
        p.set_default_timeout(6500)
        p.on('request',lambda q:reqs.append({'url':q.url,'method':q.method,'body':q.post_data or ''}) if not q.url.startswith(('blob:','data:')) else None)
        p.on('pageerror',lambda ex:events.append('pageerror:'+str(ex)))
        return p
    def edit(p,s,text,editing=False):
        p.locator(title).fill(s);p.locator(body).fill(text);p.locator(submit).click()
        if n:p.wait_for_url('**/#post/*');p.locator('#content .article-body').wait_for()
        elif editing:expect(p.locator('#studioStatus')).to_contain_text('已保存到当前入口')
        else:p.wait_for_url('**/#compose/pub-*');expect(p.locator('#studioStatus')).to_contain_text('当前为已保存')
    def importfile(p,blob,accept=True):
        filename,b=blob
        answers=[]
        def handle(dialog):
            answers.append(dialog.message)
            (dialog.accept if accept else dialog.dismiss)()
        f=p.locator('#draftImport' if n else '#articleImport')
        p.on('dialog',handle)
        try:
            f.set_input_files({'name':filename,'mimeType':'application/json','buffer':b})
            if not n:
                p.locator('#articleImportApply').wait_for()
                p.locator('#articleImportApply' if accept else '#articleImportCancel').click()
            resultStatus=p.locator('#draftImportStatus' if n else '#articleBackupStatus')
            expect(resultStatus).to_contain_text(re.compile('完成|已提交' if accept else '取消'))
            return {'receipt':resultStatus.inner_text(),'preview':answers}
        finally:p.remove_listener('dialog',handle)

    with sync_playwright() as pw, tempfile.TemporaryDirectory(prefix='zx24-independent-') as temp:
      def boot():
        return pw.chromium.launch_persistent_context(temp,executable_path=os.environ['CHROMIUM_PATH'],args=['--no-sandbox','--disable-dev-shm-usage'],headless=True,accept_downloads=True,viewport={'width':320 if n else 1280,'height':800})
      ctx=boot();result['chromium']=ctx.browser.version
      try:
        last='old author seeds real library'
        a=watch(ctx.new_page());nav(a,editor,form,origin);edit(a,'Synthetic Shared',oldSeed);shared=a.url.split('/')[-1]
        nav(a,manager,loaded); seedExport=getfile(a,exp); actual=inspect(a,key)
        assert actual['authority'] is None and rows(actual['legacy'],n)[0]['body']==oldSeed
        assert json.loads(seedExport[1])==backup(actual['legacy'],n)
        # Both clients resolve exactly the same scheme/host/port/path. No stale-read injection.
        nav(a,editor,form);a.locator(title).fill('Synthetic old-only');a.locator(body).fill(oldOnly)
        assert a.evaluate("typeof globalThis.ZXDraftStore")== 'undefined'
        last='new build edits common seed and adds a second independent object'
        srv.dist=modern;b=watch(ctx.new_page());nav(b,editor+'/'+shared,form,origin)
        expect(b.locator(body)).to_have_value(oldSeed);edit(b,'Synthetic Shared new',nowSeed,True)
        got=inspect(b,key);assert got['legacy'] is None and [r['body'] for r in rows(got['authority'],n)]==[nowSeed]
        nav(b,editor,form);edit(b,'Synthetic current-only',nowOnly)
        nav(b,manager,loaded);good=inspect(b,key);assert sorted(x['body'] for x in rows(good['authority'],n))==sorted([nowSeed,nowOnly])
        last='old already-open document saves a genuinely new ID after retirement'
        assert a.evaluate("typeof globalThis.ZXDraftStore")=='undefined' and b.evaluate("typeof globalThis.ZXDraftStore")=='object'
        edit(a,'Synthetic old-only',oldOnly);oldId=a.url.split('/')[-1]
        nav(a,manager,loaded);assert inspect(a,key)['authority']==good['authority']
        # Old JSON restore through the old UI reintroduces the real old version of the same ID.
        importfile(a,seedExport); split=inspect(a,key)
        assert sorted(x['body'] for x in rows(split['legacy'],n))==sorted([oldOnly,oldSeed])
        assert split['authority']==good['authority'] and shared in [x['id'] for x in rows(split['legacy'],n)]
        assert inspect(a,other)=={'legacy':None,'authority':None}
        e['differentNativeStores']={k:summary(v.encode()) for k,v in split.items()};e['recordsBefore']={'current':len(rows(split['authority'],n)),'old':len(rows(split['legacy'],n)),'commonIdDiverged':True}
        last='refresh and baseline or candidate recovery UI'
        b.reload(wait_until='networkidle');b.locator(loaded).wait_for()
        assert inspect(b,key)==split
        countReview=len(reqs)
        if baseline:
            e['visibleRecoveryActions']=[x for x in b.locator('button:visible').all_text_contents() if any(s in x for s in ['旧','原始','备份','导出','下载'])]
            assert not any('旧' in s or '原始' in s for s in e['visibleRecoveryActions'])
            e['warning']=' '.join(x for x in b.locator('p:visible,[role=alert]:visible').all_inner_texts() if '尚未清理' in x or '未能清理' in x)
            assert json.loads(getfile(b,exp)[1])==backup(split['authority'],n)
            e['onlyCurrentBackup']=True
        else:
            b.locator(panel).wait_for(); statusText=b.locator(status).inner_text(); e['comparisonOnReload']=statusText
            for sel,k in [(oldRaw,'legacy'),(curRaw,'authority')]:
                name,raw=getfile(b,sel); assert raw==split[k].encode(); e[k+'RawFile']={'filename':name,**summary(raw)}
            # Re-read on an actual late delivered old-tab write.
            last='old tab edits an old-only body after comparison already shown'
            nav(a,editor+'/'+oldId,form);expect(a.locator(body)).to_have_value(oldOnly)
            edit(a,'Synthetic old-only, latest',oldOnly+'-LATE',True)
            split=inspect(a,key);assert next(x for x in rows(split['legacy'],n) if x['id']==oldId)['body']==oldOnly+'-LATE'
            newBackup=getfile(b,curPortable);oldBackup=getfile(b,oldPortable)
            assert json.loads(newBackup[1])==backup(split['authority'],n) and json.loads(oldBackup[1])==backup(split['legacy'],n)
            assert inspect(b,key)==split
            e['latestOldAfterNativeWrite']=summary(oldBackup[1]); e['latestCurrentPortable']=summary(newBackup[1])
            # The two files & IDB/LS survive closing the entire process. No import yet.
        e['requestsDuringRecoveryViewsAndExports']=len(reqs)-countReview;assert len(reqs)==countReview
        last='actual process restart; no merging/deleting during inspection'
        ctx.close();ctx=boot(); observer=watch(ctx.new_page());nav(observer,manager,loaded,origin)
        assert inspect(observer,key)==split;assert inspect(observer,other)=={'legacy':None,'authority':None}
        e['restartVerified']=True
        countRestore=len(reqs)
        if not baseline:
            last='cancel and then approve explicit add-only import from downloaded old file'
            observer.locator(panel).wait_for();oldBackup=getfile(observer,oldPortable)
            e['cancel']=importfile(observer,oldBackup,False);assert inspect(observer,key)==split
            e['approved']=importfile(observer,oldBackup,True);after=inspect(observer,key)
            oldRows=rows(split['legacy'],n); beforeRows=rows(split['authority'],n);afterRows=rows(after['authority'],n)
            ids={x['id'] for x in beforeRows};expected=sorted(beforeRows+[x for x in oldRows if x['id'] not in ids],key=lambda r:r['id'])
            assert sorted(afterRows,key=lambda r:r['id'])==expected and after['legacy']==split['legacy']
            assert len(afterRows)==3 and len(expected)==3 and next(x for x in afterRows if x['id']==shared)['body']==nowSeed
            assert len(e['approved']['preview'])==int(n)
            assert '冲突 1 篇' in e['approved']['receipt'] and '新增 1 篇' in e['approved']['receipt']
            e['rowsAfterExplicitImport']=len(afterRows); e['oldUnchangedAfterImport']=True
            last='separate explicit recovery of old same-ID content under a fresh ID'
            observer.locator(panel).wait_for()
            if n:
                expect(observer.locator('#noteLegacyBody')).to_have_value(oldSeed)
                assert observer.locator('#noteLegacyBody').get_attribute('readonly') is not None
                oldBody=observer.locator('#noteLegacyBody').input_value()
                edit(observer,'Synthetic recovered alternate',oldBody)
                nav(observer,manager,loaded)
            else:
                observer.locator('#articleLegacyPick').select_option(shared)
                filename,md=getfile(observer,'#articleLegacyMarkdown');assert md==oldSeed.encode()
                observer.locator('#mdFile').set_input_files({'name':filename,'mimeType':'text/markdown','buffer':md})
                expect(observer.locator('#mdSource')).to_have_value(oldSeed)
                assert inspect(observer,key)==after  # preview is still read only
                observer.locator('#mdApply').click();observer.locator('#mdOpen').wait_for()
            afterAlternate=inspect(observer,key);finalRows=rows(afterAlternate['authority'],n)
            assert afterAlternate['legacy']==split['legacy'] and len(finalRows)==4
            newly=[r for r in finalRows if r['id'] not in {x['id'] for x in afterRows}]
            assert len(newly)==1 and newly[0]['body']==oldSeed
            assert sorted([x for x in finalRows if x['id']!=newly[0]['id']],key=lambda r:r['id'])==expected
            e['alternateRestoredNewIdWithOldBody']=True;e['finalRows']=len(finalRows)
            for k,v in inspect(observer,other).items(): assert v is None

        e['requestsDuringRestoration']=len(reqs)-countRestore;assert len(reqs)==countRestore
        last='public list and requests'
        initial=len(reqs);nav(observer,'#articles','#content h2');expect(observer.locator('#content')).to_contain_text('全部文章')
        visible=observer.locator('body').inner_text();assert fixture not in visible and 'Synthetic Shared' not in visible and 'Synthetic old-only' not in visible
        assert 'SYNTH24' not in observer.url and (not observer.locator(panel).count() or not observer.locator(panel).is_visible())
        assert all(x['method']=='GET' and not x['body'] and x['url'].startswith(origin+'/') and '?' not in x['url'] and fixture not in x['url'] for x in reqs)
        e['requestCount']=len(reqs);e['foreignRequestsOrPayloads']=0;e['publicContentLeaks']=0
        e['uncaughtErrors']=events; assert not events
        result['verdict']='baseline reproduced' if baseline else 'release passes'
      except Exception as ex:
        result['failedAt']=last; result['error']=str(ex)[:2200]
        for i,p in enumerate(ctx.pages):
            try: result[f'page{i}']={'url':p.url.split('#')[-1],'ui':p.locator('#content').inner_text(timeout=500)[-850:]}
            except: pass
        print(json.dumps(result,ensure_ascii=False));raise
      finally:ctx.close();srv.shutdown();srv.server_close()
    print(json.dumps(result,ensure_ascii=False))
if __name__=='__main__':
    p=argparse.ArgumentParser()
    for a in ['old','modern','mode','kind']:p.add_argument(a)
    run(p.parse_args())
