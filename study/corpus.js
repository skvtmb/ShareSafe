'use strict';
// One independent fictional case per family. Line numbers start at one.
// Ratings in simulate() are simulated, never participant observations.
const training=[
  ['web','port','port = 8200\nlisten 443\nupstream: host-01:8200\nhostname: host-01\nproxy_pass http://host-01:8200;', [1,3,5],'Совпадают ли порты назначения прокси и приложения?'],
  ['batch','port','hostname: host-03\nlisten 80\nport: 8122\nupstream: host-03:8122',[3,4],'Совпадает ли upstream с портом приложения?'],
  ['oauth','authorization','authorization: Bearer [REDACTED]\nUnauthorized\nwww-authenticate: challenge',[1],'Какую схему отправил клиент?'],
  ['legacy','authorization','basic [REDACTED]\nauthorization: [REDACTED]\nunauthorized',[1,2],'Где скрыты данные авторизации клиента и какая схема видна?'],
  ['worker','timeout','elapsed 19ms\ndeadline 2s\nrequest_duration=190ms\nrequest_timeout=2s',[3,4],'Превышено ли время запроса?'],
  ['queue','timeout','timeout=60s\nelapsed startup=1s\nrequest_duration=70s',[1,3],'Превышен ли тайм-аут запроса?']
];
const heldOut=[
  ['edge','port','listen 80\nhostname: host-01\nupstream: host-01:4100\nproxy_pass http://host-01:4100;\nPORT: 4200',[3,4,5],'Совпадают ли настроенные порты?', 'Нет, 4100 и 4200'],
  ['relay','port','listen 80\nlisten 443\nlisten 9000\nupstream: host-02:9300\nhostname: host-02',[4],'Какой порт назначения у прокси?', '9300'],
  ['socket','port','server: host-03\nlisten 7010\nhostname: host-03',[2],'На каком порту принимают соединения?', '7010'],
  ['api','authorization','401 Unauthorized\nwww-authenticate: Basic\nrequest: Bearer [REDACTED]\nresponse: 401',[3],'Какая схема указана в запросе?', 'Bearer'],
  ['vault','authorization','Unauthorized\nUnauthorized\nUnauthorized\nBasic [REDACTED]',[4],'Какая схема видна у скрытого значения?', 'Basic'],
  ['challenge','authorization','status=401\nWWW-Authenticate: Digest\nnote: unauthorized',[2],'Какую схему запрашивает сервер?', 'Digest'],
  ['search','timeout','elapsed warmup=1s\nelapsed startup=2s\ndeadline cache=3s\nrequest_duration=1350ms\nrequest_timeout=1s',[4,5],'Превышен ли лимит запроса?', 'Да, на 350 мс'],
  ['upload','timeout','retry_delay=2s\nelapsed upload=550ms\ntimeout=1s',[2,3],'Превышен ли лимит загрузки?', 'Нет, 550 мс меньше 1 с'],
  ['rpc','timeout','elapsed setup=3s\ndeadline=800ms\nrequest_duration=1s\nretry_delay=3s',[2,3],'Превышен ли срок RPC?', 'Да, на 200 мс']
];
function unpack([family,query,text,targets,question,answer]) {
  return {family,query,text,targets,question,answer};
}
module.exports={training:training.map(unpack),heldOut:heldOut.map(unpack)};
