'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {isDeepStrictEqual:same}=require('node:util');
const feedback=require('./feedback');
const {train,regression,field}=require('./scenarios');

const modes=['original','exact','expanded','grouped','roles','context'];
const identity=({code,task,family,mode})=>({code,task,family,mode});
const blank={consent:false,outcome:null,correct:null,evidence:null,seconds:null};
function version() {
  const sources=['./scenarios','../ranking','../ports','../context','./feedback','./trial'];
  return Object.fromEntries(sources.map(name=>[name,createHash('sha256')
    .update(fs.readFileSync(require.resolve(name))).digest('hex')]));
}
function random(seed) {
  return n=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return Math.floor(n*seed/4294967296);
  };
}
function plan(config,ratings,simulated) {
  const {participants,seed,limitSeconds,minGain,maxDelay}=config;
  if(!Number.isInteger(participants)||participants<6||participants>996||participants%6||
     !Number.isInteger(seed)||seed<0||seed>4294967295||
     !Number.isFinite(limitSeconds)||limitSeconds<=0||!(minGain>0&&minGain<=1)||!Number.isFinite(minGain)||
     !Number.isFinite(maxDelay)||maxDelay<0||typeof simulated!=='boolean') throw Error('Invalid study design');
  const all=[...train,...regression,...field];
  if(new Set(all.map(c=>c.family)).size!==all.length) throw Error('Overlapping families');
  const rows=feedback.votes(simulated?feedback.template(true):ratings);
  const {params,counts,model}=feedback.tune(rows);
  const pick=random(seed),schedule=[];
  // Each block shares an order. Each position and family sees all six modes.
  for(let start=0;start<participants;start+=6) {
    const order=field.slice();
    for(let i=order.length-1;i>0;i--) {
      const j=pick(i+1);
      [order[i],order[j]]=[order[j],order[i]];
    }
    const offset=pick(6);
    for(let n=0;n<6;n++) {
      const code='V'+String(start+n+1).padStart(3,'0');
      order.forEach((c,i)=>{
        const mode=modes[(offset+i+n)%6];
        schedule.push({code,task:i+1,family:c.family,mode,lines:feedback.select(c,mode,model,params)});
      });
    }
  }
  return {study:'SS43-0.9.0',sources:version(),config:{participants,seed,limitSeconds,minGain,maxDelay},
    simulated,ratings:rows,params,counts,schedule};
}
function verify(m) {
  if(!same(m,plan(m.config,m.ratings,m.simulated))) throw Error('Study version or assignment changed');
}
function write(file,data) {
  fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n',{flag:'wx',mode:0o600});
}
function prepare(dir,m) {
  verify(m);
  fs.mkdirSync(dir,{mode:0o700});
  const admin=path.join(dir,'facilitator');
  fs.mkdirSync(admin);
  write(path.join(admin,'manifest.json'),m);
  write(path.join(admin,'keys.json'),field.map(({family,answer,targets})=>({family,answer,targets})));
  write(path.join(admin,'sessions.json'),m.schedule.map(r=>({...identity(r),...blank})));
  for(const {code,task,family,lines} of m.schedule) {
    const folder=path.join(dir,'participants',code);
    fs.mkdirSync(folder,{recursive:true});
    const c=field.find(x=>x.family===family);
    const hint=lines.length?'Сначала проверьте строки '+lines.join(', ')+'.':'Читайте строки по порядку.';
    fs.writeFileSync(path.join(folder,String(task).padStart(2,'0')+'.txt'),
      [c.question,hint,'',...c.text.split('\n').map((s,i)=>(i+1)+'. '+s)].join('\n')+'\n');
  }
}
function summarize(rows) {
  const times=rows.map(r=>r.seconds).filter(t=>t!==null).sort((a,b)=>a-b);
  const n=times.length,success=rows.filter(r=>r.correct&&r.evidence).length;
  return {participants:new Set(rows.map(r=>r.code)).size,tasks:rows.length,success,
    rate:rows.length?success/rows.length:null,timed:n,
    medianSeconds:n?(times[Math.floor(n/2)]+times[Math.floor((n-1)/2)])/2:null,
    declines:rows.filter(r=>r.outcome==='decline').length,timeouts:rows.filter(r=>r.outcome==='timeout').length,
    falseClaims:rows.filter(r=>r.correct===false).length,unsupported:rows.filter(r=>r.correct&&!r.evidence).length};
}
// Fixed tasks. Resample whole people, preserving both observations per arm.
function paired(people,seed) {
  const differences=people.map(rows=>summarize(rows.filter(r=>r.mode==='roles')).rate-
    summarize(rows.filter(r=>r.mode==='grouped')).rate);
  const n=differences.length;
  const gain=n?differences.reduce((a,b)=>a+b,0)/n:null;
  let interval95=null;
  if(n>=6) {
    const pick=random(seed),samples=[];
    for(let i=0;i<2000;i++) {
      let sum=0;
      for(let j=0;j<n;j++) sum+=differences[pick(n)];
      samples.push(sum/n);
    }
    samples.sort((a,b)=>a-b);
    interval95=[samples[49],samples[1949]];
  }
  return {participants:n,gain,interval95};
}
function outcomes(m,rows) {
  verify(m);
  const people=[];
  const byCode=new Map();
  for(const row of rows) {
    if(!byCode.has(row.code)) byCode.set(row.code,[]);
    byCode.get(row.code).push(row);
  }
  for(const [code,list] of byCode) {
    const expected=m.schedule.filter(r=>r.code===code).map(identity);
    if(!expected.length||!same(expected,list.map(identity))) throw Error('Changed or incomplete schedule');
    if(list.every(r=>same(r,{...identity(r),...blank}))) continue;
    for(const r of list) {
      const {consent,outcome,seconds,correct,evidence}=r;
      const limit=m.config.limitSeconds;
      const answer=outcome==='answer'&&typeof correct==='boolean'&&typeof evidence==='boolean'&&
        Number.isFinite(seconds)&&seconds>0&&seconds<=limit;
      const skipped=correct===null&&evidence===null&&
        ((outcome==='decline'&&seconds===null)||(outcome==='timeout'&&seconds===limit));
      if(consent!==true||!(answer||skipped)) throw Error('Check consent, response and time');
    }
    people.push(list);
  }
  const active=people.flat();
  function breakdown(key) {
    return Object.fromEntries([...new Set(field.map(c=>c[key]))].map(value=>{
      const families=new Set(field.filter(c=>c[key]===value).map(c=>c.family));
      return [value,groups(active.filter(r=>families.has(r.family)))];
    }));
  }
  function groups(set) {
    return Object.fromEntries(modes.map(mode=>[mode,summarize(set.filter(r=>r.mode===mode))]));
  }
  return {study:m.study,simulatedTraining:m.simulated,params:m.params,config:m.config,participants:people.length,
    byMode:groups(active),byQuestion:breakdown('kind'),byFormat:breakdown('format'),
    rolesMinusGrouped:paired(people,m.config.seed)};
}
module.exports={plan,prepare,outcomes,version};
