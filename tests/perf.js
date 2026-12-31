// Run via node tests/ui.js --perf. Only numeric timings go to loopback.
(async()=>{
  const metrics=new URLSearchParams();
  function measure(key,operation) {
    const start=performance.now();
    operation();
    $('original').scrollHeight;
    $('clean').scrollHeight;
    metrics.set(key+'Ms',(performance.now()-start).toFixed(1));
  }
  for(const kind of ['single','repeated']) {
    const marker='SS45-start';
    const body=kind==='single'?'a'.repeat(2000000):'INFO port check now\n'.repeat(100000);
    const input=marker+body.slice(marker.length);
    let copy;
    measure(kind+'Scan',()=>{copy=sanitize([{text:input}])[0].clean;});
    measure(kind+'Open',()=>replaceAll([{text:input}]));
    manual.push({value:marker});
    refresh();
    if(copy!==input || results[0].clean.includes(marker)) return location.replace(reportURL+'/fail?step=hide');
    measure(kind+'Undo',()=>$('undo').click());
    if(results[0].clean!==input) return location.replace(reportURL+'/fail?step=undo');
    measure(kind+'Clear',()=>$('reset').click());
    if(files.length || results.length || redo.length || $('original').textContent || $('clean').textContent)
      return location.replace(reportURL+'/fail?step=clear');
  }
  const text='INFO port check now\n'.repeat(100000);
  replaceAll([{text}]);
  $('finder').open=true;
  await new Promise(resolve=>setTimeout(resolve,60));
  const times=[];
  for(let i=0;i<6;i++) {
    $('finder').open=false;
    suggest();
    $('finder').open=true;
    const start=performance.now();
    suggest();
    const found=performance.now();
    $('suggestions').firstChild.click();
    $('clean').getBoundingClientRect();
    const end=performance.now();
    if(i) times.push([found-start,end-found]);
    await new Promise(resolve=>setTimeout(resolve,60));
  }
  const median=i=>times.map(r=>r[i]).sort((a,b)=>a-b)[2].toFixed(1);
  location.replace(reportURL+'/pass?'+metrics+'&searchMs='+median(0)+'&jumpMs='+median(1));
})();
