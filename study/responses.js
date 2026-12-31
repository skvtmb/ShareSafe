'use strict';
const assert=require('node:assert/strict');
const {isDeepStrictEqual:same}=require('node:util');
const {verify,hash,identity,blank,modes,random,audit}=require('./balanced');
const tasks=require('./reading');
const taskByName=new Map(tasks.map((c,i)=>[c.family,{...c,index:i}]));
const rate=(k,n)=>n?k/n:null;
function score(row,assigned,limit) {
  const {consent,outcome,seconds,lines,correct,missingRole}=row;
  const c=taskByName.get(row.family);
  assert(consent===true && Array.isArray(lines) && new Set(lines).size===lines.length);
  assert(lines.every(i=>Number.isInteger(i)&&i>=1&&i<=c.text.split('\n').length));
  const claim=outcome==='answer',abstain=outcome==='insufficient';
  if(claim||abstain) {
    assert(Number.isFinite(seconds)&&seconds>0&&seconds<=limit);
    if(claim) assert(typeof correct==='boolean' && missingRole===null && !(correct&&c.gap));
    else assert(correct===null && ['client','challenge','status','duration','limit'].includes(missingRole));
  } else {
    assert(correct===null && missingRole===null && lines.length===0);
    assert((outcome==='timeout'&&seconds===limit)||(['decline','skip'].includes(outcome)&&seconds===null));
  }
  const justified=c.targets.every(id=>lines.includes(id));
  const valid=claim?correct:abstain&&missingRole===c.gap;
  const success=!!(justified&&valid);
  // A hint cannot itself prove the absence of a field. Compare positive tasks only.
  const comparable=!c.gap && row.mode!=='original';
  return {mode:row.mode,kind:c.kind,format:c.format,index:c.index,outcome,seconds,success,
    insufficient:!!c.gap,correctAbstention:abstain&&success,wrongAbstention:abstain&&!valid,
    falseClaim:claim&&!correct,unsupported:valid&&!justified,
    hints:comparable?c.targets.every(i=>assigned.lines.includes(i)):null};
}
function summary(rows) {
  const n=rows.length,count=f=>rows.filter(f).length;
  const times=rows.map(r=>r.seconds).filter(s=>s!==null).sort((a,b)=>a-b);
  const t=times.length,success=count(r=>r.success);
  const hintRows=rows.filter(r=>r.hints!==null);
  return {tasks:n,success,rate:rate(success,n),timed:t,
    medianSeconds:t?(times[Math.floor(t/2)]+times[Math.floor((t-1)/2)])/2:null,
    insufficient:count(r=>r.insufficient),correctAbstentions:count(r=>r.correctAbstention),
    wrongAbstentions:count(r=>r.wrongAbstention),falseClaims:count(r=>r.falseClaim),
    unsupported:count(r=>r.unsupported),declines:count(r=>r.outcome==='decline'),
    skips:count(r=>r.outcome==='skip'),timeouts:count(r=>r.outcome==='timeout'),
    hintComparison:{eligible:hintRows.length,both:count(r=>r.hints&&r.success),
      hintsOnly:count(r=>r.hints&&!r.success),humanOnly:count(r=>r.hints===false&&r.success),
      neither:count(r=>r.hints===false&&!r.success)}};
}
function contrast(people,seed) {
  const n=people.length;
  const pairs=people.map(rows=>['roles','grouped'].map(mode=>rows.filter(r=>r.mode===mode)));
  const differences=pairs.map(([a,b])=>summary(a).rate-summary(b).rate);
  const gain=rate(differences.reduce((x,y)=>x+y,0),n);
  const sd=n>1?Math.sqrt(differences.reduce((s,d)=>s+(d-gain)**2,0)/(n-1)):null;
  const report={gain,sd,discordance:rate(differences.filter(d=>d!==0).length,n),
    people95:null,peopleAndFamilies95:null,validJointDraws:0};
  if(n<6) return report;
  const pick=random(seed),fixed=[],joint=[];
  for(let b=0;b<2000;b++) {
    // All observations of a sampled person stay together. For the sensitivity
    // analysis, independently draw family counts shared by both arms.
    const weights=new Array(tasks.length).fill(0);
    for(let i=0;i<tasks.length;i++) weights[pick(tasks.length)]++;
    let total=0;
    const k=[0,0],den=[0,0];
    for(let i=0;i<n;i++) {
      const j=pick(n);
      total+=differences[j];
      for(let arm=0;arm<2;arm++) for(const r of pairs[j][arm]) {
        den[arm]+=weights[r.index];
        if(r.success) k[arm]+=weights[r.index];
      }
    }
    fixed.push(total/n);
    if(den.every(Boolean)) joint.push(k[0]/den[0]-k[1]/den[1]);
  }
  function bounds(a) {
    a.sort((x,y)=>x-y);
    return [a[Math.ceil(.025*a.length)-1],a[Math.ceil(.975*a.length)-1]];
  }
  report.people95=bounds(fixed);
  report.validJointDraws=joint.length;
  if(joint.length===2000) report.peopleAndFamilies95=bounds(joint);
  return report;
}
function outcomes(m,session) {
  verify(m);
  assert.equal(session.manifest,hash(JSON.stringify(m)),'Wrong manifest');
  assert.equal(typeof session.disclosure,'boolean');
  if(session.disclosure) return {study:m.study,stopped:true,decision:'stop-disclosure'};
  const byCode=new Map();
  for(const row of session.rows) {
    if(!byCode.has(row.code)) byCode.set(row.code,[]);
    byCode.get(row.code).push(row);
  }
  const people=[],active=[];
  for(const [code,rows] of byCode) {
    const expected=m.schedule.filter(r=>r.code===code);
    assert(expected.length&&same(expected.map(identity),rows.map(identity)),'Invalid schedule');
    if(rows.every(r=>same(r,{...identity(r),...blank}))) continue;
    people.push(rows.map((r,i)=>score(r,expected[i],m.config.limitSeconds)));
    active.push(...expected);
  }
  const rows=people.flat();
  const groups=list=>Object.fromEntries(modes.map(mode=>[mode,summary(list.filter(r=>r.mode===mode))]));
  const breakdown=field=>Object.fromEntries([...new Set(tasks.map(c=>c[field]))].map(key=>
    [key,groups(rows.filter(r=>r[field]===key))]));
  const byMode=groups(rows),primary=contrast(people,m.config.seed);
  const {roles,grouped}=byMode;
  primary.medianDelay=roles.timed&&grouped.timed?roles.medianSeconds-grouped.medianSeconds:null;
  const {phase,participants,minGain,maxDelay}=m.config;
  const balanced=audit(active);
  const eligible=phase==='main' && people.length===participants && balanced.min===balanced.max &&
    primary.medianDelay!==null && primary.medianDelay<=maxDelay &&
    [primary.people95,primary.peopleAndFamilies95].every(ci=>ci&&ci[0]>minGain&&ci[1]>ci[0]);
  return {study:m.study,phase,simulatedTraining:m.simulated,planned:participants,participants:people.length,
    notIncluded:participants-people.length,minGain,maxDelay,limitSeconds:m.config.limitSeconds,
    byMode,byQuestion:breakdown('kind'),byFormat:breakdown('format'),rolesMinusGrouped:primary,
    balance:balanced,decision:eligible?'review-evidence':'keep-current'};
}
module.exports={score,summary,contrast,outcomes};
