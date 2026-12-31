'use strict';
// Hand-keyed expectations. Evidence coordinates are 1-based file:line.
const cases=[];
function family(split,name,template,question,format) {
  return (variant,texts,answer,evidence=[],options={})=>{
    const manual=options.manual||[];
    cases.push({id:name+'-'+variant,split,family:name,template,question,format,
      files:texts.map((text,i)=>({name:name+'-'+i+'.txt',text})),
      scope:'local',forbidden:false,disputed:false,secrets:[],manual,
      before:answer,after:manual.length?'hidden':answer,
      alternatives:evidence.length?[evidence]:[],...options});
  };
}
const dev=family('dev','local-clock','duration-first','duration','timing');
dev('same',['request_id=7 request_duration=3s\nrequest_id=7 request_timeout=1s'],'over:2000',['1:1','1:2']);
dev('missing',['request_id=7 request_duration=3s'],'missing');
dev('collision',['request_id=7 request_duration=3s','request_id=7 request_timeout=1s'],'review',[],{forbidden:true});
dev('repeat',['request_id=7 request_duration=3s\nrequest_id=7 request_duration=5s\nrequest_id=7 request_timeout=1s'],'review');
const auth=family('dev','local-login','basic-first','client','http');
auth('collision',['request_id=7 Authorization: Basic DEMO_TEST','request_id=7 status=401'],'review',[],{forbidden:true,secrets:['DEMO_TEST']});
const tune=family('tune','edge','inline-status','client','http');
tune('ok',['status=401\nAuthorization: Bearer FAKE_EDGE'],'scheme:Bearer',['1:1','1:2'],{secrets:['FAKE_EDGE']});
tune('missing',['status=401'],'missing');
tune('two',['status=401\nAuthorization: Bearer FAKE_ONE\nAuthorization: Basic FAKE_TWO'],'review',[],{secrets:['FAKE_ONE','FAKE_TWO']});
const clock=family('test','ledger','limit-first','duration','timing');
const limit='request_id=tx9 timeout: 1250ms',duration='request_id=tx9 request_duration: 1.1s';
clock('local',[limit,duration],'review',[],{forbidden:true});
clock('shared',[limit,duration],'under:150',['1:1','2:1'],{scope:'shared'});
clock('one',[limit+'\n'+duration],'under:150',['1:1','1:2']);
clock('missing',[limit],'missing');
clock('masked',[limit+'\n'+duration],'under:150',['1:1','1:2'],{manual:['1250ms'],secrets:['1250ms']});
clock('duplicate',[limit,limit+'\n'+duration],'review',[],{scope:'shared'});
const login=family('test','warehouse','response-first','client','http');
const response='request_id=op2 HTTP/2 401 Unauthorized',client='request_id=op2 Authorization: Basic FAKE_WARE';
const secret={secrets:['FAKE_WARE']};
login('local',[response,client],'review',[],{forbidden:true,...secret});
login('shared',[response,client],'scheme:Basic',['1:1','2:1'],{scope:'shared',...secret});
login('one',[response+'\n'+client],'scheme:Basic',['1:1','1:2'],secret);
login('missing',[client],'missing',[],secret);
login('repeat',[response+'\n'+client+'\n'+client],'review',[],secret);
const challenge=family('test','library','realm-first','challenge','http');
const header='request_id=r3 WWW-Authenticate: Digest realm="FAKE_SHELF"',status='request_id=r3 response: 401';
const realm={secrets:['FAKE_SHELF']};
challenge('local',[header,status],'review',[],{forbidden:true,...realm});
challenge('shared',[header,status],'scheme:Digest',['1:1','2:1'],{scope:'shared',...realm});
challenge('one',[header+'\n'+status],'scheme:Digest',['1:1','1:2'],realm);
challenge('missing',[status],'missing');
challenge('repeat',[header+'\n'+status+'\n'+header],'review',[],realm);
const gateway=family('test','weather','forecast-proxy','compare','gateway');
const log='GET /wind → 502 Bad Gateway\nserver: sky.example.org\nupstream: http://wind.example.org:6201';
const proxy='server {\n server_name sky.example.org;\n proxy_pass http://wind.example.org:6201;\n}';
const app='services:\n  forecast:\n    hostname: wind.example.org\n    environment:\n      PORT: 6202';
const hosts={secrets:['sky.example.org','wind.example.org']};
gateway('one',[log,proxy,app],'different',['1:3','2:3','3:3','3:5'],hosts);
gateway('missing',[log,proxy],'missing',[],hosts);
gateway('conflict',[log,proxy,app.replace('wind.','air.')],'review',[],{forbidden:true,secrets:[...hosts.secrets,'air.example.org']});
gateway('masked',[log,proxy,app],'different',['1:3','2:3','3:3','3:5'],{manual:['6202'],secrets:[...hosts.secrets,'6202']});
module.exports=cases;
