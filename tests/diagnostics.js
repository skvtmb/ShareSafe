'use strict';
const assert=require('node:assert/strict');
const evidence=require('../ports');
const sanitize=require('../redact');
const cases=require('./fixtures/incidents');
const demo=cases[0].files;
const check=(files,manual)=>evidence(sanitize(files,manual));
const change=(i,from,to)=>demo.map((f,j)=>i===j?{...f,text:f.text.replace(from,to)}:f);
const expected=['different','hidden','hidden','different','missing','review'];
for(const [i,c] of cases.slice(0,6).entries()) {
  const outcome=check(c.files,c.manual);
  assert.equal(outcome.result,expected[i]);
  for(const key of c.required) {
    const state=c.lost.includes(key)?'hidden':c.absent.includes(key)?(i===5?'review':'missing'):'visible';
    assert.equal(outcome[key],state);
  }
  assert(!/8000|8080|example|DEMO|host-/.test(JSON.stringify(outcome)));
}
assert.equal(check(change(2,'8000','8080')).result,'equal');
assert.equal(check([...demo].reverse()).result,'different');
assert.equal(check(demo,['orders.example.org']).identity,'hidden');
assert.equal(check(demo,['orders.example.org']).upstream,'visible');
assert.equal(check([demo[1]],['8080']).upstream,'hidden');
assert.equal(check([demo[2]],['8000']).application,'hidden');
assert.equal(check(demo.slice(0,2)).result,'missing');
assert.equal(check(change(2,'PORT:','RETRIES:')).application,'missing');
for(const batch of [
  [],[{text:'GET / 502 port=8080 PORT: 8000'}], [...demo,demo[1]],
  change(2,'8000','70000'),change(2,'8000','8000\n      PORT: 8000'),
  change(2,'orders:', 'extra:\n  orders:'),change(1,'8080','8081'),
  change(1,'proxy_pass','proxy_pass http://other.example.org:8080;\n    proxy_pass')
]) assert.equal(check(batch).result,'review');
const clean=text=>sanitize([{text}])[0].clean;
assert.equal(clean('Authorization: Basic TEST=='),'Authorization: Basic [REDACTED]');
assert.equal(clean('authorization: bearer TEST\r\nport=1'),'authorization: bearer [REDACTED]\r\nport=1');
assert.equal(clean('Authorization: Bearer TEST extra'),'Authorization: [REDACTED]');
assert.equal(clean('password: Bearer TEST'),'password: [REDACTED]');
assert.equal(clean('{"Authorization":"Bearer TEST"}'),'{"Authorization":"[REDACTED]"}');
console.log('PASS: port evidence and HTTP schemes');
