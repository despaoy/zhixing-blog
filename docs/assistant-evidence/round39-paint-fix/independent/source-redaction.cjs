'use strict';
// Deterministic supplement distinct from the real-browser injected failures.
// Feed unrecognized *source* URLs into the CDP and Referer fields, not just the
// request destination, including a resource without a published timing record.
const {EventEmitter}=require('node:events'),{performance}=require('node:perf_hooks'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
const {readerTrace}=require(path.resolve(process.argv[2],'tests/reader-request-trace.cjs'));
const known='/wallpapers/night.webp',origin='http://127.0.0.1:123',secret='source-path-private-marker',query='source-query-private-marker',ctx=new EventEmitter(),cdp=new EventEmitter(),journal=[];
ctx.newCDPSession=async()=>cdp;cdp.send=async()=>{};
const page={evaluate:async()=>[{url:origin+known,initiatorType:'img',at:performance.timeOrigin+performance.now()}]};
const trace=await readerTrace(ctx,page,origin,new Map([['/','document'],[known,'image'],['/wall.js','script']]),journal);trace.mark('synthetic source redaction control');
for(const src of [origin+'/wall.js',origin+'/wall.js?x='+query,origin+'/'+secret+'?x='+query,'https://other.invalid/'+secret]){
 const req={method:()=>'GET',resourceType:()=>'image',url:()=>origin+known,serviceWorker:()=>null,headers:()=>({referer:src}),frame:()=>({page:()=>page})};journal.push(req);ctx.emit('request',req);
 cdp.emit('Network.requestWillBeSent',{wallTime:(performance.timeOrigin+performance.now())/1000,initiator:{type:'script',stack:{callFrames:[{url:src,lineNumber:7}]}},request:{url:origin+known}});
}
const r=await trace.report(0);assert.equal(r.extra.length,4);assert.deepEqual(r.requests.map(x=>x.source),['/wall.js',...Array(3).fill('<unrecognized URL>')]);assert.deepEqual(r.starts.map(x=>x.source),r.requests.map(x=>x.source));assert.ok(r.starts.every(x=>x.line===8));assert.equal(r.resources.length,1);
const json=JSON.stringify(r);assert.ok(!json.includes(secret)&&!json.includes(query)&&!json.includes('other.invalid')&&!json.includes(origin));console.log(JSON.stringify({synthetic:true,destinations:r.extra.map(x=>x.path),referers:r.requests.map(x=>x.source),callerFrames:r.starts.map(x=>x.source),rawSourceExposed:false,starts:r.extra.length,publishedTimings:r.resources.length}));
})().catch(e=>{console.error(e);process.exitCode=1});
