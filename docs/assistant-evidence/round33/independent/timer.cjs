// Wall slideshow is orthogonal to draft content. Compare genuine elapsed time and genuine loopback GETs.
'use strict';
const t=require('./audit.cjs'),fs=require('fs'),cp=require('child_process'),path=require('path'),assert=require('assert/strict'),root=path.resolve(__dirname,'../../../..');
const nap=ms=>new Promise(r=>setTimeout(r,ms)),key='zx-wall-state';
async function probe(control,back){
 t.files.clear();if(control)t.files.set('wall.js',cp.execFileSync('git',['-C',root,'show','ccf9b392780b3ecc49884d08303d92cd3823b02a:dist/wall.js']));
 const s=await t.session(320,[t.record],false,true),p=s.p;try{await t.realEdit(p,t.revised);await t.meter(p);await t.preloadDiff(p);const n=s.req.length,pre=await t.storage(p);
 assert.equal(JSON.parse(pre.loc[key]).auto,true);await nap(11000);
 const whileReq=s.req.slice(n),beforeClose=await t.storage(p),writes=await p.evaluate(()=>window.__aud.writes);
 assert.equal(await p.locator(t.D+'[open]').count(),1);let observed;
 if(control){assert.ok(whileReq.some(([u])=>u.includes('wallpapers')),'unchanged wall asset did not demonstrate why gate is needed');observed=whileReq;}
 else{assert.deepEqual(whileReq,[]);assert.deepEqual(beforeClose,pre);assert.deepEqual(writes,[]);}
 if(back){await p.goBack();await p.locator('#studioQuery').waitFor();}else await t.close(p);
 const stored=JSON.parse(beforeClose.loc[key]);await p.waitForFunction(([k,id])=>JSON.parse(localStorage.getItem(k)).id!==id,[key,stored.id],{timeout:17500,polling:100});const after=JSON.parse((await t.storage(p)).loc[key]);
 assert.equal(after.auto,true);assert.equal(after.interval,10);assert.deepEqual(after.excluded,[]);return {legacyControl:control,leftBy:back?'Back':'Escape',waitedInsideMs:11000,requestsInDialog:whileReq.map(x=>x[0]),writesInDialog:writes,afterRestoredID:after.id,retainedAutoplay:after.auto};
 }finally{await t.endSession(s);}
}
async function pending(){t.files.clear();const s=await t.session(320,[t.record],false,true),p=s.p;try{
 let release,intercept;const held=new Promise(r=>intercept=r),gate=new Promise(r=>release=r);await p.route('**/wallpapers/*.webp',async route=>{intercept(route.request().url());await gate;await route.continue()},{times:1});
 const url=await Promise.race([held,nap(17000).then(()=>{throw Error('auto image did not start');})]);await t.preloadDiff(p);await t.meter(p);const n=s.req.length,pre=await t.storage(p);
 await t.close(p);release();await nap(500);const after=await t.storage(p);assert.deepEqual(after,pre,'already-started decode committed after the modal opened and closed');assert.deepEqual(await p.evaluate(()=>window.__aud.writes),[]);
 return {preEntryRequest:new URL(url).pathname,unchangedAfterDecode:true,mutations:0};
 }finally{await t.endSession(s);}}
(async()=>{const r={productSHA:{compare:t.sha(t.contents('article-compare.js')),studio:t.sha(t.contents('article-studio.js')),wall:t.sha(t.contents('wall.js'))},results:[]};await t.start();try{for(const [n,fn] of [['old-wall-in-new-editor',()=>probe(true,false)],['real-time-pause-and-Escape',()=>probe(false,false)],['real-time-pause-and-Back',()=>probe(false,true)],['decode-in-flight-at-entry',pending]]){try{let detail=await fn();r.results.push({name:n,ok:true,detail});console.log('PASS',n);}catch(e){r.results.push({name:n,ok:false,error:e.message});console.log('FAIL',n,e.message);}}}
 finally{await t.stop();r.ok=r.results.every(k=>k.ok);fs.writeFileSync(path.join(__dirname,'timer.json'),JSON.stringify(r,null,2)+'\n');if(!r.ok)process.exitCode=1;}})().catch(e=>{console.log(e);process.exitCode=1;});
