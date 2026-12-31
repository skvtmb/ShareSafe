'use strict';
const assert=require('node:assert/strict');
const {compare,assess,paired}=require('../study/coverage');
const packets=require('../study/evidence');
const ranking=require('../ranking');
const evidence=require('../ports');
const sanitize=require('../redact');
const zip=require('../zip');

assert.equal(compare('legacy','none').complete,9);
for(const noise of ['repeat','timed']) {
  assert.deepEqual(paired(noise),{noise,wins:'edge',losses:'',ties:8});
  for(const [mode,hit,complete,extra] of [['legacy',0,0,27],['grouped',9,7,15],['roles',9,8,14]]) {
    const row=compare(mode,noise);
    assert.deepEqual([row.hit,row.complete,row.extra],[hit,complete,extra]);
    if(mode==='roles') assert.equal(row.gaps,'search / duration');
  }
}
for(const p of packets) {
  const result=assess(p);
  assert.equal(result.decision,p.expected,p.id);
  assert(!result.falseClaim);
  if(['different','visible'].includes(result.expected)) assert.equal(result.missing,'',p.id);
}
const find=(text,q='words')=>ranking.find([text],'port','expanded',q);
const timed='09:15:01 INFO port check\r\n09:15:02 INFO port check\r09:15:03 INFO port check';
const group=find(timed).hits[0];
assert.deepEqual(group.positions.map(p=>p.line),[1,2,3]);
for(const p of group.positions) assert.equal(timed.slice(p.start,p.start+p.length).slice(9),'INFO port check');
for(const text of ['port 8080\nport 8081','port 401\nport 403','port id=a\nport id=b',
  'port host-01\nport host-02','port [REDACTED]\nport [REDACTED]',
  'port 1\nservice: next\nport 1','port 1\n09:00:00 request_id=z\nport 1']) {
  assert.equal(find(text).hits.length,2);
}
assert.equal(ranking.find(['port 1','port 1'],'port').hits.length,2);
assert.equal(find('RETRIES: 7000','compare').missing.length,3);
assert.equal(evidence.listener(sanitize([{text:'listen 80;\nlisten 81;'}])),'review');
assert.equal(evidence.listener(sanitize([{text:'port 80'}])),'missing');
const edge=require('../study/corpus').heldOut[0];
const plan=find('INFO port check started\n'.repeat(3)+edge.text,'compare');
assert.deepEqual(plan.hits.map(h=>h.positions[0].line),[8,7,6]);
assert.equal(plan.extra.positions[0].line,5);
assert.equal(find(edge.text,'listen').hits[0].positions[0].line,1);
assert(!JSON.stringify(plan).includes('host-01'));

module.exports=async function verifyExports() {
  const data=sanitize([{text:timed+'\npassword: SAMPLE'}]);
  const original=JSON.stringify(data),markdown=zip.markdownText(data);
  const bytes=Buffer.from(await zip(data).arrayBuffer());
  find(data[0].clean,'compare');
  assert.equal(JSON.stringify(data),original);
  assert.equal(zip.markdownText(data),markdown);
  assert(bytes.equals(Buffer.from(await zip(data).arrayBuffer())));
  console.log('PASS: role coverage, repeat groups, immutable exports');
};
