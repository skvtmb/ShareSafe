'use strict';
// Each row supplies the expected result independently of the parser.
const corpus=require('./corpus').heldOut;
const sample=id=>corpus.find(c=>c.family===id).text;
const challenge='WWW-Authenticate: Basic realm="CHECK SAMPLE"';
const client='Authorization: Bearer TEST_VALUE';
const http='HTTP/1.1 401 Unauthorized';
const pair=(a,b)=>'request_duration='+a+'\nrequest_timeout='+b;
const tagged='request_id=a request_duration=3s\nrequest_id=b request_timeout=5s\nrequest_id=b request_duration=2s\nrequest_id=a request_timeout=1s';
const events='request_id=a Authorization: Basic ONE_SAMPLE\nrequest_id=b Authorization: Bearer TWO_SAMPLE\nrequest_id=b status=401\nrequest_id=a status=401';
module.exports=[
  ['api-client','client',sample('api'),'scheme','Bearer'],
  ['api-server','challenge',sample('api'),'scheme','Basic'],
  ['reverse','client',[challenge,client,http].join('\n'),'scheme','Bearer'],
  ['response-only','client',http+'\n'+challenge,'missing'],
  ['request-only','challenge',http+'\n'+client,'missing'],
  ['no-header','client',http+'\nnote: Basic','missing'],
  ['no-status','client',client,'missing'],
  ['secret-scheme','client',http+'\n'+client,'hidden',null,['Bearer']],
  ['ambiguous','client',http+'\n'+client+'\nAuthorization: Basic OTHER_SAMPLE','review'],
  ['two-requests','client',events,'review'],
  ['first-client','client',events,'scheme','Basic',[],1],
  ['second-client','client',events,'scheme','Bearer',[],2],
  ['search','duration',sample('search'),'over','350'],
  ['upload','duration',sample('upload'),'under','450'],
  ['equal','duration',pair('1000ms','1s'),'equalTime','0'],
  ['decimal','duration',pair('0.3001s','300ms'),'over','0.1'],
  ['fraction','duration',pair('1.001s','1001ms'),'equalTime','0'],
  ['missing','duration','request_duration=7s\nretry_delay=2s\ndeadline cache=6s','missing'],
  ['hidden','duration',pair('7s','3s'),'hidden',null,['3s']],
  ['no-unit','duration',pair('120','1s'),'review'],
  ['bad-unit','duration',pair('4m','1s'),'review'],
  ['two-intervals','duration',tagged,'review'],
  ['unrelated','duration','request_id=a request_duration=3s\nrequest_id=b request_timeout=1s','missing',null,[],1],
  ['first-time','duration',tagged,'over','2000',[],1],
  ['second-time','duration',tagged,'under','3000',[],2],
  ['untagged','duration',pair('1s','500ms')+'\n'+pair('3s','2s'),'review'],
  ['separate-requests','duration','GET /a\nrequest_duration=4s\nGET /b\nrequest_timeout=1s','review'],
  ['separate-blocks','duration','request_id=a\nrequest_duration=4s\nrequest_id=b\nrequest_timeout=3s','review'],
  ['cross-file','duration',['request_duration=4s','request_timeout=3s'],'review'],
  ['linked-files','duration',['request_id=z request_duration=4s','request_id=z request_timeout=3s'],'over','1000',[],0,true]
].map(([id,question,text,state,value,manual=[],selection=0,shared=false])=>({
  id,question,files:[text].flat().map(text=>({text})),state,value,manual,selection,shared
}));
