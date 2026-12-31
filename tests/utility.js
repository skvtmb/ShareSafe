'use strict';
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {execFileSync}=require('node:child_process');
const sanitize=require('../redact');
const zipClean=require('../zip');
const cases=require('./fixtures/incidents');

function requireCase(ok,label) {
  if(!ok) throw Error(label);
}

// Read roles from the files independently of the detector and its span metadata.
function evidence([log,proxy,app],port) {
  const upstream=/^upstream: http:\/\/([^:\s]+):(\S+)$/m.exec(log);
  const target=/proxy_pass http:\/\/([^:\s]+):([^;\s]+);/.exec(proxy);
  const service=/^ +hostname: (\S+)$/m.exec(app)?.[1];
  const front=/^server: (\S+)$/m.exec(log)?.[1];
  return {
    status:/GET \/orders\s+→\s+502 Bad Gateway/.test(log),
    refusal:/^error: connection refused$/m.test(log),
    identity:!!service && service===upstream?.[1] && service===target?.[1] &&
      !!front && front!==service && front===/server_name (\S+);/.exec(proxy)?.[1],
    upstream:upstream?.[2]==='8080' && target?.[2]==='8080',
    application:!!port && /^ +PORT: (\d+)$/m.exec(app)?.[1]===port
  };
}

function checkFacts(c,texts,channel) {
  if(c.family==='auth' || c.family==='timeout') {
    function extract(text) {
      if(c.family==='auth') return {
        status:/^HTTP\/1\.1 401 Unauthorized$/m.test(text),
        scheme:/^Authorization: Bearer \S+$/m.test(text)
      };
      function ms(field) {
        const match=text.match(new RegExp('^'+field+'=(\\d+)(ms|s)$','m'));
        return match && Number(match[1])*(match[2]==='s'?1000:1);
      }
      return {duration:ms('request_duration')===1500,limit:ms('request_timeout')===2000};
    }
    const before=extract(c.files[0].text),after=extract(texts[0]);
    for(const key of c.facts) {
      requireCase(before[key]===!c.absent.includes(key),c.id+' original '+key);
      requireCase(after[key]===(before[key] && !c.lost.includes(key)),c.id+' '+channel+' '+key);
    }
    return;
  }
  if(c.family!=='gateway') return;
  const [log,proxy,app]=c.files.map(f=>f.text);
  const port=/^ +PORT: (\d+)$/m.exec(app)?.[1];
  const before=evidence([log,proxy,app],port), after=evidence(texts,port);
  for(const key of [...c.required,...c.absent,...c.lost]) requireCase(c.facts.includes(key),c.id+' invalid fact');
  for(const key of c.facts) {
    requireCase(before[key]===!c.absent.includes(key),c.id+' original '+key);
    requireCase(after[key]===(before[key] && !c.lost.includes(key)),c.id+' '+channel+' '+key);
  }
  return c.required.some(k=>!before[k])?'missing':c.required.every(k=>after[k])?'visible':'lost';
}

function expected(file,label) {
  let pos=0,clean='';
  for(const r of file.ranges) {
    requireCase(r.start>=pos && r.end>r.start && r.end<=file.text.length,label+' invalid range '+r.field);
    clean+=file.text.slice(pos,r.start)+r.replacement;
    pos=r.end;
  }
  return clean+file.text.slice(pos);
}

function verify(c,channel,actual,wanted) {
  requireCase(actual.length===wanted.length,c.id+' '+channel+' count');
  for(const [i,text] of actual.entries()) {
    const label=c.id+' '+channel+' file-'+(i+1);
    for(const f of c.files) for(const r of f.ranges) {
      requireCase(!text.includes(f.text.slice(r.start,r.end)),label+' exposed '+r.field);
    }
    // Exact equality catches leaked fragments as well as over-redaction.
    requireCase(text===wanted[i],label+' content');
  }
}

async function runCase(c,dir,stats) {
  const label=c.family+'/'+c.id;
  const formats=c.files.map(f=>f.format).join(',');
  if(c.family==='gateway') requireCase(formats==='log,nginx,yaml',label+' invalid file roles');
  else if(['auth','timeout'].includes(c.family)) requireCase(formats===c.family,label+' invalid files');
  else requireCase(c.family==='boundary' && ['field','query'].includes(formats),label+' invalid files');
  const files=sanitize(c.files,c.manual);
  const names=files.map((_,i)=>'file-'+String(i+1).padStart(2,'0')+'.txt');
  const wanted=c.files.map(f=>expected(f,label));
  const copies=files.map(f=>f.clean);
  const state=checkFacts(c,copies,'copy');

  verify(c,'name',files.map(f=>f.output),names);
  for(const [i,f] of files.entries()) {
    const {format,ranges}=c.files[i];
    for(const [j,r] of ranges.entries()) {
      const span=f.spans[j];
      requireCase(span?.start===r.start && span.end===r.end,label+' copy '+format+' '+r.field);
    }
    requireCase(f.spans.length===ranges.length,label+' '+format+' extra span');
    requireCase(String(f.fieldWarnings)===String(c.review||[]),label+' '+format+' review');
    stats[format]=(stats[format]||0)+ranges.length;
  }
  verify(c,'copy',copies,wanted);
  const markdown=zipClean.markdownText(files);
  const blocks=wanted.map((body,i)=>'## '+names[i]+'\n\n```text\n'+body+'\n```');
  verify(c,'markdown',[markdown],[blocks.join('\n\n')]);
  const archive=path.join(dir,'check.zip');
  fs.writeFileSync(archive,Buffer.from(await zipClean(files).arrayBuffer()));
  const unzip=(...args)=>execFileSync('unzip',args,{encoding:'utf8',stdio:'pipe'});
  verify(c,'zip-name',unzip('-Z1',archive).trimEnd().split('\n'),names);
  const entries=names.map(name=>unzip('-p',archive,name));
  verify(c,'zip',entries,wanted);
  checkFacts(c,entries,'zip');
  if(state) console.log(c.id,files.reduce((n,f)=>n+f.spans.length,0),'spans',
    (c.facts.length-c.absent.length-c.lost.length)+'/'+(c.facts.length-c.absent.length),'facts',state);
}

module.exports=async function utility() {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sharesafe-cases-'));
  const stats={},errors=[];
  try {
    for(const c of cases) {
      try { await runCase(c,dir,stats); }
      catch(e) {
        const formats=c.files.map(f=>f.format).join('/');
        errors.push(formats+' '+(e.code || e.status ? c.id+' archive I/O' : e.message));
      }
    }
    console.log('Verified ranges by format',stats);
    if(errors.length) throw Error(errors.length+' failed cases\n'+errors.join('\n'));
    console.log('PASS:',cases.length,'cases, no unexpected disclosures, lost facts or review mismatches');
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
};
