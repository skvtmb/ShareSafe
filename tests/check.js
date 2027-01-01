const assert = require('node:assert/strict');
const sanitize = require('../redact');
const zipClean = require('../zip');
const {execFileSync} = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const files = [
  {name:'original.example.org',text:'proxy_pass http://app.example.org:8080;\nuser@example.org 192.0.2.1\nИван'},
  {name:'second',text:'APP.EXAMPLE.ORG:8000 192.0.2.1\nAPI_KEY: demo-value\nИван\nпроверка'}
];
const data = sanitize(files,['Иван']);
assert.equal(data[0].clean,'proxy_pass http://host-01:8080;\nemail-01 ip-01\n[REDACTED]');
assert.equal(data[1].clean,'host-01:8000 ip-01\nAPI_KEY: [REDACTED]\n[REDACTED]\nпроверка');
for (const text of ['Authorization: Bearer DEMO_TEST','{"password":"DEMO_TEST"}','https://user:DEMO_TEST@example.org','-----BEGIN PRIVATE KEY-----\nDEMO_TEST\n-----END PRIVATE KEY-----','export TOKEN=DEMO_TEST','password: "abc\\"DEMO_TEST"']) {
  assert(!sanitize([{text}])[0].clean.includes('DEMO_TEST'),text);
}
assert.equal(sanitize([{text:'abcde'}],['abc','cde'])[0].clean,'[REDACTED]');
async function checkZip() {
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'sharesafe-'));
  const zip=path.join(temp,'test.zip');
  try {
    fs.writeFileSync(zip,Buffer.from(await zipClean(data).arrayBuffer()));
    const unzip=(...args)=>execFileSync('unzip',args,{encoding:'utf8'});
    assert.equal(unzip('-Z1',zip),'file-01.txt\nfile-02.txt\n');
    for (const f of data) assert.equal(unzip('-p',zip,f.output),f.clean);
    console.log('PASS: replacements, overlaps, archive names, CRC and UTF-8 content');
  } finally {fs.unlinkSync(zip);fs.rmdirSync(temp);}
}
async function checkCopies(text, absent, present) {
  const [file] = sanitize([{text}]);
  function verify(value) {
    for (const token of absent) assert(!value.includes(token), 'Unexpected ' + token);
    for (const token of present) assert(value.includes(token), 'Missing ' + token);
  }
  verify(file.clean);
  const bytes = Buffer.from(await zipClean([file]).arrayBuffer());
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sharesafe-'));
  try {
    const pathZip = path.join(dir,'out.zip');
    fs.writeFileSync(pathZip,bytes);
    verify(execFileSync('unzip',['-p',pathZip,'file-01.txt'],{encoding:'utf8'}));
  } finally { fs.rmSync(dir,{recursive:true}); }
}

