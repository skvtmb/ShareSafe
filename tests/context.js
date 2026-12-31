'use strict';
const assert=require('node:assert/strict');
const evidence=require('../context');
const sanitize=require('../redact');
const cases=require('../study/context-cases');
for(const c of cases) {
  const files=sanitize(c.files,c.manual);
  const result=evidence(files,c.question,c.selection,c.shared);
  assert.equal(result.state,c.state,c.id);
  if(c.value!=null) assert.equal(result.scheme??result.delta,c.value,c.id);
  else assert(!result.scheme && !result.delta,c.id);
  assert(!/TEST_VALUE|SAMPLE|request_id/.test(JSON.stringify(result)),c.id);
  for(const hit of result.hits) {
    const p=hit.positions[0],text=files[hit.file].clean;
    assert.equal(text.slice(p.start,p.start+p.length),text.split(/\r\n?|\n/)[p.line-1]);
  }
}
console.log('PASS:',cases.length,'request and timing cases');
