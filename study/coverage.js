'use strict';
const ranking=require('../ranking');
const evidence=require('../ports');
const sanitize=require('../redact');
const {heldOut}=require('./corpus');
const packets=require('./evidence');

const roles={
  edge:['upstream','proxy','application'],relay:['upstream'],socket:['listen'],
  api:['requestScheme'],vault:['scheme'],challenge:['challenge'],
  search:['duration','limit'],upload:['duration','limit'],rpc:['limit','duration']
};
function measure(c,mode,noise) {
  const prefix=noise==='none'?'':[1,2,3].map(i=>
    (noise==='timed'?'12:00:0'+i+' ':'')+'INFO '+c.query+' check started\n').join('');
  const copies=[prefix+c.text];
  const question=c.query!=='port'?'words':c.family==='socket'?'listen':'compare';
  const ids=mode==='legacy'?ranking.top(copies,c.query,'expanded').map(r=>r.line):
    ranking.find(copies,c.query,'expanded',mode==='grouped'?'words':question).hits.map(r=>r.positions[0].line);
  const targets=c.targets.map(n=>n+(prefix?3:0));
  const missing=roles[c.family].filter((_,i)=>!ids.includes(targets[i]));
  const matches=targets.length-missing.length;
  return {hit:matches>0,complete:!missing.length,extra:ids.length-matches,missing};
}
function compare(mode,noise) {
  let hit=0,complete=0,extra=0;
  const gaps=[];
  for(const c of heldOut) {
    const row=measure(c,mode,noise);
    hit+=row.hit;
    complete+=row.complete;
    extra+=row.extra;
    if(!row.complete) gaps.push(c.family+' / '+row.missing.join('+'));
  }
  return {mode,noise,hit,complete,extra,gaps:gaps.join(',')};
}
function assess(p,mode='roles') {
  const files=sanitize(p.files.map(rows=>({text:rows.map(r=>r.text).join('\n')})),p.manual);
  const copies=files.map(f=>f.clean);
  const selected=mode==='legacy'?ranking.top(copies,'port','expanded'):
    ranking.find(copies,'port','expanded',mode==='grouped'?'words':p.question).hits
      .map(h=>({file:h.file,line:h.positions[0].line}));
  const missing=new Set(p.required);
  let extra=0;
  for(const {file,line} of selected) {
    const r=p.files[file][line-1];
    if(r.service!==p.family || !r.label || p.manual.some(value=>r.text.includes(value)) ||
      !missing.delete(r.label)) extra++;
  }
  const decision=evidence.verdict(files,p.question,ranking.find(copies,'port','expanded',p.question));
  const falseClaim=['equal','different','visible'].includes(decision) && decision!==p.expected;
  return {id:p.id,mode,expected:p.expected,decision,missing:[...missing].join(','),extra,falseClaim};
}
// The intervention is paired: compare the same incident under both selectors.
function paired(noise) {
  const wins=[],losses=[];
  let ties=0;
  for(const c of heldOut) {
    const control=measure(c,'grouped',noise).complete;
    const candidate=measure(c,'roles',noise).complete;
    if(control===candidate) ties++;
    else (candidate?wins:losses).push(c.family);
  }
  return {noise,wins:wins.join(','),losses:losses.join(','),ties};
}
function run() {
  const metrics=require('./metrics');
  console.table(metrics.decisions());
  console.table([metrics.retrieval('v0.7',true),metrics.retrieval('v0.8',true)]);
  const modes=['legacy','grouped','roles'];
  console.table(['none','repeat','timed'].flatMap(n=>modes.map(m=>compare(m,n))));
  console.table(['none','repeat','timed'].map(paired));
  const rows=packets.map(p=>assess(p));
  console.table(rows);
  console.table(modes.map(mode=>{
    const data=packets.map(p=>assess(p,mode));
    const available=data.filter(r=>['equal','different','visible'].includes(r.expected));
    return {mode,available:available.length,complete:available.filter(r=>!r.missing).length,
      extra:data.reduce((n,r)=>n+r.extra,0),missing:data.filter(r=>r.expected==='missing').length,
      hidden:data.filter(r=>r.expected==='hidden').length,review:data.filter(r=>r.expected==='review').length,
      falseClaims:data.filter(r=>r.falseClaim).length};
  }));
}
module.exports={compare,assess,paired,run};
