'use strict';
// SS-52. Small synthetic candidate sets only. Never infer service identity from a score.
const assert=require('node:assert/strict');
const rank=require('../ranking');
const ports=require('../ports');
const incident=require('../context');
const clean=require('../redact');
const {cases,answers}=require('./decisions');

function evaluate(sets,lines) {
  if(!sets?.length) return null;
  if(new Set(lines.map(l=>l.source)).size>1 || lines.some(l=>l.conflict)) return null;
  assert.equal(new Set(lines.map(l=>l.id)).size,lines.length);
  for(const l of lines) {
    assert(l.source && l.score>=0 && l.score<=1);
    // Each supported line can supply one role. Do not count it twice.
    assert(Object.values(l.membership).filter(x=>x>0).length<=1);
    assert(Object.values(l.membership).every(x=>x>=0 && x<=1));
  }
  const metrics=sets.map(roles=>{
    assert(roles.length && new Set(roles).size===roles.length);
    const weights=roles.map(role=>Math.max(0,...lines.map(l=>Math.min(l.score,l.membership[role]||0))));
    const covered=roles.filter(r=>lines.some(l=>l.membership[r]===1)).length;
    return {degree:Math.min(...weights),complete:covered===roles.length,covered};
  });
  return {degree:Math.max(...metrics.map(m=>m.degree)),complete:metrics.some(m=>m.complete),
    covered:Math.max(...metrics.map(m=>m.covered)),
    dictionaryGaps:lines.filter(l=>!l.score&&Object.values(l.membership).includes(1)).map(l=>l.id)};
}
function select(sets,lines,budget=3) {
  if(!evaluate(sets,lines)) return null;
  const roles=new Set(sets.flat());
  const candidates=lines.filter(l=>l.score>.5 || [...roles].some(r=>l.membership[r]===1));
  let best;
  function visit(chosen,start) {
    const m=evaluate(sets,chosen);
    // Never trade a complete set for a higher lexical score.
    const key=[Number(m.complete),m.degree,m.complete?0:m.covered,-chosen.length];
    if(!best || key.some((v,i)=>v>best.key[i]&&key.slice(0,i).every((x,j)=>x===best.key[j])))
      best={key,chosen,metrics:m};
    if(chosen.length<budget)
      for(let i=start;i<candidates.length;i++) visit([...chosen,candidates[i]],i+1);
  }
  visit([],0);
  return best;
}
const triples=['upstream','proxy','application'];
function compare(c) {
  const files=clean(c.files,c.manual);
  const gateway=c.question==='compare';
  const timing=c.question==='duration';
  const query=gateway?'port':timing?'timeout':'authorization';
  const sets=[gateway?triples:timing?['duration','limit']:[c.question,'status']];
  const plan=gateway?rank.find(files.map(f=>f.clean),query,'expanded','compare'):
    incident(files,c.question,0,c.scope==='shared');
  const state=gateway?ports.verdict(files,'compare',plan):plan.state;
  if(state==='review') return {id:c.id,state,degree:null};
  // Respect the same parser and request scope as the production selector.
  const key=h=>(h.file+1)+':'+h.positions[0].line;
  const recognized=new Map(plan.hits.map(h=>[key(h),h.role]));
  const weights=rank.expand({[query]:1});
  const lines=files.flatMap((f,i)=>f.clean.split('\n').map((text,j)=>{
    const id=(i+1)+':'+(j+1);
    const role=gateway?ports.role(text.trim()):recognized.get(id);
    return {id,source:c.id,score:rank.score(text,weights),membership:role?{[role]:1}:{}};
  }));
  const selected=select(sets,lines);
  const hostname=plan.extra?key(plan.extra):null;
  function check(ids) {
    const all=hostname?[...ids,hostname]:ids;
    // A word match on PORT: [REDACTED] still points to the expected line.
    // Require a recognizable role at that coordinate as well.
    const visible=lines.filter(l=>all.includes(l.id)&&Object.keys(l.membership).length);
    const complete=evaluate(sets,visible).complete &&
      c.alternatives.some(alt=>alt.every(id=>visible.some(l=>l.id===id)));
    return {ids,complete,extra:ids.filter(id=>!lines.some(l=>l.id===id&&sets.flat().some(r=>l.membership[r]===1))).length};
  }
  const base=check(plan.hits.map(key)),fuzzy=check(selected.chosen.map(l=>l.id));
  const answerable=answers(c.after);
  assert(base.ids.length<=3 && fuzzy.ids.length<=3);
  assert.equal(base.complete,answerable,c.id);
  assert.equal(fuzzy.complete,answerable,c.id);
  return {id:c.id,state,answerable,hostname,needsMore:c.alternatives.length>0&&c.alternatives.every(a=>a.length>3),
    base,fuzzy,degree:selected.metrics.degree,dictionaryGaps:selected.metrics.dictionaryGaps};
}
function run() {
  const rows=cases.filter(c=>c.split==='test'&&!c.disputed).map(compare);
  const scored=rows.filter(r=>r.answerable);
  const totals=method=>({extraIncludingIncomplete:rows.reduce((n,r)=>n+(r[method]?.extra||0),0),complete:scored.filter(r=>r[method].complete).length,
    extra:scored.reduce((n,r)=>n+r[method].extra,0)});
  return {cases:rows.length,review:rows.filter(r=>r.state==='review').length,
    answerable:scored.length,needsMore:scored.filter(r=>r.needsMore).length,
    base:totals('base'),fuzzy:totals('fuzzy'),rows};
}
module.exports={evaluate,select,run};
