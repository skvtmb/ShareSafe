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
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'sharesafe-browser-'));
const assets=['/style.css','/app.js','/redact.js','/zip.js','/tests/browser.js'];
const baseline=require('./fixtures/incidents')[0].files.map(({name,text})=>({name,text}));
const page=fs.readFileSync(path.join(root,'index.html'),'utf8')
  .replace('</body>','<script src="tests/browser.js"></script></body>');
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/pass' || url.pathname==='/fail') {
    res.end('Done');
    finish(url.pathname==='/pass',url.search);
  } else if(url.pathname==='/') {
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(page);
  } else if(assets.includes(url.pathname)) {
    res.writeHead(200,{'Content-Type':url.pathname.endsWith('.css')?'text/css':'text/javascript; charset=utf-8'});
    if(url.pathname==='/tests/browser.js') res.write("'use strict';\nconst referenceDemo="+JSON.stringify(baseline)+";\n");
    res.end(fs.readFileSync(path.join(root,url.pathname)));
  } else res.writeHead(404).end();
});
let child,done=false;
const timeout=setTimeout(()=>finish(false,'timeout'),45000);
function finish(ok,detail) {
  if(done)return;
  done=true;
  clearTimeout(timeout);
  console.log(ok?'PASS browser':'FAIL browser',detail);
  process.exitCode=ok?0:1;
  server.close();
  server.closeAllConnections();
  child?.kill();
}
server.listen(0,'127.0.0.1',()=>{
  const narrow=process.argv.includes('--mobile');
  const url='http://127.0.0.1:'+server.address().port+(narrow?'/?mobile':'/');
  const args=firefox?['-headless','-no-remote','-profile',profile,'-width',narrow?'390':'1280','-height','860']:
    ['--headless','--disable-background-networking','--no-first-run','--user-data-dir='+profile,'--window-size='+(narrow?'390':'1280')+',860'];
  child=spawn(bin,[...args,url],{stdio:'ignore'});
  child.on('error',e=>finish(false,e.code));
  child.on('close',code=>{
    finish(false,'browser exited '+code);
    fs.rmSync(profile,{recursive:true,force:true,maxRetries:3});
  });
});
