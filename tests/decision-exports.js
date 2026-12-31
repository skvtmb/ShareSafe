'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const clean=require('../redact');
const zip=require('../zip');
const cases=require('../study/decision-set');
module.exports=async function checkCopies() {
  const temp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'ss46-'));
  const archive=path.join(temp,'copies.zip');
  try {
    for(const c of cases) {
      const files=clean(c.files,c.manual);
      const markdown=zip.markdownText(files);
      fs.writeFileSync(archive,Buffer.from(await zip(files).arrayBuffer()));
      for(const f of files) {
        const body=execFileSync('unzip',['-p',archive,f.output],{encoding:'utf8'});
        assert.equal(body,f.clean,c.id);
        assert(markdown.includes(body),c.id);
        for(const value of c.secrets) assert(!body.includes(value)&&!markdown.includes(value),c.id);
      }
    }
  } finally {fs.rmSync(temp,{recursive:true,force:true});}
  console.log('PASS SS-46: copies, Markdown and extracted ZIP entries');
};
