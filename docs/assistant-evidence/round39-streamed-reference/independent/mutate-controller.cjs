'use strict';
// Use only in a disposable COPY. This represents a hypothetical restore
// controller regression: the named asset and BOTH HTTP bodies stay correct,
// but the controller shifts its actual CSS painting by 1px on installation.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const name=path.join(process.argv[2],'dist','wall.js'),src=fs.readFileSync(name,'utf8'),mark='    activeWall = w;';
assert.equal(src.split(mark).length,2);
fs.writeFileSync(name,src.replace(mark,mark+"\n    document.body.style.setProperty('background-position','calc(50% + 1px) center'); // synthetic review mutation"));
