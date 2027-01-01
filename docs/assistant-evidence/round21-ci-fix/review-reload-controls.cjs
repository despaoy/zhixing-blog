// Independent reload controls. Products/test-fault injections operate solely
// in disposable copies and use synthetic isolated browser profiles.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process'),A=require('node:assert/strict');
const source=fs.realpathSync(process.argv[2]);const filePattern='read later: local file keyboard save, return',httpPattern='read later: real keyboard.*320px';
const readLater='const raw=localStorage.getItem(LATER_KEY),ids=raw===null?[]:JSON.parse(raw);';
const keyLine="const keys=['zx-drafts','zx-article-drafts-v1','zx-wall-state','zx-read-later-v1','zx-theme'];";
const cases=[
 {name:'http-read-ignores-persisted-on-reload',kind:'product',pattern:httpPattern,change:[[readLater,'const raw=performance.getEntriesByType("navigation")[0]?.type==="reload"?null:localStorage.getItem(LATER_KEY),ids=raw===null?[]:JSON.parse(raw);']],status:1,expected:/locator\.waitFor: Timeout 8000ms exceeded|waiting for locator/},
 {name:'file-product-deletes-bookmark-on-reload',kind:'product',pattern:filePattern,change:[[readLater,'if(performance.getEntriesByType("navigation")[0]?.type==="reload")localStorage.removeItem(LATER_KEY);\n  '+readLater]],status:1,expected:/removeItem|zx-read-later-v1/},
 {name:'partial-preboot-loss-is-not-whole-scope-loss',kind:'test-control',pattern:filePattern,change:[
 [keyLine,keyLine+"if(location.hash==='#later'&&keys.every(k=>localStorage.getItem(k)!==null)){localStorage.removeItem('zx-read-later-v1')}"],
 ["test('read later: local file keyboard save, return, remove and measured reload scope at 320px',async t=>{","for(let probe=0;probe<6;probe++)test('read later: local file keyboard save, return, remove and measured reload scope at 320px #'+probe,async t=>{"]
 ],status:1,expected:/['"]?zx-read-later-v1['"]?: null/},
 {name:'controlled-empty-store-no-phantom',kind:'test-control',pattern:filePattern,change:[[keyLine,keyLine+"if(location.hash==='#later')localStorage.clear();"]],status:0,expected:/all-prior-app-keys-unavailable-before-boot/},
 {name:'controlled-empty-store-cannot-hide-reseed',kind:'test-control',pattern:filePattern,change:[[keyLine,keyLine+"if(location.hash==='#later')localStorage.clear();"],["if(location.hash==='#home')for(const [k,v]of entries)","if(location.hash==='#home'||location.hash==='#later')for(const [k,v]of entries)"]],status:1,expected:/null/}
];
(async()=>{await Promise.all(cases.map(async c=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'zx21-reload-control-'));
 try{
  fs.cpSync(path.join(source,'tests'),path.join(tmp,'tests'),{recursive:true});fs.cpSync(path.join(source,'dist'),path.join(tmp,'dist'),{recursive:true});
  const f=path.join(tmp,c.kind==='product'?'dist/app.js':'tests/read-later.browser-cases.cjs');let s=fs.readFileSync(f,'utf8');
  for(const [old,next] of c.change){A.equal(s.split(old).length,2,c.name);s=s.replace(old,next)}fs.writeFileSync(f,s);
  const result=await new Promise((resolve,reject)=>{const p=cp.spawn(process.execPath,['--test','--test-name-pattern',c.pattern,path.join(tmp,'tests/app.test.browser.cjs')],{env:{...process.env,NODE_PATH:path.dirname(path.dirname(require.resolve('playwright')))}});let out='';p.stdout.on('data',b=>out+=b);p.stderr.on('data',b=>out+=b);p.on('error',reject);const timer=setTimeout(()=>p.kill(),160000);p.on('close',status=>{clearTimeout(timer);resolve({status,out})})});
  A.equal(result.status,c.status,c.name+'\n'+result.out);A.match(result.out,c.expected,c.name+'\n'+result.out);
  console.log(JSON.stringify({name:c.name,kind:c.kind,status:c.status===1?'REJECTED_AS_EXPECTED':'CONTROLLED_FALLBACK_PASSED',assertion:result.out.match(c.expected)[0].slice(0,250),passes:result.out.match(/ℹ pass (\d+)/)?.[1],fails:result.out.match(/ℹ fail (\d+)/)?.[1]}));
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}
}))})().catch(err=>{console.error(err);process.exitCode=1});
