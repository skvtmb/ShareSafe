'use strict';
const $ = id => document.getElementById(id);
const demo = [
  {name:'gateway.log',text:'14:02:06  GET /orders  →  502 Bad Gateway\n\nclient: 192.0.2.14\nserver: shop.example.org\nupstream: http://orders.example.org:8080\nerror: connection refused\n\ncontact: admin@example.org'},
  {name:'nginx.conf',text:'server {\n  listen 443;\n  server_name shop.example.org;\n  location /orders {\n    proxy_pass http://orders.example.org:8080;\n  }\n}'},
  {name:'compose.yml',text:'services:\n  orders:\n    hostname: orders.example.org\n    image: orders:latest\n    environment:\n      PORT: 8000\n      API_KEY: DEMO_ONLY\n      CONTACT: admin@example.org'}
];
const paths={
  globe:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M3 12h18M12 3q-8 9 0 18 8-9 0-18',
  moon:'M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
  paste:'M9 5H5v16h14V5h-4M9 3h6v4H9zM9 12h6m-6 4h4',
  plus:'M12 5v14M5 12h14', trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  left:'M15 5l-7 7 7 7', right:'M9 5l7 7-7 7', close:'M6 6l12 12M6 18 18 6',
  undo:'M9 5 3 11l6 6M3 11h11q7 0 7 8',redo:'M15 5l6 6-6 6m6-6H10q-7 0-7 8',
  hide:'M3 3l18 18M9 5q7-2 13 7l-3 4M6 6l-4 6q6 10 15 6M10 10a3 3 0 0 0 4 4',
  copy:'M9 9h12v12H9zM5 15H3V3h12v2',code:'M7 6l-6 6 6 6M17 6l6 6-6 6M14 4l-4 16',
  download:'M4 16v5h16v-5M12 3v12m-5-5 5 5 5-5',
  file:'M5 2h9l5 5v15H5zM14 2v6h5M9 12h6m-6 4h5',check:'M4 12l5 5L20 6'
};
function icon(key) {
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg'), path=document.createElementNS(ns,'path');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');
  path.setAttribute('d',paths[key]);
  svg.append(path);
  return svg;
}
for (const button of document.querySelectorAll('[data-icon]')) button.prepend(icon(button.dataset.icon));
const t=(ru,en)=>english?en:ru;
let english=!navigator.language.toLowerCase().startsWith('ru');
let dark=matchMedia('(prefers-color-scheme: dark)').matches;
let files=[], results=[], manual=[], redo=[], current=0, match=0, example=false;
let nextId=0, version=0, selection='', selected='', exportAction=null;
const reviewed=new Set();
let statusText=[];
function message(ru='',en='') {
  statusText=[ru,en];
  $('status').textContent=t(ru,en);
}
function label(el,value) {
  el.title=value;
  el.setAttribute('aria-label',value);
}
function theme() {
  document.documentElement.dataset.theme=dark?'dark':'light';
  $('theme').replaceChildren(icon(dark?'sun':'moon'));
  label($('theme'),dark?t('Светлая тема','Light theme'):t('Тёмная тема','Dark theme'));
}
function localize() {
  document.documentElement.lang=t('ru','en');
  document.title='ShareSafe · '+t('Проверка файлов','Review files');
  for (const el of document.querySelectorAll('[data-en]')) {
    el.dataset.ru ??= el.textContent;
    el.textContent=t(el.dataset.ru,el.dataset.en);
  }
  $('lang').querySelector('span').textContent=t('EN','RU');
  label($('lang'),t('Switch to English','Переключить на русский'));
  $('input').placeholder=t('Лог или конфигурация','Log or configuration');
  label($('input'),$('input').placeholder);
  label($('tabs'),t('Файлы','Files'));
  label($('prev'),t('Назад','Previous match')+' (Alt + ←)');
  label($('next'),t('Далее','Next match')+' (Alt + →)');
  label($('progress'),t('Проверено файлов','Files reviewed'));
  theme();
  message(...statusText);
}
$('theme').onclick=()=>{dark=!dark;theme();};
$('lang').onclick=()=>{english=!english;localize();render();};
for (const b of document.querySelectorAll('[data-close]')) b.onclick=()=>b.closest('dialog').close();

