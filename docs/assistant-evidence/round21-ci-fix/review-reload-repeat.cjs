// Replicate only test registration in a disposable archive. No product/test
// body, fixture, timeout, network barrier, or assertion changed.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process'),A=require('node:assert/strict');
const src=fs.realpathSync(process.argv[2]),n=+(process.argv[3]||20),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'zx21-file-reload-repeat-'));
try {
 fs.cpSync(path.join(src,'tests'),path.join(tmp,'tests'),{recursive:true});fs.cpSync(path.join(src,'dist'),path.join(tmp,'dist'),{recursive:true});
 const f=path.join(tmp,'tests/read-later.browser-cases.cjs'),s=fs.readFileSync(f,'utf8');
 const re=/test\('(read later: local file keyboard save, [^']+)'\s*,\s*async t=>\{/g;const matches=[...s.matchAll(re)];A.equal(matches.length,1);
 fs.writeFileSync(f,s.replace(re,(_,name)=>"for(let repeat=0;repeat<"+n+";repeat++)test('"+name+" #'+repeat,async t=>{"));
 const result=cp.spawnSync(process.execPath,['--test','--test-name-pattern','read later: local file keyboard save',path.join(tmp,'tests/app.test.browser.cjs')],{encoding:'utf8',env:{...process.env,NODE_PATH:path.dirname(path.dirname(require.resolve('playwright')))},timeout:300000});
 process.stdout.write(result.stdout);process.stderr.write(result.stderr);process.exitCode=result.status;
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
