'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const sanitize=require('../redact');
const zip=require('../zip');
const incidents=require('../context');
const ports=require('../ports');
const batches=require('./fixtures/release');
const hash=file=>createHash('sha256').update(fs.readFileSync(path.join(__dirname,'..',file))).digest('hex');
async function release() {
  const dataset=hash('tests/fixtures/release.js');
  assert.equal(dataset,'5a997502481ece1ddf975bac69d3767dab2318110bad975d514447a4c469a700','Frozen SS-45 dataset changed');
  const sources=['redact.js','ports.js','context.js','ranking.js','zip.js','app.js','style.css','index.html','tests/release.js'];
  // Guard the current static architecture. Review any new I/O API explicitly.
  const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
  const html=read('index.html');
  assert.match(html,/<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'">/);
  assert.deepEqual([...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(m=>m[1]).sort(),
    sources.filter(s=>!s.startsWith('tests/') && s!=='index.html').sort());
  assert.doesNotMatch(read('style.css'),/@import|url\s*\(/i);
  for(const file of sources.filter(s=>s.endsWith('.js')&&!s.startsWith('tests/'))) {
    assert.doesNotMatch(read(file),/\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource|localStorage|sessionStorage|indexedDB|caches|serviceWorker|pushState|replaceState)\b|document\.cookie/,file+' I/O');
  }
  const report={version:'1.5.0',synthetic:true,dataset,sources:Object.fromEntries(sources.map(s=>[s,hash(s)])),
    batches:batches.length,files:0,byFormat:{},channels:['copy','markdown','zip'],diagnostics:[]};
  const temp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'ss45-'));
  try {
    const archive=path.join(temp,'batch.zip');
    const unzip=(...args)=>execFileSync('unzip',args,{encoding:'utf8',stdio:'pipe'});
    for(const c of batches) {
      const results=sanitize(c.files.map(({text,format},i)=>({text,name:'private-'+i+'.'+format})),c.manual);
      const names=c.files.map((_,i)=>'file-'+String(i+1).padStart(2,'0')+'.txt');
      assert.deepEqual(results.map(f=>f.output),names,c.id+' names');
      const fence=String.fromCharCode(96).repeat(3);
      const blocks=c.files.map(({expected},i)=>'## '+names[i]+'\n\n'+fence+'text\n'+expected.replace(/\r\n/g,'\n')+'\n'+fence);
      assert.equal(zip.markdownText(results),blocks.join('\n\n'),c.id+' markdown');
      fs.writeFileSync(archive,Buffer.from(await zip(results).arrayBuffer()));
      assert.deepEqual(unzip('-Z1',archive).trimEnd().split('\n'),names,c.id+' archive names');
      for(const [i,{format,expected}] of c.files.entries()) {
        assert.equal(results[i].clean,expected,c.id+' copy');
        assert.equal(unzip('-p',archive,names[i]),expected,c.id+' zip');
        report.byFormat[format]=(report.byFormat[format]||0)+1;
        report.files++;
      }
      if(c.ports) {
        assert.equal(ports(results).result,c.ports,c.id+' link');
        report.diagnostics.push([c.id,'ports',c.ports]);
      }
      for(const [question,[state,value]] of Object.entries(c.questions||{})) {
        const actual=incidents(results,question);
        assert.equal(actual.state,state,c.id+' state');
        assert.equal(actual.scheme??actual.delta,value,c.id+' value');
        report.diagnostics.push([c.id,question,state]);
      }
    }
  } finally {fs.rmSync(temp,{recursive:true,force:true});}
  return report;
}
module.exports=async()=>{const r=await release(); console.log('PASS SS-45:',r.batches,'batches,',r.files,'files, three channels');};
if(require.main===module) release().then(r=>console.log(JSON.stringify(r,null,2)));
