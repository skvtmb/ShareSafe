'use strict';
const assert=require('node:assert/strict');
const families=require('./external.json');

function score(clean,groups=families) {
  const seen=new Set();
  return groups.map(({rfc,format,pairs})=>{
    assert(Number.isInteger(rfc)&&!seen.has(rfc)&&format&&pairs.length,'Invalid or repeated family');
    seen.add(rfc);
    const outcomes=pairs.map(([text,target])=>{
      assert(typeof text==='string'&&typeof target==='string');
      return clean([{text}])[0].clean===target;
    });
    return {rfc,format,packets:pairs.length,pass:outcomes.every(Boolean)};
  });
}

function summarize(rows) {
  const n=rows.length;
  const b=rows.filter(r=>!r.before&&r.after).length;
  const c=rows.filter(r=>r.before&&!r.after).length;
  const both=rows.filter(r=>r.before&&r.after).length;
  const delta=n?(b-c)/n:null;
  const radius=n?Math.sqrt(2*Math.log(40)/n):null;
  return {n,b,c,both,neither:n-b-c-both,delta,
    conditional95:n?[Math.max(-1,delta-radius),Math.min(1,delta+radius)]:null};
}

function compare(control,candidate) {
  assert.equal(control.length,candidate.length);
  const rows=control.map(({pass:before,...key},i)=>{
    const {pass:after,...other}=candidate[i];
    assert.deepEqual(key,other);
    assert(typeof before==='boolean'&&typeof after==='boolean');
    return {...key,before,after};
  });
  const formats=[...new Set(rows.map(r=>r.format))];
  return {total:summarize(rows),byFormat:Object.fromEntries(formats.map(f=>
    [f,summarize(rows.filter(r=>r.format===f))])),rows,
    regressions:rows.filter(r=>r.before&&!r.after),sharedErrors:rows.filter(r=>!r.before&&!r.after)};
}
module.exports={score,compare};
