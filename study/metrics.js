'use strict';
// All inputs are labeled fictional fixtures. Never assign risk scores to pasted logs.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const sanitize=require('../redact');
const zip=require('../zip');
const context=require('../context');
const ranking=require('../ranking');
const {heldOut}=require('./corpus');
const cases=require('./context-cases');

const ratio=(a,b)=>b?a/b:null;
function detector(corpus) {
  let tp=0,fp=0,fn=0;
  for(const c of corpus) {
    // Exact boundaries. Explicit manual instructions are not detector predictions.
    const expected=c.files.map(f=>f.ranges.filter(r=>r.field!=='manual'));
    sanitize(c.files).forEach(({spans},i)=>{
      const matches=spans.filter(s=>expected[i].some(r=>s.start===r.start && s.end===r.end)).length;
      tp+=matches;fp+=spans.length-matches;fn+=expected[i].length-matches;
    });
  }
  return {tp,fp,fn,precision:ratio(tp,tp+fp),recall:ratio(tp,tp+fn),f1:ratio(2*tp,2*tp+fp+fn)};
}
// The question is specified by the task, never inferred from target positions.
const questions={search:'duration',upload:'duration',api:'client',challenge:'challenge'};
function retrieval(mode,noise) {
  const rows=heldOut.map(c=>{
    const prefix=noise?('INFO '+c.query+' check started\n').repeat(3):'';
    const files=sanitize([{text:prefix+c.text}]);
    const q=questions[c.family];
    const question=c.query!=='port'?'words':c.family==='socket'?'listen':'compare';
    let hits;
    if(mode==='v0.8' && q) hits=context(files,q).hits;
    else hits=ranking.find(files.map(f=>f.clean),c.query,'expanded',question).hits;
    const ids=hits.map(h=>h.positions[0].line-(noise?3:0));
    const relevant=ids.filter(i=>c.targets.includes(i)).length;
    return {p:relevant/3,r:relevant/c.targets.length,complete:relevant===c.targets.length,
      extra:ids.length-relevant,missing:c.targets.filter(i=>!ids.includes(i))};
  });
  const sum=k=>rows.reduce((n,r)=>n+Number(r[k]),0);
  return {mode,noise,cases:rows.length,p3:ratio(sum('p'),rows.length),recall3:ratio(sum('r'),rows.length),
    complete:sum('complete'),extra:sum('extra'),failed:rows.flatMap((r,i)=>r.missing.length?[heldOut[i].family]:[]).join(',')};
}

// Illustrative equivalence classes only. No population or identity inference.
function equivalence(records,fields) {
  const sizes=new Map();
  for(const row of records) {
    const key=JSON.stringify(fields.map(f=>row[f]));
    sizes.set(key,(sizes.get(key)||0)+1);
  }
  const counts=[...sizes.values()];
  return {fields:fields.join('+'),n:records.length,k:counts.length?Math.min(...counts):null,
    uniqueShare:ratio(counts.filter(n=>n===1).length,records.length)};
}

