'use strict';
const assert=require('node:assert/strict');
const sanitize=require('../redact');
const clean=text=>sanitize([{text}])[0].clean;
assert.equal(clean('WWW-Authenticate: Basic realm="TEST SAMPLE"'),'WWW-Authenticate: Basic [REDACTED]');
assert.equal(clean('request_id=a Authorization: Bearer EXAMPLE'),'request_id=a Authorization: Bearer [REDACTED]');
assert(!clean('request: Bearer EXAMPLE tail').includes('tail'));
const files=[
  {text:'at /Users/Sample/project/main.go:42\nSample Person / SAMPLE / Samples / Пример'},
  {text:'at /home/sample/src/main.go:42\nat C:\\Users\\SAMPLE\\project\\main.go:42\nпримерный Пример'}
];
const rule={kind:'names',paths:true,names:['sample','Sample Person','пример']};
const batch=sanitize(files,[rule]);
assert.equal(batch[0].clean,'at /Users/person-01/project/main.go:42\nperson-02 / person-01 / Samples / person-03');
assert.equal(batch[1].clean,'at /home/person-01/src/main.go:42\nat C:\\Users\\person-01\\project\\main.go:42\nпримерный person-03');
assert(!batch.some(f=>f.spans.some(s=>s.replacement.includes('Sample'))));
assert(sanitize(files)[0].clean.includes('Sample Person'));
assert.equal(sanitize([{text:'person-01 /home/Sample/a'}],[rule])[0].clean,'person-01 /home/person-02/a');
assert.equal(sanitize([{text:'password: Sample Person'}],[rule])[0].clean,'password: [REDACTED]');
assert.equal(sanitize([{text:'Sample Person'}],[rule,'Sample'])[0].clean,'[REDACTED]');
console.log('PASS: challenge parameters, names and home directories');
