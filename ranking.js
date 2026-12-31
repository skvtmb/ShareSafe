'use strict';
// Directed, local concept links. No redaction rules, raw text or user profiles.
const lineRanking=(()=>{
  const links={
    port:{proxy_pass:.9,upstream:.8,listen:.7,hostname:.55,server:.5},
    authorization:{bearer:.9,basic:.85,authenticate:.7,unauthorized:.6},
    timeout:{request_timeout:.95,deadline:.9,request_duration:.8,elapsed:.7,retry_delay:.5}
  };
  function expand(query,graph=links) {
    const weights=new Map(Object.entries(query));
    // Read only the original query. Newly reached nodes never start another hop.
    for(const [from,u] of Object.entries(query)) {
      for(const [to,s] of Object.entries(graph[from]||{}))
        weights.set(to,Math.max(weights.get(to)||0,Math.min(u,s)));
    }
    return weights;
  }
  function adjust(score,feedback) {
    if(feedback==null) return score;
    return Math.max(0,Math.min(1,score*(1+0.5*feedback)));
  }
  // With binary line features, max-min reduces to max over present terms.
  function score(text,weights,ratings=new Map()) {
    let best=0;
    for(const [term] of text.toLowerCase().matchAll(/[a-z0-9_]+/g)) {
      if(weights.has(term)) best=Math.max(best,adjust(weights.get(term),ratings.get(term)));
    }
    return best;
  }
  function top(copies,concept,mode='exact',ratings=new Map()) {
    if(!Object.hasOwn(links,concept) || !['exact','expanded','feedback'].includes(mode))
      throw Error('Unsupported ranking mode or question');
    const weights=expand({[concept]:1},mode==='exact'?{}:links);
    const active=mode==='feedback'?ratings:new Map();
    const best=[];
    copies.forEach((text,file)=>{
      for(const match of text.matchAll(/([^\r\n]*)(?:\r\n?|\n|$)/g)) {
        const value=score(match[1],weights,active);
        if(value>.5 && (best.length<3 || value>best[2].score)) {
          best.push({file,start:match.index,length:match[1].length,score:value});
          best.sort((a,b)=>b.score-a.score);
          if(best.length>3) best.pop();
        }
      }
    });
    return best.map(hit=>{
      const prefix=copies[hit.file].slice(0,hit.start);
      return {...hit,line:1+(prefix.match(/\r\n?|\n/g)||[]).length};
    });
  }
  // Keep the v0.6 top() intact as an experimental control.
  function find(copies,concept,mode='exact',question='words') {
    const roles=question==='compare'?['upstream','proxy','application']:question==='listen'?['listen']:[];
    const classify=roles.length?(typeof module==='undefined'?portEvidence:require('./ports')).role:null;
    const weights=expand({[concept]:1},mode==='expanded'?links:{});
    const best=[],byRole=new Map();
    let ambiguous=false;
    copies.forEach((text,file)=>{
      const groups=new Map();
      let line=0;
      for(const match of text.matchAll(/([^\r\n]*)(?:\r\n?|\n|$)/g)) {
        line++;
        const raw=match[1];
        if(!raw) continue;
        // Never merge across a service/block boundary or rely on a redaction mask.
        const key=raw.replace(/^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d[ \t]+/,'');
        if(/^\s*(?:(?:service|hostname|server_name|server|request_id)\b|[\w.-]+:\s*$|[{}])/i.test(key) ||
           /\b(?:service|request_id|trace_id)[=:]/i.test(key) || key.includes('[REDACTED]')) groups.clear();
        const prior=groups.get(key);
        if(prior) {
          prior.positions.push({line,start:match.index,length:raw.length});
          continue;
        }
        const role=classify?.(key.trim());
        const value=score(key,weights);
        const required=roles.includes(role) || (question==='compare' && role==='hostname');
        if(!required && (value<=.5 || (best.length===3 && value<=best[2].score))) continue;
        const hit={file,role:role||'match',score:value,positions:[{line,start:match.index,length:raw.length}]};
        if(!key.includes('[REDACTED]')) groups.set(key,hit);
        if(required) {
          if(byRole.has(role)) ambiguous=true;
          else byRole.set(role,hit);
        } else {
          best.push(hit);
          best.sort((a,b)=>b.score-a.score);
          if(best.length>3) best.pop();
        }
      }
    });
    // The supported grammar assigns at most one required role to a line.
    // Taking one representative per role maximizes coverage under the three-line limit.
    const order=(a,b)=>b.score-a.score || a.file-b.file || a.positions[0].line-b.positions[0].line;
    const evidence=roles.map(r=>byRole.get(r)).filter(Boolean).sort(order);
    return {ambiguous,hits:evidence.concat(best).slice(0,3),extra:byRole.get('hostname'),
      missing:roles.filter(r=>!byRole.has(r))};
  }
  return {expand,adjust,score,top,find};
})();
if(typeof module!=='undefined') module.exports=lineRanking;
