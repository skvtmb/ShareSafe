'use strict';
// Experimental renderers live only in the synthetic benchmark.
(async()=>{
  const now=()=>performance.now();
  const pause=()=>new Promise(resolve=>setTimeout(resolve,0));
  const requireMatch=(v,msg)=>{if(!v) throw Error(msg);};
  const workerURL=URL.createObjectURL(new Blob([workerSource,
    '\nonmessage=e=>postMessage(sanitize(...e.data)[0]);'],{type:'text/javascript'}));
  async function scan(method,text,rules) {
    const args=[[{text}],rules];
    if(method!==2) return sanitize(...args)[0];
    const worker=new Worker(workerURL);
    try {
      return await new Promise((resolve,reject)=>{
        worker.onmessage=e=>resolve(e.data);
        worker.onerror=()=>reject(Error('worker'));
        worker.postMessage(args);
      });
    } finally {worker.terminate();}
  }
  async function renderBatch(method,text,rules=[]) {
    const ticket=version,start=now();
    const file=await scan(method,text,rules);
    if(ticket!==version) return null;
    const scanned=now();
    if(method===1) {
      const panes=[$('original'),$('clean')];
      panes.forEach(p=>p.replaceChildren());
      let pos=0;
      for(const [i,s] of file.spans.entries()) {
        if(i && i%128===0) {
          await pause();
          if(ticket!==version) return null;
        }
        panes.forEach((pane,j)=>{
          const mark=document.createElement('mark');
          mark.textContent=j?s.replacement:text.slice(s.start,s.end);
          mark.onclick=()=>{if(getSelection().isCollapsed) focusMatch(i,true);};
          pane.append(text.slice(pos,s.start),mark);
        });
        pos=s.end;
      }
      panes.forEach(p=>p.append(text.slice(pos)));
    } else {
      draw($('original'),file,false);
      draw($('clean'),file,true);
    }
    $('original').scrollHeight;
    $('clean').scrollHeight;
    const end=now();
    return {file,scan:scanned-start,layout:end-scanned,total:end-start};
  }
  try {
    const output=[];
    for(const n of [128,2048]) {
      const input='SS50-marker\n'+('password=FAKE_DENSE\n').repeat(n);
      const text=input+'info line\n'.repeat(7000).slice(0,65536-input.length);
      const ref=sanitize([{text}])[0];
      requireMatch(ref.spans.length===n && text.length===65536,'fixture');
      for(let round=0;round<repetitions;round++) for(let i=0;i<3;i++) {
        const method=(round+i)%3;
        replaceAll([{text:'ready'}]);
        await pause();
        const start=now();
        const delay=new Promise(resolve=>{
          const input=document.createElement('input');
          input.oninput=()=>resolve(now()-start);
          setTimeout(()=>input.dispatchEvent(new Event('input')),0);
        });
        const first=await renderBatch(method,text);
        const lag=await delay;
        requireMatch(first.file.clean===ref.clean && JSON.stringify(first.file.spans)===JSON.stringify(ref.spans),'ranges');
        const hidden=await renderBatch(method,text,['SS50-marker']);
        requireMatch(!hidden.file.clean.includes('SS50-marker'),'mask');
        const undo=await renderBatch(method,text);
        requireMatch(undo.file.clean===ref.clean && $('clean').textContent===ref.clean &&
          $('original').textContent===text && $('clean').children.length===n,'undo');
        const clear=now();
        $('reset').click();
        $('original').scrollHeight;
        const elapsed=now()-clear;
        requireMatch(!$('clean').textContent && !$('original').textContent,'reset');
        output.push([n,method,first.scan,first.layout,first.total,lag,undo.total,elapsed].map(x=>Math.round(x*10)/10));
      }
      for(const method of (n>128?[1,2]:[2])) {
        replaceAll([{text:'old'}]);
        const pending=renderBatch(method,text);
        await Promise.resolve();
        replaceAll([{text:'next'}]);
        requireMatch(await pending===null && $('clean').textContent==='next','cancel');
      }
    }
    URL.revokeObjectURL(workerURL);
    location.replace(reportURL+'/pass?dense='+output.map(row=>row.join(',')).join('_'));
  } catch(e) {location.replace(reportURL+'/fail?dense='+encodeURIComponent(e.message));}
})();
