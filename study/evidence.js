'use strict';
// Synthetic holdout. Each row has a role, service and (when applicable) an
// alternative evidence label. Rows with the same label satisfy a single need.
const row=(text,role,service='inventory',label=role)=>({text,role,service,label});
const noise=i=>row('10:20:0'+i+' INFO port check started','noise','inventory',null);
function packet(id,{shuffle=false,missing=false,hidden=false,other=false,listen=false}={}) {
  const name=other?'warehouse':'inventory',port=other?'7100':'7200';
  const log=[row('GET /items → 502 Bad Gateway','status'),noise(1),noise(2),noise(3),
    row('server: entry.example.org','front'),row('upstream: http://inventory.example.org:7100','upstream')];
  const proxy=[row('server {','block'),row('  server_name entry.example.org;','front'),
    row('  listen 8443;','listen'),row('  proxy_pass http://inventory.example.org:7100;','proxy'),row('}','end')];
  const app=[row('services:','root',name),row('  '+name+':','service',name),
    row('    hostname: '+name+'.example.org','hostname',name),row('    environment:','env',name),
    row('      RETRIES: 7100','decoy',name)];
  if(!missing) app.push(row('      PORT: '+port,'application',name));
  return {id,family:'inventory',files:shuffle?[app,log,proxy]:[log,proxy,app],
    manual:hidden?[port]:[],question:listen?'listen':'compare',
    required:listen?['listen']:['upstream','proxy','application'],
    expected:listen?'visible':missing?'missing':hidden?'hidden':other?'review':'different'};
}
const packets=[
  packet('stock'),packet('reordered',{shuffle:true}),packet('inbound',{listen:true}),
  packet('omitted',{missing:true}),packet('manual',{hidden:true}),packet('foreign',{other:true}),
  {id:'reports',family:'reports',question:'listen',required:['listen'],manual:[],expected:'visible',
    files:[[row('listen 4567;','listen','reports'),row('listen 4567;','listen','reports')]]},
  {id:'worker',family:'worker',question:'listen',required:['listen'],manual:['9876'],expected:'hidden',
    files:[[row('listen 9876;','listen','worker')]]}
];
module.exports=packets;
