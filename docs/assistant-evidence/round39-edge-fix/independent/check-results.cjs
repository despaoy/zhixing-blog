'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=x=>JSON.parse(fs.readFileSync(path.join(__dirname,x)));
const baseline=['baseline.json','baseline-controls.json','baseline-startup-socket.json','baseline-wrong-bytes.json','baseline-same-image.json'].flatMap(n=>read(n).results),b=new Map(baseline.map(x=>[x.key,x]));
const sets=process.argv.slice(2).map(read);const rows=sets.flatMap(x=>x.results);const tc=read('final-classifier.json');assert.equal(new Set(rows.map(x=>x.key)).size,rows.length);
const expected=new Set(['note:ok','reading:1280','reading:320','reading:light1280','reading:light320','reading:startup-pending']);
for(const r of rows){const pass=expected.has(r.key);assert.equal(r.passed,pass,r.key+': '+r.err?.msg);if(!pass){
 const prefix=r.key.startsWith('note:')?'unexpected traffic':r.key==='reading:wrong-bytes'?'wallpaper was not painted':'no new request starts';
 assert.ok(r.err?.msg.includes(prefix),r.key+' wrong cause: '+r.err?.msg);
 }if(r.key==='reading:startup-pending'){
 const times=Object.fromEntries(r.signals.slice(0,3).map(x=>[x.kind,x.t??x.time]));assert.ok(times['auxiliary-startup']<=times['auxiliary-complete']&&times['auxiliary-complete']<=times.toggle);assert.ok(r.events.filter(x=>x[1]==='$SITE/wallpapers/night.webp'&&x[2]==='image').length>=2);
 }if(r.key==='note:socket')assert.deepEqual(r.localSocketUpgrades,[],'guard must prevent the local handshake');if(r.key==='reading:same-image')assert.ok(r.events.filter(x=>x[1]==='$SITE/wallpapers/night.webp'&&x[2]==='image').length>=2);
}
assert.equal(rows.length,18);assert.equal(tc.filter(x=>x.want!==x.actual).length,0);
console.log(JSON.stringify({version:sets[0].version,actions:rows.map(r=>({case:r.key,expected:expected.has(r.key)?'accept':'reject',candidate:r.passed?'accept':'reject',baseline:b.has(r.key)?(b.get(r.key).passed?'accept':'reject'):null})),classifier:{checked:tc.length,matched:tc.filter(x=>x.want===x.actual).length},totals:{normalOrStartup:expected.size,deliberateFaults:rows.length-expected.size}},null,2));
