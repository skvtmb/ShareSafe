'use strict';
// Each pass works on original offsets. Replacements never become input to another rule.
function sanitize(files, manual = []) {
  const groups = new Map();
  const rules = [
    ['secret', /-----BEGIN [^-\n]*PRIVATE KEY-----[\s\S]*?(?:-----END [^-\n]*PRIVATE KEY-----|$)/gi],
    ['secret', /(?:^|[\s"'{,?&])(?:[\w.-]*(?:password|passwd|secret|token|api[_-]?key|access[_-]?key|authorization|cookie|credential|pwd)[\w.-]*)["']?[ \t]*[:=][ \t]*("(?:\\[^\r\n]|[^"\\\r\n])*"|'(?:\\[^\r\n]|[^'\\\r\n])*'|[^\r\n]+)/gim, 1],
    ['secret', /\b(?:bearer|basic)[ \t]+([^\s,;]+)/gi, 1],
    ['secret', /\b[\w+.-]{1,32}:\/\/([^\s/]+)@/gi, 1],
    ['secret', /\b(?:gh[pousr]_|github_pat_|sk-|AKIA|xox[baprs]-)[\w.-]{8,}|\beyJ[\w-]+\.[\w-]+\.[\w-]+/g],
    ['email', /[\w.%+-]{1,100}@[\w.-]{1,253}\.[a-z]{2,}/gi],
    ['ip', /\b(?:\d{1,3}\.){3}\d{1,3}\b/g],
    ['host', /\b(?:[a-z0-9][\w-]{0,62}\.){1,32}[a-z]{2,63}\b/gi]
  ];
  return files.map(({text, name}, index) => {
    const hits = [];
    for (const [type, regex, capture] of rules) {
      for (const match of text.matchAll(regex)) {
        const value = match[capture || 0];
        if (type === 'host' && /\.(log|txt|conf|yaml|yml|json|js|css|html|py|png|jpg|env|xml)$/i.test(value)) continue;
        const start = match.index + match[0].length - value.length;
        hits.push({start, end:start + value.length, type});
      }
    }
    for (const value of manual) {
      if (!value) continue;
      for (let i = text.indexOf(value); i >= 0; i = text.indexOf(value,i+1))
        hits.push({start:i, end:i+value.length, type:'manual'});
    }
    const spans = [];
    for (const hit of hits.sort((a,b) => a.start-b.start || b.end-a.end)) {
      const prev = spans.at(-1);
      if (!prev || prev.end <= hit.start) spans.push(hit);
      else {
        if (hit.end > prev.end || hit.type === 'secret') prev.type = 'secret';
        if (hit.type === 'manual' && prev.type !== 'secret') prev.type = 'manual';
        prev.end = Math.max(prev.end, hit.end);
      }
    }
    let pos = 0, clean = '';
    for (const span of spans) {
      const {start,end,type} = span;
      let replacement = '[REDACTED]';
      if (type !== 'secret' && type !== 'manual') {
        if (!groups.has(type)) groups.set(type,new Map());
        const ids = groups.get(type), key = text.slice(start,end).toLowerCase();
        if (!ids.has(key)) ids.set(key, type+'-'+String(ids.size+1).padStart(2,'0'));
        replacement = ids.get(key);
      }
      span.replacement = replacement;
      clean += text.slice(pos,start) + replacement;
      pos = end;
    }
    return {name,text,spans,clean:clean+text.slice(pos),output:'file-'+String(index+1).padStart(2,'0')+'.txt'};
  });
}
if (typeof module !== 'undefined') module.exports = sanitize;
