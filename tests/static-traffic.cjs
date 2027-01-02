// Development-only, exact static fixture inventory. This is NOT a policy that
// permits the site to send catalogue, note, query or attachment data anywhere.
'use strict';
const assert=require('node:assert/strict');
function assets(wall='manga'){
 const scripts=['vendor/markdown-it.min','vendor/katex.min','vendor/prism-notes.min','article-bibliography','note-render','article-print','reading-chapters','draft-store','article-backup','article-markdown-import','article-reference-check','article-compare','article-versions','article-studio','excerpt-export','note-links','app','wall'];
 return new Map([['/','document'],...['manga','note-render','article-print'].map(s=>['/'+s+'.css','stylesheet']),
  ...scripts.map(s=>['/'+s+'.js','script']),['/wallpapers/manga.webp','image'],['/wallpapers/'+wall+'.webp','image']]);
}
function fixturePath(url,origin,files){
 try{const u=new URL(url);return url===origin+u.pathname && files.has(u.pathname)?u.pathname:'<unrecognized URL>'}catch{return '<unrecognized URL>'}
}
function staticGet(r,origin,files){
 const u=new URL(r.url());
 return r.url()===origin+u.pathname && files.has(u.pathname) && r.method()==='GET' && r.postDataBuffer()===null;
}
function quiet(journal,from,displayURL=url=>url){
 assert.ok(Number.isInteger(from)&&from>=0);
 assert.deepEqual(journal.slice(from).map(r=>[r.method(),r.resourceType(),displayURL(r.url())]),[],'no new request starts');
}
// No idle heuristic. Include starts delivered during a previous response join.
async function join(journal,displayURL=url=>url){
 for(const r of journal){const response=await r.response();assert.ok(response?.ok(),'startup response: '+displayURL(r.url()));assert.equal(await response.finished(),null)}
}
module.exports={assets,fixturePath,staticGet,quiet,join};
