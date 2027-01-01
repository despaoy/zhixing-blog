#!/usr/bin/env python3
"""Independent isolated-browser checks; public test fixtures vary catalogue DATA only."""
import argparse, contextlib, functools, hashlib, http.server, json, os, pathlib, re, threading, time
from playwright.sync_api import sync_playwright
P=pathlib.Path
def sha(s): return hashlib.sha256(s.encode('utf-8')).hexdigest()
def mark(s): return {'utf16':len(s.encode('utf-16-le'))//2,'lf':s.count('\n'),'tailLF':len(s)-len(s.rstrip('\n')),'sha256':sha(s)}
F='~~~'; T=chr(96)
A='\n\tif label == "中文<&>":  \n\t\tprint("A &amp; < >") # 保留两个尾空格  \n\n'
B=A.replace('print("A','print("B')
S='\tconst label = "\u00a0空格和中文💻<&>";\n'
N='\tconst z = "<a href=\'fixture\'> &amp;";\n'
I='\t缩进块 &lt; # 文本\n'
G='>'; L='0123456789abcdef'*760+'\n'
END='console.log("终点")'
expected=[A,B,S,N,I,'',L,END]
prose0='起点：完整选择这段正文。'; prose1='终点：这里是正常正文。'
def make_body():
    # Mix CRLF, CR and LF on input. Markdown logical content is LF; block delimiters,
    # list number/blockquote prefix/structural indent are NOT part of the code.
    return (
     '## 开始 $x_i$ 与 '+T+'k'+T+'\r\n\r\n'+prose0+'\r\n\r\n'
     +('~~~py extra\n'+A+'~~~').replace('\n','\r\n')+'\r\n\r\n'
     +'~~~python\n'+B+'~~~\r\n\r\n'+T+'行内只有文字'+T+'\n\n'
     +'## 中途\n\n> ~~~js\n> '+S+'> ~~~\n\n'
     +'1. 清单\n\n   ~~~unknown\n   '+N+'   ~~~\n\n分隔段。\n\n'
     +'    '+I+'\n~~~json\n~~~\n\n'+prose1+'\n\n'
     +'## 结尾\n\n$$\ny=x_i^2\n$$\n\n~~~js\n'+L+'~~~\n\n~~~js\r'+END)
BODY=make_body(); FID='round26-copy-lab'
INIT="""() => {
  window.labWrites=[]; window.labMode='yes'; window.labCommands=[]; window.labPending=[];
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText(text){
    labWrites.push(text);
    if(labMode==='no')return Promise.reject(new Error('test denied'));
    if(labMode==='throw')throw new Error('test sync deny');
    if(labMode==='void')return undefined;
    if(labMode==='pending')return new Promise((y,n)=>labPending.push({y,n}));
    return Promise.resolve();
  }}});
  document.execCommand=(...args)=>{labCommands.push(args[0]);throw Error('System clipboard disabled in independent harness')};
}"""
class Silent(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
@contextlib.contextmanager
def serve(dist):
    s=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Silent,directory=str(dist)))
    s.daemon_threads=True
    th=threading.Thread(target=s.serve_forever,daemon=True);th.start()
    try:yield 'http://127.0.0.1:'+str(s.server_address[1])
    finally:s.shutdown();s.server_close();th.join()
def manifest(dist):
    return {str(x.relative_to(dist)):hashlib.sha256(x.read_bytes()).hexdigest() for x in sorted(dist.rglob('*')) if x.is_file()}
