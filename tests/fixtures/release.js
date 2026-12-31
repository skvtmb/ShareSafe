'use strict';
// SS-45. Synthetic batches with hand-written expected copies. Never tune on these.
const file=(format,text,expected)=>({format,text,expected});
module.exports=[
  {id:'parcel',ports:'different',files:[
    file('log','GET /parcel → 502 Bad Gateway\nserver: depot.example.net\nupstream: https://sort.example.net:9443\nclient: 198.51.100.27',
      'GET /parcel → 502 Bad Gateway\nserver: host-01\nupstream: https://host-02:9443\nclient: ip-01'),
    file('nginx','server {\n server_name depot.example.net;\n proxy_pass https://SORT.example.net:9443;\n}',
      'server {\n server_name host-01;\n proxy_pass https://host-02:9443;\n}'),
    file('compose','services:\n  sorter:\n    hostname: sort.example.net\n    environment:\n      PORT: 9444\n      API_KEY: FAKE_PARCEL',
      'services:\n  sorter:\n    hostname: host-02\n    environment:\n      PORT: 9444\n      API_KEY: [REDACTED]')]},
  {id:'unrelated',ports:'review',files:[
    file('log','GET /atlas → 502 Bad Gateway\nserver: map.example.net\nupstream: http://tile.example.net:6123',
      'GET /atlas → 502 Bad Gateway\nserver: host-01\nupstream: http://host-02:6123'),
    file('nginx','server {\n server_name map.example.net;\n proxy_pass http://tile.example.net:6123;\n}',
      'server {\n server_name host-01;\n proxy_pass http://host-02:6123;\n}'),
    file('compose','services:\n  tiles:\n    hostname: tiles.example.net\n    environment:\n      PORT: 6123',
      'services:\n  tiles:\n    hostname: host-03\n    environment:\n      PORT: 6123')]},
  {id:'exchange',questions:{client:['scheme','Basic'],challenge:['scheme','Digest']},files:[
    file('http','Authorization: Basic FAKE_LOGIN\r\nHTTP/2 401 Unauthorized\r\nWWW-Authenticate: Digest realm="FAKE_ZONE", nonce="FAKE_NONCE"',
      'Authorization: Basic [REDACTED]\r\nHTTP/2 401 Unauthorized\r\nWWW-Authenticate: Digest [REDACTED]')]},
  {id:'queue',questions:{duration:['over','12.5']},files:[
    file('timing','request_id=q7 request_duration=0.3125s\nrequest_id=q7 request_timeout=300ms\npassword=FAKE_QUEUE',
      'request_id=q7 request_duration=0.3125s\nrequest_id=q7 request_timeout=300ms\npassword=[REDACTED]')]},
  {id:'separate',questions:{duration:['review']},files:[
    file('timing','request_id=a5 request_duration=3s\nrequest_id=b7 request_timeout=1s\ncookie: FAKE_SESSION',
      'request_id=a5 request_duration=3s\nrequest_id=b7 request_timeout=1s\ncookie: [REDACTED]')]},
  {id:'nested',files:[file('json','{"id":9007199254740993,"credentials":{"key":"FAKE_INNER"},"owner":"lab@example.net"}',
    '{"id":9007199254740993,"credentials":"[REDACTED]","owner":"email-01"}')]},
  {id:'folded',files:[file('yaml','secret: >-\n  FAKE_HEAD\n  FAKE_TAIL\nworkers: 7',
    'secret: [REDACTED]\nworkers: 7')]},
  {id:'download',files:[file('url','https://docs.example.net/view?token=FAKE_VIEW&revision=42',
    'https://host-01/view?token=[REDACTED]&revision=42')]},
  {id:'reserved',files:[file('log','host-01 [2001:db8:17::1] rack.example.net',
    'host-01 [ip-01] host-02'),file('log','[2001:db8:17:0:0:0:0:1] rack.example.net rack2.example.net',
    '[ip-01] host-02 host-03')]},
  {id:'operator',manual:[{kind:'names',names:['Тест Оператор'],paths:true},'Метка-57'],files:[
    file('text','Тест Оператор\n/home/fictional/run\nМетка-57\nкод 429',
      'person-01\n/home/person-02/run\n[REDACTED]\nкод 429')]},
  {id:'keyblock',files:[file('pem','-----BEGIN PRIVATE KEY-----\nFAKE_KEY_MATERIAL\n-----END PRIVATE KEY-----\nexit=2',
    '[REDACTED]\nexit=2')]},
  {id:'plain',files:[file('text','Готово · retries=0\nstatus=204','Готово · retries=0\nstatus=204')]}
];
