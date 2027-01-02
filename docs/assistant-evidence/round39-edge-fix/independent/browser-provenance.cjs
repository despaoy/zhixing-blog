'use strict';
// Browser network API observability only, not a native Edge run. No Internet
// requests: synthetic hosts below are fulfilled/aborted before network.
const fs=require('node:fs'),http=require('node:http'),{chromium}=require('playwright');
(async()=>{
 const out={};const server=http.createServer((q,s)=>{s.setHeader('Content-Type','text/html');s.end('<!doctype html><title>local diagnostic</title>')});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--disable-background-networking']});out.browser=b.version();
 const c=await b.newContext();await c.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const p=await c.newPage();await p.goto(origin);const events=[];c.on('request',r=>{let source;try{source=r.frame().url().replace(origin,'$SITE')}catch{source='unattributed'}events.push([r.method(),r.url().replace(origin,'$SITE'),r.resourceType(),source])});
 out.pageFetch=await p.evaluate(async()=>{const result={};for(const url of ['edge://resources/test','chrome://resources/test','/local-marker','https://synthetic.invalid/blocked-fixture']){try{await fetch(url);result[url]='resolved'}catch(e){result[url]=e.name}}return result});
 await p.evaluate(async()=>{await Promise.all(['edge://downloads-hub/test','edge://resources/test','edge://fileicon/test','chrome://resources/test','review-probe://unknown/test'].map(src=>new Promise(r=>{const img=new Image();img.onload=()=>r();img.onerror=()=>r();img.src=src})))});
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));out.observed=events;await b.close();await new Promise(r=>server.close(r));console.log(JSON.stringify(out,null,2));
})().catch(e=>{console.error(e);process.exitCode=1});
