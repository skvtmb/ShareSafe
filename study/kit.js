'use strict';
// Held-out fictional packets. The site never imports this file.
const fs=require('node:fs');
const path=require('node:path');
const {randomInt}=require('node:crypto');
const families={
  catalog:{proxy:9100,app:9200,answer:'different'},
  dispatch:{proxy:7600,app:7600,answer:'equal'},
  billing:{proxy:6300,app:null,answer:'unknown'}
};

function packet(id) {
  const {proxy,app}=families[id];
  const host=id+'.example.org';
  return [
    {name:'incident.log',text:'GET /health → 502 Bad Gateway\nserver: edge.example.org\nupstream: http://'+host+':'+proxy+'\nerror: connection refused\noperator: Sample Person'},
    {name:'route.conf',text:'server {\n  server_name edge.example.org;\n  location / {\n    proxy_pass http://'+host+':'+proxy+';\n  }\n}'},
    {name:'service.yml',text:'services:\n  '+id+':\n    hostname: '+host+'\n    environment:\n'+
      (app?'      PORT: '+app:'      RETRIES: 6300')+'\n      API_KEY: FAKE_'+id.toUpperCase()}
  ];
}

function prepare(dir,count) {
  if(!Number.isInteger(count) || count<2 || count>1000) throw Error('Use 2 to 1000 pairs of people');
  fs.mkdirSync(dir);
  const schedule=[];
  for(const id of Object.keys(families)) {
    const folder=path.join(dir,id);
    fs.mkdirSync(folder);
    for(const f of packet(id)) fs.writeFileSync(path.join(folder,f.name),f.text);
  }
  for(let n=0;n<count;n+=2) {
    const first=randomInt(2);
    for(let i=n;i<Math.min(n+2,count);i++) {
      const pair='P'+String(i+1).padStart(3,'0');
      const group=i%2===first?'hint':'control';
      const order=Object.keys(families);
      for(let j=order.length-1;j>0;j--) {
        const k=randomInt(j+1);
        [order[j],order[k]]=[order[k],order[j]];
      }
      for(const family of order) schedule.push({pair,group,family,consent:false,
        answer:null,evidence:null,seconds:null,leak:null});
    }
  }
  fs.writeFileSync(path.join(dir,'sessions.json'),JSON.stringify(schedule,null,2));
}

function report(rows) {
  if(!Array.isArray(rows)) throw Error('Expected session list');
  const groups={hint:[],control:[]},seen=new Set(),pairs=new Map();
  for(const [index,row] of rows.entries()) {
    const invalid=()=>{throw Error('Invalid or duplicate session at row '+(index+1));};
    if(!row || typeof row!=='object') invalid();
    const {pair,group,family,consent,answer,evidence,seconds,leak}=row;
    if(!/^P\d{3,4}$/.test(pair) || !Object.hasOwn(groups,group) || !Object.hasOwn(families,family) ||
       seen.has(pair+family) || (pairs.has(pair) && pairs.get(pair)!==group)) invalid();
    seen.add(pair+family);
    pairs.set(pair,group);
    if(consent===false && [answer,evidence,seconds,leak].every(v=>v===null)) continue;
    if(consent!==true || !['different','equal','unknown','skip'].includes(answer) ||
       !Number.isFinite(seconds) || seconds<0 || typeof evidence!=='boolean' || typeof leak!=='boolean') invalid();
    groups[group].push(row);
  }
  return Object.entries(groups).map(([group,list])=>{
    const times=list.filter(r=>r.answer!=='skip').map(r=>r.seconds).sort((a,b)=>a-b);
    const n=times.length,mid=Math.floor(n/2);
    const correct=r=>r.answer===families[r.family].answer;
    return {group,pairs:new Set(list.map(r=>r.pair)).size,sessions:list.length,
      justified:list.filter(r=>correct(r)&&r.evidence).length,
      medianSeconds:n?(times[mid]+times[n-1-mid])/2:null,
      falseClaims:list.filter(r=>['different','equal'].includes(r.answer)&&(!correct(r)||!r.evidence)).length,
      skipped:list.filter(r=>r.answer==='skip').length,leaks:list.filter(r=>r.leak).length};
  });
}
if(require.main===module) {
  const [action,file,count]=process.argv.slice(2);
  if(action==='prepare') prepare(file,Number(count));
  else if(action==='report') {
    let rows;
    try { rows=JSON.parse(fs.readFileSync(file,'utf8')); }
    catch { throw Error('Cannot read sessions JSON'); }
    console.table(report(rows));
  } else throw Error('Use prepare NEW_DIRECTORY PAIR_COUNT or report SESSIONS_JSON');
}
module.exports={report,prepare,packet,families};
