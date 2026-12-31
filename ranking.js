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
  return {expand,adjust,score,top};
})();
if(typeof module!=='undefined') module.exports=lineRanking;
