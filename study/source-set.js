'use strict';
// Companion to the immutable SS-46 dataset. No truth labels enter the parser.
const assert=require('node:assert/strict');
const cases=require('./decision-set');
const families=['ledger','warehouse','library'].map(id=>{
  const c=cases.find(x=>x.id===id+'-shared');
  return {id,template:c.template,split:'regression',question:c.question,
    parts:c.files.map(f=>f.text),answer:c.after};
});
families.push(
  {id:'batch',template:'upload-first',split:'dev',question:'duration',
    parts:['request_id=b elapsed upload: 5s','request_id=b timeout=2s'],answer:'over:3000'},
  {id:'restart',template:'reused-after-boot',split:'test',question:'duration',
    parts:['request_id=r request_timeout=1s','request_id=r request_duration=960ms'],answer:'under:40'},
  {id:'relay',template:'negotiate-response',split:'test',question:'client',
    parts:['request_id=z Authorization: Negotiate','request_id=z response: 401'],answer:'hidden'},
  {id:'inbox',template:'bearer-response',split:'test',question:'client',
    parts:['request_id=k Authorization: Bearer DEMO_TEST','request_id=k response: 401'],answer:'scheme:Bearer'}
);
function validate(data) {
  const ids=new Set(),origins=new Map();
  for(const f of data) {
    assert(f.id&&!ids.has(f.id)&&f.template&&['regression','dev','test'].includes(f.split));
    ids.add(f.id);
    assert(f.parts.length===2&&f.parts.every(p=>/^request_id=\S+ [^\r\n]+$/.test(p)));
    assert.equal(f.parts[0].split(' ')[0],f.parts[1].split(' ')[0]);
    for(const key of [f.template,f.parts.map(x=>x.replace(/^request_id=\S+ /,'')).sort().join('\n')]) {
      assert(!origins.has(key)||origins.get(key)===f.split,'Template overlap');
      origins.set(key,f.split);
    }
    assert(['duration','client','challenge'].includes(f.question));
    assert(f.question==='duration'?/^(under|over):\d+$/.test(f.answer):/^(scheme:\w+|hidden)$/.test(f.answer));
  }
}
function scenarios(data=families) {
  validate(data);
  const rows=[];
  for(const f of data) {
    for(const variant of ['separate','split','paste','reverse','crlf','restart','masked']) {
      const parts=variant==='reverse'?[...f.parts].reverse():f.parts;
      const sep=variant==='crlf'?'\r\n':variant==='restart'?'\nservice restarted\n':'\n';
      const separate=['separate','split'].includes(variant);
      const blocks=separate?parts:[parts.join(sep)];
      const mask=variant==='masked'?[parts[1].slice(parts[1].indexOf(' ')+1)]:[];
      for(const same of variant==='restart'?[false]:[false,true]) {
        rows.push({family:f.id,split:f.split,variant,question:f.question,blocks,mask,
          autoHidden:f.answer==='hidden',operations:same?[1,1]:[1,2],forbidden:!same,
          expected:mask.length||f.answer==='hidden'?'hidden':!same?'review':f.answer});
      }
    }
  }
  return rows;
}
module.exports={families,validate,scenarios};
