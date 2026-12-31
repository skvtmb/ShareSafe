'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {execFileSync}=require('node:child_process');
const b=require('../study/balanced');
const design=require('../study/design');
const {tau,template,compare,resolve}=require('../study/agreement');
const {outcomes,score}=require('../study/responses');
const tasks=require('../study/reading');
const report=design();
assert.equal(report.cyclic.covered,6);
assert.equal(report.firstBlock.covered,30);
assert.equal(report.withoutOne.balancedPositions,false);
assert.equal(report.withoutOne.balancedFamilies,false);
assert.equal(report.independentAgreement,null);
assert.equal(report.fieldResults,null);
const cfg=report.config;
for(const participants of [6,30,60]) for(const seed of [0,42,4294967295]) {
  const m=b.plan({...cfg,participants,seed},null,true);
  const a=b.audit(m.schedule);
  assert(a.balancedFamilies&&a.balancedPositions&&a.covered===30&&!a.self);
  if(participants%30===0) assert(a.min===11*participants/30&&a.max===a.min);
  for(let i=0;i<participants;i++) {
    const rows=m.schedule.slice(12*i,12*(i+1));
    assert.equal(new Set(rows.map(r=>r.family)).size,12);
    for(const mode of b.modes) assert.equal(rows.filter(r=>r.mode===mode).length,2);
  }
}
assert.throws(()=>b.plan({...cfg,phase:'main'},null,true));
assert.equal(tau([1,2,3],[1,2,3]).tauB,1);
assert.equal(tau([1,2,3],[3,2,1]).tauB,-1);
assert.equal(tau([0,1,1,2],[0,1,2,2]).tauB,.8);
assert.equal(tau([1,1],[1,2]).tauB,null);
assert.equal(tau([1,1,2],[1,1,2]).tiedBoth,1);
assert.equal(tau([],[]).tauB,null);
assert.throws(()=>tau([1],[1,2]));
const a=template('A'),z=template('B');
assert.throws(()=>compare(a,z));
for(const form of [a,z]) for(const item of form.items) {
  assert(!/FAKE_|targets|suggestion|answerable/.test(JSON.stringify(item)));
  item.category='answerable';
  item.lines.forEach((l,i)=>{l.rank=i%3;});
}
z.items[0].category='conflict';
z.items[0].lines[0].rank=1;
const before=compare(a,z);
assert.equal(before.disagreements.length,2);
assert.equal(before.matches,19);
assert.equal(before.matrix.answerable.conflict,1);
assert.equal(before.perItem.length,20);
assert.throws(()=>compare(a,a));
const swapped=structuredClone(z);
swapped.items.reverse();
assert.throws(()=>compare(a,swapped));
const m=b.plan(cfg,null,true);
const s=design.rehearsal(m);
const full=outcomes(m,s);
assert.equal(full.decision,'keep-current');
assert.deepEqual(full.rolesMinusGrouped,report.scriptedOnly.contrast);
assert.equal(full.rolesMinusGrouped.validJointDraws,2000);
assert.deepEqual(outcomes(m,{...s,disclosure:true}),{study:m.study,stopped:true,decision:'stop-disclosure'});
const withdrawn=outcomes(m,{...s,rows:s.rows.filter(r=>r.code!=='W001')});
assert.equal(withdrawn.notIncluded,1);
assert.equal(withdrawn.byMode.roles.tasks,58);
for(const patch of [{consent:false},{outcome:'timeout',seconds:0},{lines:[1,1]},{lines:[999]},{mode:'changed'}]) {
  assert.throws(()=>outcomes(m,{...s,rows:[{...s.rows[0],...patch},...s.rows.slice(1)]}));
}
assert.throws(()=>outcomes(m,{...s,rows:s.rows.slice(1)}));
assert.throws(()=>outcomes(m,{...s,manifest:'wrong'}));
assert.throws(()=>outcomes({...m,config:{...cfg,minGain:.001}},s));
const r=s.rows.find(r=>r.outcome==='insufficient' && r.lines.length);
assert(score(r,{lines:[]},120).correctAbstention);
assert(!score({...r,lines:[]},{lines:[]},120).success);
assert(!score({...r,missingRole:'status'},{lines:[]},120).success);
assert.throws(()=>score({...r,outcome:'answer',correct:true,missingRole:null},{lines:[]},120));
const pilot={n:12,sd:.25,discordance:.33,rationale:'SYNTHETIC CHECK'};
const main=b.plan({...cfg,phase:'main',pilot},null,true);
const allRight=main.schedule.map(row=>{
  const c=tasks.find(t=>t.family===row.family);
  return {...b.identity(row),consent:true,lines:c.targets,seconds:30,missingRole:c.gap,
    correct:c.gap?null:true,outcome:c.gap?'insufficient':'answer'};
});
const check=outcomes(main,{manifest:b.hash(JSON.stringify(main)),disclosure:false,rows:allRight});
assert.equal(check.rolesMinusGrouped.gain,0);
assert.equal(check.decision,'keep-current');
for(const mode of b.modes) {
  const x=check.byMode[mode];
  assert.equal(x.success,60);
  assert.equal(x.correctAbstentions,15);
  assert.equal(x.hintComparison.eligible,mode==='original'?0:45);
}
const positive=allRight.map(r=>r.mode==='grouped' && Number(r.code.slice(1))%5!==0?
  {...r,lines:[]}:r);
