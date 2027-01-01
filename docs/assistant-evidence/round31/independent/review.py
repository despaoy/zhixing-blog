"""Independent #31 functional acceptance. Pass a publication dist folder, result JSON and optional --baseline.
All data here are synthetic. Loopback only. The only served change is injecting synthetic public
catalogue entries before its immutable public-article map is built. Never changes production files."""
import argparse, hashlib, json, os, pathlib, sys, tempfile, threading, time
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
P=pathlib.Path
def j(x):return json.dumps(x,ensure_ascii=False,separators=(',',':'))
def sha(x):return hashlib.sha256(x if isinstance(x,bytes) else x.encode()).hexdigest()
def ok(v,msg):assert v,msg
A,B,C='zx-r31-public-a','zx-r31-public-b','zx-r31-retired'
TITLE='同名公开文章'
OLD='合成旧刊名'
# Markers always distinct from the synthetic source public titles.
SECRET='机内专用Q31'
def note(i,src=None,title=None,quote=None,thought=None,ext=None):
    r={'id':'local-r31-'+i,'title':SECRET+' 笔记 '+i,'category':'科研笔记','tags':['内部笔记'],'body':thought if thought is not None else SECRET+' 想法 '+i,'date':'2026-10-01','summary':SECRET+' 摘要 '+i,'local':True}
    if src:r['excerpt']={'v':1,'articleId':src,'title':title,'text':quote or SECRET+' 摘录 '+i}
    if ext is not None:r['excerpt']=ext
    return r
rows=[note('a1',A,OLD,'一行 <b>仅文本</b>；\n\n'+SECRET+' 原文 A1','  '+SECRET+' 想法 A1\n\n末行  '),
      note('normal'),note('b1',B,TITLE),note('a2',A,TITLE,thought=''),note('c1',C,TITLE),
      note('future',ext={'v':2,'articleId':A,'title':TITLE,'text':SECRET+' 未知版本','extra':[1,{'z':None}]}),
      note('broken',ext={'v':1,'articleId':None,'url':'#post/'+A,'title':TITLE,'text':SECRET+' 数据残片'}),
      note('wrong',ext={'v':1,'articleId':'#post/'+A,'url':'#post/'+A,'title':TITLE,'text':SECRET+' 非规范来源'})]
def pub(id,t):return {'id':id,'title':t,'category':'科研笔记','summary':'合成公开摘要','body':'普通段落。\n\n公开句子：这段文字供测量。','tags':[],'date':'2026-01-01'}
catalog=['current']
class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        if urlparse(self.path).path=='/app.js':
            original=(DIST/'app.js').read_text(); key='const categories='; assert original.count(key)==1
            tree=[pub(A,TITLE if catalog[0]!='previous' else OLD),pub(B,TITLE)]
            if catalog[0]=='previous':tree.append(pub(C,TITLE))
            blob=original.replace(key,'initial.unshift(...'+j(tree)+');\n'+key,1).encode()
            self.send_response(200);self.send_header('Content-Type','text/javascript; charset=UTF-8');self.send_header('Cache-Control','no-store');self.send_header('Content-Length',str(len(blob)));self.end_headers();self.wfile.write(blob);return
        return super().do_GET()
    def log_message(self,*a):pass
    def end_headers(self):
        self.send_header('Cache-Control','no-store')
        super().end_headers()
OBS=r"""(() => {
window.audit31={writes:[],messages:[]};
function observe(proto,name,what) {
 const f=proto[name];
 Object.defineProperty(proto,name,{configurable:true,writable:true,value:function(...args){
 if (what==='idb') audit31.writes.push(what+':'+this.transaction.db.name+':'+name);
 else if(what==='ls') audit31.writes.push(what+':'+name+':'+(args[0]||''));
 else audit31.messages.push([this.name,args[0]]);
 return Reflect.apply(f,this,args);
 }});
}
for (const n of ['add','put','delete','clear']) observe(IDBObjectStore.prototype,n,'idb');
for (const n of ['setItem','removeItem','clear']) observe(Storage.prototype,n,'ls');
observe(BroadcastChannel.prototype,'postMessage','msg');
})();"""
def ctx(browser,width):
    c=browser.new_context(viewport={'width':width,'height':820},accept_downloads=True)
    c.set_default_timeout(12000);c.set_default_navigation_timeout(45000);c.add_init_script(OBS)
    journal=[];errors=[]
    def monitor(r):journal.append((r.method,r.url,r.post_data))
    def add(p):p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda d:d.accept())
    c.on('request',monitor);c.on('page',add)
    c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url+'/') or r.request.url.startswith(('blob:','data:')) else r.abort())
    return c,c.new_page(),journal,errors
