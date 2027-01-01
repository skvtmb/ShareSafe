'use strict';
// Only return controlled labels, copy offsets and differences derived from visible values.
function incidentEvidence(files,question,selection=0,shared=false) {
  const timing=question==='duration';
  const required=timing?['duration','limit']:[question,'status'];
  function parse(field) {
    const groups=new Map();
    files.forEach((f,file)=>{
      let line=0,requests=0;
      const touched=new Set(),starts=new Map();
      for(const m of f[field].matchAll(/([^\r\n]*)(?:\r\n?|\n|$)/g)) {
        line++;
        const raw=m[1].trim();
        if(!raw) continue;
        if(/^(?:GET|HEAD|POST|DELETE|PUT|PATCH|OPTIONS)\s+\S+/i.test(raw)) requests++;
        const tag=/^request_id=([\w.-]+)\s+/i.exec(raw);
        if(!tag && /^(?:request_id|trace_id)\s*[:=]/i.test(raw)) requests+=2;
        const body=tag?raw.slice(tag[0].length):raw;
        if(tag && /^(?:GET|HEAD|POST|DELETE|PUT|PATCH|OPTIONS)\s+\S+/i.test(body)) {
          const key='id:'+tag[1];
          starts.set(key,(starts.get(key)||0)+1);
        }
        let role,value;
        if(timing) {
          const pair=/^(request_duration|request_timeout|timeout)\s*[:=]\s*(.*)$/i.exec(body);
          const upload=/^elapsed\s+upload\s*[:=]\s*(.*)$/i.exec(body);
          if(!pair && !upload) continue;
          role=upload || pair[1].toLowerCase()==='request_duration'?'duration':'limit';
          const quantity=/^(\d{1,12})(?:\.(\d{1,6}))?\s*(ms|s)$/i.exec(upload?upload[1]:pair[2]);
          // Integer millionths of a millisecond avoid floating-point equality errors.
          if(quantity) value=BigInt(quantity[1]+(quantity[2]||'').padEnd(6,'0'))*
            (quantity[3].toLowerCase()==='s'?1000n:1n);
        } else {
          const header=/^(authorization|request|www-authenticate)\s*:\s*(.*)$/i.exec(body);
          if(header) {
            role=header[1].toLowerCase()==='www-authenticate'?'challenge':'client';
            const scheme=/^(Basic|Bearer|Digest|Negotiate)(?:\s|$)/i.exec(header[2]);
            value=scheme && ({basic:'Basic',bearer:'Bearer',digest:'Digest',negotiate:'Negotiate'})[scheme[1].toLowerCase()];
          } else if(/^(?:HTTP\/[\d.]+\s+|(?:response|status)\s*[:=]\s*)?401(?:\s|$)/i.test(body)) {
            role='status';value=401;
          } else continue;
        }
        if(groups.size>100) return;
        const id=tag?'id:'+tag[1]:'file:'+file;
        if(!groups.has(id)) groups.set(id,{rows:new Map(),sources:new Set(),conflict:false});
        const group=groups.get(id);
        touched.add(group);
        group.sources.add(file);
        const existing=group.rows.get(role);
        if(existing) {
          if(tag || role!=='status' || existing.raw===raw) group.conflict=true;
          continue;
        }
        group.rows.set(role,{value,raw,file,role,positions:[{line,start:m.index,length:m[1].length}]});
      }
      if(requests>1) for(const group of touched) group.conflict=true;
      for(const [key,n] of starts) if(n>1 && groups.has(key)) groups.get(key).conflict=true;
    });
    return groups;
  }
  const before=parse('text'),after=parse('clean');
  const ids=[...before.keys()];
  const count=ids.length;
  const result={count,hits:[],missing:[],gaps:[],state:'missing'};
  if(count>100) return {...result,count:0,state:'review'};
  if(!count) {
    result.missing=required;
    result.gaps=required.map(role=>({role,cause:'absent'}));
    return result;
  }
  if(count>1 && (ids.some(id=>id.startsWith('file:')) || !selection)) {
    result.state='review';
    if(ids.some(id=>id.startsWith('file:'))) result.count=0;
    return result;
  }
  const id=ids[(selection||1)-1];
  const src=before.get(id),copy=after.get(id);
  if(!src || src.conflict || copy?.conflict) return {...result,state:'review'};
  const uncertain=src.sources.size>1 ||
    (id.startsWith('id:') && [...src.sources].some(i=>files[i].unknownSource));
  if(src.sources.size>1) result.crossFile=true;
  let hidden=false,invalid=false;
  for(const key of required) {
    const original=src.rows.get(key),row=copy?.rows.get(key);
    if(!original) {
      result.missing.push(key);
      const elsewhere=ids.some(k=>k!==id && before.get(k).rows.has(key));
      result.gaps.push({role:key,cause:elsewhere?'other':'absent'});
      continue;
    }
    if(original.value==null) invalid=true;
    else if(!row || row.file!==original.file || row.value!==original.value) {
      hidden=true;
      result.gaps.push({role:key,cause:'hidden'});
      continue;
    }
    if(row) result.hits.push({file:row.file,role:row.role,positions:row.positions});
  }
  if(uncertain && !invalid && !hidden && !result.missing.length) {
    result.trace=result.hits.map(({role,file,positions})=>({role,file,line:positions[0].line}));
    if(shared!==true) return {...result,hits:[],state:'review'};
  }
  if(invalid) result.state='review';
  else if(hidden) result.state='hidden';
  else if(!result.missing.length) {
    if(timing) {
      const diff=copy.rows.get('duration').value-copy.rows.get('limit').value;
      result.state=diff>0n?'over':diff<0n?'under':'equalTime';
      const abs=diff<0n?-diff:diff;
      const fraction=String(abs%1000000n).padStart(6,'0').replace(/0+$/,'');
      result.delta=String(abs/1000000n)+(fraction?'.'+fraction:'');
    } else {
      result.state='scheme';
      result.scheme=copy.rows.get(question).value;
    }
  }
  return result;
}
if(typeof module!=='undefined') module.exports=incidentEvidence;
