// Optional upgrade rehearsal only. Pin the actual last pre-transaction client
// (ad9e878); do not approximate an old editor with a new build or a mock save.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const pinned={'app.js':'552323a31088763daaa55d01094d945599b00709',
 'article-studio.js':'ed7c720de756ec5f822e42cffd1ea8e95379d6e5','article-backup.js':'1fca272f051d2dd4e0206c53724bb615adc403a2',
 'index.html':'a09530cdc7db18c90f627c454b0f28173e7521e4'};
async function installLegacy(page,dist) {
 const root=path.resolve(dist);
 for(const [file,sha] of Object.entries(pinned)){
  const bytes=fs.readFileSync(path.join(root,file));
  const hash=crypto.createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
  if(hash!==sha)throw Error('Expected ad9e878 pre-transaction file: '+file);
 }
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url()),file=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
  if(route.request().method()!=='GET'||u.hostname!=='127.0.0.1'||!file.startsWith(root+path.sep)||!fs.statSync(file,{throwIfNoEntry:false})?.isFile())return route.abort();
  await route.fulfill({path:file});
 });
}
module.exports={installLegacy};