function describe(span) {
  const reasons={
    host:[t('Домен','Host'),t('Похоже на доменное имя','Looks like a domain name')],
    ip:[t('IP-адрес','IP address'),t('Формат IPv4 или IPv6','IPv4 or IPv6 format')],
    email:[t('Почта','Email'),t('Адрес электронной почты','Email address pattern')],
    person:[t('Псевдоним','Alias'),t('Временный список имён','Temporary name list')],
    manual:[t('Вручную','Manual'),t('Совпадает с выделенным текстом','Exact match for your selection')],
    secret:[t('Секрет','Secret'),t('Поле с секретом, ключ или данные для входа','Sensitive field, key or credentials')]
  };
  const details={
    home:t('Имя в домашнем каталоге','Home folder username'),
    pem:t('Блок закрытого ключа PEM','PEM private key block'),
    query:t('Секретный параметр URL','Sensitive URL parameter'),
    field:t('Имя поля указывает на секрет','Sensitive field name'),
    auth:t('Заголовок авторизации','Authorization header'),
    credentials:t('Данные для входа в URL','Credentials in a URL'),
    token:t('Формат токена доступа','Access token pattern'),
    yaml:t('Многострочный секрет YAML','YAML secret block'),
    json:t('Секретное поле JSON','Sensitive JSON field'),
    overlap:t('Совпадения пересекаются','Overlapping matches'),
    ipv4:t('Формат IPv4','IPv4 pattern'),ipv6:t('Формат IPv6','IPv6 pattern')
  };
  return [reasons[span.type][0],details[span.reason]||reasons[span.type][1]];
}
function draw(el,file,after) {
  el.replaceChildren();
  let pos=0;
  file.spans.forEach(({start,end,replacement},i)=>{
    const tag=document.createElement('mark');
    tag.textContent=after?replacement:file.text.slice(start,end);
    tag.onclick=()=>{if(getSelection().isCollapsed) focusMatch(i,true);};
    el.append(file.text.slice(pos,start),tag);
    pos=end;
  });
  el.append(file.text.slice(pos));
  el.scrollTop=0;
}
function focusMatch(i,scroll) {
  match=i;
  const span=results[current]?.spans[i];
  const total=results.reduce((n,f)=>n+f.spans.length,0);
  const number=results.slice(0,current).reduce((n,f)=>n+f.spans.length,0)+i+1;
  $('position').textContent=(span?number:0)+' / '+total;
  $('prev').disabled=$('next').disabled=!total;
  const [category,reason]=span?describe(span):['',t('Совпадений нет. Проверьте текст.','No matches. Check the text manually.')];
  $('category').hidden=!span;
  $('category').textContent=category;
  $('reason').textContent=(span?t('Строка ','Line ')+span.line+' · ':'')+reason;
  for (const pane of [$('original'),$('clean')]) {
    pane.querySelector('.active')?.classList.remove('active');
    const mark=pane.children[i];
    if (!mark) continue;
    mark.classList.add('active');
    if (scroll) pane.scrollTop+=mark.getBoundingClientRect().top-pane.getBoundingClientRect().top-pane.clientHeight/3;
  }
}
function goTo(index,i=0) {
  if(index!==current) $('unknownTrace').checked=true;
  current=index;
  match=i;
  message();
  render();
  focusMatch(i,true);
}
function move(step) {
  let index=current, i=match+step;
  for(let n=0;n<=files.length;n++) {
    if (results[index]?.spans[i]) {
      if (index!==current) goTo(index,i);
      else focusMatch(i,true);
      return;
    }
    index=(index+step+files.length)%files.length;
    i=step>0?0:results[index].spans.length-1;
  }
}
$('prev').onclick=()=>move(-1);
$('next').onclick=()=>move(1);
document.addEventListener('keydown',e=>{
  if (!e.altKey || !files.length || document.querySelector('dialog[open]')) return;
  if (['ArrowLeft','ArrowRight'].includes(e.key)) {
    e.preventDefault();
    move(e.key==='ArrowLeft'?-1:1);
  }
});
function view(after) {
  $('panes').classList.toggle('showClean',after);
  $('before').setAttribute('aria-pressed',String(!after));
  $('after').setAttribute('aria-pressed',String(after));
  focusMatch(match,true);
}
$('before').onclick=()=>view(false);
$('after').onclick=()=>view(true);

