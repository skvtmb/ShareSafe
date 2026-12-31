'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {expand,score,adjust,top}=require('../ranking');
const {template,simulate,fit,benchmark,prepare,report}=require('../study/experiment');
const {training,heldOut}=require('../study/corpus');

const graph={a:{b:.8},b:{a:.1,c:1}};
assert.deepEqual([...expand({a:.6},graph)],[['a',.6],['b',.6]]);
assert.equal(expand({b:1},graph).get('a'),.1);
assert.equal(score('',expand({port:1})),0);
assert.deepEqual(top(['server: host-01\nportlet PORTABLE X_PORT'],'port','expanded'),[]);
assert.equal(adjust(.8,0),.8);
assert.equal(adjust(.9,1),1);
assert.equal(adjust(1,-1),.5);
assert.deepEqual(top(['PORT'],'port','feedback',new Map([['port',-1]])),[]);
assert.deepEqual(top(['\r\nPORT=8\rport\nport','port'],'port').map(h=>[h.file,h.line,h.start]),
  [[0,2,2],[0,3,9],[0,4,14]]);
assert.equal(top(['PORT: [REDACTED]'],'port')[0].length,16);
assert.deepEqual(top(['[REDACTED]'],'port','expanded'),[]);
assert.equal(top(['retry_delay=2s'],'timeout','expanded').length,0);
assert.equal(top(['Authorization: Bearer [REDACTED]'],'authorization','expanded').length,1);
assert.equal(new Set([...training,...heldOut].map(c=>c.family)).size,training.length+heldOut.length);
for(const c of [...training,...heldOut]) {
  assert(c.targets.length && c.targets.every(i=>i>0 && i<=c.text.split('\n').length));
}
assert.throws(()=>fit([{family:heldOut[0].family,line:1,feedback:1}]));
assert.equal(fit(template()).size,0);
const first=template()[0];
assert.equal(fit([{...first,feedback:0}]).get('port').get('port'),0);
assert.throws(()=>fit([first,first]));
assert.throws(()=>fit([{...first,feedback:2}]));
assert.deepEqual(benchmark(fit(simulate())).map(r=>[r.hit,r.complete,r.extra,r.shown]),
  [[2,0,0,2],[9,9,10,24],[7,5,1,11]]);
const [,baseline,unrated]=benchmark(fit([]));
assert.deepEqual({...baseline,mode:'feedback'},unrated);

const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'sharesafe-ranking-'));
try {
  const folder=path.join(tmp,'study');
  prepare(folder,4,simulate());
  assert.throws(()=>prepare(folder,4,simulate()));
  const rows=JSON.parse(fs.readFileSync(path.join(folder,'sessions.json')));
  assert.equal(rows.length,36);
  assert(report(rows).every(r=>!r.tasks && r.medianSeconds===null));
  for(const c of heldOut) assert.equal(new Set(rows.filter(r=>r.family===c.family).map(r=>r.mode)).size,4);
  const completed=rows.map(r=>({...r,consent:true,correct:true,evidence:r.mode==='expanded',seconds:r.task}));
  for(const r of report(completed)) {
    assert.equal(r.tasks,9);
    assert.equal(r.success,r.mode==='expanded'?9:0);
  }
  assert.throws(()=>report([...rows,rows[0]]));
  assert.throws(()=>report([{...completed[0],consent:false}]));
  assert.throws(()=>report([{...completed[0],seconds:-1}]));
} finally {fs.rmSync(tmp,{recursive:true,force:true});}
console.log('PASS: ranking, training split, study assignments and outcomes');
