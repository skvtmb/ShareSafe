'use strict';
const ranking=require('../ranking');
const ports=require('../ports');
const incident=require('../context');
const {train,regression}=require('./scenarios');

const required={bind:['listen'],route:['proxy'],compare:['application','upstream','proxy'],
  client:['client'],challenge:['challenge'],duration:['duration','limit']};

function features(c) {
  const weights=ranking.expand({[c.query]:1});
  return c.text.split('\n').map((text,index)=>{
    const role=ports.role(text.trim()) ||
      (/^authorization:/i.test(text)?'client':/^www-authenticate:/i.test(text)?'challenge':
        /^request_timeout=/i.test(text)?'limit':/^request_duration=/i.test(text)?'duration':
        /401/.test(text)?'status':'other');
    const term=text.toLowerCase().match(/[a-z_]+/g)?.slice(0,2).join(' ');
    const key=[c.kind,c.format,role,term].join('/');
    return {line:index+1,role,key,score:ranking.score(text,weights)};
  });
}
function template(simulate=false) {
  return train.flatMap(c=>c.text.split('\n').map((text,i)=>({
    family:c.family,question:c.question,line:i+1,text,
    feedback:simulate?(c.targets.includes(i+1)?1:-1):null
  })));
}
function votes(rows) {
  const seen=new Set(),out=[];
  for(const {family,line,feedback} of rows) {
    const c=train.find(t=>t.family===family);
    const id=family+':'+line;
    if(!c||!Number.isInteger(line)||line<1||line>c.text.split('\n').length||
      seen.has(id)||![null,-1,0,1].includes(feedback)) throw Error('Invalid or non-training vote');
    seen.add(id);
    out.push({family,line,feedback});
  }
  return out;
}
function fit(rows) {
  const stats=new Map();
  for(const {family,line,feedback} of votes(rows)) {
    if(feedback===null) continue;
    const c=train.find(t=>t.family===family);
    const {key}=features(c)[line-1];
    if(!stats.has(key)) stats.set(key,[0,0,0]);
    stats.get(key)[feedback+1]++;
  }
  return stats;
}
function value(counts,method) {
  if(!counts) return 0;
  const [negative,neutral,positive]=counts;
  if(method==='majority') return positive>negative+neutral?1:negative>positive+neutral?-1:0;
  return (positive-negative)/(positive+neutral+negative);
}
function baseline(c,mode) {
  if(mode==='original') return [];
  if(mode==='exact'||mode==='expanded') return ranking.top([c.text],c.query,mode).map(h=>h.line);
  const hits=mode==='grouped'||c.query==='port'?
    ranking.find([c.text],c.query,'expanded',mode==='grouped'?'words':c.kind==='bind'?'listen':'compare').hits:
    incident([{text:c.text,clean:c.text}],c.kind).hits;
  return hits.map(h=>h.positions[0].line);
}
function select(c,mode,model,params) {
  if(!['context','ties','majority'].includes(mode)) return baseline(c,mode);
  const base=baseline(c,'roles');
  const candidates=features(c);
  if(!params?.unconditional && !candidates.some(h=>model.has(h.key))) return base;
  for(const h of candidates) h.f=value(model.get(h.key),mode);
  if(mode==='ties') {
    // Reorder only occupied positions with the same role and original score.
    const result=base.slice(),buckets=new Map();
    for(const [i,line] of base.entries()) {
      const h=candidates[line-1],key=h.role+':'+h.score;
      if(!buckets.has(key)) buckets.set(key,[]);
      buckets.get(key).push(i);
    }
    for(const positions of buckets.values()) {
      const ids=positions.map(i=>base[i]).sort((a,b)=>candidates[b-1].f-candidates[a-1].f);
      positions.forEach((i,j)=>{result[i]=ids[j];});
    }
    return result;
  }
  // Score only existing role-aware candidates. Never filter the last
  // representative of a required role, even at the strict threshold.
  const pool=base.map(line=>candidates[line-1]);
  const kept=new Set();
  for(const h of pool) {
    h.adjusted=Math.max(0,Math.min(1,h.score*(1+params.lambda*h.f)));
    if(required[c.kind].includes(h.role) && !kept.has(h.role)) {
      kept.add(h.role);
      h.protected=true;
    }
  }
  return pool.filter(h=>h.protected||h.adjusted>params.alpha)
    .sort((a,b)=>Number(!!b.protected)-Number(!!a.protected)||b.adjusted-a.adjusted)
    .map(h=>h.line);
}
function quality(c,ids) {
  const hits=ids.filter(i=>c.targets.includes(i)).length;
  return {complete:Number(hits===c.targets.length),extra:ids.length-hits};
}
function evaluate(set,getIds) {
  let complete=0,extra=0;
  const misses=[];
  for(const c of set) {
    const q=quality(c,getIds(c));
    complete+=q.complete;
    extra+=q.extra;
    if(!q.complete) misses.push(c.family);
  }
  return {cases:set.length,complete,extra,misses};
}
function tune(rows) {
  const cleaned=votes(rows);
  const folds=new Map(train.map(c=>[c.family,fit(cleaned.filter(v=>v.family!==c.family))]));
  const grid=[];
  for(const alpha of [.5,.3,.7]) for(const lambda of [0,.25,.5]) {
    const result=evaluate(train,c=>select(c,'context',folds.get(c.family),{alpha,lambda}));
    grid.push({alpha,lambda,...result});
  }
  // Stable grid order favors the original threshold and the smallest correction.
  const best=grid.slice().sort((a,b)=>b.complete-a.complete||a.extra-b.extra)[0];
  const model=fit(cleaned);
  return {grid,model,params:{alpha:best.alpha,lambda:best.lambda},
    counts:{negative:cleaned.filter(v=>v.feedback===-1).length,neutral:cleaned.filter(v=>v.feedback===0).length,
      positive:cleaned.filter(v=>v.feedback===1).length,missing:template().length-cleaned.filter(v=>v.feedback!==null).length}};
}
function run(rows,simulated) {
  const {grid,model,params,counts}=tune(rows);
  const legacy=require('./experiment');
  const term=legacy.fit(votes(rows),train);
  const checks=['expanded','term','grouped','roles','ties','context','majority'].map(mode=>({
    mode,...evaluate(regression,c=>mode==='term'?legacy.hints(c,'feedback',term):select(c,mode,model,params))
  }));
  // Predefined sensitivity comparison, never used to choose parameters.
  const sensitivity=['context','majority'].map(mode=>({
    mode,alpha:.5,lambda:.5,...evaluate(regression,c=>select(c,mode,model,{alpha:.5,lambda:.5}))
  }));
  return {simulated,params,counts,grid,checks,sensitivity,votes:Object.fromEntries(model)};
}
module.exports={features,template,votes,fit,select,tune,run};
