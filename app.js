'use strict';
const $ = id => document.getElementById(id);
const demo = [
  {name:'gateway.log',text:'14:02:06  GET /orders  →  502 Bad Gateway\n\nclient: 192.0.2.14\nserver: shop.example.org\nupstream: http://orders.example.org:8080\nerror: connection refused\n\ncontact: admin@example.org'},
  {name:'nginx.conf',text:'server {\n  server_name shop.example.org;\n  location /orders {\n    proxy_pass http://orders.example.org:8080;\n  }\n}'},
  {name:'compose.yml',text:'services:\n  orders:\n    hostname: orders.example.org\n    image: orders:latest\n    environment:\n      PORT: 8000\n      API_KEY: DEMO_ONLY\n      CONTACT: admin@example.org'}
];
let files=[], results=[], manual=[], current=0, example=false, version=0, selection='';
let english=!navigator.language.toLowerCase().startsWith('ru');
const t=(ru,en)=>english?en:ru;
let statusText=[];
function message(ru='',en='') {
  statusText=[ru,en];
  $('status').textContent=t(ru,en);
}
function localize() {
  document.documentElement.lang=t('ru','en');
  document.title='ShareSafe · '+t('Проверка файлов','Review files');
  for (const el of document.querySelectorAll('[data-en]')) {
    el.dataset.ru ??= el.textContent;
    el.textContent=t(el.dataset.ru,el.dataset.en);
  }
  $('lang').textContent=t('EN','RU');
  $('lang').setAttribute('aria-label',t('Switch to English','Переключить на русский'));
  $('input').placeholder=t('Лог или конфигурация','Log or configuration');
  $('tabs').setAttribute('aria-label',t('Файлы','Files'));
  message(...statusText);
}
$('lang').onclick=()=>{english=!english;localize();render();};
localize();
function draw(el,file,after) {
  el.replaceChildren();
  let pos=0;
  for (const {start,end,replacement} of file.spans) {
    const tag=document.createElement('mark');
    tag.textContent=after?replacement:file.text.slice(start,end);
    el.append(file.text.slice(pos,start),tag);
    pos=end;
  }
  el.append(file.text.slice(pos));
}
const reviewed = new Set();
function pending(i) {
  return (results[i]?.warnings.length || results[i]?.jsonWarning) && !reviewed.has(i);
}
function render() {
  selection='';
  $('hide').disabled=true;
  $('undo').hidden=!manual.length;
  $('copy').disabled=!files.length || !!pending(current);
  $('download').disabled=!files.length || results.some((_,i)=>pending(i));
  $('review').hidden=!pending(current);
  const lines=results[current]?.warnings.join(', ');
  $('warning').textContent=[
    lines && t('Проверьте границы блока YAML со строки '+lines+'.','Check the YAML block boundaries at line(s) '+lines+'.'),
    results[current]?.jsonWarning && t('Нарушена структура JSON. Проверьте результат как обычный текст.','Invalid or incomplete JSON. Review the output as plain text.')
  ].filter(Boolean).join(' ');
  $('demo').hidden=example;
  $('hint').textContent=example
    ? t('Демо · Ошибка 502. Сравните порты в nginx.conf и compose.yml. Ваши файлы заменят пример.',
        '502 demo · Compare the ports in nginx.conf and compose.yml. Adding files replaces this example.')
    : t('Выделите текст в оригинале, чтобы скрыть его во всех файлах.',
        'Select text in the original to hide it across all files.');
  $('tabs').replaceChildren();
  results.forEach((f,i)=>{
    const tab=document.createElement('button');
    tab.textContent=(pending(i)?'⚠ ':'')+(files[i].pasted?t('Текст','Text'):f.name)+' · '+f.spans.length;
    tab.className=i===current?'active':'';
    tab.onclick=()=>{current=i;message();render();};
    $('tabs').append(tab);
  });
  const file=results[current] || {text:'',spans:[]};
  draw($('original'),file,false);
  draw($('clean'),file,true);
  $('stats').textContent=t('Файлов: ','Files: ')+results.length+t('   ·   Всего замен: ','   ·   Replacements: ')+results.reduce((n,f)=>n+f.spans.length,0);
}
function refresh() {
  reviewed.clear();
  results=sanitize(files,manual);
  render();
}
function replaceAll(list,isDemo=false) {
  version++;
  files=list;
  current=0;
  example=isDemo;
  manual=[];
  message();
  refresh();
}
function addFiles(list) {
  const prior=example?[]:files;
  const next=prior.concat(list);
  if (next.length>20 || new Blob(next.map(f=>f.text)).size>2000000) throw Error();
  if (list.some(f=>!f.text || /[\x00-\x08\x0b\x0e-\x1f]/.test(f.text))) throw Error();
  if (example) manual=[];
  example=false;
  current=prior.length;
  files=next;
  message();
  refresh();
}
async function loadFiles(items) {
  if (!items.length) return;
  const ticket=++version;
  try {
    if (items.length>20 || items.reduce((n,f)=>n+f.size,0)>2000000) throw Error();
    const decoder=new TextDecoder('utf-8',{fatal:true});
    const list=await Promise.all(items.map(async f=>({name:f.name,text:decoder.decode(await f.arrayBuffer())})));
    if (ticket===version) addFiles(list);
  } catch {
    if (ticket===version) message('Набор не добавлен. Проверьте формат UTF-8, размер и количество файлов. Пустые файлы не поддерживаются.','Batch rejected. Use nonempty UTF-8 files within the size and file count limits.');
  }
}
$('open').onclick=()=>$('picker').click();
$('picker').onchange=e=>{loadFiles([...e.target.files]);e.target.value='';};
window.ondragover=e=>e.preventDefault();
window.ondrop=e=>{e.preventDefault();loadFiles([...e.dataTransfer.files]);};
$('paste').onclick=()=>$('modal').showModal();
$('modal').onclose=()=>{$('input').value='';};
$('cancel').onclick=()=>$('modal').close();
$('add').onclick=()=>{
  try {addFiles([{pasted:true,text:$('input').value}]);$('modal').close();}
  catch {alert(t('Введите непустой текст и проверьте лимиты размера и количества файлов.','Enter nonempty text and check the size and file count limits.'));}
};
$('reset').onclick=()=>replaceAll([]);
$('demo').onclick=()=>{if (!files.length || confirm(t('Заменить текущие файлы примером?','Replace the current files with the demo?'))) replaceAll(demo,true);};
document.onselectionchange=()=>{
  const s=getSelection();
  selection=s.rangeCount && $('original').contains(s.getRangeAt(0).commonAncestorContainer)?s.toString():'';
  $('hide').disabled=!selection.trim();
};
$('hide').onmousedown=e=>e.preventDefault();
$('hide').onclick=()=>{
  if (!selection.trim()) return;
  manual.push(selection);
  refresh();
  message('Все точные совпадения скрыты с учётом регистра.','All exact, case-sensitive matches are hidden.');
};
$('undo').onclick=()=>{manual.pop();message();refresh();};
$('approve').onclick=()=>{reviewed.add(current);render();};
$('copy').onclick=async()=>{
  if (pending(current)) return;
  try {await navigator.clipboard.writeText(results[current].clean);message('Текст после замены скопирован.','Redacted text copied.');}
  catch {message('Браузер запретил копирование. Выделите текст справа и скопируйте вручную.','Clipboard access denied. Select and copy the redacted text manually.');}
};
$('download').onclick=()=>{
  if (results.some((_,i)=>pending(i))) return;
  const a=document.createElement('a');
  a.href=URL.createObjectURL(zipClean(results));
  a.download='redacted.zip';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),10000);
};
replaceAll(demo,true);