class Lab:
    def __init__(self,br,site,width=320,body=BODY,inject=True):
        self.site=site;self.ctx=br.new_context(viewport={'width':width,'height':800},accept_downloads=False,service_workers='block')
        self.external=[];self.pageerrors=[]
        self.ctx.add_init_script('('+INIT+')()')
        rec={'id':FID,'category':'科研笔记','title':'复制边界（合成）','date':'2026-12-18','summary':'独立验证夹具','tags':['测试'],'body':body}
        def route(r):
            u=r.request.url
            if u.startswith(('http:','https:')) and not u.startswith(site+'/'):
                self.external.append(u);return r.abort()
            if inject and u==site+'/app.js':
                resp=r.fetch();src=resp.text();needle='const categories=';assert src.count(needle)==1
                return r.fulfill(response=resp,body=src.replace(needle,'initial.unshift('+json.dumps(rec)+');\n'+needle,1))
            return r.continue_()
        self.ctx.route('**/*',route);self.p=self.ctx.new_page();self.p.set_default_timeout(4500)
        self.p.on('pageerror',lambda e:self.pageerrors.append(str(e)))
    def open(self):
        self.p.goto(self.site+'/#articles');self.p.locator('.post[href="#post/'+FID+'"]').click()
        self.p.locator('#articleBody pre').first.wait_for()
    def close(self):
        assert not self.external and not self.pageerrors,(self.external,self.pageerrors)
        assert not self.p.evaluate('labCommands'),self.p.evaluate('labCommands')
        self.ctx.close()
def chapter(p,i):
    nav=p.locator('.chapter-nav details')
    if not nav.evaluate('e=>e.open'):nav.locator('summary').press('Enter')
    nav.locator('.chapter-copy').nth(i).press('Enter')
    return nav.locator('.chapter-share input').input_value().split('#',1)[1]
def select_prose(p):
    return p.evaluate("""([a,b])=>{const ps=Array.from(document.querySelectorAll('#articleBody p'));
    const first=ps.find(n=>n.textContent===a).firstChild,last=ps.find(n=>n.textContent===b).lastChild,s=getSelection();
    s.setBaseAndExtent(first,0,last,last.length); const text=s.toString();s.removeAllRanges();return text}""",[prose0,prose1])
def builtin(br,site):
    x=Lab(br,site,inject=False);p=x.p;p.goto(site+'/#articles');cards=p.locator('.public-post .post')
    links=cards.evaluate_all('a=>a.map(e=>e.getAttribute("href"))')
    sampled=[]
    for h in links:
        p.goto(site+'/#articles');p.locator('.public-post .post[href="'+h+'"]').click()
        p.locator('#articleBody').wait_for();sampled.append([h,p.locator('#articleBody pre code').count(),p.locator('.code-copy').count()])
    p.goto(site+'/#post/point-dg');key=chapter(p,1);p.goto(site+'/#'+key);p.wait_for_function("document.activeElement?.textContent==='如何评估未见域'")
    x.close();return {'routes':sampled,'existingPublicLink':key}
def baseline(br,site):
    xs=[]
    for w in (320,1280):
        x=Lab(br,site,w);x.open();p=x.p;codes=p.locator('#articleBody pre code').all_text_contents()
        assert len(codes)==len(expected),(codes[:6],len(codes))
        assert codes[:2]==expected[:2] and codes[3:]==expected[3:],list(map(mark,codes))
        sel=select_prose(p); navkey=chapter(p,1); labels=p.locator('#articleBody button,#articleBody input[type=button]').count()
        assert labels==0 and p.evaluate('labWrites.length')==1
        xs.append({'width':w,'blocks':len(codes),'inline':p.locator('#articleBody :not(pre)>code').count(),
                   'mathML':p.locator('#articleBody math').count(),'explicitBlockControls':labels,'selection':mark(sel),
                   'expected':list(map(mark,expected)),'renderedBlock2':mark(codes[2]),'nbspPreservedByPrismDOM':codes[2]==S,
                   'publicFixtureKey':navkey,'writesFromCode':0})
        x.close()
    return {'realBuiltin':builtin(br,site),'publicFixture':xs}
def read_modes(p,mode):
    if mode=='absent': p.evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:undefined})")
    else: p.evaluate('m=>window.labMode=m',mode)
def codesel(p):return p.locator('#articleBody .code-copy')
def body_status(p):return p.locator('.code-copy-status').all_text_contents()
def selection(p):
    return p.evaluate("""()=>{let e=document.activeElement;return {which:e.tagName,readonly:!!e.readOnly,value:e.value??null,
                      start:e.selectionStart??null,end:e.selectionEnd??null,range:getSelection().toString()}}""")
