'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {report,prepare,packet,families}=require('../study/kit');
const sanitize=require('../redact');
const ports=require('../ports');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sharesafe-study-'));
try {
  const out=path.join(dir,'kit');
  prepare(out,4);
  assert.throws(()=>prepare(out,4));
  const rows=JSON.parse(fs.readFileSync(path.join(out,'sessions.json'),'utf8'));
  assert.equal(rows.length,12);
  assert(report(rows).every(g=>g.sessions===0 && g.medianSeconds===null));
  for(const family of Object.keys(families)) {
    const data=sanitize(packet(family),['Sample Person']);
    assert(data.every(f=>!/FAKE_|Sample Person|example\.org/.test(f.clean)));
    const key=families[family].answer;
    assert.equal(ports(data).result,key==='unknown'?'missing':key);
  }
  const done=rows.map(r=>({...r,consent:true,answer:families[r.family].answer,evidence:true,seconds:10,leak:false}));
  assert(report(done).every(g=>g.pairs===2 && g.justified===6));
  Object.assign(done[0],{answer:'equal',evidence:false,leak:true});
  const group=report(done).find(g=>g.group===done[0].group);
  assert.equal(group.leaks,1);
  assert.equal(group.falseClaims,1);
  assert.throws(()=>report([...done,done[0]]));
  assert.throws(()=>report([{...done[0],consent:false}]));
  console.log('PASS: study assignment, keys, consent and summary');
} finally {fs.rmSync(dir,{recursive:true,force:true});}
const skipped={pair:'P001',group:'hint',family:'catalog',consent:true,answer:'skip',seconds:0,evidence:false,leak:true};
assert.equal(report([skipped])[0].medianSeconds,null);
assert.equal(report([skipped])[0].sessions,1);
