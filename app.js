'use strict';
const $ = id => document.getElementById(id);
const demo = [
  {name:'gateway.log',text:'14:02:06  GET /orders  →  502 Bad Gateway\n\nclient: 192.0.2.14\nserver: shop.example.org\nupstream: http://orders.example.org:8080\nerror: connection refused\n\ncontact: admin@example.org'},
  {name:'nginx.conf',text:'server {\n  server_name shop.example.org;\n  location /orders {\n    proxy_pass http://orders.example.org:8080;\n  }\n}'},
  {name:'compose.yml',text:'services:\n  orders:\n    hostname: orders.example.org\n    image: orders:latest\n    environment:\n      PORT: 8000\n      API_KEY: DEMO_ONLY\n      CONTACT: admin@example.org'}
];
let files=[], results=[], manual=[], current=0, example=false, version=0, selection='';
function message(s='') { $('status').textContent=s; }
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
  return results[i]?.warnings.length && !reviewed.has(i);
}
function render() {
  selection='';
  $('hide').disabled=true;
  $('undo').hidden=!manual.length;
  $('copy').disabled=!files.length || !!pending(current);
  $('download').disabled=!files.length || results.some((_,i)=>pending(i));
  $('review').hidden=!pending(current);
  $('warning').textContent='Неясно, где заканчивается значение YAML. Проверьте строки ' + (results[current]?.warnings.join(', ') || '') + ' и текст ниже.';
  $('demo').hidden=example;
  $('hint').textContent=example?'Демо · Ошибка 502. Сравните порт в nginx.conf и compose.yml. Ваши файлы заменят пример.':'Выделите текст в оригинале, чтобы скрыть его во всех файлах.';
  $('tabs').replaceChildren();
  results.forEach((f,i)=>{
    const tab=document.createElement('button');
    tab.textContent=(pending(i)?'⚠ ':'')+f.name+' · '+f.spans.length;
    tab.className=i===current?'active':'';
    tab.onclick=()=>{current=i;message();render();};
    $('tabs').append(tab);
  });
  const file=results[current] || {text:'',spans:[]};
  draw($('original'),file,false);
  draw($('clean'),file,true);
  $('stats').textContent='Файлов: '+results.length+'   ·   Всего замен: '+results.reduce((n,f)=>n+f.spans.length,0);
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
    if (ticket===version) message('Набор не добавлен. Проверьте формат UTF-8, размер и количество файлов. Пустые файлы не поддерживаются.');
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
  try {addFiles([{name:'Текст',text:$('input').value}]);$('modal').close();}
  catch {alert('Введите непустой текст и проверьте лимиты размера и количества файлов.');}
};
$('reset').onclick=()=>replaceAll([]);
$('demo').onclick=()=>{if (!files.length || confirm('Заменить текущие файлы примером?')) replaceAll(demo,true);};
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
  message('Все точные совпадения скрыты с учётом регистра.');
};
$('undo').onclick=()=>{manual.pop();message();refresh();};
$('approve').onclick=()=>{reviewed.add(current);render();};
$('copy').onclick=async()=>{
  if (pending(current)) return;
  try {await navigator.clipboard.writeText(results[current].clean);message('Текст после замены скопирован.');}
  catch {message('Браузер запретил копирование. Выделите текст справа и скопируйте вручную.');}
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
