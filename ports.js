'use strict';
// Recognize only the narrow, single-service structures used in the demo.
// Never return source text, pseudonyms, port numbers or file names.
function portEvidence(files) {
  const unknown={identity:'review',upstream:'review',application:'review',result:'review'};
  function parse(text) {
    const lines=text.split(/\r\n?|\n/).map(s=>s.trim()).filter(Boolean);
    const roles=[
      lines.some(s=>/→\s+502 Bad Gateway$/.test(s)),
      lines.includes('server {'),
      lines[0]==='services:'
    ];
    if(roles.filter(Boolean).length!==1) return null;
    const role=['log','proxy','app'][roles.indexOf(true)];
    let ambiguous=false;
    function one(prefix,pattern) {
      const rows=lines.filter(s=>prefix.test(s));
      if(rows.length>1) ambiguous=true;
      const value=rows[0]?.match(pattern);
      if(rows.length && !value) ambiguous=true;
      return value || [];
    }
    if(role==='app') {
      // Only a single two-space Compose service with a mapping environment.
      if((text.match(/^  [\w.-]+:[ \t]*\r?$/gm)||[]).length!==1 ||
          !/^    environment:[ \t]*\r?$/m.test(text)) ambiguous=true;
      const service=one(/^hostname:/,/^hostname:\s+([\w.-]+)$/)[1];
      const port=one(/^PORT:/,/^PORT:\s+(\d{1,5})$/)[1];
      if(service && !/^    hostname:/m.test(text)) ambiguous=true;
      if(port && !/^    environment:[ \t]*\r?\n(?:      [\w.-]+:[^\r\n]*\r?\n)*      PORT:/m.test(text)) ambiguous=true;
      return {role,service,port,ambiguous};
    }
    const log=role==='log';
    if(lines.filter(s=>log?/→\s+502 Bad Gateway$/.test(s):s==='server {').length!==1) ambiguous=true;
    const front=log?one(/^server:/,/^server:\s+([\w.-]+)$/)[1]:
      one(/^server_name\b/,/^server_name\s+([\w.-]+);$/)[1];
    const [,service,port]=log?one(/^upstream:/,/^upstream:\s+https?:\/\/(?:([\w.-]+)|\[REDACTED\])(?::(?:(\d{1,5})|\[REDACTED\]))?$/):
      one(/^proxy_pass\b/,/^proxy_pass\s+https?:\/\/(?:([\w.-]+)|\[REDACTED\])(?::(?:(\d{1,5})|\[REDACTED\]))?;$/);
    return {role,service,front,port,ambiguous};
  }
  const input={},output={};
  for(const file of files) {
    const before=parse(file.text);
    if(!before || before.ambiguous || input[before.role] ||
       (before.port && (+before.port<1 || +before.port>65535))) return unknown;
    input[before.role]=before;
    const after=parse(file.clean);
    output[before.role]=after?.role===before.role?after:{};
  }
  const {log,proxy,app}=input;
  if(!log && !proxy && !app) return unknown;
  const same=(a,b)=>a.toLowerCase()===b.toLowerCase();
  function linked({log,proxy,app}) {
    return same(log.service,proxy.service) && same(log.service,app.service) &&
      same(log.front,proxy.front) && !same(log.front,log.service);
  }
  const complete=x=>x.log?.service && x.proxy?.service && x.app?.service && x.log.front && x.proxy.front;
  const identity=!complete(input)?'missing':!linked(input)?'review':
    !complete(output)?'hidden':linked(output)?'visible':'review';
  const routes=files.length===1?Object.keys(input).filter(role=>role!=='app'):['log','proxy'];
  const upstream=!routes.length || routes.some(role=>!input[role]?.port)?'missing':
    routes.length===2 && log.port!==proxy.port?'review':
    routes.every(role=>output[role].port===input[role].port)?'visible':'hidden';
  const application=!app?.port?'missing':output.app.port===app.port?'visible':'hidden';
  const states=[identity,upstream,application];
  const result=states.find(s=>s==='review') || states.find(s=>s==='hidden') ||
    states.find(s=>s==='missing') || (+app.port===+proxy.port?'equal':'different');
  return {identity,upstream,application,result};
}

// A role is a locator, never proof that two files describe the same service.
portEvidence.role=function role(line) {
  const valid=value=>+value>=1 && +value<=65535;
  const route=/^(upstream:|proxy_pass)\s+(?:https?:\/\/)?[\w.-]+:(\d{1,5});?$/i.exec(line);
  if(route && valid(route[2])) return route[1].toLowerCase()==='proxy_pass'?'proxy':'upstream';
  const port=/^PORT\s*[:=]\s*(\d{1,5})$/.exec(line);
  if(port && valid(port[1])) return 'application';
  if(/^hostname:\s+[\w.-]+$/.test(line)) return 'hostname';
  if(valid(/^listen\s+(?:[\w.-]+:)?(\d{1,5})(?:\s+ssl)?;?$/.exec(line)?.[1])) return 'listen';
  return null;
};

portEvidence.listener=function listener(files) {
  const rows=text=>text.split(/\r\n?|\n/).map(s=>s.trim()).filter(s=>/^listen\b/.test(s));
  const sources=files.filter(f=>rows(f.text).length);
  if(!sources.length) return 'missing';
  const source=sources[0],fields=rows(source.text);
  if(sources.length!==1 || new Set(fields).size!==1 || !portEvidence.role(fields[0]) ||
    (source.text.match(/^[ \t]*server[ \t]*\{/gm)||[]).length>1) return 'review';
  return rows(source.clean).some(line=>portEvidence.role(line)==='listen')?'visible':'hidden';
};

// Use source and copy states, not search misses (a masked port is not absent).
portEvidence.gaps=function gaps(files,question) {
  const states=question==='listen'?{listen:portEvidence.listener(files)}:portEvidence(files);
  return Object.entries(states).filter(([role,state])=>role!=='result' &&
    (state==='missing'||state==='hidden')).map(([role,state])=>({
      role,cause:state==='hidden'?'hidden':'absent'
    }));
};

// A pointer can locate a line without establishing that its service is unique.
portEvidence.verdict=function verdict(files,question,plan) {
  if(plan.ambiguous) return 'review';
  const state=question==='listen'?portEvidence.listener(files):portEvidence(files).result;
  if(['equal','different'].includes(state) && (!plan.extra || plan.missing.length)) return 'review';
  return state;
};
if(typeof module!=='undefined') module.exports=portEvidence;
