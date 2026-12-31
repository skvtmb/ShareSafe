'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {execFileSync}=require('node:child_process');
const f=require('../study/feedback');
const legacy=require('../study/experiment');
const {train,regression,field}=require('../study/scenarios');
const {plan,outcomes}=require('../study/trial');
const simulated=f.template(true),empty=f.template();
const {grid,checks,params,counts}=f.run(simulated,true);
assert.deepEqual(counts,{positive:18,negative:23,neutral:0,missing:0});
assert.equal(grid.length,9);
assert.deepEqual(params,{alpha:.7,lambda:0});
assert.deepEqual(checks.map(c=>[c.mode,c.complete,c.extra]),[
  ['expanded',3,12],['term',4,9],['grouped',4,11],['roles',6,6],
  ['ties',6,6],['context',6,4],['majority',6,4]]);
assert.throws(()=>f.fit([empty[0],empty[0]]));
for(const c of [...regression,...field]) {
  assert.throws(()=>f.fit([{family:c.family,line:1,feedback:1}]));
  for(const mode of ['ties','context','majority']) {
    assert.deepEqual(f.select(c,mode,f.fit(empty),params),f.select(c,'roles'));
    const negative=new Map(f.features(c).map(h=>[h.key,[1,0,0]]));
    const ids=f.select(c,mode,negative,{alpha:.7,lambda:.5});
    assert(c.targets.every(i=>ids.includes(i)),c.family);
  }
}
assert.deepEqual(f.tune([{...empty[0],feedback:0}]).counts,{positive:0,negative:0,neutral:1,missing:40});
const route=train.find(c=>c.kind==='route');
const onlyRoute=f.fit([{family:route.family,line:1,feedback:-1}]);
assert(!onlyRoute.has(f.features(train[0])[2].key));
const tie=regression[0],key=f.features(tie)[0].key;
assert.deepEqual(f.select(tie,'ties',new Map([[key,[1,0,0]]]),params),[4,3,1]);
const mixed=new Map([[key,[2,2,0]]]);
assert.deepEqual(f.select(tie,'context',mixed,{alpha:.75,lambda:.5}),[4,3]);
assert.deepEqual(f.select(tie,'majority',mixed,{alpha:.75,lambda:.5}),[4,1,3]);
for(const [family,kind,format] of [['socket','bind','nginx'],['challenge','challenge','http']]) {
  const c={...require('../study/corpus').heldOut.find(x=>x.family===family),kind,format};
  assert.deepEqual(legacy.hints(c,'feedback',legacy.fit(legacy.simulate())),[]);
  const model=new Map([[f.features(c)[1].key,[1,0,0]]]);
  assert(f.select(c,'context',model,{alpha:.7,lambda:.5}).includes(2));
}
const config={participants:6,seed:42,limitSeconds:120,minGain:.1,maxDelay:10};
assert.throws(()=>plan({...config,participants:5},null,true));
const m=plan(config,null,true);
assert.throws(()=>outcomes({...m,params:{alpha:.3,lambda:.5}},[]));
assert.throws(()=>outcomes({...m,sources:{}},[]));
for(const c of field) assert.equal(new Set(m.schedule.filter(r=>r.family===c.family).map(r=>r.mode)).size,6);
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'sharesafe-trial-'));
try {
  const run=(...args)=>execFileSync(process.execPath,[require.resolve('../study/experiment'),...args],{cwd:tmp});
  const read=name=>JSON.parse(fs.readFileSync(path.join(tmp,name)));
  fs.writeFileSync(path.join(tmp,'config.json'),JSON.stringify(config));
  run('trial','a','config.json','--simulate');
  const manifest='a/facilitator/manifest.json',sessions='a/facilitator/sessions.json';
  assert.deepEqual(read(manifest),m);
  run('rebuild',manifest,'b');
  for(const file of fs.readdirSync(path.join(tmp,'a'),{recursive:true})) {
    const src=path.join(tmp,'a',file);
    if(fs.statSync(src).isDirectory()) continue;
    assert.deepEqual(fs.readFileSync(src),fs.readFileSync(path.join(tmp,'b',file)));
    if(file.startsWith('participants')) assert(file.endsWith('.txt')&&!/field-|targets|mode|answer/.test(fs.readFileSync(src,'utf8')));
  }
  assert.equal(JSON.parse(run('outcomes',manifest,sessions)).byMode.roles.rate,null);
  const rows=read(sessions);
  const change=patch=>[{...rows[0],...patch},...rows.slice(1)];
  for(const invalid of [change({mode:'changed'}),change({family:train[0].family}),[...rows,rows[0]],
    rows.slice(1),change({outcome:'answer'}),change({consent:true,outcome:'timeout',seconds:2})])
    assert.throws(()=>outcomes(m,invalid));
  const filled=rows.map(r=>({...r,consent:true,outcome:'answer',correct:true,evidence:r.mode!=='grouped',seconds:20}));
  const full=outcomes(m,filled);
  assert.deepEqual(full.rolesMinusGrouped,{participants:6,gain:1,interval95:[1,1]});
  assert.equal(full.byFormat.http.roles.tasks,4);
  assert.equal(full.byQuestion.bind.roles.tasks,2);
  assert.equal(full.byMode.grouped.unsupported,12);
  const roles=filled.filter(r=>r.mode==='roles');
  Object.assign(roles[0],{outcome:'decline',correct:null,evidence:null,seconds:null});
  Object.assign(roles[1],{outcome:'timeout',correct:null,evidence:null,seconds:120});
  roles[2].correct=false;
  assert.deepEqual(outcomes(m,filled).byMode.roles,{participants:6,tasks:12,success:9,rate:.75,
    timed:11,medianSeconds:20,declines:1,timeouts:1,falseClaims:1,unsupported:0});
  assert.equal(outcomes(m,filled.filter(r=>r.code!=='V001')).byMode.roles.tasks,10);
  run('prepare','old','4','--simulate');
  const old=read('old/sessions.json');
  old[0].mode=old[0].mode==='exact'?'expanded':'exact';
  assert.throws(()=>legacy.report(old,read('old/assignment.json')));
} finally {fs.rmSync(tmp,{recursive:true,force:true});}
console.log('PASS: context feedback, frozen schedules, outcomes and withdrawal');
