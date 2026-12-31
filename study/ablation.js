'use strict';
// SS-49: preselected contrasts. No tuning on evaluation families.
const assert=require('node:assert/strict');
const f=require('./feedback');
const {questions,train,regression,field}=require('./scenarios');
const test=[
  ['kiosk','bind','port check|listen 4101;|port probe',[2]],
  ['stream','route','port note|listen 4750;|proxy_pass http://host-17:4200;',[3]],
  ['carriage','compare','upstream: host-22:4102|PORT: 4101|proxy_pass http://host-22:4102;',[1,2,3]],
  ['permit','client','status=401|Authorization: Basic [REDACTED]|WWW-Authenticate: Digest',[2]],
  ['ticket','challenge','WWW-Authenticate: Digest|status=401|authorization check',[1]],
  ['alarm','duration','request_duration=570ms|request_timeout=1s|deadline cache=4s',[1,2]],
  ['studio','bind','listen 6022 ssl;|port monitor|port ping',[1]],
  ['certificate','challenge','HTTP/2 401 Unauthorized|WWW-Authenticate: Negotiate',[2]]
].map(([family,kind,text,targets])=>({family,kind,text:text.split('|').join('\n'),targets,
  query:questions[kind][0],format:questions[kind][1]}));
function experiment() {
  const all=[...train,...regression,...field,...test];
  assert.equal(new Set(all.map(c=>c.family)).size,all.length);
  const rows=f.template(true);
  // Rotate labels within question and format, preserving positions of missing votes.
  const groups=new Map();
  for(const row of rows) {
    if(!groups.has(row.question)) groups.set(row.question,[]);
    groups.get(row.question).push(row.feedback);
  }
  const rotate=new Map([...groups].map(([q,a])=>[q,a.slice(1).concat(a[0])]));
  const models={
    labels:f.fit(rows),none:f.fit([]),
    neutral:f.fit(rows.map(r=>({...r,feedback:0}))),
    rotated:f.fit(rows.map(r=>({...r,feedback:rotate.get(r.question).shift()}))),
    partial:f.fit(rows.map((r,i)=>({...r,feedback:i%2?null:r.feedback})))
  };
  const roles=test.map(c=>f.select(c,'roles'));
  const runs=[];
  for(const alpha of [.5,.7]) {
    function run(labels,lambda,mode='context',unconditional=false) {
      const orders=test.map(c=>f.select(c,mode,models[labels],{alpha,lambda,unconditional}));
      const perFamily=test.map((c,i)=>{
        const ids=orders[i];
        const extra=list=>list.filter(id=>!c.targets.includes(id)).length;
        const common=ids.filter(id=>roles[i].includes(id));
        const retained=roles[i].filter(id=>ids.includes(id));
        return {family:c.family,complete:c.targets.every(id=>ids.includes(id)),extra:extra(ids),
          saved:extra(roles[i])-extra(ids),reordered:common.join()!==retained.join(),ids};
      });
      const result={alpha,lambda,labels,mode,unconditional,perFamily,
        complete:perFamily.filter(r=>r.complete).length,extra:perFamily.reduce((n,r)=>n+r.extra,0),
        wins:perFamily.filter(r=>r.saved>0).length,losses:perFamily.filter(r=>r.saved<0).length,
        reordered:perFamily.filter(r=>r.reordered).length};
      assert.equal(result.complete,test.length);
      runs.push(result);
      return orders;
    }
    assert.deepEqual(run('none',0),roles);
    run('none',0,'context',true);
    const gated=run('labels',0);
    for(const labels of ['neutral','rotated']) assert.deepEqual(run(labels,0),gated);
    for(const labels of ['labels','neutral','rotated','partial','none']) {
      if(labels==='partial') run(labels,0);
      for(const mode of ['context','majority']) run(labels,.5,mode);
    }
  }
  return {synthetic:true,roles,runs};
}
module.exports=experiment;
if(require.main===module) console.log(JSON.stringify(experiment(),null,2));
