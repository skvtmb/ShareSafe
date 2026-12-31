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
    paste('password: |\nunclear');
    for(const action of ['copy','download','markdown']) {
      click(action);
      check($('gate').open && $('proceed').hidden,'YAML review required');
      click('inspect');
    }
    click('approve');click('copy');
    check(clipboard===results[0].clean,'reviewed copy');
    click('reset');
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
    location.replace('/pass');
  } catch(e) {
    location.replace('/fail?step='+encodeURIComponent(step)+'&error='+encodeURIComponent(e.name));
  }
})();
