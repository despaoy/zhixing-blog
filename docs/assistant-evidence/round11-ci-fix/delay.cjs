'use strict';
// Diagnostic only: preserve a real native modal, real tabs and localStorage.
// Delay only the next zero-delay timer after the user accepts a note save.
const {chromium}=require('playwright');
const launch=chromium.launch.bind(chromium);
chromium.launch=async (...args)=>{
  const browser=await launch(...args),newContext=browser.newContext.bind(browser);
  browser.newContext=async (...opts)=>{
    const context=await newContext(...opts);
    context.on('page',page=>page.on('console',msg=>{
      if(msg.text().startsWith('EVIDENCE:'))console.log(msg.text());
    }));
    await context.addInitScript(()=>{
      const show=(phase)=>{
        const status=document.querySelector('#saveStatus');
        if(status)console.log('EVIDENCE:'+JSON.stringify({
          phase,body:document.querySelector('#body').value,status:status.textContent,
          disabled:[...document.querySelectorAll('#editor :is(input,select,textarea,button[type=submit])')].filter(x=>x.disabled).map(x=>x.id||'submit')
        }));
      };
      const confirmReal=window.confirm.bind(window),timerReal=window.setTimeout.bind(window);
      let next=false;
      window.confirm=m=>{const yes=confirmReal(m);if(yes&&m.includes('要保存这篇私人笔记吗'))next=true;return yes;};
      window.setTimeout=(cb,ms,...args)=>{
        if(next&&ms===0){
          next=false;show('yield: delaying one timer 450ms');
          return timerReal(()=>{cb(...args);timerReal(()=>show('after yield'),0)},450);
        }
        return timerReal(cb,ms,...args);
      };
    });
    return context;
  };
  return browser;
};
