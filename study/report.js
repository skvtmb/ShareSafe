'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {compare,score}=require('./paired');
const control=require('./control-1.3.json');
const boundaries=require('./boundaries');
const hash=data=>createHash('sha256').update(data).digest('hex');
const digest=file=>hash(fs.readFileSync(path.join(__dirname,'..',file)));
const files=['index.html','app.js','style.css','redact.js','ports.js','context.js','ranking.js','zip.js',
  ...['matrices.js','reading-budget.js','sufficiency.js','decisions.js','decision-set.js','baseline-1.0.json','boundaries.js','paired.js',
    'control-1.3.json','source-set.js','sources.js','control-1.4.json','external.json','report.js'].map(x=>'study/'+x),'docs/protocol-58.ru.md','docs/protocol-66.ru.md'];

async function report() {
  const sources=Object.fromEntries(files.map(f=>[f,digest(f)]));
  assert.equal(sources['study/external.json'],control.dataset,'Unpaired inputs or labels');
  const current=score(require('../redact'));
  if(sources['redact.js']===control.source) assert.deepEqual(current,control.rows);
  const decisions=require('./decisions').report();
  const channels=await boundaries.run();
  const labels=(rows,select)=>hash(JSON.stringify(rows.map(select)));
  const versions={release:'1.6.0',sources,dictionary:sources['ranking.js'],annotations:{
    SS48:labels(require('./decision-set'),r=>[r.id,r.before,r.after,r.alternatives,r.disputed,r.forbidden,r.secrets]),
    SS51:labels(boundaries.packets,r=>[r.id,r.expected,r.hide,r.required,r.optional]),
    SS60:labels(require('./source-set').scenarios(),r=>[r.family,r.variant,r.operations,r.expected,r.forbidden]),
    SS58:labels(require('./external.json'),r=>[r.rfc,r.pairs.map(p=>p[1])])
  }};
  const fixed='Fixed test set, descriptive counts only. No population interval.';
  return {versions,machine:{
    SS64:require('./matrices').audit(),
    SS65:require('./matrices').sensitivity(),
    SS66:require('./reading-budget').run(),
    SS63:require('./sources').report(),
    SS48:{unit:'undisputed test question',control:decisions.baseline,uncertainty:fixed,
      rates:Object.fromEntries(Object.entries(decisions.policies).map(([id,p])=>[id,p.total.rates]))},
    SS51:{unit:'packet per channel',control:'marked input and reference copy',uncertainty:fixed,
      limitation:'Same packets across channels',
      channels:Object.fromEntries(Object.entries(channels).map(([id,p])=>[id,
        {n:p.packets,affected:p.affected,rates:p.decisions.rates}]))},
    SS58:{unit:'RFC family',control:control.version,controlSource:control.source,heldOut:'vCard',
      uncertainty:'Hoeffding 95% if independent only. Curated examples share syntax.',
      ...compare(control.rows,current)}
  },field:{status:'not-run',pending:['SS-28','SS-30','SS-32','SS-44','SS-56','SS-57']},
  timing:{status:'separate',command:'node tests/ui.js --offline --dense'}};
}

