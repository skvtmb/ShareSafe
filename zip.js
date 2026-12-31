'use strict';
// ZIP STORE, no original paths, timestamps or metadata.
function zipClean(files) {
  const local = [], central = [], encoder = new TextEncoder();
  let offset = 0, size = 0;
  function header(bytes, fields) {
    const view = new DataView(new ArrayBuffer(bytes));
    for (const [pos,value,length] of fields)
      if (length === 4) view.setUint32(pos,value,true);
      else view.setUint16(pos,value,true);
    return view.buffer;
  }
  for (const {clean,output} of files) {
    const name = encoder.encode(output), data = encoder.encode(clean);
    let crc = -1;
    for (const byte of data) {
      crc ^= byte;
      for (let i=0;i<8;i++) crc = (crc>>>1) ^ ((crc&1) ? 0xedb88320 : 0);
    }
    const fields = [[4,20],[12,33],[14,~crc,4],[18,data.length,4],[22,data.length,4],[26,name.length]];
    local.push(header(30,[[0,0x04034b50,4],...fields]),name,data);
    central.push(header(46,[[0,0x02014b50,4],[4,20],...fields.map(([p,...v])=>[p+2,...v]),[42,offset,4]]),name);
    offset += 30+name.length+data.length;
    size += 46+name.length;
  }
  const end = header(22,[[0,0x06054b50,4],[8,files.length],[10,files.length],[12,size,4],[16,offset,4]]);
  return new Blob([...local,...central,end],{type:'application/zip'});
}
if (typeof module !== 'undefined') module.exports = zipClean;

// A fence longer than any run in the body keeps embedded Markdown inside the block.
function markdownText(files) {
  return files.map(({output,clean})=>{
    const body=clean.replace(/\r\n?/g,'\n');
    let length=3;
    for (const [run] of body.matchAll(/`+/g)) length=Math.max(length,run.length+1);
    const fence='`'.repeat(length);
    return '## '+output+'\n\n'+fence+'text\n'+body+(body.endsWith('\n')?'':'\n')+fence;
  }).join('\n\n');
}
if (typeof module !== 'undefined') module.exports.markdownText=markdownText;
