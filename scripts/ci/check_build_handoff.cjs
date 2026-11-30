const assert=require('node:assert/strict');
const {parseBuildHandoff}=require('./read_build_handoff.cjs');
const sha='a'.repeat(40),before='b'.repeat(40),after='c'.repeat(40);
const rows=[
  {type:'manifest',sha,scope:'book',files:[{path:'Книга.html',before,after,bytes:3,chunks:1}]},
  {type:'chunk',file:0,part:0,data:'YWJj'},
  {type:'end',sha,count:1}
];
const log=items=>items.map(x=>'2026-12-01T00:00:00Z ALCEMY_BUILD_HANDOFF_V1 '+JSON.stringify(x)).join('\n');
assert.deepEqual(parseBuildHandoff(log(rows),sha),{sha,scope:'book',files:[{path:'Книга.html',before,after,bytes:3,base64:'YWJj'}]});
assert.throws(()=>parseBuildHandoff(log(rows.slice(0,2)),sha));
assert.throws(()=>parseBuildHandoff(log(rows),'d'.repeat(40)));
assert.throws(()=>parseBuildHandoff(log([rows[0],{...rows[1],part:1},rows[2]]),sha));
assert.throws(()=>parseBuildHandoff(log([...rows,rows[2]]),sha));
const wrongPath={...rows[0],files:[{...rows[0].files[0],path:'../Книга.html'}]};
assert.throws(()=>parseBuildHandoff(log([wrongPath,...rows.slice(1)]),sha));
console.log('PASS: CI build handoff parser, incomplete package, wrong SHA, unsafe path');