def go(p,h,sel):
    if not p.url.startswith(url):p.goto(url+'/#'+h)
    else:p.evaluate('h=>location.hash=h',h)
    p.wait_for_selector(sel)
def imp(p,arr=None,bytes_=None):
    go(p,'write','#draftImport');f=p.locator('#draftImport')
    f.set_input_files({'name':'合成备份.json','mimeType':'application/json','buffer':bytes_ if bytes_ is not None else j(arr).encode()})
    p.locator('#draftImportStatus').filter(has_text='新增').wait_for()
def export(p):
    go(p,'write','#export')
    with p.expect_download() as d:p.locator('#export').click()
    return P(d.value.path()).read_bytes()
def book(p):
    p.locator('[data-nav=notebook]').click();p.locator('#count').filter(has_text='篇笔记').wait_for()
def settled(p):p.evaluate('()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
def writes(p):return p.evaluate('audit31.writes')
def hist(p):return p.evaluate('()=>JSON.stringify([location.href,history.state,navigation.entries().map(e=>[e.url,e.getState()])])')
def public_health(p,include_dom=False):
    out={}
    surfaces=[('home','#posts'),('articles','#posts'),('archive','.page'),('post/'+A,'#articleBody'),('later','#laterEntries')]
    if include_dom:surfaces += [('projects','.project-grid'),('about','.page')]
    for route,sel in surfaces:
        go(p,route,sel)
        if route=='later':p.locator('#laterCount').filter(has_text='篇').wait_for()
        settled(p)
        t=p.locator('#content').inner_text()
        links=p.locator('#content a').evaluate_all('aa=>aa.map(a=>a.getAttribute("href"))')
        ok(SECRET not in t+str(links),'private content on public '+route)
        ok(p.locator('#excerptReview').count()==0,'private group widget in public '+route)
        out[route]=sha(j([t,links,p.locator('#content').inner_html()])) if include_dom else sha(j([t,links]))
    go(p,'articles','#search');p.locator('#search').fill(SECRET)
    ok(p.locator('#posts .post').count()==0,'private marker found by public search')
    p.locator('#clearFilters').click()
    return out
def get_rows(p):return p.locator('#excerptReviewRows .excerpt-review-row')
def selection(p):
    return get_rows(p).evaluate_all("""rows=>rows.map(r=>({title:r.querySelector('h4').textContent,quote:r.querySelector('blockquote').textContent,thought:r.querySelector('.excerpt-thought').textContent,raw:r.textContent,link:[...r.querySelectorAll('a')].map(a=>a.getAttribute('href')),children:r.querySelector('blockquote').childElementCount}))""")
def open_review(p):
    d=p.locator('#excerptReview')
    if not d.evaluate('e=>e.open'):d.locator('summary').press('Enter')
    p.locator('#excerptSource').wait_for();p.wait_for_function("Boolean(document.querySelector('#excerptGroupStatus')?.textContent)")
def opts(p):return p.locator('#excerptSource option').evaluate_all('oo=>oo.map(o=>[o.value,o.textContent])')
def choose(p,key):
    # UI indexes are not identity. Discover option by visible source identifier (including its exact end).
    import re
    candidates=[(v,t) for v,t in opts(p) if re.search(re.escape(key)+r'(?![\w/-])',t) and not (key==A and '#post/'+A in t)]
    ok(len(candidates)==1,f'expected exactly one visibly distinguishable {key}: {opts(p)}')
    value=candidates[0][0];p.locator('#excerptSource').select_option(value)
    return candidates[0][1]
def choose_quote(p,quote):
    for v,_ in opts(p):
        p.locator('#excerptSource').select_option(v)
        if quote in [r['quote'] for r in selection(p)]:return v
    raise AssertionError('no source shows '+quote)
def selected(p):return p.locator('#excerptSourceInfo a').evaluate_all('aa=>aa.map(a=>a.getAttribute("href"))')
def waitrow(p,n):p.wait_for_function('(n)=>document.querySelectorAll("#excerptReviewRows .excerpt-review-row").length===n',arg=n)
def record(k,**val):results['checks'].append(dict(case=k,**val));print(k,flush=True)
def fixture(p):
    imp(p,rows);blob=export(p);ok(json.loads(blob)==rows,'backup before review not identical');return blob
def baseline(browser):
    c,p,req,err=ctx(browser,320);before=fixture(p);book(p)
    ok(p.locator('#posts .post').count()==len(rows),'ordinary mixed notebook missing notes')
    ok(p.locator('#excerptReview').count()==0,'unexpected owner feature')
    w=writes(p);n=len(req)
    for i in ('a1','a2','b1','c1','future','broken','wrong'):
        p.locator('#posts .post[href="#post/local-r31-'+i+'"]').click();p.locator('#articleBody').wait_for(state='attached')
        ex=p.locator('.note-excerpt')
        r=next(x for x in rows if x['id'].endswith('-'+i));e=r['excerpt']
        if i in ('broken','future'):ok(ex.count()==0,'malformed extension interpreted')
        else:
            ok(ex.locator('blockquote').text_content()==e['text'],'legacy excerpt lost')
            ls=ex.locator('a').evaluate_all('aa=>aa.map(a=>a.getAttribute("href"))')
            ok(ls==(['#post/'+e['articleId']] if e['articleId'] in (A,B) else []),'incorrect individual source')
        p.go_back();p.locator('#posts').wait_for()
    ok(writes(p)==w and len(req)==n,'legacy browsing wrote/requested')
    ok(export(p)==before,'original backup changed')
    ok(not err,err)
    record('owner: ordinary list and individual quote provenance, no grouping',records=len(rows),individually_opened=7,browsing_writes=0,extra_requests=0,backup_sha256=sha(before))
    c.close()
def candidate(browser,width,negative=False):
    c,p,req,err=ctx(browser,width)
    if not negative:
        blank,clean,r0,e0=ctx(browser,width)
        cleanPublic=public_health(clean)
    before=fixture(p);book(p)
    # Clean fixture is installed by actual import; all further writes are observed, not disabled.
    ok(p.locator('#posts a.post').count()==len(rows),'mixed list before review')
    w=writes(p);n=len(req);h=hist(p);summary=p.locator('#excerptReview summary')
    # Reach the control using actual sequential focus traversal from the top.
    p.locator('[data-nav=notebook]').focus()
    reached=[];match=False
    for _ in range(80):
        p.keyboard.press('Tab');reached.append(p.evaluate('document.activeElement.id||document.activeElement.tagName'))
        if summary.evaluate('e=>document.activeElement===e'):match=True;break
    ok(match,'review summary not reachable by Tab');p.keyboard.press('Enter');p.locator('#excerptSource').wait_for()
    for _ in range(8):
        p.keyboard.press('Tab')
        if p.locator('#excerptSource').evaluate('e=>document.activeElement===e'):break
    ok(p.locator('#excerptSource').evaluate('e=>document.activeElement===e'),'selector unreachable')
    # Native select navigation; use rendered option labels/rows, never app internals.
    p.keyboard.press('End');p.keyboard.press('Home');p.keyboard.press('ArrowDown')
    ok(hist(p)==h,'filtering altered URL/history');seen={}
    for val,label in opts(p):
        p.locator('#excerptSource').select_option(val);rr=selection(p)
        if not rr:continue
        quotes=tuple(r['quote'] for r in rr)
        ok(quotes not in seen,'same contents in duplicate options');seen[quotes]=(label,selected(p),rr)
    q=lambda i:rows[i]['excerpt']['text']
    wanted=[{q(0),q(3)},{q(2)},{q(4)},{q(7)}]
    # Parse an optional malformed/future record as *unattributed text only*, or leave it solely in backup.
    for i in (5,6):
        if any(q(i) in qs for qs in seen):wanted.append({q(i)})
    ok(len(seen)==len(wanted) and all(any(set(x)==s for x in seen) for s in wanted),f'not grouped by exact valid v1 IDs: {list(seen)}')
    ok(len(set(v[0] for v in seen.values()))==len(wanted),'source options indistinguishable')
    for qs,(label,href,rr) in seen.items():
        want=A if q(0) in qs else B if q(2) in qs else None
        ok(href==(['#post/'+want] if want else []),f'wrong publisher source link for {qs}: {href}')
        for r in rr:
            original=next(row for row in rows if row.get('excerpt',{}).get('text')==r['quote'])
            ok(r['children']==0,'quote parsed as markup')
            if original['body']:ok(r['thought']==original['body'],'personal thought whitespace/ownership changed: '+repr(r['thought']))
            ok(r['title']==original['title'],'note title swapped')
        if want is None:
            choose_quote(p,qs[0]);missing=p.locator('#excerptSourceInfo').inner_text()
            ok(any(s in missing for s in ['无法','不在','下架','不存在','未能']),'missing source not signalled')
    choose_quote(p,q(0));ok(len(selection(p))==2,'two passages not together')
    ok(OLD in p.locator('#excerptReviewRows').inner_text(),'historical title lost after rename')
    ok(p.locator('#posts .post').count()==len(rows),'ordinary notebook hidden')
    ok(p.evaluate('document.documentElement.scrollWidth<=innerWidth'),'whole page overflows at '+str(width))
    ok(hist(p)==h and writes(p)==w and len(req)==n,'review produced history/storage/network side effect')
    ok(all(SECRET not in a and OLD not in a for a in p.locator('#excerptReview a').evaluate_all('as=>as.map(a=>a.href)')),'private text in link')
    if results.get('capture') and width==320:
        from PIL import Image
        import io
        # Element screenshot contains only synthetic published data inserted above and our fabricated import.
        bb=p.locator('#excerptReview').screenshot()
        Image.open(io.BytesIO(bb)).convert('RGB').save(pathlib.Path(results['capture'])/'mobile-review.webp','WEBP',quality=76)
    record('groups + pure reads + keyboard '+str(width),groups=len(seen),ordinary_rows=len(rows),reviewable_quotes=sum(map(len,seen)),filter_extra_requests=len(req)-n,filter_writes=len(writes(p))-len(w),tabs_to_summary=len(reached),overflow_px=p.evaluate('document.documentElement.scrollWidth-innerWidth'))
    if negative:
        c.close();return
    # Back/forward visits must not switch to the same-title neighbor.
    origin=p.url;p.locator('#excerptSourceInfo a').press('Enter');p.locator('#articleBody').wait_for();ok(p.url.endswith('#post/'+A),'opened identically titled sibling')
    p.go_back();p.locator('#excerptSource').wait_for();ok(p.url==origin and set(x['quote'] for x in selection(p))==wanted[0],'Back lost grouping or collapsed')
    p.go_forward();p.locator('#articleBody').wait_for();ok(p.url.endswith('#post/'+A),'Forward switched sibling');p.go_back();p.locator('#excerptSource').wait_for()
    ok(SECRET not in hist(p) and OLD not in hist(p),'history carries private material')
    record('native Back, Forward, Back '+str(width),source=A,restored_rows=len(selection(p)),private_history_markers=0)
    seeded=public_health(p);ok(seeded==cleanPublic,f'public output / links differed from clean profile: {seeded} != {cleanPublic}')
    ok(writes(p)==w and len(req)==n,'public route/filter mutated private notes or requested assets')
    after=export(p);ok(after==before,'read-only public/private visits changed exact download bytes')
    record('private-collection-invariant public surfaces '+str(width),matching_hashes=seeded,private_search_hits=0)
    # Restore actual download in a separate fresh context. Same origin, no shared profile or seeds.
    fresh,f,r2,e2=ctx(browser,width);imp(f,bytes_=after);f.reload();f.locator('#export').wait_for();book(f);open_review(f);choose_quote(f,q(0))
    ok(set(t['quote'] for t in selection(f))==wanted[0] and selected(f)==['#post/'+A],'reimport grouped wrong ID')
    for index in [2,4,7]:
        choose_quote(f,q(index));ok(selected(f)==(['#post/'+B] if index==2 else []),'reimport lost provenance')
    rescued=export(f);ok(rescued==before,'reimport/reopen canonical download differs')
    record('export → explicit clean-profile import → refresh '+str(width),identical_bytes=len(rescued),sha256=sha(rescued),unknown_and_malformed_records_retained=2)
    ok(not (err or e0 or e2),[err,e0,e2]);c.close();blank.close();fresh.close()
def authority(browser):
    c,p,req,err=ctx(browser,320)
    # Walk a published post to make a real v1 #30 quote (provenance is not seeded).
    catalog[0]='previous';go(p,'articles','#posts');p.locator('#posts a[href="#post/'+C+'"]').click();p.locator('#articleBody p').first.wait_for()
    actual=p.locator('#articleBody p').last.evaluate("""e=>{const s=getSelection(),r=new Range();r.selectNodeContents(e);s.removeAllRanges();s.addRange(r);return s.toString()}""")
    p.get_by_role('button',name='摘录到私人笔记',exact=True).click();p.locator('#body').fill(SECRET+' 实录回望')
    p.locator('#editor button[type=submit]').click();p.wait_for_url('**/#post/'+C)
    go(p,'write','#export');captured=json.loads(export(p));ok(len(captured)==1 and captured[0]['excerpt']=={'v':1,'articleId':C,'title':TITLE,'text':actual},'real capture provenance')
    imp(p,rows);book(p);open_review(p);choose_quote(p,actual)
    ok(selected(p)==['#post/'+C],'prior release source not available')
    orig=p.locator('#excerptSourceInfo a');orig.press('Enter');p.locator('#articleBody').wait_for();ok(p.url.endswith('#post/'+C),'prior release source reader');p.go_back();p.locator('#excerptSource').wait_for()
    choose_quote(p,rows[0]['excerpt']['text']);ok(OLD in p.locator('#excerptSourceInfo').inner_text(),'prior title not used')
    bak=export(p);catalog[0]='current';p.reload();book(p);open_review(p);choose_quote(p,actual)
    ok(not selected(p) and '无法核对' in p.locator('#excerptSourceInfo').inner_text(),'delisted source incorrectly resolved')
    real=next(r for r in selection(p) if r['quote']==actual);ok(real['thought']==SECRET+' 实录回望','real capture lost thought')
    choose_quote(p,rows[0]['excerpt']['text']);ok(selected(p)==['#post/'+A] and TITLE in p.locator('#excerptSourceInfo').inner_text(),'rename not resolved by id')
    ok(export(p)==bak,'edition change altered saved private records')
    record('real public selection → private save; fresh catalogue rename/delist',real_generated_id_preserved=True,snapshot_before_after_sha256=sha(bak),source_before_delist=C,links_after_delist=0)
    # Two different #notebook entries must retain their own selection when traversed.
    book(p);open_review(p);choose_quote(p,rows[0]['excerpt']['text']);k1=p.evaluate('navigation.currentEntry.key')
    p.locator('[data-nav=articles]').click();p.locator('#posts .public-post').first.wait_for();book(p)
    k2=p.evaluate('navigation.currentEntry.key');ok(k2!=k1 and not p.locator('#excerptReview').evaluate('e=>e.open'),'new visit inherited private selection')
    open_review(p);choose_quote(p,rows[2]['excerpt']['text'])
    p.go_back();p.locator('#posts .public-post').first.wait_for();p.go_back();p.locator('#excerptSource').wait_for()
    ok(selected(p)==['#post/'+A],'earlier identical hash borrowed later source')
    p.go_forward();p.locator('#posts .public-post').first.wait_for();p.go_forward();p.locator('#excerptSource').wait_for()
    ok(selected(p)==['#post/'+B],'later identical hash lost own source')
    ok(SECRET not in hist(p) and OLD not in hist(p),'same hash history contains private marker')
    record('two identical notebook hashes retain independent review',entries=2,back_source=A,forward_source=B)
    # Put an older local copy beside an existing authoritative database. Open UI must ignore its contents.
    ghost=note('ghost','legacy-only-source','旧库独有',SECRET+' 旧库文字')
    p.evaluate('v=>localStorage.setItem("zx-drafts",v)',j([ghost]))
    book(p);open_review(p)
    p.evaluate('window.dispatchEvent(new Event("focus"))');p.wait_for_function("document.querySelector('.notice[role=alert]')?.textContent.includes('旧版笔记数据尚未清理')")
    ok(not any('旧库独有' in t for _,t in opts(p)),'legacy ghost source shown beside authority')
    ok(SECRET+' 旧库文字' not in p.locator('#content').inner_text(),'legacy ghost visible')
    before_w=writes(p);before_net=len(req)
    # Cross-tab writer uses production backup import and delete controls. Verify reader retains source,
    # even when a new group is prepended and option indices change. Focus survives the redraw.
    second=c.new_page()
    add=note('new-a',A,OLD);different=note('new-d','new-source-d','另一来源')
    choose_quote(p,rows[0]['excerpt']['text']);initial_val=p.locator('#excerptSource').input_value()
    p.locator('#excerptSourceInfo a').focus();imp(second,[different,add])
    p.locator('#excerptReviewRows .excerpt-review-row').filter(has_text=add['title']).wait_for()
    after_val=p.locator('#excerptSource').input_value()
    ok(selected(p)==['#post/'+A] and len(selection(p))==3 and initial_val!=after_val,'cross-tab index drift changed group')
    ok(p.evaluate('document.activeElement.id')=='excerptOriginal','refresh lost source link focus')
    ok(writes(p)==before_w,'reader wrote on external commit')
    # Remove B's only row in second tab while its source link is focused in first tab.
    choose_quote(p,rows[2]['excerpt']['text']);p.locator('#excerptSourceInfo a').focus()
    second.locator('[data-delete="'+rows[2]['id']+'"]').click();p.locator('#excerptGroupStatus').filter(has_text='已无').wait_for()
    ok(get_rows(p).count()==0 and not selected(p) and p.evaluate('document.activeElement.id')=='excerptSource','deleted selection fell through or lost focus')
    ok(writes(p)==before_w,'reader wrote on external deletion')
    ok(not any('旧库独有' in label for _,label in opts(p)),'legacy ghost revived')
    expected=[different,add]+[r for r in (rows+captured) if r['id']!=rows[2]['id']]
    ok(json.loads(export(second))==expected,'cross-tab changed unrelated fields, count or old records')
    ok(p.evaluate('localStorage.getItem("zx-drafts")')==j([ghost]),'reader cleaned legacy recovery bytes')
    record('IDB vs stale legacy + real two-tab insert/delete',selected_index_before=initial_val,selected_index_after=after_val,rows_after_add=3,rows_after_delete_last=0,reader_writes=0,old_copy_unchanged=True)
    ok(not err,err);c.close()
    # Fresh profile, corrupt first-generation authority. Browsing must neither claim empty healthy
    # storage nor turn old bytes into a canonical row.
    cb,pb,rq,eb=ctx(browser,320);go(pb,'home','#posts')
    junk='[invalid synthetic bytes';pb.evaluate('s=>localStorage.setItem("zx-drafts",s)',junk);wb=writes(pb)
    pb.locator('[data-nav=notebook]').click();pb.locator('#excerptReview summary').wait_for();open_review(pb)
    pb.locator('#excerptGroupStatus').filter(has_text='无法读取').wait_for()
    ok(not selected(pb) and not get_rows(pb).count(),'unavailable rows became usable')
    ok(writes(pb)==wb and pb.evaluate('localStorage.getItem("zx-drafts")')==junk,'corrupt notebook rewritten')
    ok(not eb,eb);cb.close();record('unreadable legacy authority remains unreadable, not healthy-empty',writes=0,preserved_bytes=len(junk))

def long_review(browser,probe=False):
    c,p,req,err=ctx(browser,320)
    long=SECRET+'\n'+'段落🌿0123456789'*2850+'\n原文尾部！'
    thoughts='  开头\n\t'+('想法 &'*730)+'\n保留最后想法。'
    pack=[note('p%02d'%i,A,TITLE) for i in range(25)]
    pack[13]['excerpt']['text']=long;pack[13]['body']=thoughts
    dup={'v':1,'title':TITLE,'text':SECRET+' 无出处','url':'#post/'+A}
    da,db=note('u1',ext=dup),note('u2',ext=dup);da['title']=db['title']='完全同名笔记';pack.extend([da,db])
    imp(p,pack);book(p);open_review(p);choose(p,A)
    pag=p.locator('#excerptPage');pag.wait_for()
    counts=[];names=[]
    for idx in (0,1,2):
        pag.select_option(str(idx));counts.append(get_rows(p).count());names.extend(get_rows(p).locator('h4').all_text_contents())
    ok(counts==[12,12,1] and names==[r['title'] for r in pack[:25]],'paging skipped or duplicated notes')
    p.locator('#excerptPage').focus();p.keyboard.press('Home');p.keyboard.press('ArrowDown')
    d=get_rows(p).filter(has_text=pack[13]['title']).locator('details')
    ok(d.locator('blockquote').count()==0,'long quote mounted before expansion')
    p.keyboard.press('Tab');ok(d.locator('summary').evaluate('e=>e===document.activeElement'),'long disclosure not keyboard reachable')
    p.keyboard.press('Enter');d.locator('blockquote').wait_for()
    ok(d.locator('blockquote').text_content()==long and d.locator('.excerpt-thought').text_content()==thoughts,'long text was truncated')
    before=writes(p);p2=c.new_page();new=note('fresh-unrelated');imp(p2,[new])
    p.locator('#posts .post').filter(has_text=new['title']).wait_for()
    live=p.evaluate("()=>({open:document.querySelector('.excerpt-full')?.open,focus:document.activeElement.tagName,full:document.querySelector('.excerpt-full blockquote')?.textContent.length??0,page:document.querySelector('#excerptPage').value})")
    record('focused long disclosure after unrelated real cross-tab import',**live,writes=len(writes(p))-len(before))
    if not probe:
        ok(live['open'] and live['focus']=='SUMMARY' and live['full']>32768 and live['page']=='1','unrelated update closed focused long disclosure')
        ok(d.locator('blockquote').text_content()==long and d.locator('.excerpt-thought').text_content()==thoughts,'repaint changed long text')
        # Deleting the focused long note should return keyboard focus to a live selector in the same source.
        p2.locator('[data-delete="'+pack[13]['id']+'"]').click()
        p.wait_for_function("()=>!document.querySelector('.excerpt-review-row .excerpt-full')")
        ok(p.evaluate('document.activeElement.id') in ('excerptSource','excerptPage'),'deletion lost keyboard focus: '+p.evaluate('document.activeElement.outerHTML.slice(0,80)'))
        ok(p.locator('#excerptOriginal').get_attribute('href')=='#post/'+A and '已无' not in p.locator('#excerptGroupStatus').inner_text(),'deleting one note dropped source')
        ok(writes(p)==before,'read-only page wrote during insert/delete')
        record('large pagination + keyboard expansion/deletion',page_sizes=counts,unique_titles=len(set(names)),long_quote_utf8_bytes=len(long.encode()),thought_utf8_bytes=len(thoughts.encode()),remaining_in_source=24,focus_after_delete=p.evaluate('document.activeElement.id'),writes=0)
    ok(not err,err);c.close()

def public_dom(browser):
    c,p,req,err=ctx(browser,320);fresh,q,r2,e2=ctx(browser,320)
    fixture(p);go(q,'write','#draftImport');before=writes(p);n=len(req)
    a=public_health(p,True);b=public_health(q,True)
    ok(a==b,'full public containers differed between clean and seeded profile: '+str((a,b)))
    ok(writes(p)==before and len(req)==n,'extra writes/requests during full DOM check')
    ok(not err and not e2,[err,e2])
    c.close();fresh.close();record('complete public content DOM + links + text matched clean controls',hashes=a,writes=0,requests=0)

def main():
    global DIST,url,results
    pa=argparse.ArgumentParser();pa.add_argument('dist');pa.add_argument('output');pa.add_argument('--baseline',action='store_true');pa.add_argument('--only',default='all');pa.add_argument('--capture',action='store_true');a=pa.parse_args()
    DIST=P(a.dist).resolve();out=P(a.output)
    s=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(DIST)));threading.Thread(target=s.serve_forever,daemon=True).start();url='http://127.0.0.1:'+str(s.server_port)
    results={'dist_sha256':{str(f.relative_to(DIST)):sha(f.read_bytes()) for f in sorted(DIST.rglob('*')) if f.is_file()},'checks':[]}
    if a.capture:results['capture']=str(out.parent)
    try:
        with sync_playwright() as pw:
            b=pw.chromium.launch(executable_path=os.environ['CHROMIUM_PATH'],args=['--no-sandbox','--disable-dev-shm-usage'])
            results['browser']=b.version
            if a.baseline:baseline(b)
            else:
                if a.only=='negative':candidate(b,320,True)
                if a.only in ('all','matrix'):
                    for width in (320,1280):candidate(b,width)
                if a.only in ('all','authority'):authority(b)
                if a.only in ('all','public-dom'):public_dom(b)
                if a.only in ('all','large','probe'):long_review(b,a.only=='probe')
            b.close()
        results['pass']=True
    except Exception as exc:
        results['pass']=False;results['error']=repr(exc);raise
    finally:
        s.shutdown();results.pop('capture',None);out.parent.mkdir(parents=True,exist_ok=True);out.write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')
if __name__=='__main__':main()