const analyze=rows=>outcomes(main,{manifest:b.hash(JSON.stringify(main)),disclosure:false,rows});
assert.equal(analyze(positive).decision,'review-evidence');
assert.equal(analyze(positive.map(r=>r.mode==='roles'?{...r,seconds:50}:r)).decision,'keep-current');
assert.equal(analyze(positive.slice(12)).decision,'keep-current');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ss55-'));
try {
  const run=(...args)=>execFileSync(process.execPath,[require.resolve('../study/experiment'),...args],{cwd:tmp});
  const read=file=>JSON.parse(fs.readFileSync(path.join(tmp,file)));
  const write=(file,data)=>fs.writeFileSync(path.join(tmp,file),JSON.stringify(data));
  write('config.json',{...cfg,participants:6});
  run('balanced','one','config.json','--simulate');
  const manifest='one/facilitator/manifest.json',sessions='one/facilitator/sessions.json';
  run('rebuild',manifest,'two');
  assert.equal(JSON.parse(run('schedule',manifest)).covered,30);
  const old=require('../study/trial').plan({...cfg,participants:6},null,true);
  assert.equal(b.inspect(old).covered,6);
  old.schedule.reverse();
  assert.throws(()=>b.inspect(old));
  for(const name of fs.readdirSync(path.join(tmp,'one'),{recursive:true})) {
    const src=path.join(tmp,'one',name);
    if(fs.statSync(src).isDirectory()) continue;
    assert.deepEqual(fs.readFileSync(src),fs.readFileSync(path.join(tmp,'two',name)));
    if(name.startsWith('participants')) assert(!/targets|answer|mode|family/.test(fs.readFileSync(src,'utf8')));
  }
  const empty=JSON.parse(run('outcomes',manifest,sessions));
  assert.equal(empty.byMode.roles.rate,null);
  assert.equal(empty.rolesMinusGrouped.people95,null);
  run('experts','forms');
  assert.deepEqual(read('forms/A.json'),template('A'));
  write('a.json',a);write('b.json',z);
  run('agreement','a.json','b.json','review');
  assert.deepEqual(read('review/before.json'),before);
  const third=read('review/third.json');
  assert.throws(()=>resolve(a,z,third));
  third.decisions[0].value='insufficient';third.decisions[1].value=2;
  write('filled.json',third);
  const result=JSON.parse(run('resolve','a.json','b.json','filled.json'));
  assert.equal(result.final[0].category,'insufficient');
  assert.equal(result.final[0].ranks['1:1'],2);
  assert.deepEqual(read('review/before.json'),before);
  assert.throws(()=>resolve(a,z,{...third,source:'wrong'}));
} finally {fs.rmSync(tmp,{recursive:true,force:true});}
console.log('PASS SS-55–57: transition balance, blind agreement, replay, response keys and resampling');
