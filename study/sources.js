'use strict';
const assert=require('node:assert/strict');
const sanitize=require('../redact');
const incident=require('../context');
const d=require('./decisions');
const {scenarios}=require('./source-set');

function evaluate(c,choice,parser=incident) {
  const {blocks,mask,variant,question}=c;
  const files=sanitize(blocks.map(text=>({text})),mask);
  for(const f of files) f.unknownSource=variant!=='separate';
  const x=parser(files,question,0,choice==='yes');
  const actual=[x.state,x.scheme??x.delta].filter(v=>v!=null).join(':');
  const evidence=x.hits.length===2&&x.hits.every(h=>{
    const line=h.positions[0].line;
    return blocks.length===2?line===1:line===1||line===(variant==='restart'?3:2);
  })&&new Set(x.hits.map(h=>h.file+':'+h.positions[0].line)).size===2;
  return {actual,evidence,reason:d.answers(actual)?null:x.state==='review'&&x.trace?
    (choice==='no'?'declined':'unconfirmed'):x.state};
}
function label(c) {
  assert.equal(c.forbidden,c.operations[0]!==c.operations[1]);
  assert.equal(c.forbidden&&!c.mask.length&&!c.autoHidden,c.expected==='review');
  assert.equal(c.autoHidden||c.mask.length>0,c.expected==='hidden');
  return [c.family,c.variant,c.forbidden?'apart':'same'].join('/');
}
function baseline(parser) {
  return Object.fromEntries(scenarios().map(c=>[label(c),{
    yes:evaluate(c,'yes',parser),unknown:evaluate(c,'unknown',parser)}]));
}
module.exports={evaluate,baseline,label};

function summarize(rows) {
  function rate(group,test) {
    const n=group.length,k=group.filter(test).length;
    return {k,n,value:n?k/n:null};
  }
  const claims=r=>d.answers(r.actual);
  return {
    falseLinks:rate(rows.filter(r=>r.forbidden),claims),
    justified:rate(rows.filter(r=>d.answers(r.expected)),r=>r.actual===r.expected&&r.evidence),
    abstained:rate(rows,r=>!claims(r)),
    unsupported:rate(rows.filter(r=>!d.answers(r.expected)),claims)
  };
}
function report() {
  const control=require('./control-1.4.json');
  const prior=control.results;
  const held=d.cases.filter(c=>c.split==='test'&&!c.disputed);
  const policies={};
  for(const policy of ['local','confirm','global','oneError']) {
    const rows=held.map(c=>d.decide(c,policy==='oneError'?(c.id==='ledger-local'?'global':'confirm'):policy));
    const {unsupported,justified,errorAmongClaims,coverage}=d.summarize(rows).rates;
    policies[policy]={unsupported,justified,errorAmongClaims,coverage};
  }
  const groups={};
  const rows=scenarios();
  assert.equal(require('node:crypto').createHash('sha256').update(JSON.stringify(rows)).digest('hex'),
    control.dataset,'SS-60 input or label drift');
  assert.deepEqual(Object.keys(prior),rows.map(label));
  for(const c of rows) {
    const key=label(c);
    const group=groups[c.family]??={split:c.split,variants:[]};
    const runs={};
    for(const mode of ['unknown','correct','always','oneError']) {
      const wrong=mode==='oneError'&&key==='ledger/paste/apart';
      const choice=mode==='unknown'?'unknown':mode==='always'||wrong||!c.forbidden?'yes':'no';
      const before=prior[key][choice==='yes'?'yes':'unknown'];
      const after=evaluate(c,choice);
      runs[mode]={choice,before,after};
      if(mode==='correct') {
        assert.equal(after.actual,c.expected,key);
        if(d.answers(c.expected)) assert(after.evidence,key);
      }
    }
    group.variants.push({variant:c.variant,forbidden:c.forbidden,expected:c.expected,runs});
  }
  const summaries={};
  for(const [family,group] of Object.entries(groups)) {
    const rates={};
    for(const mode of ['unknown','correct','always','oneError']) {
      rates[mode]={};
      for(const stage of ['before','after']) rates[mode][stage]=summarize(group.variants.map(r=>({
        expected:r.expected,forbidden:r.forbidden,...r.runs[mode][stage]
      })));
    }
    summaries[family]=rates;
  }
  return {control:'1.4.0',controlSource:control.source,unit:'scenario within family',uncertainty:'Repeated variants, descriptive counts only',
    policies,groups,summaries};
}
Object.assign(module.exports,{report,summarize});
