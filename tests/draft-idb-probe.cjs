// Test-only independent inspection of the committed record. Don't use the app's
// reader to prove its own correctness or create an empty DB while observing it.
'use strict';
async function readRaw(page,key,digest=false) {
 return page.evaluate(async ([key,digest])=>{
  const format=async raw=>!digest||raw===null?raw:
   Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))),n=>n.toString(16).padStart(2,'0')).join('');
  if(!(await indexedDB.databases()).some(d=>d.name===key+'-tx-v1'))return format(localStorage.getItem(key));
  const val=await new Promise((resolve,reject)=>{
   const req=indexedDB.open(key+'-tx-v1',1);req.onerror=()=>reject(req.error);
   req.onsuccess=()=>{
    const db=req.result,tx=db.transaction('data'),r=tx.objectStore('data').get('raw');
    tx.oncomplete=()=>{db.close();resolve(r.result)};
    tx.onabort=()=>{db.close();reject(tx.error)};
   };
  });
  if(typeof val!=="string")throw Error("Missing or invalid canonical record");
  return format(val);
 },[key,digest]);
}
async function writeRaw(page,key,raw){
 await page.evaluate(([key,raw])=>new Promise((resolve,reject)=>{
  const name=key+'-tx-v1',req=indexedDB.open(name,1);req.onerror=()=>reject(req.error);
  req.onupgradeneeded=()=>req.result.createObjectStore('data');
  req.onsuccess=()=>{
   const db=req.result,tx=db.transaction('data','readwrite');tx.objectStore('data').put(raw,'raw');
   tx.oncomplete=()=>{db.close();const bc=new BroadcastChannel(name);bc.postMessage('changed');bc.close();resolve()};
   tx.onabort=()=>{db.close();reject(tx.error)};
  };
 }),[key,raw]);
}
async function setQuota(page,bytes){
 const cdp=await page.context().newCDPSession(page),origin=new URL(page.url()).origin;
 await cdp.send('Storage.overrideQuotaForOrigin',{origin,quotaSize:bytes});
 return async ()=>{await cdp.send('Storage.overrideQuotaForOrigin',{origin});await cdp.detach()};
}
// Resolve the asynchronous native query BEFORE deciding whether to retry.
async function waitQueue(page,key,count,timeout=8000){
 const end=Date.now()+timeout; let latest;
 do {
  latest=await page.evaluate(async k=>{
   const locks=await navigator.locks.query();
   return {held:locks.held.filter(x=>x.name===k).map(x=>x.clientId),
    pending:locks.pending.filter(x=>x.name===k).map(x=>x.clientId)};
  },key);
  if(latest.held.length===1 && latest.pending.length===count &&
    new Set([...latest.held,...latest.pending]).size===count+1)return latest;
  await new Promise(resolve=>setTimeout(resolve,15));
 } while(Date.now()<end);
 throw Error('Expected one holder and '+count+' distinct pending clients; observed '+JSON.stringify(latest));
}
module.exports={readRaw,writeRaw,setQuota,waitQueue};
