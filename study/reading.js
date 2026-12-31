'use strict';
// Fresh fictional exchanges. The facilitator keeps the answer, gap and line key.
const {questions}=require('./scenarios');
function item(family,kind,text,targets,answer,gap=null) {
  const [query,format,question]=questions[kind];
  return {family,kind,query,format,question,text:text.split('|').join('\n'),targets,answer,gap};
}
module.exports=[
  item('lantern','client','WWW-Authenticate: Digest|HTTP/2 401 Unauthorized|Authorization: Basic [REDACTED]|authorization check',[2,3],'Basic'),
  item('station','challenge','Authorization: Basic [REDACTED]|status=401|WWW-Authenticate: Bearer',[2,3],'Bearer'),
  item('dock','duration','request_duration=780ms|retry_delay=3s|request_timeout=0.7s',[1,3],'Да, на 80 мс'),
  item('coral','client','status=401|WWW-Authenticate: Basic|authorization check',[1],'Недостаточно данных','client'),
  item('summit','challenge','HTTP/2 401 Unauthorized|WWW-Authenticate: Negotiate|Authorization: Bearer [REDACTED]',[1,2],'Negotiate'),
  item('quartz','duration','request_timeout=2200ms|deadline cache=5s|request_duration=1.95s',[1,3],'Нет, осталось 250 мс'),
  item('orchard','client','Authorization: Bearer [REDACTED]|authorization check|response: 401',[1,3],'Bearer'),
  item('harbor','challenge','response: 401|Authorization: Bearer [REDACTED]|note: unauthorized',[1],'Недостаточно данных','challenge'),
  item('birch','duration','timeout check|request_duration=0.875s|request_timeout=875ms',[2,3],'Нет, время равно лимиту'),
  item('marble','client','authorization check|Authorization: Basic [REDACTED]|WWW-Authenticate: Bearer|status=401',[2,4],'Basic'),
  item('foundry','challenge','WWW-Authenticate: Digest|request: Basic [REDACTED]|HTTP/1.1 401 Unauthorized',[1,3],'Digest'),
  item('cobalt','duration','request_duration=408ms|retry_delay=500ms|deadline cache=1s',[1],'Недостаточно данных','limit')
];
