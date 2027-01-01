// Real same-origin tabs, synthetic canvas PNGs, no personal profile or network
// services. Only failure injection and delayed decode below are simulated.
'use strict';
const {readRaw}=require('./draft-idb-probe.cjs');
module.exports = ({test, assert, getBrowser, getOrigin}) => {
  const KEY = 'zx-wall-state', name = '彩纸-合成.png', manga = '漫画手账', sakura = '樱花物语';
  const keys = ['zx-drafts', 'zx-article-drafts-v1'];
  const fixtures = [JSON.stringify([{id:'local-wall-test',title:'隔离笔记',body:'正文',category:'生活日常',summary:'',tags:[],date:'2027-01-01',local:true}]),
    JSON.stringify({version:1,articles:[{id:'pub-wall-test',title:'隔离文章',category:'分类',summary:'',body:'稿件',revision:1,updated:'2027-01-01'}]})];
  const scan = (p, fn, arg) => p.waitForFunction(fn, arg, {timeout:5000});
  // CSS appends a visible checkmark to the pressed button's accessible name.
  const tile = (p, text) => p.locator('.wall-option').filter({has:p.getByText(text,{exact:true})});
  const open = p => p.getByRole('button', {name:'背景设置'}).click();
  const close = p => p.locator('#wallClose').click();
  const remove = (p, n=name) => p.getByRole('button',{name:'移除 '+n,exact:true}).click();
  const selected = (p, text) => scan(p, t => document.querySelector('.wall-option.active')?.textContent === t, text);
  const gone = (p,n=name) => p.locator('.wall-option').filter({hasText:n}).waitFor({state:'detached', timeout:5000});
  const status = (p,re) => p.locator('#wallStatus').filter({hasText:re}).waitFor({timeout:5000});
  const raw = p => p.evaluate(k=>localStorage.getItem(k),KEY);
  const otherStores = p => Promise.all(keys.map(k=>readRaw(p,k)));
  const rows = p => p.evaluate(()=>new Promise((resolve,reject)=>{
    const req=indexedDB.open('zx-wallpapers',1); req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{const db=req.result,t=db.transaction('images'),r=t.objectStore('images').getAll();
      t.oncomplete=()=>{db.close();resolve(r.result.map(w=>({id:w.id,name:w.name,bytes:w.blob.size})));};t.onabort=()=>{db.close();reject(t.error);};};
  }));
  // Check the actual body and home postcard URL, not just the selected tile.
  const rendered = p => p.evaluate(async()=>{
    const bg=getComputedStyle(document.querySelector('.print-window')).backgroundImage;
    const src=bg.match(/url\("(.*?)"\)/)?.[1];if(!src||!getComputedStyle(document.body).backgroundImage.includes(bg))throw Error('missing wallpaper');
    const im=new Image();im.src=src;await im.decode();
    return {src,w:im.naturalWidth,h:im.naturalHeight};
  });
  async function setup(t,width=1280,noChannel=false) {
    const origin=getOrigin(),context=await getBrowser().newContext({viewport:{width,height:800}});t.after(()=>context.close());
    const network=[],errors=[],foreign=[];
    await context.route('**/*',route=>{
      const request=route.request(), u=new URL(request.url());
      if(u.protocol==='blob:'||u.protocol==='data:')return route.continue();
      const record=request.method()+' '+u.pathname+u.search;
      network.push(record);if(u.origin!==origin){foreign.push(record);return route.abort();}return route.continue();
    });
    await context.addInitScript(noChannel=>{
      if(noChannel)Object.defineProperty(window,'BroadcastChannel',{value:undefined});
      const revoke=URL.revokeObjectURL.bind(URL);window.wallRevocations=[];
      URL.revokeObjectURL=url=>{window.wallRevocations.push(url);revoke(url);};
    },noChannel);
    const a=await context.newPage(),b=await context.newPage();
    for(const p of [a,b])p.on('pageerror',e=>errors.push(e.message));
    await Promise.all([a.goto(origin),b.goto(origin)]);
    await Promise.all([a,b].map(p=>scan(p,()=>document.querySelector('#wallStatus').textContent.length>0)));
    await a.evaluate(([ks,vs])=>ks.forEach((k,i)=>localStorage.setItem(k,vs[i])),[keys,fixtures]);
    const png=await a.evaluate(()=>{const c=document.createElement('canvas');c.width=7;c.height=3;
      const g=c.getContext('2d');g.fillStyle='#cfe';g.fillRect(0,0,7,3);return c.toDataURL('image/png').split(',')[1];});
    const upload=(p,n=name)=>p.locator('#wallUpload').setInputFiles({name:n,mimeType:'image/png',buffer:Buffer.from(png,'base64')});
    async function check(){
      assert.deepEqual(await otherStores(a),fixtures);
      assert.deepEqual(errors,[]);assert.deepEqual(foreign,[]);
      assert.ok(network.every(x=>x.startsWith('GET ')&&!x.includes('?')&&!x.includes('.png')));
    }
    return {a,b,upload,network,check};
  }

  for(const width of [320,1280])test('wall sync: newly uploaded and removed selection in two tabs, '+width+'px',async t=>{
    const {a,b,upload,network,check}=await setup(t,width);
    assert.deepEqual(network.filter(x=>x.includes('/wallpapers/')),Array(2).fill('GET /wallpapers/manga.webp'));
    const cold=network.slice();await open(a);await a.locator('#wallAuto').uncheck();await upload(a);await selected(a,name);
    await open(b);await selected(b,name);
    const [left,right]=await Promise.all([rendered(a),rendered(b)]);
    assert.deepEqual([left.w,left.h,right.w,right.h],[7,3,7,3]);assert.match(left.src,/^blob:/);assert.notEqual(left.src,right.src);
    assert.ok(await b.evaluate(()=>document.documentElement.scrollWidth<=innerWidth && document.querySelector('#wallDialog').getBoundingClientRect().width<=innerWidth));
    await tile(b,sakura).click();await selected(a,sakura);await tile(b,name).click();await selected(a,name);
    await remove(b);await gone(b);await gone(a);await selected(a,manga);await selected(b,manga);
    for(const [p,src] of [[a,left.src],[b,right.src]]){
      assert.match((await rendered(p)).src,/\/wallpapers\/manga\.webp$/);
      assert.equal(await p.evaluate(s=>wallRevocations.filter(u=>u===s).length,src),1);
    }
    assert.deepEqual(await rows(a),[]);await close(a);await open(a);assert.equal(await a.locator('.wall-option').count(),4);
    await a.locator('#wallNext').click();await selected(a,sakura);await tile(a,manga).click();await selected(b,manga);
    await a.reload();await open(a);await selected(a,manga);assert.equal(await a.locator('.wall-option').count(),4);
    assert.equal(JSON.parse(await raw(a)).id,'manga');await check();
    t.diagnostic(JSON.stringify({width,cold:[...new Set(cold)].sort(),coldRequests:cold.length,
      httpPaths:[...new Set(network)].sort(),httpRequests:network.length,external:0,nonGET:0}));
  });

  test('wall sync: non-selected delete with unchanged preferences, stable focus and object URLs',async t=>{
    const {a,b,upload,check}=await setup(t);await open(a);await open(b);await a.locator('#wallAuto').uncheck();
    await upload(a);await selected(b,name);await tile(a,sakura).click();await selected(b,sakura);
    const saved=await raw(b);await tile(b,sakura).focus();await b.evaluate(()=>window.kept=document.activeElement);
    await remove(a);await gone(b);assert.equal(await raw(b),saved);
    assert.ok(await b.evaluate(()=>document.activeElement===window.kept));
    assert.equal(await b.evaluate(()=>wallRevocations.length),1);await check();
  });

  test('wall sync: no BroadcastChannel, reopening reconciles an unchanged selection',async t=>{
    const {a,b,upload,check}=await setup(t,320,true);await open(a);await a.locator('#wallAuto').uncheck();
    await upload(a);await open(b);await selected(b,name);await tile(a,manga).click();await selected(b,manga);
    const saved=await raw(b);await close(b);await remove(a);await gone(a);assert.equal(await raw(a),saved);
    await open(b);await gone(b);await selected(b,manga);assert.equal(await raw(b),saved);await check();
  });

  test('wall sync: preferences quota after committed delete preserves stale preference until explicit default',async t=>{
    const {a,b,upload,check}=await setup(t);await open(a);await open(b);await a.locator('#wallAuto').uncheck();
    await upload(a);await selected(a,name);await selected(b,name);const old=await raw(a);
    await b.evaluate(k=>{const set=Storage.prototype.setItem;Storage.prototype.setItem=function(n,v){
      if(n===k)throw new DOMException('test quota','QuotaExceededError');return set.call(this,n,v);};},KEY);
    await remove(b);await gone(b);await status(b,/未能保存/);await gone(a);await selected(a,manga);
    await status(a,/旧选择仍保留/);assert.equal(await raw(a),old);assert.deepEqual(await rows(a),[]);
    assert.match((await rendered(a)).src,/manga\.webp$/);
    await a.reload();await open(a);await status(a,/旧选择仍保留/);assert.equal(await raw(a),old);
    await tile(a,manga).click();await scan(a,k=>JSON.parse(localStorage.getItem(k)).id==='manga',KEY);
    await check();
  });

  test('wall sync: transaction abort preserves existing image and retry; failed scan is not empty',async t=>{
    const {a,b,upload,check}=await setup(t);await open(a);await open(b);
    await a.locator('#wallAuto').uncheck();await upload(a);await selected(b,name);const old=await raw(b),oldRows=await rows(b);
    // Abort real IDB transactions after creating a real request.
    await a.evaluate(()=>{
      for(const method of ['add','delete','getAllKeys']){
        const original=IDBObjectStore.prototype[method];IDBObjectStore.prototype[method]=function(...args){
          const r=original.apply(this,args);if(this.name==='images'&&window.failMethods?.includes(method))this.transaction.abort();return r;};
      }
      window.failMethods=['add','delete'];
    });
    await upload(a,'未保存.png');await status(a,/存储失败未保存/);await remove(a);await status(a,/原壁纸已保留/);
    assert.equal(await raw(b),old);assert.deepEqual(await rows(b),oldRows);assert.deepEqual([(await rendered(a)).w,(await rendered(b)).w],[7,7]);
    await a.evaluate(()=>window.failMethods=['getAllKeys']);await close(a);await open(a);await status(a,/存储暂不可用/);
    assert.equal((await rendered(a)).w,7);assert.equal(await tile(a,name).count(),1);assert.equal(await raw(a),old);
    await a.evaluate(()=>window.failMethods=[]);await close(a);await open(a);
    await scan(a,()=>!document.querySelector('#wallStatus').textContent.includes('存储暂不可用'));
    await remove(a);await gone(b);await selected(b,manga);assert.deepEqual(await rows(a),[]);await check();
  });

  test('wall sync: startup without IndexedDB falls back without rewriting, manual default recovers',async t=>{
    const {a,b,upload,check}=await setup(t);await open(a);await a.locator('#wallAuto').uncheck();await upload(a);await selected(a,name);
    const old=await raw(a);await b.addInitScript(()=>{const op=IDBFactory.prototype.open;IDBFactory.prototype.open=function(n,...rest){
      if(n==='zx-wallpapers')throw new DOMException('test unavailable','InvalidStateError');return op.call(this,n,...rest);};});
    await b.reload();await open(b);await status(b,/原选定壁纸暂不可用/);await status(b,/存储暂不可用/);
    assert.match((await rendered(b)).src,/manga\.webp$/);assert.equal(await raw(b),old);
    await upload(b,'不可写.png');await status(b,/无法保存自定义壁纸/);
    await tile(b,manga).click();await selected(a,manga);assert.equal(JSON.parse(await raw(a)).id,'manga');
    assert.deepEqual((await rows(a)).map(w=>w.name),[name]);await check();
  });

  test('wall sync: delayed settings and invalidation cannot supersede a newer explicit click',async t=>{
    const {a,b,upload,check}=await setup(t);await open(a);await a.locator('#wallAuto').uncheck();
    // Install the gate before application listeners. Preserve actual native
    // storage events, delaying only their delivery to B's site callbacks.
    await b.addInitScript(k=>{
      const add=window.addEventListener, held=[];
      window.addEventListener=function(type,listener,options){
        if(type!=='storage')return add.call(this,type,listener,options);
        return add.call(this,type,function(e){
          if(window.holdPrefs&&e.key===k)held.push(()=>listener.call(this,e));
          else listener.call(this,e);
        },options);
      };
      window.resumePrefs=()=>{window.holdPrefs=false;for(const send of held.splice(0))send();};
      window.heldPrefs=()=>held.length;
    },KEY);
    await b.reload();await open(b);await scan(b,()=>!document.querySelector('#wallAuto').checked);
    await b.evaluate(()=>window.holdPrefs=true);
    await upload(a);await selected(a,name);await tile(b,name).waitFor({timeout:5000});
    await scan(b,()=>window.heldPrefs()>0);await selected(b,manga);
    await b.evaluate(()=>{const original=HTMLImageElement.prototype.decode;HTMLImageElement.prototype.decode=async function(){
      await original.call(this);if(this.src.endsWith('/sakura.webp'))await new Promise(r=>window.finishManual=r);
    };});
    await tile(b,sakura).click();await scan(b,()=>!!window.finishManual);await b.evaluate(()=>{window.resumePrefs();window.finishManual();});
    await selected(b,sakura);await selected(a,sakura);
    // Now delay only A's invalidation. The real storage event naming an
    // unknown selected ID must fetch the library even before the channel.
    await a.evaluate(()=>{const orig=BroadcastChannel.prototype.postMessage;
      BroadcastChannel.prototype.postMessage=function(msg){window.releaseSignal=()=>orig.call(this,msg);};
    });
    await upload(a,'下一张.png');await selected(b,'下一张.png');await tile(b,manga).click();await selected(a,manga);
    await a.evaluate(()=>window.releaseSignal());await selected(b,manga);await check();
  });

  test('wall sync: remote deletion during a delayed decode cannot revive the removed URL',async t=>{
    const {a,b,upload,check}=await setup(t);await open(a);await a.locator('#wallAuto').uncheck();
    await upload(a);await selected(a,name);
    // Start B with the selected custom ID already present. Its restored image
    // decodes successfully, but the continuation is released only after A's
    // confirmed delete and the resulting preference change have reached B.
    await b.addInitScript(()=>{const original=HTMLImageElement.prototype.decode;HTMLImageElement.prototype.decode=async function(){
      await original.call(this);if(this.src.startsWith('blob:')&&!window.releaseDecode)await new Promise(r=>window.releaseDecode=r);
    };});
    await b.reload();await open(b);await scan(b,()=>!!window.releaseDecode);
    await remove(a);await gone(a);await scan(b,k=>JSON.parse(localStorage.getItem(k)).id==='manga',KEY);
    await b.evaluate(()=>window.releaseDecode());await b.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    await gone(b);await selected(b,manga);assert.match((await rendered(b)).src,/manga\.webp$/);
    assert.equal(JSON.parse(await raw(b)).id,'manga');
    assert.deepEqual(await rows(b),[]);await check();
  });

  test('wall sync: overlapping upload and delete notifications converge without duplicate cards',async t=>{
    const {a,b,upload,check}=await setup(t);await open(a);await open(b);await a.locator('#wallAuto').uncheck();
    const names=['A-合成.png','B-合成.png'];
    await Promise.all([upload(a,names[0]),upload(b,names[1])]);
    for(const p of [a,b])for(const n of names)await tile(p,n).waitFor({timeout:5000});
    assert.deepEqual((await rows(a)).map(x=>x.name).sort(),names);
    await Promise.all([remove(a,names[1]),remove(b,names[0])]);
    for(const p of [a,b]){for(const n of names)await gone(p,n);await selected(p,manga);
      assert.equal(await p.locator('.wall-option').count(),4);assert.match((await rendered(p)).src,/manga\.webp$/);}
    assert.deepEqual(await rows(a),[]);await check();
  });
};
