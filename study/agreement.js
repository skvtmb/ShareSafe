'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {isDeepStrictEqual:same}=require('node:util');
const {cases,validate}=require('./decisions');
const clean=require('../redact');
const {write,hash}=require('./balanced');
const categories=['answerable','insufficient','conflict'];
const prompts={
  compare:'Можно ли сравнить настроенные порты назначения и приложения одного сервиса?',
  duration:'Можно ли установить, превышен ли лимит запроса?',
  client:'Можно ли установить схему клиента для ответа 401?',
  challenge:'Можно ли установить схему, предложенную сервером при 401?'
};
function tau(a,b) {
  assert(a.length===b.length && [...a,...b].every(Number.isFinite));
  let concordant=0,discordant=0,tiedA=0,tiedB=0,tiedBoth=0;
  for(let i=0;i<a.length;i++) for(let j=0;j<i;j++) {
    const x=Math.sign(a[i]-a[j]),y=Math.sign(b[i]-b[j]);
    if(!x&&!y) tiedBoth++;
    else if(!x) tiedA++;
    else if(!y) tiedB++;
    else if(x===y) concordant++;
    else discordant++;
  }
  const n=concordant+discordant;
  const denominator=Math.sqrt((n+tiedA)*(n+tiedB));
  return {lines:a.length,concordant,discordant,tiedA,tiedB,tiedBoth,
    tauB:denominator?(concordant-discordant)/denominator:null};
}
function template(reviewer) {
  validate(cases);
  const items=cases.filter(c=>c.split==='test'&&!c.disputed).map((c,i)=>({
    id:'E'+String(i+1).padStart(2,'0'),question:prompts[c.question],
    commonNumbering:c.scope==='shared',
    lines:clean(c.files,c.manual).flatMap((f,j)=>f.clean.split('\n').map((text,k)=>({
      position:(j+1)+':'+(k+1),text,rank:null
    }))),category:null
  }));
  return {reviewer,items};
}
function prepare(dir) {
  fs.mkdirSync(dir,{mode:0o700});
  for(const name of ['A','B']) write(path.join(dir,name+'.json'),template(name));
}
function check(form,name) {
  const ref=template(name);
  assert.equal(form.reviewer,name);
  assert.equal(form.items.length,ref.items.length);
  for(const [i,item] of form.items.entries()) {
    assert(categories.includes(item.category),'Missing or invalid category');
    assert(item.lines.every(l=>[0,1,2].includes(l.rank)),'Missing or invalid rank');
    assert(same({...item,category:null,lines:item.lines.map(l=>({...l,rank:null}))},ref.items[i]),
      'Changed question or line');
  }
}
function compare(a,b) {
  check(a,'A');check(b,'B');
  const matrix=Object.fromEntries(categories.map(x=>[x,Object.fromEntries(categories.map(y=>[y,0]))]));
  const disagreements=[],perItem=[];
  let matches=0;
  for(const [i,x] of a.items.entries()) {
    const y=b.items[i];
    matrix[x.category][y.category]++;
    if(x.category===y.category) matches++;
    else disagreements.push({id:x.id,field:'category',a:x.category,b:y.category});
    const ranks=item=>item.lines.map(l=>l.rank);
    perItem.push({id:x.id,...tau(ranks(x),ranks(y))});
    for(const [j,l] of x.lines.entries()) {
      if(l.rank!==y.lines[j].rank)
        disagreements.push({id:x.id,field:l.position,a:l.rank,b:y.lines[j].rank});
    }
  }
  return {source:hash(JSON.stringify([a,b])),items:a.items.length,matches,matrix,perItem,disagreements};
}
function review(dir,a,b) {
  const result=compare(a,b);
  fs.mkdirSync(dir,{mode:0o700});
  write(path.join(dir,'before.json'),result);
  write(path.join(dir,'third.json'),{source:result.source,decisions:result.disagreements.map(({id,field})=>
    ({id,field,value:null}))});
}
function resolve(a,b,third) {
  const initial=compare(a,b);
  assert.equal(initial.source,third.source,'Stale adjudication');
  assert.equal(initial.disagreements.length,third.decisions.length);
  const final=a.items.map(item=>({id:item.id,category:item.category,ranks:Object.fromEntries(item.lines.map(l=>[l.position,l.rank]))}));
  for(const [i,d] of third.decisions.entries()) {
    const ref=initial.disagreements[i];
    assert(d.id===ref.id && d.field===ref.field);
    const item=final.find(x=>x.id===d.id);
    if(d.field==='category') {
      assert(categories.includes(d.value));item.category=d.value;
    } else {
      assert([0,1,2].includes(d.value));item.ranks[d.field]=d.value;
    }
  }
  return {source:initial.source,final};
}
module.exports={tau,template,prepare,compare,review,resolve};
