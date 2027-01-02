'use strict';
// Table fixtures model request metadata; the three internal positives are not
// observations of actual Edge. Real Chromium site-origin tests are separate.
const assert=require('node:assert/strict'),path=require('node:path');
const {observe,kind}=require(path.join(path.resolve(process.argv[2]),'tests/note-link-traffic.cjs'));
const origin='http://127.0.0.1:12345',site={opener:async()=>null},hub={opener:async()=>null},popup={opener:async()=>site},H='edge://downloads-hub/',F='edge://fileicon/test',R='edge://resources/sample.js';
const frame=(url,page,parent=null)=>({url:()=>url,page:()=>page,parentFrame:()=>parent});
const sf=frame(origin+'/',site),hf=frame(H,hub),rf=frame(R,hub,hf),pf=frame(H,popup),mixed=frame(R,hub,sf);
const obj=(url,ff,options={})=>({
 url:()=>url,method:()=>options.method||'GET',postDataBuffer:()=>options.body??null,resourceType:()=>options.type||'image',
 frame:()=>{if(!ff)throw Error('unavailable');return ff},isNavigationRequest:()=>!!options.nav,redirectedFrom:()=>options.redirect||null,serviceWorker:()=>options.sw||null
});
const cases=[
 ['internal document','browser-ui',H,hf,{type:'document',nav:true}],['internal CSS/JS','browser-ui',R,hf,{type:'script'}],['internal icon nested in hub','browser-ui',F,rf],
 ['site known CSS','site-static',origin+'/manga.css',sf,{type:'stylesheet'}],['site known script','site-static',origin+'/wall.js',sf,{type:'script'}],
 ['site same edge icon','unexpected',F,sf],['site known edge js','unexpected',R,sf,{type:'script'}],['unknown no frame edge resource','unexpected',R,null,{type:'script'}],['site ancestor edge','unexpected',F,mixed],['site-opened popup','unexpected',F,pf],
 ['known internal document but redirected','unexpected',H,hf,{redirect:{},nav:true,type:'document'}],['worker edge','unexpected',F,null,{sw:{}}],['edge internal POST','unexpected',F,hf,{method:'POST'}],['edge internal body (empty buffer)','unexpected',F,hf,{body:Buffer.alloc(0)}],['unrelated internal host','unexpected','edge://settings/test',hf],['chrome is not edge','unexpected','chrome://resources/test',hf],['lookalike edge host','unexpected','edge://fileicon.test/test',hf],['edge internal credentials','unexpected','edge://x@fileicon/test',hf],['edge port','unexpected','edge://fileicon:123/test',hf],
 ['same origin unexpected path','unexpected',origin+'/record-label',sf],['another origin port','unexpected','http://127.0.0.1:45678/manga.css',sf,{type:'stylesheet'}],['loopback different hostname','unexpected','http://localhost:12345/manga.css',sf,{type:'stylesheet'}],
 ['site query','unexpected',origin+'/manga.css?test=probe',sf,{type:'stylesheet'}],['bare query marker','unexpected',origin+'/manga.css?',sf,{type:'stylesheet'}],['url userinfo','unexpected',origin.replace('//','//example@')+'/manga.css',sf,{type:'stylesheet'}],['unknown scheme','unexpected','review-local://fileicon/test',hf],
 ['site POST static path','unexpected',origin+'/wall.js',sf,{type:'script',method:'POST'}],['site GET with record','unexpected',origin+'/wall.js',sf,{type:'script',body:Buffer.from('fake')}],['request type mismatch','unexpected',origin+'/wall.js',sf,{type:'fetch'}],['external GET','unexpected','https://synthetic.invalid/manga.css',sf,{type:'stylesheet'}]
];
(async()=>{const results=[];for(const [label,want,url,ff,opts] of cases){let actual;try{actual=await kind(observe(obj(url,ff,opts),site),origin)}catch(e){actual='error:'+e.message}results.push({label,want,actual})}const own=new WeakSet(),past={opener:async()=>null};own.add(past);const historic=frame(H,past);
 for(const [label,url,ff] of [['original site frame masquerading as hub',F,frame(H,site)],['formerly site-owned page with closed opener',F,historic]]){
  results.push({label,want:'unexpected',actual:await kind(observe(obj(url,ff),site,own),origin)});
 }
 const mutable={...frame(origin+'/',hub),url:()=>origin+'/'},knownAtStart=observe(obj(R,mutable),site,own);mutable.url=()=>H;
 results.push({label:'site-frame snapshot remains site after navigation',want:'unexpected',actual:await kind(knownAtStart,origin)});
 const delayed=obj(H,null,{type:'document',nav:true}),initial=observe(delayed,site,own);delayed.frame=()=>historic;
 results.push({label:'later-resolved previously site-owned page',want:'unexpected',actual:await kind(initial,origin)});
 console.log(JSON.stringify(results,null,2));assert.deepEqual(results.filter(r=>r.want!==r.actual),[])})().catch(e=>{console.error(e);process.exitCode=1});
