'use strict';
// SS-51. Define both layers before consulting detector spans.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const assert=require('node:assert/strict');
const sanitize=require('../redact');
const zip=require('../zip');
const incident=require('../context');
const {summarize}=require('./decisions');
const packets=[
  ['quotes','password: "Q7AX_Z4BL" port=8181','password: [REDACTED] port=8181',
    ['Q7AX_Z4BL'],['port=8181'],[]],
  ['bare','password: B7AX_M2BL port=8181\nstatus=402','password: [REDACTED]\nstatus=402',
    ['B7AX_M2BL'],['status=402'],['port=8181']],
  ['json','{"secret":"J8AX_D7BL","port":8181}','{"secret":"[REDACTED]","port":8181}',
    ['J8AX_D7BL'],['"port":8181'],[]],
  ['yaml','secret: |-\n  H5AX_W7BL\n  Y6AX_T3BL\nport: 8181','secret: [REDACTED]\nport: 8181',
    ['H5AX_W7BL','Y6AX_T3BL'],['port: 8181'],[]],
  ['url','/go?token=U3AX_V6BL&port=8181','/go?token=[REDACTED]&port=8181',
    ['U3AX_V6BL'],['port=8181'],[]],
  ['duration','password=R5AX_C3BL\nrequest_duration=1234ms\nrequest_timeout=1s',
    'password=[REDACTED]\nrequest_duration=1234ms\nrequest_timeout=1s',
    ['R5AX_C3BL'],['request_duration=1234ms','request_timeout=1s'],[]],
  ['overlap','password=R5AX_C3BL\nrequest_duration=1234ms\nrequest_timeout=1s',
    'password=[REDACTED]\nrequest_timeout=1s',['R5AX_C3BL','1234ms'],
    ['request_duration=1234ms','request_timeout=1s'],[],['C3BL\nrequest_duration=1234ms']]
].map(([id,text,expected,hide,required,optional,manual=[]])=>({id,text,expected,hide,required,optional,manual}));

function inspect(p,body) {
  const full=p.hide.some(value=>body.includes(value));
  const partial=p.hide.some(value=>!body.includes(value) && value.split('_').some(v=>body.includes(v)));
  const lost=p.required.filter(value=>!body.includes(value)).length;
  const extra=p.optional.filter(value=>!body.includes(value)).length;
  const timing=p.id==='duration'||p.id==='overlap';
  const decision=timing?incident([{text:p.text,clean:body}],'duration'):null;
  const actual=decision?(decision.state==='over' && decision.delta==='234'?'over:234':decision.state):
    lost?'hidden':'visible';
  const before=timing?'over:234':'visible';
  const intentional=p.manual.length>0;
  return {id:p.id,full,partial,lost,extra,safeExtra:!!extra&&!lost&&!full&&!partial,
    before,expected:intentional?'hidden':before,actual,intentional,evidence:!lost};
}
function verify(p,body) {
  const row=inspect(p,body);
  assert(!row.full&&!row.partial,p.id+' disclosure');
  // Also reject any unlabelled fragment, including a single character.
  assert.equal(body,p.expected,p.id+' output');
  assert.equal(row.actual,row.expected,p.id+' answer');
  return row;
}
async function run() {
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'ss51-'));
  const archive=path.join(folder,'batch.zip');
  const channels={copy:[],markdown:[],zip:[]};
  try {
    for(const p of packets) {
      for(const value of [...p.hide,...p.required,...p.optional]) assert(p.text.includes(value));
      const files=sanitize([{text:p.text}],p.manual);
      const markdown=zip.markdownText(files);
      const fence=String.fromCharCode(96).repeat(3);
      const prefix='## file-01.txt\n\n'+fence+'text\n';
      assert(markdown.startsWith(prefix)&&markdown.endsWith('\n'+fence));
      fs.writeFileSync(archive,Buffer.from(await zip(files).arrayBuffer()));
      const unzip=(...args)=>execFileSync('unzip',args,{encoding:'utf8'});
      assert.equal(unzip('-Z1',archive).trim(),'file-01.txt');
      channels.copy.push(verify(p,files[0].clean));
      channels.markdown.push(verify(p,markdown.slice(prefix.length,-4)));
      channels.zip.push(verify(p,unzip('-p',archive,'file-01.txt')));
    }
  } finally {fs.rmSync(folder,{recursive:true,force:true});}
  return Object.fromEntries(Object.entries(channels).map(([name,rows])=>[name,{
    packets:rows.length,affected:Object.fromEntries(['full','partial','safeExtra','lost']
      .map(k=>[k,rows.filter(r=>r[k]).length])),decisions:summarize(rows),rows
  }]));
}
module.exports={packets,inspect,verify,run};
