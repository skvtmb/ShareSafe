'use strict';

const secretKey=/(?:password|passwd|secret|token|api[_-]?key|access[_-]?key|authorization|cookie|credential|pwd)/i;

// YAML block scalars end at the next sibling. Keep original offsets for highlighting.
function yamlBlocks(text,hits,warnings) {
  const lines = [...text.matchAll(/([^\r\n]*)(?:\r\n|[\r\n]|$)/g)];
  const header = new RegExp(String.raw`^([ \t]*(?:-[ \t]+)*)["']?[\w.-]*${secretKey.source}[\w.-]*["']?\s*:\s*([|>].*)$`, 'i');
  for (let i=0; i<lines.length; i++) {
    const line=lines[i][1], match=header.exec(line);
    if (!match) continue;
    const number=i+1, indent=match[1].length, start=lines[i].index+line.length-match[2].length;
    let end=lines[i].index+line.length;
    let uncertain=match[1].includes('\t') || !/^[|>](?:[+-]?[1-9]?|[1-9][+-])?\s*(?:#.*)?$/.test(match[2]);
    let depth=0;
    for (let j=i+1; j<lines.length; j++) {
      const row=lines[j][1];
      if (!row.trim()) continue;
      const spaces=row.search(/\S/);
      if (row.slice(0,spaces).includes('\t')) uncertain=true;
      if (spaces<=indent) {
        if (!/^\s*(?:#|-|[\w."' -]+\s*:)/.test(row)) uncertain=true;
        break;
      }
      if (!depth) depth=spaces;
      if (spaces<depth) uncertain=true;
      end=lines[j].index+row.length;
      i=j;
    }
    hits.push({start,end,type:'secret',reason:'yaml'});
    if (uncertain) warnings.push(number);
  }
}

// Scan JSON tokens at their original offsets to preserve whitespace and number precision.
// JSON.parse validates the grammar before this pass.
function scanJSON(text,hits,scan) {
  const tokens=/"(?:\\[\s\S]|[^"\\])*"|[{}\[\]]|[^\s,:"{}\[\]]+/g;
  let sensitive=false, depth=0, start=0;
  for (const match of text.matchAll(tokens)) {
    const token=match[0], end=match.index+token.length;
    if (depth || sensitive) {
      if (!depth) start=match.index;
      if (token==='{' || token==='[') depth++;
      if (token==='}' || token===']') depth--;
      if (!depth) hits.push({type:'secret',start,end,quoted:true,reason:'json'});
      sensitive=false;
      continue;
    }
    if (token[0]!=='"') continue;
    const colon=/\s*:/y;
    colon.lastIndex=end;
    if (colon.test(text)) sensitive=secretKey.test(JSON.parse(token));
    if (!sensitive) scan(token.slice(1,-1),match.index+1);
  }
}

function scanAddresses(text,base,hits) {
  // URL normalizes equivalent IPv6 spellings without making a network request.
  for (const match of text.matchAll(/(?<![\w:])(?:[a-f\d]{0,4}:){2,8}[a-f\d.]+(?![\w:])|(?<![\w:])(?:[a-f\d]{0,4}:){2,8}(?![\w:])/gi)) {
    const value=match[0].replace(/\.+$/,'');
    if (value.length>45 || (!value.includes('::') && value.split(':').length<7)) continue;
    try {
      const key=new URL('http://['+value+']/').hostname;
      const start=base+match.index;
      hits.push({type:'ip',start,end:start+value.length,key,reason:'ipv6'});
    } catch { /* Not a valid address. */ }
  }
}

