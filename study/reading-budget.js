'use strict';
// SS-66. Selection sees only the parser's roles, never the answer key.
const assert=require('node:assert/strict');
const rank=require('../ranking');
const ports=require('../ports');
const clean=require('../redact');
const incident=require('../context');
const {select}=require('./sufficiency');
const {cases,answers}=require('./decisions');
const {product}=require('./matrices');
const primary=3,budgets=[1,2,3,4],methods=['roles','point','fallback'];
const key=h=>(h.file+1)+':'+h.positions[0].line;
const ids=lines=>lines.map(l=>l.id);
const different=(a,b)=>a.length!==b.length||a.some((id,i)=>id!==b[i]);
const order=rows=>rows.slice().sort((a,b)=>b.score-a.score);
function prepare(c) {
  const batch=clean(c.files,c.manual);
  const gateway=c.question==='compare',timing=c.question==='duration';
  const query=gateway?'port':timing?'timeout':'authorization';
  const plan=gateway?rank.find(batch.map(f=>f.clean),query,'expanded','compare'):
    incident(batch,c.question,0,c.scope==='shared');
  const state=gateway?ports.verdict(batch,'compare',plan):plan.state;
  if(state==='review') return null;
  const roles=gateway?['upstream','proxy','application']:timing?['duration','limit']:[c.question,'status'];
  if(plan.extra) roles.push('hostname');
  const hits=plan.hits.concat(plan.extra||[]);
  const recognized=new Map(hits.map(h=>[key(h),h.role]));
  const raw=batch.flatMap((f,i)=>f.clean.split(/\r\n?|\n/).map((text,j)=>{
    const id=(i+1)+':'+(j+1);
    const role=gateway?ports.role(text.trim()):recognized.get(id);
    return {text,id,source:c.id,membership:role?{[role]:1}:{}};
  }));
  const weights=rank.expand({[query]:1});
  const axes=[...weights].filter(([term])=>term!==query);
  function score(map) {
    return raw.map(({text,...line})=>({...line,score:rank.score(text,map)}));
  }
  const corners=product(axes.map(([,w])=>[Math.max(0,Math.round(w*100)-10)/100,
    Math.min(100,Math.round(w*100)+10)/100])).map(point=>{
    const map=new Map(weights);
    axes.forEach(([term],i)=>map.set(term,point[i]));
    return score(map);
  });
  return {sets:[roles],control:[...new Set(hits.map(key))],lines:score(weights),corners};
}
function choose(input,budget) {
  assert(Number.isInteger(budget)&&budget>=0);
  if(!input) return null;
  const {sets,control,lines,corners}=input;
  const point=select(sets,lines,budget);
  if(!point) return null;
  const selected=ids(order(point.chosen));
  const baseline=control.slice(0,budget);
  const represented=rows=>sets.flat().filter(role=>rows.some(l=>l.membership[role]===1));
  const required=represented(point.chosen);
  const flags={order:false,threshold:false,lostRole:false,unstable:false};
  const nominal=ids(order(lines));
  const degrees=[point.metrics.degree];
  for(const sample of corners) {
    const test=select(sets,sample,budget);
    if(!test) return null;
    assert.deepEqual(ids(sample),ids(lines));
    degrees.push(test.metrics.degree);
    flags.order ||= different(nominal,ids(order(sample)));
    flags.threshold ||= sample.some((l,i)=>(l.score>.5)!==(lines[i].score>.5));
    flags.lostRole ||= required.some(r=>!represented(test.chosen).includes(r));
    flags.unstable ||= different(selected,ids(order(test.chosen)));
  }
  return {roles:baseline,point:selected,fallback:flags.unstable?baseline:selected,flags,
    sampledDegree:[Math.min(...degrees),Math.max(...degrees)]};
}
function assess(selected,lines,alternatives) {
  assert(alternatives.length&&new Set(selected).size===selected.length);
  const visible=selected.filter(id=>lines.some(l=>l.id===id&&Object.values(l.membership).includes(1)));
  const complete=alternatives.some(alt=>alt.every(id=>visible.includes(id)));
  const extra=Math.min(...alternatives.map(alt=>selected.filter(id=>!alt.includes(id)).length));
  return {selected,complete,extra};
}
function run() {
  const held=cases.filter(c=>c.split==='test'&&!c.disputed);
  const prepared=held.map(c=>({c,input:prepare(c)}));
  const results=budgets.map(budget=>{
    const rows=prepared.map(({c,input})=>{
      const output=choose(input,budget);
      const row={id:c.id,answerable:answers(c.after),sensitivity:output?.flags??null};
      if(!row.answerable) return row;
      assert(output&&c.alternatives.length,c.id);
      row.minimum=Math.min(...c.alternatives.map(a=>a.length));
      row.impossible=row.minimum>budget;
      row.sampledDegree=output.sampledDegree;
      for(const m of methods) {
        assert(output[m].length<=budget);
        row[m]=assess(output[m],input.lines,c.alternatives);
        assert(!row.impossible||!row[m].complete);
      }
      return row;
    });
    const scored=rows.filter(r=>r.answerable),n=scored.length;
    const rates=Object.fromEntries(methods.map(m=>{
      const k=scored.filter(r=>r[m].complete).length;
      return [m,{k,n,value:n?k/n:null,extra:scored.reduce((sum,r)=>sum+r[m].extra,0)}];
    }));
    const sensitivity=Object.fromEntries(['order','threshold','lostRole','unstable'].map(flag=>
      [flag,scored.filter(r=>r.sensitivity[flag]).length]));
    return {budget,n,impossible:scored.filter(r=>r.impossible).length,rates,sensitivity,rows};
  });
  return {primary,unit:'answerable test question',held:held.length,
    excludedConflicts:prepared.filter(r=>!r.input).length,results};
}
module.exports={prepare,choose,assess,run};
