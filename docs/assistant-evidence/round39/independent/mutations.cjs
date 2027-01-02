'use strict';
const {fs,path,DIST,mk,assert,sha}=require('./review-lib.cjs'),vm=require('node:vm'),src=fs.readFileSync(path.join(DIST,'note-links.js'),'utf8');
const mods=[
 ['matchIDWithoutIncarnation','n.id===e.id&&meta(n)?.key===e.key','n.id===e.id'],
 ['showQuarantinedOutgoing','!e.blocked&&matches(byId.get(e.id),e)','matches(byId.get(e.id),e)'],
 ['showQuarantinedInbound','!e.blocked&&e.id===source.id&&e.key===m.key','e.id===source.id&&e.key===m.key'],
 ['ignoreConcurrentSourceChange','!same(source,src)||sm===false','sm===false'],
 ['ignoreConcurrentTargetChange','source===target||!same(target,dst)||tm===false','source===target||tm===false'],
 ['restorePreviouslyExistingId','else if(!approved||approved.addedIds.has(n.id))','else if(true)'],
 ['forgetPreviewConflict','new Set(approved?.rejected||[])','new Set()'],
 ['skipImportQuarantine','guarded=blockImported(n,rejected)','guarded=n'],
 ['unlinkOtherIncarnations','e.id!==remove.id||e.key!==remove.key','e.id!==remove.id'],
];
const key=i=>String(i).padStart(32,'0'),m=(i,links)=>({v:1,key:key(i),to:links}),ref=(id,i,blocked=false)=>({id,key:key(i),...(blocked?{blocked}: {})}),note=(id,i,refs=[])=>mk(id,id,'synthetic',{noteLinks:m(i,refs)}),eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function run(code){const context={module:{exports:{}}};vm.createContext(context);vm.runInContext(code,context);const {edit,inventory,importPlan}=context.module.exports;
 const check=(pass,msg)=>assert.ok(pass,msg);
 const A=note('a',1,[ref('b',2)]),B=note('b',2),X=note('b',3);
 check(!inventory([A,X],A).out[0].note,'different incarnation');
 const Z=note('a',1,[ref('b',2,true)]);check(!inventory([Z,B],Z).out[0].note,'quarantined outgoing');check(!inventory([Z,B],B).back.length,'quarantined inbound');
 check(edit([{...A,title:'changed'},B],A,B,null,eq).error,'stale source');check(edit([A,{...B,summary:'changed'}],A,B,null,eq).error,'stale target');
 const plan1=importPlan([B],[A,B],null,eq),actual=importPlan([],[A,B],plan1,eq);
 check(actual.notes.every(n=>n.id!=='b'),'target deleted since preview');check(actual.notes[0].noteLinks.to[0].blocked,'racing target quarantined');
 const plan2=importPlan([{...B,body:'different'}],[A,B],null,eq);check(plan2.notes.find(n=>n.id==='a').noteLinks.to[0].blocked,'existing conflict same token');
 const plan3=importPlan([B],[A,B],plan2,eq);check(plan3.notes.find(n=>n.id==='a').noteLinks.to[0].blocked,'persistent preview exclusion after repair');
 const R=note('a',1,[ref('b',2),ref('b',3)]);check(edit([R,B],R,null,ref('b',3),eq).notes[0].noteLinks.to.length===1,'remove only the chosen incarnation');return true;
}
run(src);const out=[];for(const [name,s,r] of mods){if(src.split(s).length!==2)throw Error('nonunique mutation anchor '+name);let reason;try {run(src.replace(s,r))}catch(e){reason=e.message}assert.ok(reason,'surviving mutant '+name);out.push({name,detectedBy:reason})}console.log(JSON.stringify({productionSha:sha(src),productionPass:true,detected:out.length,total:mods.length,items:out},null,2));