const names={kind:'names',paths:true,names:['Casey Example']};
const packets=[
  {id:'joint',manual:[names],files:[
    'service: east.example.org\nAuthorization: Bearer OPAQUE_A91X\nWWW-Authenticate: Basic realm="ZONE_B73Q"\nstatus=401\nuser: Casey Example',
    'service: west.example.org\nat /Users/casey/project/main.go:42\nrequest_duration=1350ms\nrequest_timeout=1s',
    'service: east.example.org\nat /home/casey/src/main.go:42'
  ],secrets:['east.example.org','west.example.org','OPAQUE_A91X','ZONE_B73Q','Casey Example','casey'],
    fragments:['east.example','west.example','OPAQUE','A91X','ZONE','B73Q','Example\n'],facts:[
      [0,'Authorization: Bearer [REDACTED]'],[0,'WWW-Authenticate: Basic [REDACTED]'],[0,'status=401'],
      [1,'main.go:42'],[1,'request_duration=1350ms'],[1,'request_timeout=1s']
    ],links:[[0,1,false],[0,2,true]]},
  {id:'intentional',manual:['250ms'],files:['request_duration=250ms\nrequest_timeout=2s\npassword: LOCAL_C39P'],
    secrets:['LOCAL_C39P','250ms'],fragments:['LOCAL','C39P'],facts:[[0,'request_timeout=2s']],removed:[[0,'request_duration=250ms']]},
  {id:'empty',manual:[],files:['token: HIDDEN_D64K'],secrets:['HIDDEN_D64K'],fragments:['HIDDEN','D64K'],facts:[]}
];
function audit(p,texts) {
  const outputs=texts.join('\n');
  const full=p.secrets.filter(s=>outputs.includes(s)).length;
  // Remove complete matches before counting residual canary fragments.
  const remaining=p.secrets.reduce((s,v)=>s.replaceAll(v,''),outputs);
  const partial=p.fragments.filter(s=>remaining.includes(s)).length;
  const lost=p.facts.filter(([i,s])=>!texts[i].includes(s)).length;
  const alias=i=>/^service: (\S+)/m.exec(texts[i])?.[1];
  const links=(p.links||[]).filter(([a,b,same])=>!alias(a)||!alias(b)||(alias(a)===alias(b))!==same).length;
  const intended=(p.removed||[]).filter(([i,s])=>!texts[i].includes(s)).length;
  return {full,partial,lost,links,intended,C:ratio(p.facts.length-lost,p.facts.length),K:p.facts.length?Number(!lost&&!links):null};
}
async function exportsReport() {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sharesafe-metrics-'));
  const archive=path.join(dir,'check.zip'),rows=[];
  try {
    for(const p of packets) {
      const files=sanitize(p.files.map(text=>({text})),p.manual);
      fs.writeFileSync(archive,Buffer.from(await zip(files).arrayBuffer()));
      const unzip=(...args)=>execFileSync('unzip',args,{encoding:'utf8',stdio:'pipe'});
      const md=zip.markdownText(files);
      const blocks=md.split('\n\n## ');
      if(blocks.length!==files.length || unzip('-Z1',archive)!==files.map(f=>f.output+'\n').join(''))
        throw Error(p.id+' export structure');
      for(const [channel,texts] of Object.entries({copy:files.map(f=>f.clean),markdown:blocks,
          zip:files.map(f=>unzip('-p',archive,f.output))})) {
        rows.push({id:p.id,channel,...audit(p,texts)});
      }
    }
    return rows;
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
}
function fails(row) {
  return !!(row.full || row.partial || row.lost || row.links);
}
function decisions() {
  return cases.map(c=>{
    const result=context(sanitize(c.files,c.manual),c.question,c.selection,c.shared);
    const ok=result.state===c.state && (result.scheme??result.delta??null)===(c.value??null);
    return {id:c.id,question:c.question,expected:c.state,observed:result.state,ok};
  });
}
async function run(json=false) {
  const experiment=require('./experiment');
  const population=[['A','day'],['A','day'],['A','night'],['B','day'],['B','night'],['B','night']]
    .map(([team,shift])=>({team,shift}));
  const checks=decisions(),rows=await exportsReport();
  const report={
    detector:[detector(require('../tests/fixtures/incidents'))],
    retrieval:[false,true].flatMap(noise=>['v0.7','v0.8'].map(m=>retrieval(m,noise))),
    simulatedFeedback:experiment.benchmark(experiment.fit(experiment.simulate())),
    syntheticEquivalence:[['team'],['team','shift']].map(fields=>equivalence(population,fields)),
    decisions:checks,exports:rows
  };
  if(json) console.log(JSON.stringify(report,null,2));
  else for(const [name,table] of Object.entries(report)) {
    console.log(name);
    console.table(table);
  }
  if(checks.some(r=>!r.ok)||rows.some(fails))
    throw Error('Unexpected outcome on fictional controls');
}
module.exports={fails,ratio,detector,retrieval,equivalence,audit,packets,exportsReport,decisions,run};
if(require.main===module) run().catch(()=>{console.error('Metrics check failed');process.exitCode=1;});