async function regressions() {
  const clean=text=>sanitize([{text}])[0].clean;
  await checkCopies('?token=DEMO%26a&port=8080&token=DEMO2&next=api.example.org',
    ['DEMO'],['?token=[REDACTED]&port=8080&token=[REDACTED]&next=host-01']);
  assert.equal(clean('https://example.org?token=DEMO&port=8080&email=a@example.org'),
    'https://host-01?token=[REDACTED]&port=8080&email=email-01');
  assert.equal(clean('?token= DEMO&port=8080'),'?token= [REDACTED]&port=8080');
  assert.equal(clean('{"url":"https://example.org?token=DEMO&port=8080"}'),
    '{"url":"https://host-01?token=[REDACTED]&port=8080"}');
  const payload='{"password":123,"port":8000,"items":[{"apiKey":"DEMO\\"A","host":"db.example.org"},{"token":false}]}';
  assert.deepEqual(JSON.parse(clean(payload)),{password:'[REDACTED]',port:8000,items:[{apiKey:'[REDACTED]',host:'host-01'},{token:'[REDACTED]'}]});
  await checkCopies(payload,['DEMO','123'],['"port":8000','"password":"[REDACTED]"']);
  assert.equal(clean('{"secret":{"x":"DEMO"},"n":1}'),'{"secret":"[REDACTED]","n":1}');
  assert(sanitize([{text:'{"password":"DEMO",'}])[0].jsonWarning);
  assert.deepEqual(sanitize([{text:'api.example.org 192.0.2.1 a@example.org'},{text:'HOST-01 ip-01 email-01 API.EXAMPLE.ORG'}]).map(f=>f.clean),
    ['host-02 ip-02 email-02','HOST-01 ip-01 email-01 host-02']);
  assert.equal(clean('at main.go:42 src/server.ts:18 https://main.go:443'),'at main.go:42 src/server.ts:18 https://host-01:443');
  await checkCopies('[2001:db8::1]:8080 2001:0db8:0:0:0:0:0:1 ::1 14:02:06 999.1.2.3',
    ['db8','::1'],['[ip-01]:8080 ip-01 ip-02 14:02:06 999.1.2.3']);
  assert.equal(clean('::ffff:192.0.2.1 192.0.2.1'),'ip-01 ip-02');
  for (const marker of ['|','>','|-','|+','>-','>+','|2-']) {
    for (const nl of ['\n','\r\n']) {
      await checkCopies(['app:', '  password: '+marker+' # example','    DEMO_A','','    DEMO_B','  port: 8000'].join(nl),
        ['DEMO_A','DEMO_B'], ['password: [REDACTED]', nl+'  port: 8000']);
    }
  }
  await checkCopies('- token: >\n    DEMO_END',['DEMO_END'],['[REDACTED]']);
  assert.deepEqual(sanitize([{text:'app:\n  password: |\n  unclear'}])[0].warnings,[2]);
  await checkZip();
}
regressions().then(require('./utility')).then(require('./coverage')).then(require('./metrics')).then(require('./release')).then(require('./decision-exports')).then(require('./sufficiency')).then(require('./comparison')).catch(error=>{console.error(error.message);process.exitCode=1;});

const {markdownText}=require('../zip');
const scoped=sanitize([
  {id:1,name:'private.log',text:'Person\r\n\r\npassword: DEMO_ONLY\n````'},
  {id:2,name:'private.log',text:'Person\n[2001:db8::1]'}
],[{value:'Person',id:1}]);
assert.deepEqual(scoped[0].spans.map(s=>[s.line,s.reason]),[[1,'manual'],[3,'field']]);
assert.equal(scoped[1].spans[0].reason,'ipv6');
assert.equal(scoped[1].clean,'Person\n[ip-01]');
assert.equal(markdownText(scoped),
  '## file-01.txt\n\n`````text\n[REDACTED]\n\npassword: [REDACTED]\n````\n`````\n\n## file-02.txt\n\n```text\nPerson\n[ip-01]\n```');
assert.equal(markdownText([]),'');
assert.equal(sanitize([{text:'password: |\n  DEMO_ONLY'}])[0].spans[0].reason,'yaml');
assert.equal(sanitize([{text:'{"password":123}'}])[0].spans[0].reason,'json');

const multiline='note\r\npassword: DEMO port=8080\rtoken: ONE TWO';
assert.deepEqual(sanitize([{text:multiline}],[multiline])[0].fieldWarnings,[2,3]);
assert.deepEqual(sanitize([{text:'password: | # example\n  DEMO'}])[0].fieldWarnings,[]);
require('./diagnostics');
require('./study');
require('./ranking');

require('./privacy');
require('./context');
require('./trial');
require('./decisions');
const ablation=require('../study/ablation')();
assert.equal(ablation.runs.length,32);
assert(ablation.runs.every(r=>r.complete===8));
console.log('PASS SS-49: fixed thresholds, missing votes and placebo comparisons');
require('./explanations');
require('./design');
require('./sources');
require('./fuzzy');
