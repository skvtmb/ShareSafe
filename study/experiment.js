'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {randomInt}=require('node:crypto');
const {expand,top}=require('../ranking');
const {training,heldOut}=require('./corpus');
const modes=['exact','expanded','feedback'];
const arms=['original',...modes];

function template() {
  return training.flatMap(c=>c.text.split('\n').map((text,i)=>({
    family:c.family,question:c.question,line:i+1,text,feedback:null
  })));
}
function simulate() {
  return template().map(row=>({...row,feedback:training.find(c=>c.family===row.family).targets.includes(row.line)?1:-1}));
}
function fit(rows,source=training) {
  const sums=new Map(),seen=new Set();
  for(const {family,line,feedback} of rows) {
    const c=source.find(x=>x.family===family);
    const key=family+':'+line;
    if(!c || !Number.isInteger(line) || line<1 || line>c.text.split('\n').length ||
       seen.has(key) || ![null,-1,0,1].includes(feedback)) throw Error('Invalid or non-training rating');
    seen.add(key);
    if(feedback===null) continue;
    const weights=expand({[c.query]:1});
    const terms=new Set(c.text.split('\n')[line-1].toLowerCase().match(/[a-z0-9_]+/g));
    for(const term of terms) if(weights.has(term)) {
      if(!sums.has(c.query)) sums.set(c.query,new Map());
      const group=sums.get(c.query);
      const old=group.get(term)||{sum:0,count:0};
      group.set(term,{sum:old.sum+feedback,count:old.count+1});
    }
  }
  const model=new Map();
  for(const [query,terms] of sums) {
    model.set(query,new Map([...terms].map(([key,v])=>[key,v.sum/v.count])));
  }
  return model;
}
function hints(c,mode,model) {
  if(mode==='original') return [];
  return top([c.text],c.query,mode,model.get(c.query)).map(h=>h.line);
}
function benchmark(model) {
  return modes.map(mode=>{
    let hit=0,complete=0,extra=0,shown=0;
    for(const c of heldOut) {
      const ids=hints(c,mode,model);
      const relevant=ids.filter(id=>c.targets.includes(id)).length;
      if(relevant) hit++;
      if(relevant===c.targets.length) complete++;
      extra+=ids.length-relevant;
      shown+=ids.length;
    }
    return {mode,cases:heldOut.length,hit,complete,extra,shown};
  });
}
function prepare(dir,count,ratings) {
  if(!Number.isInteger(count)||count<4||count>999) throw Error('Use 4 to 999 participants');
  const model=fit(ratings);
  fs.mkdirSync(dir);
  const rows=[];
  // Counterbalance by family across participants, with one exposure per family.
  const shift=randomInt(arms.length);
  for(let n=0;n<count;n++) {
    const code='R'+String(n+1).padStart(3,'0');
    const folder=path.join(dir,code);
    fs.mkdirSync(folder);
    const tasks=heldOut.map((c,i)=>({c,mode:arms[(i+n+shift)%arms.length]}));
    for(let i=tasks.length-1;i>0;i--) {
      const j=randomInt(i+1);
      [tasks[i],tasks[j]]=[tasks[j],tasks[i]];
    }
    for(const [i,{c,mode}] of tasks.entries()) {
      const ids=hints(c,mode,model);
      const lines=c.text.split('\n').map((line,j)=>(j+1)+'. '+line);
      fs.writeFileSync(path.join(folder,(i+1)+'.txt'),[c.question,'',
        'Сначала проверьте строки '+(ids.join(', ')||'по порядку')+'.','',...lines].join('\n')+'\n');
      rows.push({code,task:i+1,family:c.family,mode,consent:false,correct:null,evidence:null,seconds:null});
    }
  }
  fs.writeFileSync(path.join(dir,'ratings.json'),JSON.stringify(ratings.map(({family,line,feedback})=>({family,line,feedback})),null,2));
  fs.writeFileSync(path.join(dir,'assignment.json'),JSON.stringify(rows.map(assignment),null,2));
  fs.writeFileSync(path.join(dir,'sessions.json'),JSON.stringify(rows,null,2));
}
function assignment({code,task,family,mode}) {return {code,task,family,mode};}
function report(rows,schedule) {
  if(schedule) {
    const codes=new Set(rows.map(r=>r.code));
    if(!require('node:util').isDeepStrictEqual(rows.map(assignment),schedule.filter(r=>codes.has(r.code))))
      throw Error('Changed schedule');
  }
  const seen=new Set(),tasks=new Set(),groups=new Map(arms.map(m=>[m,[]]));
  for(const {code,task,family,mode,consent,correct,evidence,seconds} of rows) {
    if(!/^R\d{3}$/.test(code)||!Number.isInteger(task)||task<1||task>heldOut.length||
       !heldOut.some(c=>c.family===family)||!groups.has(mode)||seen.has(code+family)||tasks.has(code+task))
      throw Error('Invalid or duplicate assignment');
    seen.add(code+family);
    tasks.add(code+task);
    if(consent===false && [correct,evidence,seconds].every(v=>v===null)) continue;
    if(consent!==true || typeof correct!=='boolean'||typeof evidence!=='boolean'||
       !Number.isFinite(seconds)||seconds<=0) throw Error('Check consent, answer and time');
    groups.get(mode).push({code,success:correct&&evidence,seconds});
  }
  return [...groups].map(([mode,list])=>{
    const sorted=list.map(r=>r.seconds).sort((a,b)=>a-b),n=list.length;
    return {mode,participants:new Set(list.map(r=>r.code)).size,tasks:n,
      success:list.filter(r=>r.success).length,
      medianSeconds:n?(sorted[Math.floor(n/2)]+sorted[Math.floor((n-1)/2)])/2:null};
  });
}
function read(file) {
  try {return JSON.parse(fs.readFileSync(file,'utf8'));}
  catch {throw Error('Cannot read JSON');}
}
module.exports={template,simulate,fit,hints,benchmark,prepare,report};
if(require.main===module) {
  const [action,file,count,input]=process.argv.slice(2);
  const trial=require('./trial'),feedback=require('./feedback');
  const balanced=require('./balanced'),agreement=require('./agreement');
  const print=data=>console.log(JSON.stringify(data,null,2));
  if(action==='balanced') balanced.prepare(file,balanced.plan(read(count),input==='--simulate'?null:read(input),input==='--simulate'));
  else if(action==='experts') agreement.prepare(file);
  else if(action==='agreement') agreement.review(input,read(file),read(count));
  else if(action==='resolve') print(agreement.resolve(read(file),read(count),read(input)));
  else if(action==='schedule') print(balanced.inspect(read(file)));
  else if(action==='design') print(require('./design')());
  else if(action==='context-template') fs.writeFileSync(file,JSON.stringify(feedback.template(),null,2),{flag:'wx'});
  else if(action==='context-study') print({...feedback.run(file==='--simulate'?feedback.template(true):read(file),file==='--simulate'),sources:trial.version()});
  else if(action==='trial') trial.prepare(file,trial.plan(read(count),input==='--simulate'?null:read(input),input==='--simulate'));
  else if(action==='rebuild'||action==='outcomes') {
    const m=read(file),current=m.study===balanced.study;
    if(action==='rebuild') (current?balanced:trial).prepare(count,m);
    else print((current?require('./responses'):trial).outcomes(m,read(count)));
  }
  else if(action==='coverage') require('./coverage').run();
  else if(action==='metrics') require('./metrics').run(file==='--json').catch(()=>{console.error('Metrics check failed');process.exitCode=1;});
  else if(action==='template') fs.writeFileSync(file,JSON.stringify(template(),null,2),{flag:'wx'});
  else if(action==='benchmark') {
    console.log(file?'Provided training ratings':'Simulated training ratings');
    console.table(benchmark(fit(file?read(file):simulate())));
  } else if(action==='prepare') prepare(file,Number(count),input==='--simulate'?simulate():read(input));
  else if(action==='report') console.table(report(read(file),read(path.join(path.dirname(file),'assignment.json'))));
  else if(action==='keys') console.table(heldOut.map(c=>({family:c.family,answer:c.answer,lines:c.targets.join(', ')})));
  else throw Error('See study/README.md for commands');
}