const pending=i=>!reviewed.has(files[i].id);
const risky=i=>pending(i) && (results[i].warnings.length || results[i].fieldWarnings.length || results[i].jsonWarning);
function filename(i) {
  const name=f=>f.pasted?t('Текст','Text'):f.name;
  const value=name(files[i]);
  const same=files.filter(f=>name(f)===value);
  return value+(same.length>1?' ('+(same.indexOf(files[i])+1)+')':'');
}
function tabs() {
  $('tabs').replaceChildren();
  results.forEach((f,i)=>{
    const group=document.createElement('div'),tab=document.createElement('button');
    group.className=i===current?'active':'';
    const name=filename(i);
    const text=document.createElement('span'),count=document.createElement('b');
    text.textContent=name;
    count.textContent=f.spans.length;
    tab.append(icon(pending(i)?'file':'check'),text,count);
    if (risky(i)) tab.prepend('⚠ ');
    tab.title=name;
    tab.setAttribute('aria-current',String(i===current));
    tab.onclick=()=>{goTo(i);$('tabs').querySelector('.active button').focus();};
    const remove=document.createElement('button');
    remove.append(icon('close'));
    label(remove,t('Удалить ','Remove ')+name);
    remove.onclick=()=>removeFile(i);
    group.append(tab,remove);
    $('tabs').append(group);
  });
  const active=$('tabs').children[current];
  if (active) $('tabs').scrollLeft=active.offsetLeft-($('tabs').clientWidth-active.offsetWidth)/2;
}
function render() {
  selection='';
  $('hide').disabled=true;
  $('undo').disabled=!manual.length;
  $('redo').disabled=!redo.length;
  document.querySelector('.history').hidden=!manual.length && !redo.length;
  $('workspace').hidden=!files.length;
  $('empty').hidden=!!files.length;
  $('copy').disabled=$('download').disabled=$('markdown').disabled=$('reset').disabled=!files.length;
  $('sample').hidden=!example;
  $('demo').hidden=example;
  $('hint').textContent=example
    ? t('Сравните порты в nginx.conf и compose.yml. Ваши файлы заменят пример.','Compare ports in nginx.conf and compose.yml. Adding files replaces this demo.')
    : t('Выделите текст в оригинале, чтобы скрыть его.','Select text in the original to hide it.');
  tabs();
  showFacts();
  const file=results[current] || {text:'',spans:[],warnings:[],fieldWarnings:[]};
  const lines=file.warnings.join(', '), fields=file.fieldWarnings.join(', ');
  $('warning').hidden=!files.length || !risky(current);
  $('warning').textContent=[
    lines && t('Проверьте границы блока YAML. Строки '+lines+'.','Check YAML boundaries at line(s) '+lines+'.'),
    fields && t('Граница значения неясна. Проверьте строки '+fields+'.','Unclear value boundary. Check line(s) '+fields+'.'),
    file.jsonWarning && t('Нарушена структура JSON. Проверьте текст.','Invalid or incomplete JSON. Review as text.')
  ].filter(Boolean).join(' ');
  draw($('original'),file,false);
  draw($('clean'),file,true);
  focusMatch(match,false);
  const profile=manual.findLast(r=>r.kind==='names');
  $('namesState').textContent=profile && (profile.paths||profile.names.length)?
    t('Псевдонимы в наборе','Aliased matches')+' · '+results.reduce((n,f)=>n+f.spans.filter(s=>s.type==='person').length,0):'';
  $('approve').checked=!!files.length && !pending(current);
  $('progress').max=files.length||1;
  $('progress').value=reviewed.size;
  $('stats').textContent=t('Проверено ','Reviewed ')+reviewed.size+' / '+files.length;
  $('pending').hidden=files.length===reviewed.size;
  $('pending').textContent=t('К непроверенным','Next unchecked');
}
// Offsets are measured in the redacted copy, including replacement marks.
function openLine(hit) {
  if(current!==hit.file) goTo(hit.file);
  view(true);
  const pane=$('clean'),range=document.createRange();
  const walker=document.createTreeWalker(pane,NodeFilter.SHOW_TEXT);
  let offset=0;
  for(let node=walker.nextNode();node;node=walker.nextNode()) {
    const end=offset+node.length;
    if(hit.start>=offset && hit.start<end) range.setStart(node,hit.start-offset);
    if(hit.start+hit.length<=end) {
      range.setEnd(node,hit.start+hit.length-offset);
      break;
    }
    offset=end;
  }
  pane.focus();
  getSelection().removeAllRanges();
  getSelection().addRange(range);
  pane.scrollTop+=range.getBoundingClientRect().top-pane.getBoundingClientRect().top-pane.clientHeight/3;
  pane.scrollLeft=0;
}
let singleScope=false,searchCache=null;
function suggest() {
  const panel=$('suggestions'),term=$('topic').value;
  panel.replaceChildren();
  $('mappingLine').replaceChildren();
  $('mapping').hidden=true;
  $('searchScope').textContent='';
  const question=$(term==='port'?'question':term==='authorization'?'authQuestion':'timeQuestion').value;
  $('authLabel').hidden=term!=='authorization';
  $('timeoutLabel').hidden=term!=='timeout';
  $('requestLabel').hidden=true;
  $('traceScope').hidden=true;
  const incident=term!=='port' && question!=='words';
  $('mergedWarning').hidden=!incident || !files.some(f=>!f.pasted);
  $('sourceLabel').hidden=!incident || singleScope || results.length<2;
  const source=$('sourceFile');
  const index=$('sourceLabel').hidden?-1:Number(source.value||-1);
  if(!$('sourceLabel').hidden) {
    source.replaceChildren(new Option(t('Все файлы','All files'),'-1'));
    results.forEach((_,i)=>source.add(new Option(t('Файл ','File ')+(i+1),String(i))));
    source.value=String(index);
  }
  $('questionLabel').hidden=term!=='port';
  $('relatedLabel').hidden=question!=='words';
  if(!$('finder').open || !results.length) {searchCache=null;return;}
  const mode=question!=='words' || $('related').checked?'expanded':'exact';
  const selection=Number($('requestIndex').value)||0;
  const key=[singleScope?current:'all',term,mode,question,selection,index,$('sharedTrace').checked].join('/');
  if(searchCache?.key!==key) {
    const batch=singleScope?[results[current]]:index>=0?[results[index]]:results;
    const plan=incident?incidentEvidence(batch,question,selection,$('sharedTrace').checked):
      lineRanking.find(batch.map(r=>r.clean),term,mode,question);
    const state=incident?plan.state:question==='words'?null:portEvidence.verdict(batch,question,plan);
    if(!incident && state && state!=='review') plan.gaps=portEvidence.gaps(batch,question);
    searchCache={key,plan,state};
    $('mapping').open=false;
  }
  const {plan,state}=searchCache;
  $('traceScope').hidden=!plan.trace;
  if(plan.count>1) {
    $('requestLabel').hidden=false;
    const select=$('requestIndex');
    select.replaceChildren(new Option(t('Выберите запрос','Select request'),'0'));
    for(let i=1;i<=plan.count;i++) select.add(new Option(String(i),String(i)));
    select.value=String(selection);
  }
  const scope=singleScope?t('Текущий файл. ','Current file. '):index>=0?t('Файл ','File ')+(index+1)+'. ':t('Весь набор. ','Entire batch. ');
  const reasons={
    client:t('Заголовок клиента','Client header'),challenge:t('Ответ сервера','Server challenge'),
    status:t('Статус HTTP','HTTP status'),duration:t('Длительность','Duration'),limit:t('Лимит','Limit'),
    upstream:t('Назначение в журнале','Log target'),proxy:t('Порт прокси','Proxy port'),
    application:t('Порт приложения','Application port'),listen:t('Входящий порт','Listening port'),
    identity:t('Связь сервисов','Service mapping'),hostname:t('Имя сервиса','Service hostname'),match:t('Совпадение','Match')
  };
  const delta=plan.delta?t(plan.delta.replace('.',',')+' мс',plan.delta+' ms'):'';
  const outcomes={
    scheme:t('Схема','Scheme')+' · '+(plan.scheme||''),
    over:t('Лимит превышен на ','Over the limit by ')+delta,
    under:t('До лимита осталось ','Under the limit by ')+delta,
    equalTime:t('Длительность равна лимиту.','Duration equals the limit.'),
    visible:t('Входящий порт указан в listen.','See listen for the incoming port.'),
    hidden:t('Нужные сведения скрыты.','Required evidence is hidden.'),
    missing:t('Для ответа не хватает сведений.','More evidence is needed.'),
    review:term!=='port'?t('Проверьте формат и связь с запросом.','Check the format and request identity.'):t('Проверьте формат и связь сервисов вручную.','Check format and service mapping manually.'),
    equal:t('Порты совпадают. Проверьте имя сервиса.','Ports match. Check the service hostname.'),
    different:t('Порты различаются. Проверьте имя сервиса.','Ports differ. Check the service hostname.')
  };
  const criteria=mode==='expanded'?t(' и связанные термины. ',' and related terms. '):'. ';
  const causes={
    absent:t('нет в исходнике','missing from source'),
    hidden:t('скрыто при обработке','hidden by redaction'),
    other:t('относится к другому запросу','belongs to another request')
  };
  $('searchScope').textContent=scope+(state?outcomes[state]:term+criteria+(plan.hits.length?
    t('До трёх строк для просмотра. Проверьте контекст.','Up to three lines to review. Check the context.'):
    t('Совпадений нет.','No matches.')));
  for(const {role,cause} of plan.gaps||[]) {
    const gap=document.createElement('span');
    gap.className='evidenceGap';
    const label=role==='upstream'?t('Порт назначения','Destination port'):reasons[role];
    gap.textContent=' '+label+' — '+causes[cause]+'.';
    $('searchScope').append(gap);
  }
  function pointer(hit) {
    const button=document.createElement('button');
    const file=singleScope?current:index>=0?index:hit.file;
    const n=hit.positions.length;
    const pos=hit.positions[hit.next||0];
    const repeat=n>1?t(' · Повторы ',' · Repeats ')+((hit.next||0)+1)+'/'+n:'';
    button.textContent=reasons[hit.role]+t(' · Файл ',' · File ')+(file+1)+t(' · строка ',' · line ')+pos.line+repeat;
    button.onclick=()=>{
      hit.next=((hit.next||0)+1)%n;
      openLine({...pos,file});
      if(button.isConnected && n>1) suggest();
    };
    return button;
  }
  $('traceLines').textContent=(plan.trace||[]).map(row=>{
    const file=singleScope?current:index>=0?index:row.file;
    return reasons[row.role]+t(' · источник ',' · source ')+(file+1)+t(', строка ',', line ')+row.line;
  }).join(' / ');
  if(plan.trace && $('separateTrace').checked)
    $('searchScope').textContent=scope+t('Разные операции. Сопоставление отменено.','Different operations. Comparison cancelled.');
  for(const hit of plan.hits) panel.append(pointer(hit));
  if(plan.extra) {
    $('mapping').hidden=false;
    $('mappingLine').append(pointer(plan.extra));
  }
  if(singleScope && results.length>1) {
    const all=document.createElement('button');
    all.textContent=t('Искать во всех файлах','Search all files');
    all.onclick=()=>{showFacts();$('topic').focus();};
    panel.append(all);
  }
}
$('finder').ontoggle=suggest;
$('separateTrace').onchange=$('unknownTrace').onchange=$('sharedTrace').onchange=$('related').onchange=suggest;
$('requestIndex').onchange=()=>{$('unknownTrace').checked=true;suggest();};
$('sourceFile').onchange=
$('question').onchange=$('authQuestion').onchange=$('timeQuestion').onchange=$('topic').onchange=()=>{
  $('requestIndex').replaceChildren();
  $('unknownTrace').checked=true;
  suggest();
};
// Flag manual interventions on diagnostic lines, even with the finder closed.
function touchesEvidence(file) {
  const pattern=/\b(?:authorization|www-authenticate|bearer|basic|401|request_duration|request_timeout|timeout|elapsed|port|upstream|proxy_pass|listen|hostname)\b/i;
  let start=0,span=0;
  for(const m of file.text.matchAll(/[^\r\n]+/g)) {
    start=m.index;
    while(span<file.spans.length && file.spans[span].end<=start) span++;
    if(span===file.spans.length) return false;
    for(let i=span;i<file.spans.length && file.spans[i].start<start+m[0].length;i++) {
      if((file.spans[i].manual || ['manual','person'].includes(file.spans[i].type)) && pattern.test(m[0])) return true;
    }
  }
  return false;
}
function showFacts(single=false) {
  if(single!==singleScope) {
    $('unknownTrace').checked=true;
    $('sourceFile').replaceChildren();
    $('requestIndex').replaceChildren();
  }
  singleScope=single;
  suggest();
  const loss=(single?[results[current]]:results).some(r=>r?.touched);
  $('lossNotice').hidden=!loss;
  $('lossNotice').textContent=loss?t('Ручная замена затронула строку диагностики. Проверьте, достаточно ли сведений в копии.','A manual rule affected a diagnostic line. Check whether enough evidence remains.'):'';
  const panel=$('findings');
  panel.replaceChildren();
  $('exportFacts').textContent='';
  if (!$('ports').checked || !results.length) return;
  const facts=portEvidence(single?[results[current]]:results);
  const scope=single?t('Текущий файл. ','Current file. '):t('Весь набор. ','Entire batch. ');
  const verdict={
    review:t('Нужна проверка формата и связи сервисов.','Check the format and service mapping.'),
    missing:t('В исходных данных не хватает сведений для сравнения.','The source lacks evidence for comparison.'),
    hidden:t('После замены сравнить порты нельзя.','Redaction prevents a comparison.'),
    equal:t('Указанные порты совпадают.','Configured ports match.'),
    different:t('Указанные порты различаются.','Configured ports differ.')
  };
  const labels={
    identity:t('Связь сервисов','Service mapping'),
    upstream:t('Порт прокси','Proxy port'),
    application:t('Порт приложения','Application port')
  };
  const states={
    visible:t('видно','visible'),hidden:t('скрыто','hidden'),
    missing:t('нет в исходнике','missing from source'),review:t('нужна проверка','check manually')
  };
  const title=document.createElement('strong');
  title.textContent=scope+verdict[facts.result];
  panel.append(title);
  if (Object.keys(labels).every(key=>facts[key]==='review') && !single) return;
  for(const key of Object.keys(labels)) {
    if(single && (facts[key]==='missing' || facts[key]==='review')) continue;
    const badge=document.createElement('span');
    badge.textContent=labels[key]+' · '+states[facts[key]];
    if(facts[key]!=='visible') badge.className='attention';
    panel.append(badge);
  }
  if(single && results.length>1) {
    const back=document.createElement('button');
    back.className='link';
    back.textContent=t('Проверить весь набор','Check entire batch');
    back.onclick=()=>{showFacts();$('ports').focus();};
    panel.append(back);
  }
}
$('ports').onchange=()=>showFacts();
function reviewNext() {
  let i=results.findIndex((_,j)=>risky(j));
  if (i<0) i=files.findIndex((_,j)=>pending(j));
  if(i>=0) {goTo(i);$('workspace').scrollIntoView({block:'nearest'});}
}
$('pending').onclick=reviewNext;
$('approve').onchange=()=>{
  const id=files[current].id;
  if ($('approve').checked) reviewed.add(id); else reviewed.delete(id);
  render();
  focusMatch(match,true);
};

