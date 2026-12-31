"""Recreate diagnostic copies; BASE must contain disposable old/ and frozen/ snapshots."""
from pathlib import Path
from shutil import copytree
import sys

def old_trace(s):
    old="await Promise.all([fill(a,'A'),fill(b,'B')]);"
    assert s.count(old)==1
    s=s.replace(old,old+"""
      // Probe: stretch only the pending accepted save's existing 0ms macrotask.
      for (const page of [a,b]) await page.evaluate(() => {
       const nativeSet = window.setTimeout.bind(window);
       window.setTimeout=function(f,ms,...rest){
        if(ms===0 && document.querySelector('#body')?.disabled && document.querySelector('#saveStatus')?.textContent.startsWith('正在保存')) {
         window.__pausedSave=(window.__pausedSave||0)+1;
         return nativeSet(f,900,...rest);
        }
        return nativeSet(f,ms,...rest);
       };
      });
    """)
    old="await Promise.all([prompt(a,()=>submit(a),true),prompt(b,()=>submit(b),true)]);"
    assert s.count(old)==1
    s=s.replace(old,old+"""
      console.log('after both click promises:', await Promise.all([a,b].map(p=>p.evaluate(()=>[window.__pausedSave,document.querySelector('#body')?.disabled,document.querySelector('#saveStatus')?.textContent,document.querySelector('#body')?.value]))));
    """)
    return s

def new_trace(s):
    # Introduce save-timer instrumentation in browser-side init, active on both tabs through reload.
    x="await context.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined}));"
    assert s.count(x)==1
    s=s.replace(x,x+"""
      await context.addInitScript(()=>{
       const nativeSet=window.setTimeout.bind(window);
       window.setTimeout=(fn,ms,...args)=>{
        if(ms===0&&document.querySelector('#body')?.disabled&&document.querySelector('#saveStatus')?.textContent.startsWith('正在保存')){
         window.__reviewHeard=(window.__reviewHeard||0)+1;
         return nativeSet(fn,700,...args);
        }
        return nativeSet(fn,ms,...args);
       };
      });
    """)
    start="await prompt(p,()=>submit(p),true);"
    assert s.count(start)==1
    s=s.replace(start, start+"""
       console.log('after confirmed click',await p.evaluate(()=>[window.__reviewHeard,document.querySelector('#body').disabled,document.querySelector('#saveStatus').textContent.slice(0,4)]));
    """)
    return s

base=Path(sys.argv[1]).resolve()
for source, target, transform in [('old','controlled',old_trace),('frozen','frozen-delay',new_trace)]:
    dst=base/target
    copytree(base/source,dst,symlinks=True)
    p=dst/'tests/note-fallback.browser-cases.cjs'
    p.write_text(transform(p.read_text()))

src=base/'frozen'
for name,old,new in [
 ('stuck','control.disabled=false);renderDraftManager();','control.disabled=(control.id==="body"));renderDraftManager();'),
 ('textloss','pendingSave=null;delete editorVisit.unsaved;','bodyField.value="";pendingSave=null;delete editorVisit.unsaved;'),
 ('badbase','if(p.id&&!sameDraft(current.find(x=>x.id===p.id),p))return {error:draftConflict};','/* negative control: skip stale base rejection */'),
 ('neverterminal','textContent="本页已提交保存，当前输入仍可复制或另存。如果其他页同时写入，最终内容可能不同；请在新页核对后再关闭本页。";','textContent="正在保存";')]:
 dst=base/('frozen-'+name); copytree(src,dst,symlinks=True)
 p=dst/'dist/app.js'; s=p.read_text(); assert s.count(old)==1,(old,s.count(old)); p.write_text(s.replace(old,new))
 q=dst/'tests/app.test.browser.cjs'; t=q.read_text(); anchor='const context = await browser.newContext();'
 assert t.count(anchor)>=1; q.write_text(t.replace(anchor,anchor+' context.setDefaultTimeout(5000);',1))
