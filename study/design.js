'use strict';
// Dry run only. Never accept forms or participant files in the release report.
const legacy=require('./trial');
const {plan,audit,identity,hash}=require('./balanced');
const {outcomes}=require('./responses');
const {tau}=require('./agreement');
const tasks=require('./reading');
const config={phase:'pilot',participants:30,seed:42,limitSeconds:120,minGain:.1,maxDelay:10};
function rehearsal(m) {
  return {manifest:hash(JSON.stringify(m)),disclosure:false,rows:m.schedule.map(r=>{
    const c=tasks.find(t=>t.family===r.family);
    // Rotate scripted outcomes by position and code, independently of hints.
    const k=(r.task+Number(r.code.slice(1)))%11;
    const base={...identity(r),consent:true,correct:null,lines:[],missingRole:null};
    if(k<3) return {...base,outcome:['skip','decline','timeout'][k],seconds:k===2?m.config.limitSeconds:null};
    const answer={...base,lines:k===3?[]:c.targets,seconds:Math.min(10+k,m.config.limitSeconds)};
    if(c.gap && k!==4) return {...answer,outcome:'insufficient',missingRole:c.gap};
    return {...answer,outcome:'answer',correct:k!==4};
  })};
}
function design() {
  const m=plan(config,null,true);
  const old=legacy.plan(config,null,true);
  const session=rehearsal(m);
  const full=outcomes(m,session);
  const dropout=outcomes(m,{...session,rows:session.rows.filter(r=>r.code!=='W001')});
  return {synthetic:true,fieldResults:null,independentAgreement:null,config,
    cyclic:audit(old.schedule),balanced:full.balance,firstBlock:audit(m.schedule.slice(0,6*tasks.length)),
    withoutOne:dropout.balance,
    rankControls:{same:tau([0,1,2],[0,1,2]),reverse:tau([0,1,2],[2,1,0]),
      ties:tau([0,1,1,2],[0,1,2,2]),constant:tau([1,1,1],[0,1,2])},
    scriptedOnly:{byMode:full.byMode,contrast:full.rolesMinusGrouped,decision:full.decision}};
}
module.exports=design;
module.exports.rehearsal=rehearsal;
