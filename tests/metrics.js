'use strict';
const assert=require('node:assert/strict');
const m=require('../study/metrics');
const sanitize=require('../redact');
module.exports=async function checkMetrics() {
  const cases=require('./fixtures/incidents');
  assert.deepEqual(m.detector(cases),{tp:71,fp:0,fn:0,precision:1,recall:1,f1:1});
  assert.equal(m.detector([]).recall,null);
  assert.equal(m.ratio(0,0),null);
  const a=m.retrieval('v0.7',true),b=m.retrieval('v0.8',true);
  assert.equal(a.complete,8);assert.equal(a.failed,'search');
  assert.equal(b.complete,9);assert.equal(b.recall3,1);assert.equal(b.extra,9);
  assert(Math.abs(b.p3-14/27)<1e-10);
  assert.deepEqual(m.equivalence([{x:1},{x:1},{x:2}],['x']),{fields:'x',n:3,k:1,uniqueShare:1/3});
  const rows=await m.exportsReport();
  assert.equal(rows.length,9);
  for(const r of rows) {
    assert(!m.fails(r),r.id+' '+r.channel);
    assert.equal(r.intended,r.id==='intentional'?1:0);
    assert.equal(r.K,r.id==='empty'?null:1);
    assert.equal(r.C,r.id==='empty'?null:1);
  }
  const p=m.packets[0];
  const clean=sanitize(p.files.map(text=>({text})),p.manual).map(f=>f.clean);
  const inject={
    full:s=>s+'\nOPAQUE_A91X',
    partial:s=>s+'\nA91X',
    lost:s=>s.replace('main.go:42','[REDACTED]'),
    links:s=>s.replace('host-02','host-01')
  };
  for(const [key,change] of Object.entries(inject)) {
    const row=m.audit(p,[clean[0],change(clean[1]),clean[2]]);
    assert.equal(row[key],1,key);
    assert(m.fails(row));
  }
  console.log('PASS: detector and retrieval metrics, three export channels and four fault injections');
};
