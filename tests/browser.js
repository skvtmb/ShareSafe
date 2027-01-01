'use strict';
// This script is injected only into the local test page. Report a test name, never file data.
(async()=>{
  let step='demo';
  function check(condition,name) {
    step=name;
    if(!condition) throw Error(name);
  }
  const click=id=>$(id).click();
  const paste=value=>{click('paste');$('input').value=value;click('add');};
  function select(length) {
    const range=new Range();
    range.setStart($('original').firstChild,0);
    range.setEnd($('original').firstChild,length);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    document.onselectionchange();
    click('hide');
  }
  try {
    let clipboard='',zip;
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{clipboard=text;}}});
    const makeURL=URL.createObjectURL.bind(URL);
    URL.createObjectURL=blob=>{zip=blob;return makeURL(blob);};
    HTMLAnchorElement.prototype.click=function(){check(this.download==='redacted.zip','download name');};
    $('limits').open=true;
    for(let i=0;i<2;i++) {
      check($('limits').textContent.includes(english?'Leaving this page':'При уходе со страницы') &&
        document.documentElement.scrollWidth<=innerWidth,'release guidance');
      click('lang');
    }
    $('limits').open=false;
    check(JSON.stringify(demo)===JSON.stringify(referenceDemo),'demo fixture sync');
    check(results.length===3 && results[1].clean.includes('host-02:8080') && results[2].clean.includes('8000'),'demo ports');
    for(let i=0;i<3;i++) {
      goTo(i);
      click('approve');click('copy');await Promise.resolve();
      check(clipboard===results[i].clean && !/example\.org|192\.0\.2\.14|DEMO_ONLY/.test(clipboard),'demo copy '+i);
    }
    click('markdown');click('copyMarkdown');await Promise.resolve();
    check(results.every(f=>clipboard.includes(f.clean)) && !/example\.org|192\.0\.2\.14|DEMO_ONLY/.test(clipboard),'demo markdown');
    $('preview').close();
    clipboard='';
    goTo(0);
    const mobile=location.search==='?mobile';
    check((innerWidth<=700)===mobile && !!$('switcher').offsetWidth===mobile,'viewport');
    click('prev');
    check(current===2 && $('original').querySelector('.active') && $('clean').querySelector('.active'),'wrap backward');
    document.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',altKey:true}));
    check(current===0 && match===0,'keyboard forward');
    $('clean').children[2].click();
    check(match===2 && $('reason').textContent.includes('5'),'line and match');
    const initial=dark;
    click('theme');click('lang');click('after');
    check(dark!==initial && $('panes').classList.contains('showClean') && results.length===3,'theme and mobile view');
    for(let i=0;i<2;i++) {
      check(document.documentElement.scrollWidth<=innerWidth && $('copy').textContent===(english?'Copy':'Копировать'),'layout and language');
      click('lang');
    }
    click('before');
    check(!$('ports').checked && !$('findings').textContent,'opt in');
    $('ports').focus();
    check(document.activeElement===$('ports'),'keyboard focus');
    $('finder').querySelector('summary').click();
    await new Promise(resolve=>setTimeout(resolve,30));
    check(!$('related').checked && $('suggestions').children.length===1,'exact line search');
    click('related');
    check($('suggestions').children.length===3,'expanded line search');
    $('suggestions').children[1].click();
    check(current===1 && getSelection().toString().trim()==='proxy_pass http://host-02:8080;' &&
      $('panes').classList.contains('showClean'),'line navigation across replacements');
    getSelection().removeAllRanges();click('before');
    const question=value=>{$('question').value=value;$('question').onchange();};
    $('question').focus();
    check(document.activeElement===$('question'),'question focus');
    question('listen');
    $('suggestions').firstChild.click();
    check(current===1 && getSelection().toString().trim()==='listen 443;','listener role');
    question('compare');
    check($('suggestions').children.length===3 && !$('mapping').hidden,'three roles plus hostname');
    $('mapping').querySelector('summary').click();
    $('mappingLine').firstChild.click();
    check(current===2 && getSelection().toString().trim()==='hostname: host-02','hostname navigation');
    getSelection().removeAllRanges();click('before');
    click('ports');
    for(let i=0;i<2;i++) {
      for(let j=0;j<2;j++) {
        check($('findings').textContent.includes(t('различаются','differ')) &&
          document.documentElement.scrollWidth<=innerWidth,'diagnostic layout');
        click('lang');
      }
      click('theme');
    }
    goTo(2);
    const node=Array.from($('original').childNodes).find(n=>n.textContent.includes('8000'));
    const range=new Range(),start=node.textContent.indexOf('8000');
    range.setStart(node,start);range.setEnd(node,start+4);
    getSelection().removeAllRanges();getSelection().addRange(range);
    document.onselectionchange();click('hide');click('apply');
    check($('findings').textContent.includes(t('скрыто','hidden')),'port hidden');
    check(!$('lossNotice').hidden,'manual loss warning');
    check($('searchScope').textContent.includes(t('скрыты','hidden')),'hidden role');
    check($('searchScope').textContent.includes(t('Порт приложения','Application port')) &&
      !$('searchScope').textContent.includes(t('нет в исходнике','missing from source')),'masked port reason');
    question('words');
    click('copy');
    check($('gate').open && $('exportFacts').textContent.includes(t('Текущий файл','Current file')) &&
      !$('findings').textContent.includes(t('Порт прокси','Proxy port')),'single scope');
    click('proceed');await Promise.resolve();
    const privateText=/8000|DEMO_ONLY|example\.org|192\.0\.2\.14/;
    check($('searchScope').textContent.includes(t('Текущий файл','Current file')) &&
      $('suggestions').children.length===3,'search export scope');
    check(!privateText.test(clipboard+$('diagnostic').outerHTML+$('gate').outerHTML),'private diagnostics');
    click('undo');
    check($('findings').textContent.includes(t('различаются','differ')),'undo diagnostics');
    click('redo');click('approve');
    click('markdown');click('copyMarkdown');await Promise.resolve();
    check(!privateText.test(clipboard) && clipboard.includes('8080'),'filtered markdown');
    $('preview').close();click('download');
    check(!privateText.test(await zip.text()),'filtered zip');
    clipboard='';
    click('reset');
    check(!$('ports').checked && !$('findings').textContent && !$('exportFacts').textContent,'clear evidence');
    check(!$('finder').open && !$('related').checked && !$('suggestions').children.length,'search cleared');
    paste('password: |\n  SECRET_A\n  SECRET_B\n10:01:01 INFO port check\n10:01:02 INFO port check\n10:01:03 INFO port check');
    $('finder').open=true;suggest();
    check($('suggestions').children.length===1 && $('suggestions').textContent.includes('1/3'),'repeat count');
    for(let i=1;i<=3;i++) {
      $('suggestions').firstChild.click();
      check(getSelection().toString()==='10:01:0'+i+' INFO port check','repeat navigation after YAML');
    }
    getSelection().removeAllRanges();
    paste('listen 8443;');question('listen');
    $('tabs').firstChild.lastChild.click();
    $('suggestions').firstChild.click();
    check(current===0 && getSelection().toString()==='listen 8443;','reference after removal');
    getSelection().removeAllRanges();click('reset');click('before');
    paste('HTTP/1.1 401 Unauthorized\nAuthorization: Bearer FIXTURE_VALUE\nrequest_duration=1500ms');
    $('finder').open=true;
    $('topic').value='authorization';$('topic').onchange();
    $('suggestions').firstChild.click();
    check(getSelection().toString()==='Authorization: Bearer [REDACTED]','auth copy only');
    $('topic').value='timeout';$('topic').onchange();
    check(!$('suggestions').children.length,'exact timeout');
    click('related');
    check($('suggestions').children.length===1 && !$('diagnostic').outerHTML.includes('FIXTURE_VALUE'),'related timeout');
    click('reset');click('before');
    paste('Authorization: Bearer DEMO_TEST\nWWW-Authenticate: Basic realm="TEST SAMPLE"\nstatus=401\nuser: Sample Person\nat /Users/Sample/project/main.go:42');
    paste('at C:\\Users\\Sample\\project\\main.go:42');
    click('names');
    $('dictionary').value='Sample Person';$('dictionary').oninput();click('homes');
    check($('personalPreview').children.length===2 && $('personalTotal').textContent.endsWith('3') &&
      results[0].clean.includes('Sample Person'),'name preview before apply');
    click('saveNames');
    check(results[0].clean.includes('person-02/project/main.go:42') &&
      results[1].clean.includes('person-02\\project\\main.go:42'),'shared folder aliases');
    click('undo');check(results[0].clean.includes('Sample Person'),'undo names');click('redo');
    goTo(0);
    $('finder').open=true;
    const choose=(id,value)=>{$(id).value=value;$(id).onchange();};
    choose('topic','authorization');choose('authQuestion','client');
    check($('searchScope').textContent.includes('Bearer'),'client role');
    choose('authQuestion','challenge');
    check($('searchScope').textContent.includes('Basic'),'challenge role');
    const leaks=/DEMO_TEST|TEST SAMPLE|Sample Person|Users[\\/]Sample/;
    click('approve');click('copy');await Promise.resolve();
    check(!leaks.test(clipboard) && clipboard.includes('person-02'),'safe combined copy');
    goTo(1);click('approve');click('markdown');click('copyMarkdown');await Promise.resolve();
    check(!leaks.test(clipboard) && clipboard.includes('main.go:42'),'safe combined markdown');
    $('preview').close();click('download');
    check(!leaks.test(await zip.text()),'safe combined zip');
    click('reset');clipboard='';
    paste('Sample Person\nrequest_id=a request_duration=1.35s\nrequest_id=a request_timeout=1s\nrequest_id=b request_duration=1000ms\nrequest_id=b request_timeout=1s');
    check(results[0].clean.includes('Sample Person') && !$('dictionary').value && !$('homes').checked,'cleared dictionary');
    $('finder').open=true;choose('topic','timeout');choose('timeQuestion','duration');
    check(!$('requestLabel').hidden && !$('suggestions').children.length,'choose the request');
    choose('requestIndex','1');
    check(!$('traceScope').hidden && !$('searchScope').textContent.includes('350') &&
      $('traceLines').textContent.includes('2') && $('traceLines').textContent.includes('3'),'unknown paste waits');
    click('sharedTrace');
    check($('searchScope').textContent.includes('350') && $('suggestions').children.length===2,'time difference');
    choose('requestIndex','2');
    check($('unknownTrace').checked && !$('suggestions').children.length,'new pair waits');
    click('sharedTrace');
    check($('searchScope').textContent.includes(t('равна','equals')),'equal time');
    for(let i=0;i<2;i++) {
      click('lang');click('theme');
      check(document.documentElement.scrollWidth<=innerWidth,'question layout');
    }
    click('reset');click('before');
    paste('request_id=first request_duration=3167ms');
    paste('request_id=next request_timeout=1s');
    $('finder').open=true;choose('topic','timeout');choose('timeQuestion','duration');
    choose('requestIndex','1');
    for(let i=0;i<2;i++) {
      for(let j=0;j<2;j++) {
        check($('searchScope').textContent.includes(t('Лимит — относится к другому запросу','Limit — belongs to another request')) &&
          document.documentElement.scrollWidth<=innerWidth,'another request explanation');
        click('lang');
      }
      click('theme');
    }
    choose('sourceFile','0');
    check($('searchScope').textContent.includes(t('нет в исходнике','missing from source')),'one file explanation');
    click('markdown');
    check($('gate').open && $('sourceFile').value==='-1' &&
      !$('exportFacts').textContent.includes(t('нет в исходнике','missing from source')),'export recomputes whole batch');
    click('inspect');removeFile(1);
    check($('searchScope').textContent.includes(t('нет в исходнике','missing from source')),'removed other request');
    click('reset');
    paste('password=R5AX_C3BL\nrequest_duration=1234ms\nrequest_timeout=1s');
    $('finder').open=true;choose('topic','timeout');choose('timeQuestion','duration');
    manual.push({value:'C3BL\nrequest_duration=1234ms'});refresh();
    const concealed=/1234|R5AX|C3BL/;
    const why=()=> $('searchScope').textContent.includes(t('Длительность — скрыто','Duration — hidden'));
    check(why() && !$('lossNotice').hidden,'overlap explains hidden duration');
    click('undo');check(!why() && $('searchScope').textContent.includes('234'),'evidence restored');
    click('redo');check(why(),'redo restores explanation');
    click('copy');
    check($('gate').open && $('exportFacts').textContent.includes(t('Длительность','Duration')) &&
      !concealed.test($('diagnostic').outerHTML+$('gate').outerHTML),'gate without values');
    click('proceed');await Promise.resolve();
    check(!concealed.test(clipboard),'overlap clipboard');
    click('approve');click('markdown');click('copyMarkdown');await Promise.resolve();
    check(!concealed.test(clipboard),'overlap markdown');
    $('preview').close();click('download');
    check(!concealed.test(await zip.text()),'overlap zip');
    clipboard='';
    click('reset');
    for(let i=0;i<2;i++) {
      click('paste');
      const input=$('input');
      input.value='password: |\n  SECRET_A\n  SECRET_B\nstatus=401';
      input.setSelectionRange(25,25);click('split');
      check($('pasteError').textContent && $('unsplit').disabled,'prevent cutting multiline mask');
      manual.push({value:'note A\nnote B'});
      input.value='note A\nnote B';input.oninput();input.setSelectionRange(7,7);click('split');
      check($('pasteError').textContent && $('unsplit').disabled,'prevent cutting manual mask');
      manual.pop();
      const original='request_id=pair77 request_duration=3s\n---\nrequest_id=pair77 request_timeout=1s';
      input.value=original;input.oninput();
      input.setSelectionRange(original.lastIndexOf('request_id'),original.length);
      click('split');
      check($('sourcesPreview').textContent.includes('3–3') && $('modal').scrollWidth<=$('modal').clientWidth,'split preview');
      click('unsplit');check($('unsplit').disabled,'undo split');
      click('split');input.oninput();check($('unsplit').disabled,'edit resets boundaries');
      click('split');click('add');
      check(files.length===2 && files.map(f=>f.text).join('')===original,'split preserves text');
      $('finder').open=true;choose('topic','timeout');choose('timeQuestion','duration');
      check(!$('traceScope').hidden && !$('traceScope').textContent.includes('pair77') &&
        $('traceLines').textContent.includes(t('источник 2','source 2')),'specific evidence');
      click('separateTrace');
      check(!$('suggestions').children.length && $('searchScope').textContent.includes(t('Разные','Different')),'decline pair');
      click('unknownTrace');check(!$('suggestions').children.length,'unknown pair');
      click('sharedTrace');check($('searchScope').textContent.includes('2000'),'confirm split');
      choose('topic','authorization');check($('unknownTrace').checked,'topic resets confirmation');
      choose('topic','timeout');click('sharedTrace');
      manual.push({value:'3s'});refresh();
      check($('traceScope').hidden && !$('searchScope').textContent.includes('2000'),'masked evidence');
      click('undo');check($('unknownTrace').checked,'undo choice');click('redo');
      check(!$('searchScope').textContent.includes('2000'),'redo choice');
      click('approve');click('copy');await Promise.resolve();
      check(!clipboard.includes('3s') && clipboard.includes('[REDACTED]'),'split preserves mask on copy');
      goTo(1);click('approve');click('markdown');click('copyMarkdown');await Promise.resolve();
      check(!clipboard.includes('3s') && clipboard.includes('[REDACTED]'),'split markdown');
      $('preview').close();click('download');check(!(await zip.text()).includes('3s'),'split zip');
      click('reset');click('lang');
    }
    clipboard='';
    paste('request_id=scoped77 request_duration=3s');
    paste('request_id=scoped77 request_timeout=1s');
    $('finder').open=true;choose('topic','timeout');choose('timeQuestion','duration');
    for(let i=0;i<2;i++) {
      check(!$('traceScope').hidden && !$('suggestions').children.length &&
        !$('finder').textContent.includes('scoped77') && document.documentElement.scrollWidth<=innerWidth,'scope warning');
      click('lang');click('theme');
    }
    click('sharedTrace');
    check($('searchScope').textContent.includes('2000') && $('suggestions').children.length===2,'shared trace');
    choose('sourceFile','1');
    check(!$('sharedTrace').checked && $('traceScope').hidden &&
      !$('searchScope').textContent.includes('2000') && $('suggestions').children.length===1,'local source');
    $('suggestions').firstChild.click();
    check(current===1,'source position');
    choose('sourceFile','-1');click('sharedTrace');
    manual.push({value:'scoped77'});refresh();
    check(!$('sharedTrace').checked && !$('searchScope').textContent.includes('2000'),'hidden trace');
    click('undo');
    check(!$('traceScope').hidden && !$('sharedTrace').checked,'undo resets confirmation');
    click('sharedTrace');removeFile(0);
    check(!$('sharedTrace').checked && $('traceScope').hidden,'remove resets confirmation');
    click('reset');click('before');
    paste('Example Team at admin@example.org');
    paste('Example Team\n```\npassword: DEMO_ONLY');
    check(results.length===2 && filename(0)!==filename(1),'duplicate names');
    click('approve');
    select(12);
    check($('scope').open && $('affected').children.length===2,'batch preview');
    click('one');
    check($('affected').children.length===1,'file preview');
    click('apply');
    check(results[0].clean.startsWith('Example') && results[1].clean.startsWith('[REDACTED]') && !$('approve').checked,'scope and approval reset');
    click('undo');
    check(results[1].clean.includes('Example') && !results[1].clean.includes('DEMO_ONLY'),'undo preserves automatic');
    click('redo');
    check(!results[1].clean.includes('Example'),'redo');
    click('undo');select(12);click('apply');
    check(results.every(r=>!r.clean.includes('Example')) && $('redo').disabled,'batch hide clears redo');
    click('markdown');
    check($('gate').open && !$('proceed').hidden,'export warning');
    click('inspect');
    check(current===0,'inspect first');
    click('approve');click('pending');click('approve');
    check(reviewed.size===2,'review progress');
    click('markdown');
    const md=$('output').value;
    check($('preview').open && !clipboard && md.includes('````text') && md.includes('file-02.txt') && !/DEMO_ONLY|admin@|Example/.test(md),'exact preview');
    click('copyMarkdown');await Promise.resolve();
    check(clipboard===md,'explicit markdown copy');
    $('preview').close();
    click('copy');await Promise.resolve();
    check(clipboard===results[current].clean,'single copy');
    click('download');
    check(zip?.size>0 && !(await zip.text()).includes('DEMO_ONLY'),'zip');
    $('tabs').firstChild.lastChild.click();
    check(files.length===1 && current===0 && results[0].output==='file-01.txt','remove');
    click('reset');
    check(!$('empty').hidden && $('markdown').disabled && !manual.length && !reviewed.size,'reset');
    paste('password: |\nunclear');click('ports');
    for(const action of ['copy','download','markdown']) {
      click(action);
      check($('gate').open && $('proceed').hidden,'YAML review required');
      click('inspect');
    }
    click('approve');click('copy');
    check(clipboard===results[0].clean,'reviewed copy');
    click('reset');
    paste('{"password": "DEMO",');click('ports');click('markdown');
    check($('gate').open && $('proceed').hidden && !$('exportFacts').textContent,'JSON takes priority');
    click('inspect');click('reset');
    paste('first line\npassword: DEMO port=8080');
    for(const action of ['copy','download','markdown']) {
      check(!$('warning').hidden && $('warning').textContent.includes('2'),'field warning line');
      click(action);
      check($('gate').open && $('proceed').hidden,'field review required');
      click('inspect');click('lang');
    }
    click('approve');click('copy');await Promise.resolve();
    check(clipboard==='first line\npassword: [REDACTED]','ambiguous field copy');
    click('reset');
    paste('db.example.org');
    click('approve');
    paste('host-01');
    check(!reviewed.size && results[0].clean==='host-02','changed alias invalidates approval');
    click('reset');
    paste('No secrets');
    click('copy');
    check($('gate').open && !$('proceed').hidden,'no automatic approval');
    click('proceed');
    check(clipboard==='No secrets','explicit unchecked export');
    click('reset');
    const sample=new File(['a'],'same.log');
    await loadFiles(Array(20).fill(sample));
    check(files.length===20 && filename(19).endsWith('(20)'),'20 files');
    await loadFiles([sample]);
    check(files.length===20 && $('status').textContent===t(...errors.count),'21 files');
    click('reset');
    await loadFiles([new File([], 'empty')]);
    check(!files.length && $('status').textContent===t(...errors.empty),'empty file');
    await loadFiles([new File([new Uint8Array([255])],'bad')]);
    check(!files.length && $('status').textContent===t(...errors.format),'bad utf8');
    await loadFiles([new File([' '.repeat(2000000)],'max')]);
    check(files.length===1,'2 MB');
    await loadFiles([sample]);
    check(files.length===1 && $('status').textContent===t(...errors.size),'2 MB plus one');
    const reading=loadFiles([sample]);
    click('reset');await reading;
    check(!files.length,'clear during read');
    check(performance.getEntriesByType('resource').every(e=>{
      const url=new URL(e.name);
      return !url.search && /\.(?:css|js|ico)$/.test(url.pathname) &&
        (url.protocol==='file:' || url.origin===location.origin);
    }),'only static resources');
    check(!localStorage.length && !sessionStorage.length,'no stored history');
    paste('SS45-private-note');
    click('approve');click('markdown');
    window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
    check(!files.length && !results.length && !reviewed.size && !manual.length && !redo.length &&
      !$('preview').open && !$('input').value && !$('output').value && !$('original').textContent &&
      !$('clean').textContent && !exportAction && !searchCache,'no batch on history restore');
    location.replace(reportURL+'/pass');
  } catch(e) {
    location.replace(reportURL+'/fail?step='+encodeURIComponent(step)+'&error='+encodeURIComponent(e.name));
  }
})();