// Keep approvals tied to file identity and invalidate them when the output changes.
function refresh() {
  $('unknownTrace').checked=true;
  $('sourceFile').replaceChildren();
  searchCache=null;
  $('requestIndex').replaceChildren();
  const prior=new Map(results.map(r=>[r.id,r.clean]));
  results=sanitize(files,manual);
  results.forEach((r,i)=>{
    r.id=files[i].id;
    r.unknownSource=!!files[i].pasted;
    r.touched=manual.length>0 && touchesEvidence(r);
    if (prior.get(r.id)!==r.clean) reviewed.delete(r.id);
  });
  match=0;
  message();
  render();
}
function replaceAll(list,isDemo=false) {
  version++;
  $('input').value=$('output').value='';
  $('affected').replaceChildren();
  files=list.map(f=>({...f,id:++nextId}));
  current=0;
  example=isDemo;
  $('ports').checked=false;
  $('finder').open=false;
  $('related').checked=false;
  $('topic').value='port';
  $('question').value=$('authQuestion').value=$('timeQuestion').value='words';
  clearNameForm();
  $('mapping').open=false;
  manual=[];
  redo=[];
  selected='';
  exportAction=null;
  reviewed.clear();
  refresh();
  view(false);
}
function removeFile(index) {
  if(files.length===1) return replaceAll([]);
  version++;
  const [file]=files.splice(index,1);
  reviewed.delete(file.id);
  manual=manual.filter(r=>r.id!==file.id);
  redo=redo.filter(r=>r.id!==file.id);
  if (index<current || current===files.length) current--;
  refresh();
}
const errors={
  count:['В наборе может быть до 20 файлов.','A batch can have at most 20 files.'],
  size:['Общий размер превышает 2 МБ.','The batch exceeds 2 MB.'],
  empty:['В файле нет текста.','Empty input.'],
  format:['Нужен текст в UTF-8 без двоичных данных.','Use UTF-8 text without binary data.'],
  read:['Не удалось прочитать файл.','Could not read the file.']
};
function validateSize(count,size) {
  if(count>20) throw Error('count');
  if(size>2000000) throw Error('size');
}
function addFiles(list) {
  const prior=example?[]:files;
  const next=prior.concat(list);
  validateSize(next.length,new Blob(next.map(f=>f.text)).size);
  for(const f of list) {
    if(!f.text) throw Error('empty');
    if(/[\x00-\x08\x0b\x0e-\x1f]/.test(f.text)) throw Error('format');
  }
  if (example) return replaceAll(list);
  current=prior.length;
  files=prior.concat(list.map(f=>({...f,id:++nextId})));
  refresh();
  view(false);
}
async function loadFiles(items) {
  if(!items.length) return;
  const ticket=++version;
  try {
    validateSize(items.length,items.reduce((sum,f)=>sum+f.size,0));
    const list=await Promise.all(items.map(async f=>{
      const bytes=await f.arrayBuffer();
      try {return {name:f.name,text:new TextDecoder('utf-8',{fatal:true}).decode(bytes)};}
      catch {throw Error('format');}
    }));
    if(ticket!==version) return;
    if(document.querySelector('dialog[open]')) {
      message('Загрузка прервана. Добавьте файлы ещё раз.','Import interrupted. Add the files again.');
      return;
    }
    addFiles(list);
  } catch(e) {
    if(ticket===version) message(...(errors[e.message]||errors.read));
  }
}
$('open').onclick=()=>$('picker').click();
$('picker').onchange=e=>{loadFiles([...e.target.files]);e.target.value='';};
window.ondragover=e=>e.preventDefault();
window.ondrop=e=>{
  e.preventDefault();
  if (!document.querySelector('dialog[open]')) loadFiles([...e.dataTransfer.files]);
};
// Offsets are in the textarea's normalized text. Keep each newline with its preceding line.
const cuts=[];
function pasteParts() {
  const text=$('input').value;
  const starts=[0,...cuts.slice().sort((a,b)=>a-b)];
  return starts.map((start,i)=>({pasted:true,text:text.slice(start,starts[i+1])}));
}
function previewParts() {
  $('pasteError').textContent='';
  $('unsplit').disabled=!cuts.length;
  let first=1;
  $('sourcesPreview').textContent=!cuts.length?t('Источник неизвестен','Unknown source'):
    pasteParts().map(({text},i)=>{
      const start=first;
      first+=(text.match(/\n/g)||[]).length;
      return t('Источник ','Source ')+(i+1)+t(' · строки ',' · lines ')+start+'–'+(first-Number(text.endsWith('\n')));
    }).join(' / ');
}
function checkedParts() {
  const parts=pasteParts();
  const text=$('input').value;
  validateSize(parts.length+(example?0:files.length),new Blob([text]).size);
  if(!cuts.length) return parts;
  if(parts.some(p=>!p.text.trim())) throw Error('empty');
  const rules=example?[]:manual;
  const whole=sanitize([{text}],rules)[0];
  const split=sanitize(parts,rules);
  // A new document boundary can change parsing even outside the cut itself.
  let start=0,idx=0;
  for(const part of split) {
    const end=start+part.text.length;
    let j=0;
    while(idx<whole.spans.length && whole.spans[idx].start<end) {
      const span=whole.spans[idx++];
      while(part.spans[j] && part.spans[j].end<=span.start-start) j++;
      const cover=part.spans[j];
      if(span.end>end || !cover || cover.start>span.start-start || cover.end<span.end-start ||
        cover.replacement!==span.replacement) throw Error('cut');
    }
    start=end;
  }
  return parts;
}
errors.cut=['Граница пересекает замену или меняет маску. Перенесите её за пределы защищённого блока.',
  'This boundary crosses or changes a mask. Move it outside the protected block.'];
