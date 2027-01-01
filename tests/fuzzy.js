'use strict';
const assert=require('node:assert/strict');
const m=require('../study/matrices');
const rank=require('../ranking');
const {evaluate}=require('../study/sufficiency');
const {assess,choose,prepare,run}=require('../study/reading-budget');
const audit=m.audit();
assert.equal(audit.firstDifference,null);
assert.deepEqual(audit.result.E.contributions[0][2],[0,.1,0]);
assert.deepEqual(audit.result.E.contributions[1][1],[0,0,.4]);
assert.deepEqual(audit.result.R.values,[[.8,.1,.5,0],[.4,.8,.5,0]]);
assert.deepEqual(audit.result.passes,[[true,false,false,false],[false,true,false,false]]);
assert.deepEqual(audit.reversedDifference,{stage:'E',query:1,column:3,expected:.1,actual:.4,contributions:[0,.4,0]});
const ref=structuredClone(audit.reference);
ref.R[1][3]=.1;
assert.equal(m.firstDifference(audit.result,ref).stage,'R');
// Cross-check using the independent production implementation on binary documents.
const graph={a:{b:.1},b:{a:.4}};
for(const [i,term] of ['a','b'].entries()) {
  const weights=rank.expand({[term]:.8},graph);
  assert.deepEqual(['a','b'].map(t=>rank.score(t,weights)),audit.result.R.values[i].slice(0,2));
}
for(const I of [[[1]],[[2],[0],[0]],[[1],[NaN],[0]],[[0],[0,1],[0]]])
  assert.throws(()=>m.calculate({...audit.inputs,I}));
const x=m.sensitivity();
assert.equal(x.independent.corners,4);
assert.deepEqual(x.interval,[.45,.65]);
assert(x.crosses);
assert.deepEqual(x.linked.degrees,[.45,.45]);
assert.deepEqual(x.linked.limits.R[0][2],[.65,.65]);
assert.throws(()=>m.bounds(x.high,x.low));
assert.throws(()=>m.product(Array(13).fill([0,1])));
const one=v=>({U:[[v]],S:[[v]],I:[[v]]});
assert.deepEqual(m.bounds(one(.2),one(.8)),{corners:8,limits:{E:[[[.2,.8]]],R:[[[.2,.8]]]}});
const line=(id,score)=>({id,source:'one',score,membership:{[id]:1}});
const lines=[line('a',.6),line('b',.5),line('c',.9)];
const sample=[line('a',.4),line('b',.7),line('c',.9)];
const trial={sets:[['a','c'],['b','c']],lines,corners:[sample],control:['b','c']};
const result=choose(trial,2);
assert.deepEqual(result.point,['c','a']);
assert.deepEqual(result.fallback,['b','c']);
assert.deepEqual(result.flags,{order:true,threshold:true,lostRole:true,unstable:true});
assert(assess(result.fallback,lines,trial.sets).complete);
assert.equal(assess(['a','b'],lines,trial.sets).extra,1);
assert(!assess(['a','b'],lines,trial.sets).complete);
assert.equal(choose({...trial,lines:[lines[0],{...lines[1],source:'other'}]},2),null);
assert.equal(choose({...trial,corners:[sample.map(l=>({...l,conflict:true}))]},2),null);
assert.equal(evaluate([['a','b']],[line('a',.45),line('b',.8)]).degree,.45);
assert.equal(choose(null,3),null);
assert.throws(()=>choose(trial,-1));
const weather=require('../study/decision-set').find(c=>c.id==='weather-one');
assert.deepEqual(prepare(weather),prepare({...weather,after:'missing',alternatives:[],forbidden:true}));
const study=run();
assert.equal(study.primary,3);
assert.equal(study.held,20);
assert.equal(study.excludedConflicts,7);
for(const {budget,rows,rates,impossible} of study.results) {
  assert.equal(impossible,[7,1,1,0][budget-1]);
  assert.equal(rows.find(r=>r.id==='weather-conflict').sensitivity,null);
  const target=rows.find(r=>r.id==='weather-one');
  for(const name of ['roles','point','fallback']) {
    assert.equal(rates[name].n,7);
    assert.equal(rates[name].k,7-impossible);
    assert.equal(rates[name].extra,0);
    assert.equal(target[name].complete,budget===4);
    if(budget===4) assert(target[name].selected.includes('3:3'));
  }
}
console.log('PASS SS-64–66: directed composition, feasible corners, fallback and equal reading budgets');
