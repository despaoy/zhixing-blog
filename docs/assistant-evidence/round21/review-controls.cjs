// Each negative control alters only a disposable candidate copy: preserve the implementation, fixtures and upstream tests.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process'),A=require('node:assert/strict');
const src=fs.realpathSync(process.argv[2]||'dist');
const options=[
 {name:'deep-shelf-restore-offscreen',group:'long-return',replacements:[['const control=card||near||fromTopic','const control=card||fromTopic'],['if(page==="later"&&previous?.origin===view.key)document.activeElement?.scrollIntoView({block:"nearest"});','/* lost shelf focus correction */']],why:/focus off-screen/},
 {name:'track-open',group:'passive',replacements:[['view.page=page;','view.page=page;if(page==="post")localStorage.setItem("history-mutant",id);']],why:/history-mutant/},
 {name:'merge-by-title',group:'flow',replacements:[['if(clean)obsolete.forEach(id=>ids.delete(id));else if(add)ids.add(p.id);else ids.delete(p.id);',
 'if(clean)obsolete.forEach(id=>ids.delete(id));else if(add)ids.add(initial.find(x=>x.title===p.title).id);else ids.delete(p.id);']],why:/Timeout|expected/},
 {name:'stale-copy-in-lock',group:'tabs',replacements:[['const visit=view;\n // Write the requested','const visit=view,stale=readLater();\n // Write the requested'],['const current=readLater();if(current.error)return current.error;','const current=stale;if(current.error)return current.error;']],why:/Timeout|expected/},
 {name:'resolve-from-notebook',group:'scope',replacements:[['for(const p of initial)if(later.ids?.has(p.id))','for(const p of [...initial,...drafts])if(later.ids?.has(p.id))']],why:/private\/unpublished/},
 {name:'request-static-on-save',group:'flow',replacements:[['if(!clean&&!p)return;','if(!clean&&!p)return;void fetch("manga.css",{cache:"no-store"});']],why:/unexpected interaction request|traffic before/},
 {name:'wrong-origin-return',group:'flow',replacements:[['originView?({later:"#later",home:','originView?({later:"#articles",home:']],why:/originating shelf/},
 {name:'overwrite-bad-json',group:'malformed',replacements:[['return {error:"无法读取本机收藏，未改动原数据。请检查浏览器的本地存储后刷新。"};','return {ids:new Set()};']],why:/malformed stored value visibly explained/}
];
(async()=>{await Promise.all(options.map(async({name,group,replacements,why})=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'zx21-review-'));
 try{
  fs.cpSync(src,temp,{recursive:true});const app=path.join(temp,'app.js');let js=fs.readFileSync(app,'utf8');for(const [a,b] of replacements){A.equal(js.split(a).length,2,'changed mutation anchor '+name);js=js.replace(a,b)}fs.writeFileSync(app,js);
  const launch=()=>new Promise((resolve,reject)=>{const c=cp.spawn(process.execPath,[path.join(__dirname,'review-acceptance.cjs'),temp,'candidate',group,'320'],{env:process.env});let out='';c.stdout.on('data',b=>out+=b);c.stderr.on('data',b=>out+=b);c.on('error',reject);const timer=setTimeout(()=>c.kill(),120000);c.on('close',status=>{clearTimeout(timer);resolve({status,out})})});
  const {status,out}=await launch();const rows=out.trim().split('\n').filter(x=>x.startsWith('{')).map(x=>JSON.parse(x));A.equal(status,1,name+' returned: '+out);A.equal(rows.length,1,'unexpected output '+out);A.equal(rows[0].status,'FAIL');A.match(rows[0].error,why,'matched expected product assertion: '+out);console.log(JSON.stringify({name,group,width:320,status:'REJECTED_AS_EXPECTED',signal:rows[0].error.slice(0,280)}));
 }finally{fs.rmSync(temp,{force:true,recursive:true})}
}))})().catch(err=>{console.error(err);process.exitCode=1});
