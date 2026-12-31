'use strict';
// Each annotation identifies a source range and its independently expected replacement.
function file(name,format,source,annotations=[]) {
  const ranges=annotations.map(([field,value,replacement='[REDACTED]'])=>{
    const start=source.indexOf(value);
    if(start<0 || start!==source.lastIndexOf(value)) throw Error('Invalid marker '+field);
    return {field,start,end:start+value.length,replacement};
  }).sort((a,b)=>a.start-b.start);
  return {name,format,text:source,ranges};
}

function gateway(id,hide='',missing=false,other=false) {
  const target='orders.example.org', external='shop.example.org', email='admin@example.org';
  const service=other?'other.example.org':target;
  const port=other?'8080':'8000';
  const manual=value=>hide===value?[['manual',value]]:[];
  const files=[
    file('gateway.log','log',
      '14:02:06  GET /orders  →  502 Bad Gateway\n\nclient: 192.0.2.14\nserver: shop.example.org\nupstream: http://orders.example.org:8080\nerror: connection refused\n\ncontact: admin@example.org',
      [['client','192.0.2.14','ip-01'],['server',external,'host-01'],['target',target,'host-02'],
       ['contact',email,'email-01'],...manual('8080'),...manual('connection refused')]),
    file('nginx.conf','nginx','server {\n  listen 443;\n  server_name shop.example.org;\n  location /orders {\n    proxy_pass http://orders.example.org:8080;\n  }\n}',
      [['server',external,'host-01'],['target',target,'host-02'],...manual('8080')]),
    file('compose.yml','yaml','services:\n  orders:\n    hostname: '+service+'\n    image: orders:latest\n    environment:\n'+
      (missing?'      RETRIES: 8000\n':'      PORT: '+port+'\n')+'      API_KEY: DEMO_ONLY\n      CONTACT: admin@example.org',
      [['service',service,other?'host-03':'host-02'],['key','DEMO_ONLY'],['contact',email,'email-01'],...manual('8000')])
  ];
  return {family:'gateway',id,files,manual:hide?[hide]:[],
    facts:['status','refusal','identity','upstream','application'],
    required:['identity','upstream','application'],
    absent:missing?['application']:other?['identity']:[],
    lost:hide?[{'8000':'application','8080':'upstream','connection refused':'refusal'}[hide]]:[]};
}

function boundary(id,source,value,review,format='field') {
  return {family:'boundary',id,files:[file('sample.txt',format,source,[['password',value]])],
    manual:[],review:review?[1]:[],facts:[],required:[],absent:[],lost:[]};
}

function incident(family,variant) {
  const auth=family==='auth', missing=variant==='missing', decoy=variant==='decoy';
  const facts=auth?['status','scheme']:['duration','limit'];
  const hidden=auth?'Bearer':'1500';
  const lost=auth?'scheme':'duration';
  const annotations=[['token','FIXTURE_VALUE']];
  const lines=auth?['HTTP/1.1 401 Unauthorized','Authorization: '+(missing||decoy?'':'Bearer ')+'FIXTURE_VALUE']:
    ['request_duration=1500ms','?token=FIXTURE_VALUE'];
  if(decoy) lines.push(auth?'note: Bearer':'retry_delay=2s');
  if(!auth && !missing && !decoy) lines.push('request_timeout=2s');
  const manual=variant==='lost'?[hidden]:[];
  if(manual.length) annotations.push(['manual',hidden]);
  return {family,id:family+'-'+variant,files:[file('event.log',family,lines.join('\n'),annotations)],
    manual,facts,required:facts,absent:missing||decoy?[facts[1]]:[],lost:manual.length?[lost]:[]};
}

module.exports=[
  gateway('baseline'),gateway('hide-app','8000'),gateway('hide-proxy','8080'),
  gateway('hide-refusal','connection refused'),gateway('missing','',true),gateway('different','',false,true),
  ...['auth','timeout'].flatMap(family=>['base','lost','missing','decoy'].map(v=>incident(family,v))),
  boundary('bare','password: DEMO port=8080','DEMO port=8080',true),
  boundary('phrase','password: DEMO word port=8080 end','DEMO word port=8080 end',true),
  boundary('quoted','password: "DEMO word" port=8080','"DEMO word"',false),
  boundary('quoted-port',"password: 'DEMO port=8080 word' port=9000","'DEMO port=8080 word'",false),
  boundary('escaped',String.raw`password: "DEMO\" word" port=8080`,String.raw`"DEMO\" word"`,false),
  boundary('unfinished','password: "DEMO port=8080','"DEMO port=8080',true),
  boundary('adjacent','password: "DEMO"suffix port=8080','"DEMO"suffix port=8080',true),
  boundary('doubled',"password: 'DEMO''HIDDEN' port=8080","'DEMO''HIDDEN' port=8080",true),
  boundary('query','?token=DEMO&port=8080','DEMO',false,'query')
];
