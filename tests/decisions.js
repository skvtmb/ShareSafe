'use strict';
const assert=require('node:assert/strict');
const {cases,report,summarize,validate}=require('../study/decisions');
const clean=require('../redact');
const incident=require('../context');
const first=cases[0];
for(const patch of [{split:'test'},{after:undefined},{forbidden:true},{alternatives:[]},
  {family:'other',files:[{text:'new\nsample'}],split:'test'}])
  assert.throws(()=>validate([first,{...first,id:'fake',...patch}]));
assert.throws(()=>validate([first,{...first,id:'clone',split:'test',template:'other',family:'other'}]));
assert.throws(()=>validate([{...first,before:'equal',after:'equal'}]));
const demo=Array.from({length:10},(_,i)=>({before:i<8?'equal':'review',expected:i<8?'equal':'review',
  actual:i<6?'equal':i===6||i===8?'different':'review',evidence:true}));
const rates=summarize(demo).rates;
assert.deepEqual(['unsupported','justified','errorAmongClaims','coverage'].map(k=>rates[k].value),[.5,.75,.25,.8]);
const refuse=summarize(demo.map(r=>({...r,actual:'review'}))).rates;
assert.equal(refuse.coverage.value,0);
assert.equal(refuse.errorAmongClaims.value,null);
const text=['request_id=7 request_duration=3s','request_id=7 request_timeout=1s'];
const check=(list,shared=false,manual=[])=>incident(clean(list.map(text=>({text})),manual),'duration',0,shared);
assert.equal(check(text).state,'review');
assert.equal(check(text,true).delta,'2000');
assert.equal(check([...text,text[0]],true).state,'review');
assert.equal(check(text,true,['request_id=7']).state,'hidden');
assert.equal(check(['GET /a\n'+text[0]+'\nGET /b\n'+text[1]],true).state,'review');
assert.equal(check(['request_id=7 GET /a\n'+text[0]+'\nrequest_id=7 POST /b\n'+text[1]],true).state,'review');
const tagged='request_id=7 GET /a\n'+text.join('\n')+'\nrequest_id=8 GET /b\nrequest_id=8 request_duration=9s';
assert.equal(incident(clean([{text:tagged}]),'duration',1).state,'over');
const {policies}=report();
assert.equal(policies.confirm.total.questions,20);
assert.equal(policies.v100.total.rates.unsupported.k,3);
assert.equal(policies.confirm.total.rates.unsupported.k,0);
assert.equal(policies.confirm.total.rates.justified.value,1);
console.log('PASS SS-46–48: split, decision keys, scope and abstention');
