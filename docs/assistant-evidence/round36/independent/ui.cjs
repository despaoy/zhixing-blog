'use strict';
const {A,file,dl}=require('./harness.cjs');
const K='zx.articlelog.v1',S='#versionBackupStatus',Apply='#versionBackupApply',Cancel='#versionBackupCancel',input='#versionImport',scope='#versionBackupHelp',policy='#versionPolicy';
const pack=rows=>Buffer.from(JSON.stringify({[K]:rows}));const unpack=b=>JSON.parse(b)[K];const extraKeys=b=>Reflect.ownKeys(JSON.parse(b)).some(x=>x!==K);
const wait=(p,re)=>p.locator(S).filter({hasText:re}).waitFor({timeout:15000});const read=p=>p.locator(S).textContent();
async function preview(p,data,n){await file(p,input,data);await wait(p,/导入预览/);const s=await read(p);A(s.includes('文件 '+Buffer.byteLength(data)+' 字节'));A(s.includes('共 '+n+' 份'));return s;}
async function apply(p){await p.locator(Apply).click();await wait(p,/导入完成/);return read(p);}
async function cancel(p){await p.locator(Cancel).click();await wait(p,/已取消/);}
async function exportAll(p,n){await p.locator('#versionExport').click();await wait(p,/导出预览/);const preview=await read(p),help=await p.locator(scope).innerText();for(const text of ['未加密','私人笔记','当前草稿','输入','不上传'])A(help.includes(text));A(preview.includes('全部 '+n+' 份'));const d=await dl(p,Apply);A(preview.includes('文件 '+d.bytes.length+' 字节'));return {...d,preview};}
module.exports={K,S,Apply,Cancel,input,scope,policy,wait,read,preview,apply,cancel,exportAll,pack,unpack,extraKeys};
