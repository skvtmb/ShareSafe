'use strict';
// Run with an existing browser. Serve a fixed allowlist on loopback only.
const http=require('node:http');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawn}=require('node:child_process');
const root=path.join(__dirname,'..');
const bin=process.env.BROWSER_BIN || (process.platform==='darwin'?'/Applications/Firefox.app/Contents/MacOS/firefox':'google-chrome');
const firefox=/firefox/i.test(bin);
const environment=benchmarkEnvironment();
function benchmarkEnvironment() {
  if(!process.argv.includes('--dense')&&!process.argv.includes('--perf')) return;
  const version=require('node:child_process').execFileSync(bin,['--version'],{encoding:'utf8',timeout:10000});
  return {browserVersion:version.trim(),os:os.platform(),kernel:os.release(),arch:os.arch(),node:process.version};
}
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'sharesafe-browser-'));
const offline=process.argv.includes('--offline');
const assets=['/style.css','/app.js','/redact.js','/zip.js','/ports.js','/ranking.js','/context.js','/tests/browser.js'];
const baseline=require('./fixtures/incidents')[0].files.map(({name,text})=>({name,text}));
const dense=process.argv.includes('--dense');
const repetitions=process.argv.includes('--pilot')?1:3;
const browserCode=fs.readFileSync(path.join(root,dense?'tests/dense.js':process.argv.includes('--perf')?'tests/perf.js':'tests/browser.js'),'utf8');
let script;
const page=fs.readFileSync(path.join(root,'index.html'),'utf8')
  // Only the isolated SS-50 harness needs a Blob worker for file:// tests.
  .replace("connect-src 'none'",dense?"worker-src blob:; connect-src 'none'":"connect-src 'none'")
  .replace('</body>','<script src="tests/browser.js"></script></body>');
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(req.method!=='GET' || (!['/pass','/fail'].includes(url.pathname) &&
    (!(url.pathname==='/' || url.pathname==='/favicon.ico' || assets.includes(url.pathname)) ||
    (url.search && !(url.pathname==='/' && url.search==='?mobile'))))) {
    res.writeHead(400).end();
    finish(false,'unexpected request');
    return;
  }
  if(url.pathname==='/pass' || url.pathname==='/fail') {
    res.end('Done');
    finish(url.pathname==='/pass',url.search);
  } else if(url.pathname==='/') {
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(page);
  } else if(assets.includes(url.pathname)) {
    res.writeHead(200,{'Content-Type':url.pathname.endsWith('.css')?'text/css':'text/javascript; charset=utf-8'});
    res.end(url.pathname==='/tests/browser.js'?script:fs.readFileSync(path.join(root,url.pathname)));
  } else res.writeHead(404).end();
});
let child,done=false;
const timeout=setTimeout(()=>finish(false,'timeout'),45000);
function finish(ok,detail) {
  if(done)return;
  done=true;
  clearTimeout(timeout);
  if(dense && ok) {
    const raw=new URLSearchParams(detail).get('dense').split('_').map(s=>s.split(',').map(Number));
    if(raw.length!==6*repetitions || raw.some(r=>r.length!==8 || !r.every(Number.isFinite))) ok=false;
    const medians=[128,2048].flatMap(n=>[0,1,2].map(m=>{
      const rows=raw.filter(r=>r[0]===n&&r[1]===m);
      if(rows.length!==repetitions) throw Error('Missing benchmark run');
      return rows[0].map((_,i)=>rows.map(r=>r[i]).sort((a,b)=>a-b)[Math.floor(rows.length/2)]);
    }));
    console.log(JSON.stringify({browser:firefox?'Firefox':'Chromium',environment,offline,repetitions,raw,medians}));
    detail='';
  }
  if(environment&&!dense&&ok) console.log(JSON.stringify({environment,offline,
    milliseconds:Object.fromEntries([...new URLSearchParams(detail)].map(([key,v])=>[key,Number(v)]))}));
  console.log(ok?'PASS browser':'FAIL browser',detail);
  process.exitCode=ok?0:1;
  server.close();
  server.closeAllConnections();
  child?.kill();
}
server.listen(0,'127.0.0.1',()=>{
  const narrow=process.argv.includes('--mobile');
  const origin='http://127.0.0.1:'+server.address().port;
  script="'use strict';\nconst referenceDemo="+JSON.stringify(baseline)+", reportURL="+JSON.stringify(origin)+";\n"+browserCode;
  if(dense) script='const workerSource='+JSON.stringify(fs.readFileSync(path.join(root,'redact.js'),'utf8'))+
    ',repetitions='+repetitions+';\n'+script;
  let url=origin+'/';
  if(offline) {
    const dir=path.join(profile,'site');
    fs.mkdirSync(path.join(dir,'tests'),{recursive:true});
    for(const asset of assets) {
      if(asset==='/tests/browser.js') fs.writeFileSync(path.join(dir,asset),script);
      else fs.copyFileSync(path.join(root,asset),path.join(dir,asset));
    }
    fs.writeFileSync(path.join(dir,'index.html'),page);
    url=require('node:url').pathToFileURL(path.join(dir,'index.html')).href;
  }
  if(narrow) url+='?mobile';
  const args=firefox?['-headless','-no-remote','-profile',profile,'-width',narrow?'390':'1280','-height','860']:
    ['--headless','--disable-background-networking','--no-first-run','--user-data-dir='+profile,'--window-size='+(narrow?'390':'1280')+',860'];
  child=spawn(bin,[...args,url],{stdio:'ignore'});
  child.on('error',e=>finish(false,e.code));
  child.on('close',code=>{
    finish(false,'browser exited '+code);
    fs.rmSync(profile,{recursive:true,force:true,maxRetries:3});
  });
});
