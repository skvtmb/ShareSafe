'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const legacy=require('./trial');
const feedback=require('./feedback');
const tasks=require('./reading');
const {train,regression,field}=require('./scenarios');
const modes=['original','exact','expanded','grouped','roles','context'];
const study='SS57-1.3.0';
const hash=data=>createHash('sha256').update(data).digest('hex');
const write=(file,data)=>fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n',{flag:'wx',mode:0o600});
const identity=({code,task,family,mode})=>({code,task,family,mode});
const blank={consent:false,outcome:null,correct:null,lines:[],missingRole:null,seconds:null};
function random(seed) {
  return n=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return Math.floor(n*seed/4294967296);
  };
}
function plan(config,ratings,simulated) {
  // Retain SS-43 parameter checks, sanitized training votes and model selection.
  const base=legacy.plan(config,ratings,simulated);
  const {participants,seed}=base.config;
  const {phase,pilot=null}=config;
  assert(['pilot','main'].includes(phase),'Specify pilot or main');
  if(phase==='main') {
    assert(pilot && Number.isInteger(pilot.n) && pilot.n>=2 &&
      Number.isFinite(pilot.discordance) && pilot.discordance>=0 && pilot.discordance<=1 &&
      Number.isFinite(pilot.sd) && pilot.sd>=0 && pilot.sd<=2 &&
      typeof pilot.rationale==='string' && pilot.rationale.trim(),'Provide independent pilot justification');
  } else assert.equal(pilot,null);
  const all=[...train,...regression,...field,...tasks];
  assert.equal(new Set(all.map(c=>c.family)).size,all.length);
  const model=feedback.fit(base.ratings);
  const hints=tasks.map(c=>modes.map(m=>feedback.select(c,m,model,base.params)));
  const pick=random(seed),schedule=[];
  // Adjacent differences mod 6 are 1,4,3,2,5. Rotate all six labels
  // together. The boundary between halves cycles through all five steps.
  const sequence=[0,1,5,2,4,3];
  for(let block=0;block<participants/6;block++) {
    const order=tasks.map((_,i)=>i);
    for(let i=order.length-1;i>0;i--) {
      const j=pick(i+1);
      [order[i],order[j]]=[order[j],order[i]];
    }
    const offset=pick(6);
    const bridge=sequence.at(-1)+1+block%5;
    for(let row=0;row<6;row++) {
      const code='W'+String(block*6+row+1).padStart(3,'0');
      order.forEach((index,i)=>{
        const m=(sequence[i%6]+row+offset+(i>=6?bridge:0))%6;
        schedule.push({code,task:i+1,family:tasks[index].family,mode:modes[m],lines:hints[index][m]});
      });
    }
  }
  const sources={...base.sources};
  for(const name of ['./reading','./balanced','./responses']) sources[name]=hash(fs.readFileSync(require.resolve(name)));
  return {study,sources,config:{...base.config,phase,pilot,primary:'roles-grouped',stopOnDisclosure:true},
    simulated,ratings:base.ratings,params:base.params,schedule};
}
function verify(m) {
  assert(require('node:util').isDeepStrictEqual(m,plan(m.config,m.ratings,m.simulated)),'Version or schedule changed');
}
function prepare(dir,m) {
  verify(m);
  fs.mkdirSync(dir,{mode:0o700});
  const admin=path.join(dir,'facilitator');
  fs.mkdirSync(admin);
  write(path.join(admin,'manifest.json'),m);
  write(path.join(admin,'keys.json'),tasks.map(({family,answer,targets,gap})=>({family,answer,targets,gap})));
  write(path.join(admin,'sessions.json'),{manifest:hash(JSON.stringify(m)),disclosure:false,
    rows:m.schedule.map(r=>({...identity(r),...blank}))});
  for(const {code,task,family,lines} of m.schedule) {
    const folder=path.join(dir,'participants',code);
    fs.mkdirSync(folder,{recursive:true});
    const c=tasks.find(t=>t.family===family);
    const hint=lines.length?'Сначала проверьте строки '+lines.join(', ')+'.':'Читайте строки по порядку.';
    fs.writeFileSync(path.join(folder,String(task).padStart(2,'0')+'.txt'),
      [c.question,'Укажите номера строк. Если данных недостаточно, назовите недостающее поле.',hint,'',
        ...c.text.split('\n').map((s,i)=>(i+1)+'. '+s)].join('\n')+'\n',{flag:'wx'});
  }
}
function audit(schedule) {
  const counts=()=>Object.fromEntries(modes.map(m=>[m,0]));
  const transitions=Object.fromEntries(modes.map(m=>[m,counts()]));
  const positions={},families={},previous=new Map();
  for(const r of schedule) {
    (positions[r.task]??=counts())[r.mode]++;
    (families[r.family]??=counts())[r.mode]++;
    const prev=previous.get(r.code);
    assert.equal(r.task,(prev?.task||0)+1);
    if(prev) transitions[prev.mode][r.mode]++;
    previous.set(r.code,r);
  }
  const pairs=modes.flatMap(a=>modes.filter(b=>a!==b).map(b=>transitions[a][b]));
  const balanced=table=>schedule.length>0 && Object.values(table).every(row=>new Set(Object.values(row)).size===1);
  return {participants:previous.size,modes,transitions,covered:pairs.filter(Boolean).length,
    min:Math.min(...pairs),max:Math.max(...pairs),self:modes.reduce((s,m)=>s+transitions[m][m],0),
    balancedPositions:balanced(positions),balancedFamilies:balanced(families),positions,families};
}
// Inspect legacy order without regenerating or authorizing outdated hints.
function inspect(m) {
  if(m.study===study) verify(m);
  else {
    assert.equal(m.study,'SS43-0.9.0');
    const original=legacy.plan(m.config,m.ratings,m.simulated);
    assert(require('node:util').isDeepStrictEqual(m.schedule.map(identity),original.schedule.map(identity)),
      'Assignment order changed');
  }
  return audit(m.schedule);
}
module.exports={inspect,plan,verify,prepare,study,identity,blank,hash,write,modes,audit,random};
