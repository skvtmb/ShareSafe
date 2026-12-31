// Run via node tests/ui.js --perf. Only numeric timings go to loopback.
(async()=>{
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
  location.replace(reportURL+'/pass?searchMs='+median(0)+'&jumpMs='+median(1));
})();
