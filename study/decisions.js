'use strict';
const assert=require('node:assert/strict');
const cases=require('./decision-set');
const sanitize=require('../redact');
const incident=require('../context');
const rank=require('../ranking');
const ports=require('../ports');
const answers=x=>!['review','hidden','missing'].includes(x);
function validate(data) {
  const splits=new Map(),ids=new Set();
  for(const c of data) {
    assert(c.id && ['client','challenge','duration','compare'].includes(c.question));
    assert(c.files.length && c.format && typeof c.disputed==='boolean');
    assert(!ids.has(c.id));ids.add(c.id);
    assert(['dev','tune','test'].includes(c.split)&&['shared','local'].includes(c.scope));
    const signature=c.files.map(f=>f.text.toLowerCase().replace(/\d+/g,'#').replace(/\s+/g,' ')).sort().join('|');
    for(const key of [c.family,c.template,signature]) {
      assert(key && (!splits.has(key)||splits.get(key)===c.split),'Split overlap');
      splits.set(key,c.split);
    }
    for(const state of [c.before,c.after])
      assert(/^(review|hidden|missing|equal|different|scheme:\w+|(?:over|under|equalTime):[\d.]+)$/.test(state),'Invalid key');
    if(answers(c.before)) {
      const match={client:/^scheme:/,challenge:/^scheme:/,compare:/^(equal|different)$/,duration:/^(over|under|equalTime):/};
      assert(match[c.question].test(c.before));
    }
    assert.equal(answers(c.before),!!c.alternatives.length);
    assert(!c.forbidden || (c.before==='review'&&c.after==='review'));
    assert.equal(c.after,c.manual.length?'hidden':c.before);
    for(const lines of c.alternatives) {
      assert(new Set(lines).size===(c.question==='compare'?4:2));
      for(const pos of lines) {
        const [file,line]=pos.split(':').map(Number);
        assert(c.files[file-1]?.text.split('\n')[line-1]);
      }
    }
    for(const s of c.secrets) assert(c.files.some(f=>f.text.includes(s)));
  }
}
function decide(c,policy='confirm') {
  const files=sanitize(c.files,c.manual);
  for(const value of c.secrets) assert(!files.some(f=>f.clean.includes(value)),c.id);
  let result,hits;
  if(c.question==='compare') {
    const plan=rank.find(files.map(f=>f.clean),'port','expanded','compare');
    result=ports.verdict(files,'compare',plan);
    hits=plan.hits.concat(plan.extra||[]);
  } else {
    const x=incident(files,c.question,0,policy==='global'||(policy==='confirm'&&c.scope==='shared'));
    result=[x.state,x.scheme??x.delta].filter(v=>v!=null).join(':');
    hits=x.hits;
  }
  const lines=hits.flatMap(h=>h.positions.map(p=>(h.file+1)+':'+p.line));
  const evidence=c.alternatives.some(set=>set.every(p=>lines.includes(p)));
  return {id:c.id,family:c.family,format:c.format,question:c.question,before:c.before,expected:c.after,
    intentional:!!c.manual.length,actual:result,evidence,forbidden:c.forbidden};
}
module.exports={cases,answers,validate,decide};

const baseline=require('./baseline-1.0.json');
function summarize(rows) {
  function rate(part,total=rows) {
    const n=total.length,k=total.filter(part).length;
    return {k,n,value:n?k/n:null};
  }
  const known=rows.filter(r=>answers(r.expected));
  const unknown=rows.filter(r=>!answers(r.expected));
  const claims=rows.filter(r=>answers(r.actual));
  const original=rows.filter(r=>answers(r.before));
  const correct=r=>r.expected===r.actual&&r.evidence;
  const matrix={};
  for(const r of rows) {
    const key=r.expected.split(':')[0],actual=r.actual.split(':')[0];
    const row=matrix[key]??={};
    row[actual]=(row[actual]||0)+1;
  }
  return {questions:rows.length,matrix,rates:{
    unsupported:rate(r=>answers(r.actual),unknown),justified:rate(correct,known),
    errorAmongClaims:rate(r=>!correct(r),claims),coverage:rate(r=>answers(r.actual)),
    exactAbstention:rate(r=>r.actual===r.expected,unknown),
    loss:rate(r=>!answers(r.expected),original),
    intentionalLoss:rate(r=>!answers(r.expected)&&r.intentional,original),
    unexpectedLoss:rate(r=>!answers(r.expected)&&!r.intentional,original)
  }};
}
function breakdown(rows) {
  const groups=field=>Object.fromEntries([...new Set(rows.map(r=>r[field]))].map(k=>
    [k,summarize(rows.filter(r=>r[field]===k))]));
  const total=summarize(rows),families=Object.values(groups('family'));
  const macro={};
  for(const name of Object.keys(total.rates)) {
    const values=families.map(f=>f.rates[name].value).filter(v=>v!==null);
    macro[name]={families:values.length,mean:values.length?values.reduce((a,b)=>a+b)/values.length:null};
  }
  return {total,macro,questions:groups('question'),formats:groups('format')};
}
function report() {
  const hash=require('node:crypto').createHash('sha256').update(require('node:fs').readFileSync(require.resolve('./decision-set'))).digest('hex');
  assert.equal(hash,baseline.dataset);
  validate(cases);
  const rows=cases.map(c=>decide(c));
  for(const c of cases.filter(c=>c.manual.length)) {
    const source=decide({...c,manual:[],secrets:c.secrets.filter(s=>!c.manual.includes(s))});
    assert(source.actual===c.before && source.evidence,c.id+' original');
  }
  const old=rows.map((r,i)=>{
    const [id,actual,evidence]=baseline.results[i];
    assert.equal(r.id,id);
    return {...r,actual,evidence};
  });
  const held=new Set(cases.filter(c=>c.split==='test'&&!c.disputed).map(c=>c.id));
  const test=list=>list.filter(r=>held.has(r.id));
  const policies={};
  for(const [name,list] of Object.entries({v100:old,local:cases.map(c=>decide(c,'local')),confirm:rows})) {
    policies[name]=breakdown(test(list));
  }
  for(const r of rows) {
    assert.equal(r.actual,r.expected,r.id);
    if(answers(r.actual)) assert(r.evidence&&!r.forbidden,r.id);
  }
  return {dataset:hash,baseline:baseline.version,policies,rows,
    excluded:cases.filter(c=>c.disputed).map(c=>c.id)};
}
Object.assign(module.exports,{report,summarize,breakdown});
if(require.main===module) console.log(JSON.stringify(report(),null,2));
