'use strict';
const assert=require('node:assert/strict');
const clean=require('../redact');
const incident=require('../context');
const ports=require('../ports');
const cases=require('./fixtures/incidents');
const explain=(text,manual=[],selection=0,q='duration')=>
  incident(clean([{text}],manual),q,selection);
const duration='request_id=alpha request_duration=3167ms';
const second='request_id=beta request_timeout=1s';
const other=explain(duration+'\n'+second,[],1);
assert.deepEqual(other.gaps,[{role:'limit',cause:'other'}]);
assert.deepEqual(explain(duration).gaps,[{role:'limit',cause:'absent'}]);
const hidden=explain(duration+'\n'+second.replace('beta','alpha'),['3167ms']);
assert.deepEqual(hidden.gaps,[{role:'duration',cause:'hidden'}]);
assert(!/3167|alpha/.test(JSON.stringify(hidden)));
assert.deepEqual(explain('status=401\nAuthorization: Bearer DEMO',['Bearer'],0,'client').gaps,
  [{role:'client',cause:'hidden'}]);
assert.deepEqual(explain('request_id=p status=401\nrequest_id=b WWW-Authenticate: Digest',[],1,'challenge').gaps,
  [{role:'challenge',cause:'other'}]);
for(const id of ['hide-app','hide-refusal']) {
  const c=cases.find(x=>x.id===id);
  assert.equal(c.facts.length-c.lost.length,4);
  const batch=clean(c.files,c.manual);
  assert.deepEqual(ports.gaps(batch,'compare'),id==='hide-app'?[{role:'application',cause:'hidden'}]:[]);
}
assert.deepEqual(ports.gaps(clean([{text:'listen 8088;'}],['8088']),'listen'),[{role:'listen',cause:'hidden'}]);
console.log('PASS SS-53: distinguish missing, hidden and unrelated evidence');
