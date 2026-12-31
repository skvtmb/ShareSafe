'use strict';
// SS-54. One synthetic event per id. The id is only a join key.
const assert=require('node:assert/strict');
const events=[
  {id:1,hour:9}, {id:2,hour:9}, {id:3,hour:10}, {id:4,hour:10}
];
const routes=[
  {id:1,route:'A',role:'reader'}, {id:2,route:'B',role:'writer'},
  {id:3,route:'A',role:'reader'}, {id:4,route:'B',role:'writer'}
];
function unique(records) {
  const seen=new Map();
  for(const row of records) {
    assert(row.id!=null);
    if(seen.has(row.id)) assert.deepEqual(row,seen.get(row.id),'Conflicting copies');
    seen.set(row.id,row);
  }
  return seen;
}
function profile(records,fields) {
  const rows=[...unique(records).values()];
  const groups=new Map();
  for(const row of rows) {
    assert(fields.length && fields.every(f=>f!=='id' && row[f]!=null));
    const key=JSON.stringify(fields.map(f=>row[f]));
    groups.set(key,(groups.get(key)||0)+1);
  }
  const sizes={};
  for(const n of groups.values()) sizes[n]=(sizes[n]||0)+1;
  const singles=sizes[1]||0;
  return {fields,events:rows.length,groupsBySize:sizes,singles,share:rows.length?singles/rows.length:null};
}
function run() {
  const index=unique(routes);
  const batch=events.map(row=>({...row,...index.get(row.id)}));
  // Question: did the event occur before 10:00? Grouping into two-hour
  // intervals starting at 09 removes the answer when the interval straddles 10.
  const coarse=batch.map(r=>({...r,hour:9+2*Math.floor((r.hour-9)/2)}));
  const lost=coarse.filter(r=>r.hour<10 && r.hour+2>10).length;
  const keys=['hour','route','role'];
  return {unit:'synthetic event',single:[profile(events,['hour']),profile(routes,['role']),profile(routes,['route']),profile(routes,['route','role'])],
    combined:[profile(batch,['hour','route']),profile(batch,keys)],
    coarse:profile(coarse,keys),timeOnly:profile(batch,['hour']),answerLoss:{lost,original:batch.length,rate:lost/batch.length}};
}
module.exports={profile,run};
