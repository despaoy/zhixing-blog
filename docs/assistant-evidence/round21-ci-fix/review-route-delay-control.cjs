// Exact old/new test bodies in disposable copies, with a controlled browser
// listener delay and pre-activation inspection, not a modified app.js.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process'),A=require('node:assert/strict');
const old=fs.realpathSync(process.argv[2]),fixed=fs.realpathSync(process.argv[3]);
async function run(src,mode){
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'zx21-route-control-'));
 try{
  fs.cpSync(path.join(src,'tests'),path.join(tmp,'tests'),{recursive:true});fs.cpSync(path.join(src,'dist'),path.join(tmp,'dist'),{recursive:true});
  const f=path.join(tmp,'tests/read-later.browser-cases.cjs');let s=fs.readFileSync(f,'utf8');
  function change(a,b){A.equal(s.split(a).length,2,mode+' anchor');s=s.replace(a,b)}
  const init="await ctx.addInitScript(({entries,file})=>{";
  change(init,init+`
   if(file&&location.protocol==='file:'){
    let delayed=false;
    window.reviewRouteClicks=[];
    addEventListener('click',event=>{
     const a=event.target.closest('a[href]');if(a)reviewRouteClicks.push({target:a.getAttribute('href'),hash:location.hash,
      home:!!document.querySelector('.hero'),shelf:!!document.querySelector('#laterHeading')});
    },{capture:true});
    const register=window.addEventListener;
    window.addEventListener=function(type,handler,...opts){
     if(type==='hashchange')return register.call(this,type,function(ev){
      if(!delayed&&new URL(ev.newURL).hash==='#later'){
       delayed=true;setTimeout(()=>handler.call(this,ev),1200);return;
      }return handler.call(this,ev);
     },...opts);
     return register.call(this,type,handler,...opts);
    };
   }
  `);
  const testStart="test('read later: local file keyboard save, return, remove and measured reload scope at 320px',async t=>{";
  change(testStart,"for(let repeat=0;repeat<2;repeat++)test('read later: local file keyboard save, return, remove and measured reload scope at 320px delayed '+repeat,async t=>{");
  const probe="await add();await press(p,link(p,id),'Enter');await focused(p,'.article-title');";
  change(probe,probe+`
  t.diagnostic('ROUTE '+JSON.stringify(await p.evaluate(()=>({clicks:reviewRouteClicks,back:document.querySelector('a[data-return]')?.getAttribute('href')}))));`);
  fs.writeFileSync(f,s);
  const result=await new Promise((resolve,reject)=>{const p=cp.spawn(process.execPath,['--test','--test-name-pattern','read later: local file keyboard save, return',path.join(tmp,'tests/app.test.browser.cjs')],{env:{...process.env,NODE_PATH:path.dirname(path.dirname(require.resolve('playwright')))}});let out='';p.stdout.on('data',b=>out+=b);p.stderr.on('data',b=>out+=b);p.on('error',reject);const timer=setTimeout(()=>p.kill(),120000);p.on('close',status=>{clearTimeout(timer);resolve({status,out})})});
  console.log(mode+' full output\n'+result.out);
  A.equal(result.status,mode==='old'?1:0);const traces=result.out.split('\n').filter(x=>x.startsWith('ℹ ROUTE ')).map(x=>JSON.parse(x.slice('ℹ ROUTE '.length)));A.equal(traces.length,2);
  for(const row of traces){
   const clicked=row.clicks.find(c=>c.target==='#post/rwkv-key');A.equal(clicked.hash,'#later');
   A.equal(clicked.home,mode==='old');A.equal(clicked.shelf,mode!=='old');A.equal(row.back,mode==='old'?'#articles':'#later');
  }
  console.log(JSON.stringify({mode,result:mode==='old'?'REPRODUCED_STALE_DOM_MUTATION':'PASSED_ACTUAL_SHELF_RETURN',contexts:traces.length}));
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}
}
Promise.all([run(old,'old'),run(fixed,'fixed')]).catch(e=>{console.error(e);process.exitCode=1});
