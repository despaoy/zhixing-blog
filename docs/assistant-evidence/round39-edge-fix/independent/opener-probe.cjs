'use strict';
// Ordinary same-origin test windows only; no browser-internal navigation.
const http=require('node:http'),{chromium}=require('playwright');
(async()=>{const server=http.createServer((r,s)=>{s.setHeader('Content-Type','text/html');s.end('<!doctype html><title>test</title>')});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port,b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH}),c=await b.newContext(),p=await c.newPage();await p.goto(origin);const results=[];
 for(const flags of ['','noopener','noreferrer']){
  let popupFired=false;const cb=()=>popupFired=true;p.on('popup',cb);const next=c.waitForEvent('page');
  const windowReference=await p.evaluate(flags=>!!window.open('/second','_blank',flags),flags);const q=await next;await q.waitForURL('**/second');
  results.push({flags,windowReference,DOMopener:await q.evaluate(()=>Boolean(window.opener)),PWopener:await q.opener()===p,popupFired});p.off('popup',cb);await q.close();
 }
 const qEv=c.waitForEvent('page');await p.evaluate(()=>window.open('/mid','_blank','noopener'));const q=await qEv;await q.waitForURL('**/mid');
 const rEv=c.waitForEvent('page');await q.evaluate(()=>window.open('/last','_blank','noopener'));const last=await rEv;await last.waitForURL('**/last');
 const before=await last.opener()===q;await q.close();const after=await last.opener()===null;
 console.log(JSON.stringify({Chromium:b.version(),results,nested:{openerIdentifiedBeforeClose:before,openerNullAfterClose:after}},null,2));await b.close();await new Promise(r=>server.close(r))})().catch(e=>{console.error(e);process.exitCode=1});
