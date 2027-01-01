'use strict';
// This observer produces *one* synthetic request on the first genuine notebook
// filter input. The tested case and its request listeners/assertions are untouched.
module.exports=async function install(context,origin){
 const spec=process.env.REVIEW_KIND;const good=['same-wall','query-wall','post-wall','other-static','other-origin'];
 if(!good.includes(spec))throw Error('unknown negative control');
 context.on('request',r=>{if(r.resourceType()==='fetch')console.log('independent network trace: '+JSON.stringify({method:r.method(),url:r.url(),body:r.postData()}))});
 await context.addInitScript(({spec,origin})=>{let sent=false;document.addEventListener('input',evt=>{
  if(sent||location.hash!=='#notebook'||evt.target?.id!=='search')return;
  sent=true;
  const u=new URL('/wallpapers/manga.webp',origin);const opts={cache:'no-store'};
  if(spec==='query-wall')u.searchParams.set('review','fixture-query');
  if(spec==='post-wall'){opts.method='POST';opts.body='fixture-body-19'}
  if(spec==='other-static')u.pathname='/note-render.css';
  if(spec==='other-origin'){u.hostname='127.0.0.2';u.pathname='/review-fixture'}
  void fetch(u,opts).catch(()=>{}); // external loopback attempt must be aborted by the real test
 },true)}, {spec,origin});
};