$('input').oninput=()=>{cuts.length=0;previewParts();};
$('split').onclick=()=>{
  const input=$('input');
  const at=input.selectionStart?input.value.lastIndexOf('\n',input.selectionStart-1)+1:0;
  if(!at || cuts.includes(at) || at===input.value.length) {
    $('pasteError').textContent=t('Выберите первую строку нового источника.','Choose the first line of a new source.');
    return;
  }
  cuts.push(at);
  try {checkedParts();previewParts();}
  catch(e) {cuts.pop();$('pasteError').textContent=t(...(errors[e.message]||errors.read));}
};
$('unsplit').onclick=()=>{cuts.pop();previewParts();};
$('paste').onclick=()=>{cuts.length=0;$('input').value='';previewParts();$('modal').showModal();};
$('modal').onclose=()=>{if(!$('modal').open){cuts.length=0;$('input').value='';previewParts();}};
$('add').onclick=()=>{
  try {addFiles(checkedParts());$('modal').close();}
  catch(e) {$('pasteError').textContent=t(...(errors[e.message]||errors.read));}
};
$('reset').onclick=()=>replaceAll([]);
// A history entry may keep a live document in the back/forward cache.
window.addEventListener('pagehide',()=>{
  for(const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
  getSelection()?.removeAllRanges();
  replaceAll([]);
});
$('demo').onclick=()=>{if(!files.length || confirm(t('Заменить текущие файлы примером?','Replace the current files with the demo?'))) replaceAll(demo,true);};

function nameSettings() {
  return {kind:'names',paths:$('homes').checked,names:$('dictionary').value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)};
}
function clearNameForm() {
  $('dictionary').value='';
  $('homes').checked=false;
  $('personalPreview').replaceChildren();
  $('personalTotal').textContent='';
}
function previewNames() {
  const settings=nameSettings();
  const preview=$('personalPreview');
  preview.replaceChildren();
  const invalid=settings.names.length>100;
  $('saveNames').disabled=invalid;
  if(invalid) {
    $('personalTotal').textContent=t('Можно указать до 100 имён.','Enter up to 100 names.');
    return;
  }
  let total=0;
  for(const f of sanitize(files,[...manual,settings])) {
    const count=f.spans.filter(s=>s.type==='person').length;
    const item=document.createElement('li');
    item.textContent=f.output+' · '+count;
    preview.append(item);
    total+=count;
  }
  $('personalTotal').textContent=t('Будет заменено','Matches to replace')+' · '+total;
}
$('names').onclick=()=>{
  const prior=manual.findLast(r=>r.kind==='names');
  $('dictionary').value=prior?.names.join('\n')||'';
  $('homes').checked=!!prior?.paths;
  previewNames();
  $('nameDialog').showModal();
};
$('homes').onchange=$('dictionary').oninput=previewNames;
$('nameDialog').onclose=clearNameForm;
$('saveNames').onclick=()=>{
  manual.push(nameSettings());
  redo=[];
  $('nameDialog').close();
  clearNameForm();
  refresh();
};
document.onselectionchange=()=>{
  const s=getSelection();
  selection=s.rangeCount && $('original').contains(s.getRangeAt(0).commonAncestorContainer)?s.toString():'';
  $('hide').disabled=!selection.trim();
};
function countMatches() {
  if(!selected) return;
  let total=0;
  $('affected').replaceChildren();
  files.forEach(({text},index)=>{
    if ($('one').checked && index!==current) return;
    let count=0;
    for(let i=text.indexOf(selected);i>=0;i=text.indexOf(selected,i+1)) count++;
    if (!count) return;
    total+=count;
    const li=document.createElement('li');
    li.textContent=filename(index)+' · '+count;
    $('affected').append(li);
  });
  $('count').textContent=t('Совпадений: ','Matches: ')+total;
  $('apply').disabled=!total;
}
$('all').onchange=$('one').onchange=countMatches;
$('hide').onmousedown=e=>e.preventDefault();
$('hide').onclick=()=>{
  if (!selection.trim()) return;
  selected=selection;
  $('all').checked=true;
  countMatches();
  $('scope').showModal();
};
$('scope').onclose=()=>{selected='';$('affected').replaceChildren();};
$('apply').onclick=()=>{
  manual.push({value:selected,id:$('one').checked?files[current].id:null});
  redo=[];
  $('scope').close();
  refresh();
};
$('undo').onclick=()=>{redo.push(manual.pop());refresh();};
$('redo').onclick=()=>{manual.push(redo.pop());refresh();};

