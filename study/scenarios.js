'use strict';
// Separate training, regression and field materials. Targets and answers are
// reserved for evaluation. The selector only sees question, format and text.
const questions={
  bind:['port','nginx','На каком порту прокси принимает соединения?'],
  route:['port','nginx','На какой порт прокси направляет запрос?'],
  compare:['port','gateway','Совпадают ли настроенные порты назначения и приложения?'],
  client:['authorization','http','Какую схему авторизации передал клиент?'],
  challenge:['authorization','http','Какую схему предложил сервер?'],
  duration:['timeout','log','Превышено ли время запроса и на сколько?']
};
function make(family,kind,text,targets,answer) {
  const [query,format,question]=questions[kind];
  return {family,kind,query,format,question,text:text.split('|').join('\n'),targets,answer};
}
const train=[
  make('tr-static','bind','port check|server {|listen 9090;|proxy_pass http://host-01:99;', [3],'9090'),
  make('tr-images','bind','port probe|listen 8700;|port probe|hostname: host-01',[2],'8700'),
  make('tr-inbox','route','listen 70;|port check|proxy_pass http://host-02:71;',[3],'71'),
  make('tr-archive','route','listen 73;|port note|proxy_pass http://host-04:72;',[3],'72'),
  make('tr-index','compare','listen 8081;|upstream: host-01:8001|proxy_pass http://host-01:8001;|PORT: 8002',[2,3,4],'Нет'),
  make('tr-scan','compare','PORT: 3200|upstream: host-02:3200|proxy_pass http://host-02:3200;',[1,2,3],'Да'),
  make('tr-auth','client','WWW-Authenticate: Bearer|Authorization: Basic [REDACTED]|status=401',[2],'Basic'),
  make('tr-cache','client','HTTP/1.1 401 Unauthorized|authorization check|Authorization: Bearer [REDACTED]',[3],'Bearer'),
  make('tr-admin','challenge','Authorization: Basic [REDACTED]|WWW-Authenticate: Digest|status=401',[2],'Digest'),
  make('tr-read','challenge','status=401|WWW-Authenticate: Basic|authorization check',[2],'Basic'),
  make('tr-mail','duration','elapsed setup=1s|request_duration=3s|request_timeout=1s|deadline cache=1s',[2,3],'Да, на 2 с'),
  make('tr-write','duration','request_duration=6s|retry_delay=3s|request_timeout=2s|timeout check',[1,3],'Да, на 4 с')
];
const regression=[
  make('rt-feed','bind','port probe|port probe|port check|listen 3011;|port check',[4],'3011'),
  make('rt-link','route','listen 8443;|port check|port note|proxy_pass http://host-09:9191;',[4],'9191'),
  make('rt-rates','compare','port check|PORT: 7000|proxy_pass http://host-03:7000;|upstream: host-03:7000',[2,3,4],'Да'),
  make('rt-sso','client','WWW-Authenticate: Digest|status=401|authorization check|Authorization: Bearer [REDACTED]',[4],'Bearer'),
  make('rt-news','challenge','Authorization: Bearer [REDACTED]|status=401|WWW-Authenticate: Basic|Unauthorized',[3],'Basic'),
  make('rt-tasks','duration','deadline cache=5s|request_timeout=3s|timeout check|request_duration=3.1s',[2,4],'Да, на 100 мс')
];
const field=[
  make('field-assets','bind','port check|listen 5040;|port probe|proxy_pass http://host-08:8004;',[2],'5040'),
  make('field-items','route','listen 3120;|port check|proxy_pass http://host-11:3333;|hostname: host-11',[3],'3333'),
  make('field-sync','compare','port check|proxy_pass http://host-12:5511;|upstream: host-12:5511|PORT: 5500',[2,3,4],'Нет, 5511 и 5500'),
  make('field-list','client','Authorization: Basic [REDACTED]|HTTP/1.1 401 Unauthorized|WWW-Authenticate: Bearer',[1],'Basic'),
  make('field-images','challenge','status=401|authorization check|Authorization: Bearer [REDACTED]|WWW-Authenticate: Digest',[4],'Digest'),
  make('field-invoice','duration','elapsed setup=100ms|request_timeout=4s|request_duration=4100ms|timeout check',[2,3],'Да, на 100 мс'),
  make('field-files','bind','proxy_pass http://host-07:6543;|listen 6400 ssl;|port check|port check',[2],'6400'),
  make('field-photos','route','port probe|listen 4500;|port note|proxy_pass http://host-06:4501;',[4],'4501'),
  make('field-orders','compare','PORT: 8400|upstream: host-15:8400|listen 80;|proxy_pass http://host-15:8400;',[1,2,4],'Да, 8400'),
  make('field-session','client','WWW-Authenticate: Basic|status=401|authorization check|Authorization: Bearer [REDACTED]',[4],'Bearer'),
  make('field-notes','challenge','Authorization: Basic [REDACTED]|WWW-Authenticate: Bearer|status=401|authorization check',[2],'Bearer'),
  make('field-cart','duration','timeout check|deadline cache=1s|request_duration=1200ms|request_timeout=2s',[3,4],'Нет, до лимита 800 мс')
];
module.exports={train,regression,field,questions};
