const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const {chromium}=require(require.resolve('playwright',{paths:[process.cwd()]}));
const exe=process.env.CHROMIUM_PATH||undefined;
const dist=path.resolve(process.argv[2]||'dist');
const note=(id,title=id,extra='')=>({id,title,body:'body '+id+extra,category:'生活日常',tags:[],date:'2027-01-01',summary:'s',local:true});
const checkpoints=new Map(),flush=new Map();
const srv=http.createServer((req,res)=>{const u=new URL(req.url,'http://test');
 if(u.pathname==='/barrier'){const key=u.searchParams.get('id');const v=checkpoints.get(key)||[];v.push(res);checkpoints.set(key,v);flush.get(key)?.(v.length);
   const timer=setTimeout(()=>{if(!res.destroyed&&!res.writableEnded)res.writeHead(408).end();},6000);timer.unref();
   if(v.length===2)v.forEach(r=>r.end('go'));return;}
 if(process.env.REQLOG)console.log('server got',u.pathname); const f=path.join(dist,u.pathname==='/'?'index.html':u.pathname.slice(1));if(!fs.existsSync(f))return res.writeHead(404).end();
 res.setHeader('Content-Type',({'js':'text/javascript','html':'text/html; charset=utf-8','css':'text/css'})[f.split('.').pop()]||'application/octet-stream');fs.createReadStream(f).pipe(res);
});
(async()=>{await new Promise(r=>srv.listen(0,'127.0.0.1',r));
const origin='http://journal-review.test:'+srv.address().port;
const b=await chromium.launch({headless:true,executablePath:exe,args:['--no-proxy-server','--host-resolver-rules=MAP journal-review.test 127.0.0.1','--disable-renderer-backgrounding','--disable-background-timer-throttling']});
try{
console.log('Chromium',b.version(),'dist',dist);
const mode=process.argv[3]||'all';const revised=process.argv[4]==='after';
for(const kind of ['different','same','import']) {
 for(const controlled of mode==='c'?[true]:mode==='n'?[false]:[false,true]) {
 const bins={};const n=controlled?1:(revised?4:10);
 for(let i=0;i<n;i++){
   const ctx=await b.newContext();
   const waiting=new Map();
   await ctx.route('**/*',async route=>{
     const u=new URL(route.request().url());
     if(u.pathname==='/barrier'){
       const key=u.searchParams.get('id'),v=waiting.get(key)||[];v.push(route);waiting.set(key,v);flush.get(key)?.(v.length);
       if(v.length===2)await Promise.all(v.map(q=>q.fulfill({status:200,body:'go'})));else {const timer=setTimeout(async()=>{if(v.length===1)await route.fulfill({status:408,body:'timeout'}).catch(()=>{});},6000);timer.unref();}return;
     }
     if(u.origin!==origin)return route.abort();
     const f=path.join(dist,u.pathname==='/'?'index.html':u.pathname.slice(1));if(!fs.existsSync(f))return route.fulfill({status:404,body:''});
     await route.fulfill({body:fs.readFileSync(f),contentType:({'js':'text/javascript','html':'text/html; charset=utf-8','css':'text/css','webp':'image/webp'})[f.split('.').pop()]||'application/octet-stream'});
   });
   const a=await ctx.newPage(),z=await ctx.newPage();
   await a.goto(origin);const caps=await a.evaluate(()=>[isSecureContext,!!navigator.locks?.request,!!indexedDB]);assert.deepEqual(caps,[false,false,true]);
   const base=[note('local-core'),note('local-pad','padding','p'.repeat(1500000))];const wanted=kind==='import'?Array.from({length:100},(_,j)=>note('local-new'+j,'restored'+j,'v'.repeat(15000))):[];
   await a.evaluate(s=>localStorage.setItem('zx-drafts',s),JSON.stringify(base));
   await Promise.all([a.goto(origin+'/#write'+(kind==='same'?'/local-core':'')),z.goto(origin+'/#write'+(kind==='different'?'':'/local-core'))]);
   const named=(p,s)=>p.evaluate(s=>{document.querySelector('#title').value=s;document.querySelector('#body').value=s+' body'},s);
   await Promise.all([named(a,'A'),named(z,'B')]);
   const token=[kind,controlled,i].join('_');
   if(controlled)await Promise.all([a,z].map(p=>p.evaluate(([id,count])=>{
      let remaining=0;const native=Storage.prototype.getItem;Storage.prototype.getItem=function(k){
         const raw=native.call(this,k);if(k==='zx-drafts'&&remaining>0&&!--remaining){
            const xhr=new XMLHttpRequest();xhr.open('GET','/barrier?id='+id,false);xhr.send();window.barrierStatus=xhr.status;
         }return raw;
      };window.arm=()=>remaining=count;
   },[token,revised?2:1])));
   if(revised) {
      z.on('dialog',d=>d.accept());
      if(kind!=='import')a.on('dialog',d=>d.accept());
   }
   const submit=(p,T)=>p.evaluate(T=>{setTimeout(()=>{window.arm?.();window.sent=Date.now();document.querySelector('#editor').requestSubmit()},T-Date.now())},T);
   let T=Date.now()+100;
   if(kind!=='import'){
       await Promise.all([submit(a,T),submit(z,T)]);
   }else{
      let ready;const pending=new Promise(r=>ready=r);
      a.on('dialog',async dialog=>{ready(dialog)});
      if(controlled)await a.evaluate(()=>{const orig=window.confirm;window.confirm=function(msg){const result=orig.call(this,msg);window.arm?.();return result;}});
      const input=a.locator('#draftImport').setInputFiles({name:'case.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(wanted))}); const dialog=await pending;
      if(controlled){
        let arrived;const at=new Promise(r=>arrived=r);flush.set(token,arrived);
        const ack=dialog.accept(); await at;await submit(z,Date.now());await ack;
      }else{
        await Promise.all([dialog.accept(),submit(z,Date.now()+(i%4))]);
      }await input;
   }
   await Promise.all([a,z].map((p,j)=>p.waitForFunction(({j,kind})=>j===0&&kind==='import'?/导入完成|本页已提交导入|导入失败/.test(document.querySelector('#draftImportStatus')?.textContent||''):location.hash.startsWith('#post/')||/未保存，输入|本页已提交保存/.test(document.querySelector('#saveStatus')?.textContent||''),{j,kind},{timeout:12000})));
   // Do not trust any writer's optimistic storage cache: independent fresh browsing context group in same profile.
   const judge=await ctx.newPage();await judge.goto(origin);const result=await judge.evaluate(()=>{const ns=JSON.parse(localStorage.getItem('zx-drafts'));return {count:ns.length,core:ns.find(n=>n.id==='local-core')?.title,names:ns.filter(n=>n.title==='A'||n.title==='B').map(n=>n.title).sort(),imports:ns.filter(n=>n.id.startsWith('local-new')).length}});
   const endings=await Promise.all([a,z].map(p=>p.evaluate(()=>({saved:location.hash.startsWith('#post/'),draft:document.querySelector('#title')?.value,barrier:window.barrierStatus,saveStatus:document.querySelector('#saveStatus')?.textContent?.slice(0,9),copyable:document.querySelector('#body')?.disabled===false,importStat:document.querySelector('#draftImportStatus')?.textContent?.slice(0,9)}))));
   const key=JSON.stringify({result,endings});bins[key]=(bins[key]||0)+1;
   if(revised){assert.deepEqual(await Promise.all([a,z].map(p=>p.locator('#body').evaluate(n=>{n.select();return {text:n.value.slice(n.selectionStart,n.selectionEnd),blocked:n.disabled}}))),[{text:'A body',blocked:false},{text:'B body',blocked:false}]);if(controlled)assert.deepEqual(endings.map(x=>x.barrier),[200,200]);}
   await ctx.close();
 }
 console.log(kind,controlled?'forced getItem barrier':'native aligned actions','n='+n,bins);
 }
}
}finally{await b.close();await new Promise(r=>srv.close(r));}})().catch(e=>{console.error(e);process.exit(1)});
