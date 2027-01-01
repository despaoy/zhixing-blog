// Supplemental formatter memory/length boundary; no browser storage or downloads.
'use strict';
const assert=require('node:assert/strict'),hash=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const {file}=require('../../../../dist/excerpt-export.js');
(async()=>{
 const quote='\r\n   '+('~'.repeat(70000))+'\r\n  '+('`'.repeat(99999))+'\r\n'+('x'.repeat(32*1024*1024-300000))+'\t🍀\r\n';
 const data={current:'单篇',rows:[{captured:'旧标题',quote,thought:''}]};
 const raw=Buffer.from(quote),blob=file(data,false),bytes=Buffer.from(await blob.arrayBuffer());
 const start=bytes.indexOf(raw);assert.notEqual(start,-1);assert.equal(bytes.indexOf(raw,start+1),-1);
 const before=bytes.subarray(0,start).toString().split('\n').at(-2),after=bytes.subarray(start+raw.length).toString().split('\n')[1];
 assert.equal(before.length,70001);assert.equal(after,before);assert.match(before,/^~+$/);
 console.log(JSON.stringify({node:process.version,quoteBytes:raw.length,quoteSha:hash(raw),fileBytes:bytes.length,fileSha:hash(bytes),fence:before.length,storedQuoteCount:1}));
})().catch(e=>{console.error(e);process.exitCode=1});