// Temporary, case-insensitive whole names. Prefer the longest boundary match.
function personalHits(text,rule) {
  const hits=[];
  if(rule.paths) {
    for(const m of text.matchAll(/(?:\/(?:Users|home)\/|[a-z]:\\+Users\\+)([^\\/\r\n"<>:]+?)(?=[\\/]|$)/gim)) {
      const end=m.index+m[0].length;
      hits.push({start:end-m[1].length,end,type:'person',reason:'home'});
    }
  }
  const names=[...new Set(rule.names.map(s=>s.trim()).filter(Boolean))].sort((a,b)=>b.length-a.length);
  if(names.length) {
    const pattern=names.map(s=>s.replace(/[.*+?^\x24{}()|[\]\\]/g,'\\$&')).join('|');
    const word='[\\p{L}\\p{M}\\p{N}_]';
    const regex=new RegExp('(?<!'+word+')(?:'+pattern+')(?!'+word+')','giu');
    for(const m of text.matchAll(regex))
      hits.push({start:m.index,end:m.index+m[0].length,type:'person',reason:'dictionary'});
  }
  return hits;
}

// Each pass works on original offsets. Replacements never become input to another rule.
function sanitize(files, manual = []) {
  const profile=manual.findLast(r=>r.kind==='names');
  const groups = new Map(), reserved=new Set(), counters=new Map();
  for (const {text} of files) {
    for (const [alias] of text.matchAll(/\b(?:host|ip|email|person)-\d+\b/gi)) reserved.add(alias.toLowerCase());
  }
  const rules = [
    ['secret', 'pem', /-----BEGIN [^-\n]*PRIVATE KEY-----[\s\S]*?(?:-----END [^-\n]*PRIVATE KEY-----|$)/gi],
    ['secret', 'query', new RegExp(String.raw`[?&][\w.-]*${secretKey.source}[\w.-]*[ \t]*=[ \t]*([^&#\s]+)`, 'gi'), 1],
    ['secret', 'field', new RegExp(String.raw`(?:^|[\s"'{,])(?:[\w.-]*${secretKey.source}[\w.-]*)["']?[ \t]*[:=][ \t]*((?:"(?:\\[^\r\n]|[^"\\\r\n])*"|'(?:\\[^\r\n]|[^'\\\r\n])*')(?=[ \t\r\n]|$)|([^\r\n]+))`, 'gim'), 1],
    ['secret', 'auth', /\b(?:bearer|basic)[ \t]+([^\s,;]+)/gi, 1],
    ['secret', 'credentials', /\b[\w+.-]{1,32}:\/\/([^\s/?#]+)@/gi, 1],
    ['secret', 'token', /\b(?:gh[pousr]_|github_pat_|sk-|AKIA|xox[baprs]-)[\w.-]{8,}|\beyJ[\w-]+\.[\w-]+\.[\w-]+/g],
    ['email', 'email', /[\w.%+-]{1,100}@[\w.-]{1,253}\.[a-z]{2,}/gi],
    ['ip', 'ipv4', /\b(?:\d{1,3}\.){3}\d{1,3}\b/g],
    ['host', 'host', /\b(?:[a-z0-9][\w-]{0,62}\.){1,32}[a-z]{2,63}\b/gi]
  ];
  return files.map(({text, name, id}, index) => {
    const hits = profile?personalHits(text,profile):[], warnings = [], uncertainFields=[];
    function scan(source,base) {
      scanAddresses(source,base,hits);
      for (const [type, reason, regex, capture] of rules) {
        // Skip expensive searches on long lines without a required delimiter.
        if ((reason==='email' || reason==='credentials') && !source.includes('@')) continue;
        if ((reason==='host' || reason==='ipv4') && !source.includes('.')) continue;
        for (const match of source.matchAll(regex)) {
          const value = match[capture || 0];
          const offset = match.index + match[0].length - value.length;
          if (type==='ip' && value.split('.').some(n=>Number(n)>255)) continue;
          if (type==='host' && !source.slice(Math.max(0,offset-3),offset).endsWith('://')) {
            if (/\.(log|txt|conf|yaml|yml|json|js|css|html|py|png|jpg|env|xml)$/i.test(value)) continue;
            if (/\.(go|ts|tsx|jsx|rs|java|cpp|rb)$/i.test(value) &&
                /(?:\bat\s+|[/\\])$/.test(source.slice(Math.max(0,offset-12),offset)) &&
                /^:\d+/.test(source.slice(offset+value.length,offset+value.length+12))) continue;
          }
          // A complete, standalone HTTP header is covered by the auth rule.
          // Keep the entire field secret for ambiguous or multi-part values.
          if (reason==='field' && !json && /^(?:bearer|basic)[ \t]+[A-Za-z0-9._~+\/-]+=*[ \t]*$/i.test(value)) {
            const prefix=source.slice(source.lastIndexOf('\n',offset-1)+1,offset);
            if (/^[ \t]*(?:request_id=[\w.-]+[ \t]+)?authorization[ \t]*:[ \t]*$/i.test(prefix)) continue;
          }
          const start=base+offset;
          // A space can be part of a password. Never split bare values at " port=".
          hits.push({start,end:start+value.length,type,reason});
          if (reason==='field' && match[2] &&
              (/^["']/.test(value) || /\S[ \t]+\S/.test(value))) uncertainFields.push(start);
        }
      }
    }
    let json=false, jsonWarning=false;
    if (/^\s*[\[{]/.test(text) || /\.json$/i.test(name || '')) {
      try { JSON.parse(text); json=true; }
      catch { jsonWarning=/^\s*(?:\{|\[\s*[{"])/.test(text) || /\.json$/i.test(name || ''); }
    }
    if (json) scanJSON(text,hits,scan);
    else {
      if (/[|>]/.test(text)) yamlBlocks(text,hits,warnings);
      scan(text,0);
      // A challenge may contain quoted parameters with spaces, commas or semicolons.
      for(const m of text.matchAll(/^[ \t]*(?:request_id=[\w.-]+[ \t]+)?(www-authenticate|request):[ \t]*([^\r\n]+)/gim)) {
        const value=m[2], scheme=/^(Basic|Bearer|Digest|Negotiate)(?:[ \t]+|$)/i.exec(value);
        if(m[1].toLowerCase()==='request' && !scheme) continue;
        const end=m.index+m[0].length,start=end-value.length+(scheme?.[0].length||0);
        if(start<end) hits.push({start,end,type:'secret',reason:'auth'});
      }
    }
    for (const rule of manual) {
      if (rule.kind==='names') continue;
      if (rule.id != null && rule.id !== id) continue;
      const value=typeof rule==='string'?rule:rule.value;
      if (!value) continue;
      for (let i = text.indexOf(value); i >= 0; i = text.indexOf(value,i+1))
        hits.push({start:i, end:i+value.length, type:'manual',reason:'manual'});
    }
    const spans = [];
    for (const hit of hits.sort((a,b) => a.start-b.start || b.end-a.end)) {
      const prev = spans.at(-1);
      if (!prev || prev.end <= hit.start) spans.push(hit);
      else {
        // A merged secret still needs a warning if a user rule crossed a diagnostic line.
        if (hit.type==='manual' || prev.type==='manual') prev.manual=true;
        if (hit.end > prev.end) {
          prev.type='secret';
          prev.reason='overlap';
        } else if (hit.type==='secret' && prev.type!=='secret') {
          prev.type='secret';
          prev.reason=hit.reason;
        }
        if (hit.type==='manual' && prev.type!=='secret') {prev.type='manual';prev.reason='manual';}
        prev.end = Math.max(prev.end, hit.end);
      }
    }
    // Keep source lines independent of manual spans that may cover multiple fields.
    const fieldWarnings=[];
    if (uncertainFields.length) {
      const blocks=new Set(hits.filter(h=>h.reason==='yaml').map(h=>h.start));
      let cursor=0, row=1;
      for (const offset of uncertainFields) {
        if (blocks.has(offset)) continue;
        for (;cursor<offset;cursor++) {
          if (text[cursor]==='\n' || (text[cursor]==='\r' && text[cursor+1]!=='\n')) row++;
        }
        if (fieldWarnings.at(-1)!==row) fieldWarnings.push(row);
      }
    }
    let pos = 0, line = 1, lineStart = 0, clean = '';
    for (const span of spans) {
      const {start,end,type} = span;
      for (let i=lineStart;i<start;i++) {
        if (text[i]==='\n' || (text[i]==='\r' && text[i+1]!=='\n')) line++;
      }
      lineStart=start;
      span.line=line;
      let replacement = span.quoted ? '"[REDACTED]"' : '[REDACTED]';
      if (type !== 'secret' && type !== 'manual') {
        if (!groups.has(type)) groups.set(type,new Map());
        const ids = groups.get(type), key = span.key || text.slice(start,end).toLowerCase();
        if (!ids.has(key)) {
          let number=counters.get(type) || 0, alias;
          do { alias=type+'-'+String(++number).padStart(2,'0'); } while (reserved.has(alias));
          counters.set(type,number);
          ids.set(key,alias);
        }
        replacement = ids.get(key);
      }
      span.replacement = replacement;
      clean += text.slice(pos,start) + replacement;
      pos = end;
    }
    clean+=text.slice(pos);
    if (json) {
      try { JSON.parse(clean); } catch { jsonWarning=true; }
    }
    return {name,text,warnings,fieldWarnings,jsonWarning,spans,clean,output:'file-'+String(index+1).padStart(2,'0')+'.txt'};
  });
}
if (typeof module !== 'undefined') module.exports = sanitize;