function requestExport(action,single=false) {
  const indices=single?[current]:files.map((_,i)=>i);
  // A file filter is for inspection only. Re-evaluate the entire export.
  if(!single && Number($('sourceFile').value||-1)>=0) {
    $('sourceFile').value='-1';
    $('requestIndex').replaceChildren();
    $('unknownTrace').checked=true;
  }
  showFacts(single);
  const remaining=indices.filter(pending);
  if (!remaining.length) return action();
  const blocked=remaining.some(risky);
  exportAction={action,index:remaining.find(risky)??remaining[0]};
  $('notice').textContent=t('Осталось проверить: ','Unchecked files: ')+remaining.length+'. '+
    (blocked?t('Проверьте вкладки со знаком ⚠ и отметьте их как проверенные.','Review the tabs marked ⚠ and check the review box.')
      :t('Автопоиск может пропустить личные данные.','Automatic detection can miss private data.'));
  $('proceed').hidden=blocked;
  if(!blocked) $('exportFacts').textContent=[
    $('lossNotice').textContent,
    $('findings').firstChild?.textContent,
    ...Array.from($('findings').querySelectorAll('.attention'),el=>el.textContent),
    $('finder').open && searchCache?.state && $('searchScope').textContent
  ].filter(Boolean).join(' ');
  $('gate').showModal();
}
$('inspect').onclick=()=>{
  $('gate').close();
  goTo(exportAction.index);
  $('workspace').scrollIntoView({block:'nearest'});
};
$('proceed').onclick=()=>{$('gate').close();exportAction.action();};
async function copyText(value,preview=false) {
  try {
    await navigator.clipboard.writeText(value);
    if(preview) $('copyStatus').textContent=t('Markdown скопирован.','Markdown copied.');
    else message('Текст скопирован.','Redacted text copied.');
  } catch {
    const hint=['Скопируйте выделенный текст вручную.','Copy the selected text manually.'];
    if(preview) {
      $('output').select();
      $('copyStatus').textContent=t(...hint);
    } else {
      view(true);
      getSelection().selectAllChildren($('clean'));
      message(...hint);
    }
  }
}
$('copy').onclick=()=>requestExport(()=>copyText(results[current].clean),true);
$('markdown').onclick=()=>requestExport(()=>{
  $('copyStatus').textContent='';
  $('output').value=markdownText(results);
  $('preview').showModal();
});
$('copyMarkdown').onclick=()=>copyText($('output').value,true);
$('preview').onclose=()=>{$('output').value='';};
$('download').onclick=()=>requestExport(()=>{
  const a=document.createElement('a');
  a.href=URL.createObjectURL(zipClean(results));
  a.download='redacted.zip';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),10000);
});
localize();
replaceAll(demo,true);