const fraction=({k,n})=>n?k+'/'+n:'нет наблюдений';
function markdown({versions,machine:{SS48:a,SS51:h,SS58:p,SS63:s,SS64:matrix,SS65:bounds,SS66:reading},field}) {
  const t=p.total;
  const lines=['# ShareSafe v'+versions.release+' · Сравнение версий',
    '', '[Методика и ограничения](release-1.6.ru.md) · [План сравнения](protocol-58.ru.md)',
    '', '## SS-48. Ответы на контрольные вопросы',
    '', 'Доли по вопросам с однозначным эталоном. В каждом столбце свой знаменатель.',
    '', '| Режим | Ответ без оснований | Верный ответ с опорой на текст | Доля ответов | Верный отказ |',
    '|---|---:|---:|---:|---:|'];
  for(const [id,r] of Object.entries(a.rates)) {
    lines.push('| '+id+' | '+[r.unsupported,r.justified,r.coverage,r.exactAbstention].map(fraction).join(' | ')+' |');
  }
  lines.push('', '## SS-51. Проверка копии по разметке',
    '', 'Во всех каналах проверяли одни и те же пакеты. Для SS-48 и SS-51 приводим частоты на фиксированных наборах без обобщения на другие данные.',
    '', '| Канал | Секрет целиком | Фрагмент секрета | Удалено лишнее без потери ответа | Потеря нужного текста | Из них по ручному правилу¹ |',
    '|---|---:|---:|---:|---:|---:|');
  for(const [id,{n,affected:r,rates}] of Object.entries(h.channels)) {
    lines.push('| '+id+' | '+[r.full,r.partial,r.safeExtra,r.lost,rates.intentionalLoss.k].map(k=>fraction({k,n})).join(' | ')+' |');
  }
  lines.push('', '¹ Знаменатель во всех столбцах равен числу пакетов в канале.',
    '', '## SS-58. Контроль v'+p.control+' и кандидат v'+versions.release,
    '', 'Единица сравнения — семейство RFC. Формат '+p.heldOut+' целиком оставили вне настройки.',
    '', '| Формат | n | b | c | Оба успешны | Обе версии ошиблись | Δ | Условные границы 95% |',
    '|---|---:|---:|---:|---:|---:|---:|---|');
  for(const [id,r] of Object.entries({...p.byFormat,'Всего':t})) {
    lines.push('| '+[id,r.n,r.b,r.c,r.both,r.neither,r.n?r.delta:'нет наблюдений',
      r.conditional95?.map(x=>x.toFixed(3)).join(' … ')??'—'].join(' | ')+' |');
  }
  lines.push('', 'Границы по Хёффдингу предполагают независимость семейств. Для этих примеров она не установлена.',
    '', '| Ухудшения | Формат |','|---|---|');
  for(const r of p.regressions) lines.push('| RFC '+r.rfc+' | '+r.format+' |');
  if(!p.regressions.length) lines.push(t.n?'| 0 из '+t.n+' | — |':'| нет наблюдений | — |');
  lines.push('', '## SS-63. Подтверждение связи', '',
    'Старые 20 заданий. В oneError ошибочно подтверждена только пара ledger-local.', '',
    '| Режим | Без оснований | Обоснованные | Ошибки среди ответов | Ответы |',
    '|---|---:|---:|---:|---:|');
  for(const [mode,r] of Object.entries(s.policies))
    lines.push('| '+mode+' | '+[r.unsupported,r.justified,r.errorAmongClaims,r.coverage].map(fraction).join(' | ')+' |');
  lines.push('', 'Новые сценарии сгруппированы по семействам. В каждой ячейке частоты до и после изменения (v1.4.0 → v1.5.0). Варианты зависимы. В oneError ошибочно подтверждена одна вставка ledger.', '',
    '| Семейство | Режим | Ложные связи | Обоснованные | Отказы | Без оснований |',
    '|---|---|---:|---:|---:|---:|');
  for(const [id,modes] of Object.entries(s.summaries)) {
    for(const [mode,r] of Object.entries(modes)) {
      const cells=['falseLinks','justified','abstained','unsupported'].map(k=>
        fraction(r.before[k])+' → '+fraction(r.after[k]));
      lines.push('| '+id+' ('+s.groups[id].split+') | '+mode+' | '+cells.join(' | ')+' |');
    }
  }
  const diff=matrix.reversedDifference;
  const number=v=>String(v).replace('.',',');
  lines.push('', '## SS-64–66. Направление связей и бюджет строк', '',
    '[План до прогона](protocol-66.ru.md). '+
      (matrix.firstDifference?'Первое расхождение с ручным решением '+JSON.stringify(matrix.firstDifference):'Прямой расчёт совпал с ручным решением.'),
    '', 'При транспонировании S первое отличие в '+diff.stage+'['+diff.query+', '+diff.column+']. Вместо '+
      number(diff.expected)+' получено '+number(diff.actual)+'. Диапазон минимума двух ролей в опыте SS-65 от '+
      number(bounds.interval[0])+' до '+number(bounds.interval[1])+'.',
    '', 'Основной бюджет — '+reading.primary+' строки. У каждого метода указаны полные комплекты и число лишних строк через запятую. Четыре последних столбца считают вопросы среди разрешимых.',
    '', '| Строки | Невозможно | Роли | Max–min | С возвратом | Смена порядка | Порог | Потеря роли | Возврат |',
    '|---:|---:|---|---|---|---:|---:|---:|---:|');
  for(const {budget,n,impossible,rates,sensitivity:r} of reading.results) {
    const cells=Object.values(rates).map(x=>fraction(x)+', '+x.extra);
    lines.push('| '+[budget,fraction({k:impossible,n}),...cells,...[r.order,r.threshold,r.lostRole,r.unstable].map(k=>fraction({k,n}))].join(' | ')+' |');
  }
  lines.push('', 'Углы диапазона весов проверены на знакомых заданиях. Это анализ чувствительности без оценки пользы для читателей.');
  lines.push('', '## Полевые проверки', '', field.pending.join(', ')+'. Проверки не проводились.',
    '', '## Версии данных', '', 'SHA-256 словаря и разметки. Полный список файлов и контрольных сумм есть в JSON.',
    '', '| Объект | SHA-256 |','|---|---|');
  for(const [k,v] of Object.entries({'Словарь':versions.dictionary,...versions.annotations})) lines.push('| '+k+' | '+v+' |');
  return lines.join('\n')+'\n';
}
module.exports={report,markdown,fraction};
if(require.main===module) report().then(data=>process.stdout.write(
  process.argv.includes('--markdown')?markdown(data):JSON.stringify(data,null,2)+'\n'));