def value_ok(sel,need):
    return (sel['readonly'] and sel['start']==0 and sel['end']==len(need.encode('utf-16-le'))//2 and sel['value']==need) or (need!='' and sel['range']==need)
def press_code(p,i,key='Enter'):
    codesel(p).nth(i).press(key)
def assert_writes(p,arr):
    actual=p.evaluate('labWrites'); assert actual==arr,('clipboard mismatch',list(map(mark,actual)),list(map(mark,arr)))
def geom(b):
    return b.evaluate("""e=>{const r=e.getBoundingClientRect(),pre=document.querySelector('#articleBody pre');
    return {left:r.left,right:r.right,width:r.width,height:r.height,viewport:innerWidth,
      overflow:document.documentElement.scrollWidth-innerWidth,absScrollX:scrollX};}""")
def data_case(br,site,w,base):
    x=Lab(br,site,w);x.open();p=x.p;b=codesel(p)
    assert b.count()==len(expected),('control count',b.count(),len(expected))
    ks=p.locator('#articleBody .token').count()
    assert ks>1 and p.locator('#articleBody math').count()==2,(ks,p.locator('#articleBody math').count())
    assert not p.locator('#articleBody :is(code,pre) :is(.code-copy,.code-copy-status,.code-manual)').count()
    nav=chapter(p,1);assert nav==base['publicFixture'][0]['publicFixtureKey'];p.keyboard.press('Escape')
    initial=select_prose(p);assert mark(initial)==base['publicFixture'][0]['selection'],('initial reader selection',mark(initial),base['publicFixture'][0]['selection'],initial[:700])
    b.first.focus(); assert b.first.evaluate('e=>e===document.activeElement')
    seen=[]
    for q in range(50):
        active=p.evaluate("Array.from(document.querySelectorAll('.code-copy')).indexOf(document.activeElement)")
        if active>=0 and active not in seen:seen.append(active)
        if len(seen)==b.count():break
        p.keyboard.press('Tab')
    assert seen==list(range(b.count())),('Tab order',seen)
    prefix=site+'/#'+nav; results=[]; buttons=[]
    for i,d in enumerate(expected):
        btn=b.nth(i); ar=btn.get_attribute('aria-label'); visible=btn.inner_text() if btn.evaluate("e=>e.tagName==='BUTTON'") else btn.input_value()
        buttons.append([i,ar,visible])
        assert '复制' in ((ar or '')+(visible or ''))
        mode=i%3
        if mode==0:btn.click()
        else:press_code(p,i,'Enter' if mode==1 else 'Space')
        assert_writes(p,[prefix]+expected[:i+1]); assert any('已复制' in s for s in body_status(p)),body_status(p)
        g=geom(btn);assert g['left']>=-1 and g['right']<=w+1 and g['overflow']<=1 and g['absScrollX']==0,g
        results.append({'block':i,'payload':mark(d),'width':round(g['width']),'height':round(g['height'])})
    settled=select_prose(p)
    assert '复制' not in settled and '手动' not in settled and '未能' not in settled,('controls selected',settled[:700])
    assert mark(settled)==base['publicFixture'][0]['selection'],('post-success selection',mark(settled),base['publicFixture'][0]['selection'],settled[:700])
    long_layout=p.locator('#articleBody pre').nth(6).evaluate('e=>[e.clientWidth,e.scrollWidth]')
    assert long_layout[1]>long_layout[0]*2,long_layout
    p.goto(prefix);p.wait_for_function("document.activeElement?.textContent==='中途'")
    assert p.locator('#articleBody pre code').count()==8 and p.locator('#articleBody math').count()==2
    x.close();return {'w':w,'rows':results,'keyboardOrder':seen,'selection':mark(settled),'longCodeWidthScroll':long_layout,'labels':buttons,'prismTokens':ks,'legacyCitation':nav}
def deny_case(br,site,mode,i=2):
    x=Lab(br,site);x.open();p=x.p;read_modes(p,mode);press_code(p,i)
    sel=selection(p);st=body_status(p);assert not any('已复制' in s for s in st),st
    assert value_ok(sel,expected[i]),('manual not current full logical code',mode,sel,mark(expected[i]))
    assert_writes(p,[] if mode=='absent' else [expected[i]])
    x.close();return {'mode':mode,'payload':mark(expected[i]),'readonlySelected':sel['readonly'],'selection':[sel['start'],sel['end']],'feedback':[s for s in st if s]}
def pending_case(br,site,case):
    x=Lab(br,site);x.open();p=x.p;read_modes(p,'pending');counts=[]
    first_code=case.startswith('code')
    if first_code:
        press_code(p,0);first=expected[0]; assert not any('已复制' in s for s in body_status(p))
    else:
        k=chapter(p,1);first=site+'/#'+k;assert '已复制' not in p.locator('.chapter-share [role=status]').inner_text()
        p.keyboard.press('Escape')
    assert_writes(p,[first])
    if case=='code-route':
        p.goto(site+'/#post/point-dg')
        p.wait_for_function("document.querySelector('.article-title')?.textContent==='三维点云域泛化：从问题出发'")
    second_code=case in ('code-code','chapter-code')
    if second_code:
        press_code(p,2); second=expected[2];stat='.code-copy-status'; sel=selection(p);assert value_ok(sel,second),('busy fallback',sel,mark(second))
    else:
        k=chapter(p,1);second=site+'/#'+k;stat='.chapter-share [role=status]';assert_writes(p,[first]);assert value_ok(selection(p),second)
    assert_writes(p,[first])
    assert not any('已复制' in s for s in p.locator(stat).all_text_contents())
    p.evaluate("async()=>{labPending[0].y();await Promise.resolve();window.labMode='yes'}")
    statuses=p.locator('.code-copy-status,.chapter-share [role=status]').all_text_contents()
    assert not any('已复制' in s for s in statuses),('stale success on either component',statuses)
    if second_code:press_code(p,2)
    else:chapter(p,1)
    assert_writes(p,[first,second]); assert any('已复制' in s for s in p.locator(stat).all_text_contents()),('retry confirmation',p.locator(stat).all_text_contents())
    x.close();return {'order':case,'writesBeforeResolve':1,'writesAfterRetry':2,'staleSuccess':False}
def private_case(br,site):
    x=Lab(br,site,inject=False);p=x.p; data='## 只在本机\n\n~~~py\n\tprint("本机-私稿-A")\n~~~'
    p.goto(site+'/#compose');p.locator('#articleSource').fill(data);p.locator('#articlePreview').click();p.locator('dialog[open] pre code').wait_for()
    assert not p.locator('dialog[open] :is(.code-copy,.chapter-copy,.code-manual)').count()
    p.locator('#returnToDraft').click();assert p.locator('#articleSource').input_value()==data
    p.goto(site+'/#write');p.locator('#title').fill('独立测试仅本机');p.locator('#body').fill(data);p.locator('#bodyPreview pre code').wait_for()
    assert not p.locator('#bodyPreview .code-copy').count()
    p.locator('#editor button[type=submit]').click();p.locator('#articleBody pre code').wait_for()
    assert '本机-私稿-A' in p.locator('#articleBody').inner_text();assert not p.locator('.code-copy,.chapter-copy,.code-manual').count()
    p.goto(site+'/#articles');assert '本机-私稿-A' not in p.locator('#content').inner_text() and p.locator('.public-post .post').count()==6
    assert_writes(p,[]);x.close();return {'surfaces':['unsaved article proof','live note preview','saved private reader','public catalogue'],'implicitWrites':0}
def budget_case(br,site,kind):
    body=(('~~'+'~py\n')+'x'*131073+'\n~~~' if kind=='overBudget' else '内文示例 '+T+'~~~/foo<&>'+T+' $x_i$。\n\n$$\ny=x^2\n$$')
    x=Lab(br,site,body=body);p=x.p;p.goto(site+'/#articles');p.locator('.post[href="#post/'+FID+'"]').click();p.locator('#articleBody').wait_for()
    assert not p.locator('.code-copy,.code-manual').count()
    if kind=='overBudget':assert p.locator('#articleBody.source-only').text_content()==body
    else:assert p.locator('#articleBody math').count()==2 and p.locator('#articleBody code').count()==1
    assert_writes(p,[]);x.close();return {'case':kind,'controls':0,'raw':mark(body)}
def real_copy(br,site,width):
    source='# 每对数依次是 B、A\npairs = [(1, 4), (3, 2)]\nmean_ba = sum(b * a for b, a in pairs) / len(pairs)\nmean_b = sum(b for b, _ in pairs) / len(pairs)\nmean_a = sum(a for _, a in pairs) / len(pairs)\nprint(mean_ba, mean_b * mean_a)  # 5.0 6.0\n'
    x=Lab(br,site,width,inject=False);p=x.p;p.goto(site+'/#articles')
    p.locator('#posts .post[href="#post/lora"]').click();p.locator('#articleBody pre code').wait_for()
    assert p.locator('#articleBody .token').count()>0 and codesel(p).count()==1
    if width==320:press_code(p,0,'Space')
    else:codesel(p).first.click()
    assert_writes(p,[source]);assert any('已复制' in t for t in body_status(p))
    assert (1*4+3*2)/2==5 and ((1+3)/2)*((4+2)/2)==6
    x.close();return {'w':width,'route':'#articles → #post/lora','payload':mark(source),'arithmetic':[5,6]}

def pointer_case(br,site,width):
    content='~~~py\n\tpass\n~~~';left='选择起点。';right='选择终点。'
    fake='## 标题\n\n'+left+'\n\n'+content+'\n\n'+right+'\n\n'+'段落。'*200
    x=Lab(br,site,width,body=fake);x.open();p=x.p
    def drag():
        p.locator('#articleBody').evaluate("e=>window.scrollBy(0,e.getBoundingClientRect().top-100)")
        a,b=p.evaluate("""([a,b])=>[a,b].map((t,i)=>{
           const e=[...document.querySelectorAll('#articleBody p')].find(x=>x.textContent.startsWith(t)),n=e.firstChild,r=document.createRange();
           r.setStart(n,i?n.length-1:0);r.setEnd(n,i?n.length:1);const box=r.getBoundingClientRect();return [(i?box.right-0.1:box.left+0.1),box.top+box.height/2]})""",[left,right])
        assert 0<a[1]<b[1]<800,(a,b)
        p.mouse.move(*a);p.mouse.down();p.mouse.move(*b,steps=6);p.mouse.up()
        return p.evaluate('getSelection().toString()')
    before=drag();assert before.startswith(left) and before.endswith(right) and '\tpass' in before,repr(before)
    read_modes(p,'pending');press_code(p,0)
    middle=drag();assert middle==before,('selection changed pending',repr(before),repr(middle))
    p.evaluate("async()=>{labPending[0].n(Error('isolated late denial'));await Promise.resolve();}")
    sel=selection(p);assert sel['range']==middle,('late denial changed selected text',repr(before),repr(middle),repr(sel['range']),sel['which'])
    after=drag();assert after==before,('fallback chrome changed ordinary drag',repr(before),repr(after))
    read_modes(p,'yes');press_code(p,0);success=drag();assert before==success,('success chrome changed ordinary drag',repr(before),repr(success))
    x.close();return {'width':width,'pointerRange':before,'pending':middle==before,'afterLateDenial':after==before,'afterSuccess':success==before}
def no_prism(br,site):
    x=Lab(br,site);p=x.p;x.ctx.route('**/prism-notes.min.js',lambda r:r.abort());x.open()
    assert p.locator('#articleBody pre .token').count()==0
    assert p.locator('#articleBody pre code').nth(2).text_content()==S
    press_code(p,2);assert_writes(p,[S]);x.close()
    return {'missingLocalPrism':True,'markupTokens':0,'payload':mark(S)}
def many_small(br,site):
    count=160; xs=['\\i'+str(i)+' 中文\n' for i in range(count)]
    x=Lab(br,site,body='\n\n'.join('~~~\n'+s+'~~~' for s in xs));x.open();p=x.p
    assert codesel(p).count()==count
    for i in (0,79,159):press_code(p,i)
    assert_writes(p,[xs[i] for i in (0,79,159)]);x.close();return {'codeBlocks':count,'ordinalsChecked':[1,80,160]}


def select_all_case(br,site,width):
    # Chromium can leave the focus on the copy INPUT although the reader has
    # deliberately selected text elsewhere with Ctrl+A, including both outer endpoints.
    x=Lab(br,site,width,inject=False);p=x.p;p.goto(site+'/#articles');p.locator('.post[href="#post/lora"]').click()
    p.locator('#articleBody pre code').wait_for();read_modes(p,'pending');press_code(p,0)
    p.keyboard.press('Control+a');js="""()=>{let s=getSelection(),b=document.querySelector('#articleBody');return {
      focused:document.activeElement.className,text:s.toString(),anchor:b.contains(s.anchorNode),focus:b.contains(s.focusNode),
      intersects:s.rangeCount>0&&s.getRangeAt(0).intersectsNode(b)}}"""
    before=p.evaluate(js);assert before['intersects'] and '聚合方法需要权衡' in before['text'] and before['focused']=='code-copy',before
    p.evaluate("async()=>{labPending[0].n(Error('isolated late denial'));await Promise.resolve()}")
    after=p.evaluate(js);assert '聚合方法需要权衡' in after['text'] and after['focused']!='code-manual',('Ctrl+A whole-document selection stolen',len(before['text']),len(after['text']),before['focused'],after['focused'])
    # aria-live feedback elsewhere can be announced; the reader's endpoints and article
    # text must survive. The article's text cannot be replaced by the manual code field.
    assert (before['anchor'],before['focus'])==(after['anchor'],after['focus'])
    assert before['text']==after['text'],('Ctrl+A text changed',mark(before['text']),mark(after['text']))
    read_modes(p,'no');press_code(p,0);s=selection(p)
    assert p.evaluate('labWrites.length')==1,('manual must not resubmit write',p.evaluate('labWrites.length'))
    assert s['which']=='TEXTAREA' and s['readonly'] and s['start']==0 and s['end']==len(s['value'])
    x.close();return {'width':width,'before':mark(before['text']),'after':mark(after['text']),'endpointsInside':[before['anchor'],before['focus']],'retryFullManual':True}

def read_all(br,site,base,filtername):
    cases={'builtin':lambda:builtin(br,site),'real320':lambda:real_copy(br,site,320),'real1280':lambda:real_copy(br,site,1280)}
    cases.update({str(w):functools.partial(data_case,br,site,w,base) for w in (320,1280)})
    cases.update({mode:functools.partial(deny_case,br,site,mode) for mode in ('no','absent','throw','void')})
    cases.update({mode:functools.partial(pending_case,br,site,mode) for mode in ('code-code','chapter-code','code-chapter','code-route')})
    cases.update({'selectAll320':lambda:select_all_case(br,site,320),'selectAll1280':lambda:select_all_case(br,site,1280),'private':lambda:private_case(br,site),'noPrism':lambda:no_prism(br,site),'many':lambda:many_small(br,site),'pointer320':lambda:pointer_case(br,site,320),'pointer1280':lambda:pointer_case(br,site,1280)})
    cases.update({mod:functools.partial(budget_case,br,site,mod) for mod in ('overBudget','inlineOnly')})
    out={};failed={}
    for k,f in cases.items():
        if filtername and k not in filtername:continue
        try:out[k]=f();print('PASS',k,flush=True)
        except Exception as e:
            failed[k]=repr(e); print('FAIL',k,repr(e)[:550],flush=True)
    return {'passed':len(out),'failed':failed,'cases':out}
if __name__=='__main__':
    arg=argparse.ArgumentParser();arg.add_argument('--dist',type=P,required=True);arg.add_argument('--chrome',type=P,required=True)
    arg.add_argument('--base',action='store_true');arg.add_argument('--only',action='append');arg.add_argument('--out',type=P,required=True)
    a=arg.parse_args();dist=a.dist.resolve();ex=str(a.chrome.resolve()); here=P(__file__).resolve().parent
    with sync_playwright() as pw,serve(dist) as site:
        br=pw.chromium.launch(executable_path=ex,args=['--disable-dev-shm-usage'])
        out={'browser':br.version,'assets':manifest(dist)}
        if a.base:out.update({'baselineCommit':'5077a4b39f2dfbb69a8754e0df47a48636ef3cae','baselineTree':'efcdcf1bc1cc7c103c3f5d078f554dd97180e760','distTree':'804381b8b562dbc28e839197d1ccf44ec9edfa86','evidence':baseline(br,site)})
        else:out.update(read_all(br,site,json.loads((here/'baseline.json').read_text())['evidence'],a.only))
        a.out.write_text(json.dumps(out,indent=2,ensure_ascii=False)+'\n');br.close()
        if out.get('failed'):raise SystemExit(1)
