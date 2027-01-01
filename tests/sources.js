'use strict';
const assert=require('node:assert/strict');
const {families,scenarios,validate}=require('../study/source-set');
const {evaluate,label}=require('../study/sources');
const old=require('../study/control-1.4.json').results;
const rows=scenarios();
assert.throws(()=>validate([...families,{...families[0],id:'copy',split:'dev'}]),/overlap/);
assert.throws(()=>label({...rows[0],forbidden:false}));
const collisions=rows.filter(c=>c.split==='regression'&&c.variant==='paste'&&c.forbidden);
assert.deepEqual(collisions.map(c=>old[label(c)].unknown.actual),['under:150','scheme:Basic','scheme:Digest']);
assert.deepEqual(collisions.map(c=>evaluate(c,'unknown').actual),['review','review','review']);
for(const c of rows) {
  const result=evaluate(c,c.forbidden?'no':'yes');
  assert.equal(result.actual,c.expected,label(c));
  if(!['review','hidden'].includes(result.actual)) assert(result.evidence,label(c));
  if(!c.mask.length&&!c.autoHidden) assert.equal(evaluate(c,'unknown').actual,'review',label(c));
}
const {policies,summaries}=require('../study/sources').report();
assert.deepEqual(Object.values(policies).map(r=>[r.unsupported.k,r.justified.k,r.errorAmongClaims.n]),
  [[0,4,4],[0,7,7],[3,7,10],[1,7,8]]);
assert.equal(summaries.ledger.oneError.after.falseLinks.k,1);
assert.equal(summaries.ledger.unknown.before.falseLinks.k,4);
assert.equal(summaries.relay.correct.after.justified.value,null);
for(const g of Object.values(summaries)) {
  assert.equal(g.correct.after.falseLinks.k,0);
  assert.equal(g.unknown.after.falseLinks.k,0);
  assert.equal(g.correct.after.justified.k,g.correct.after.justified.n);
}
console.log('PASS SS-60–63: source boundaries, confirmation and masked evidence');
