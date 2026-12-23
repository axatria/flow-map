// Eseguire in una copia di prova con profilo vuoto dopo l'avvio di Flow Map.
(async () => {
  const $ = id => document.getElementById(id);
  const checks = [];
  function check(name, value) {
    if (!value) throw Error(name);
    checks.push(name);
  }
  function key(key, options = {}) {
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', {key, bubbles:true, cancelable:true, ...options}));
  }
  try {
    await App.ready;
    const c = $('canvas'), m = App.nodes.active();
    c.focus();
    key('n',{ctrlKey:true});
    key('n',{metaKey:true});
    check('creazione', m.nodes.length === 2);
    key('Home');
    check('selezione', App.editor.getSelection()[0].id === m.nodes[0].id && $('selection-live').textContent.includes('Nodo'));
    key('Enter');
    document.activeElement.value = 'Prova';
    key('Escape');
    check('annullamento', m.nodes[0].text !== 'Prova' && document.activeElement === c);
    key('Enter');
    document.activeElement.value = 'Prova';
    key('Enter');
    check('modifica',m.nodes[0].text === 'Prova' && document.activeElement === c);
    key('ArrowRight',{shiftKey:true});
    key('r');
    check('relazione',m.edges.length === 1 && $('selection-live').textContent.includes('Prova'));
    key('PageDown');
    check('ARIA',$(c.getAttribute('aria-activedescendant')).getAttribute('aria-pressed') === 'true');
    key('Escape');
    key('r');
    check('errore',$('action-error').textContent.includes('due nodi'));
    $('new-map').click();
    document.querySelector('[aria-selected=true]').focus();
    key('ArrowLeft');
    check('scheda',App.nodes.active() === m && $('map-live').textContent.includes(m.title) && document.activeElement.getAttribute('role') === 'tab');
    const before = JSON.stringify(m);
    $('settings-open').click();
    const f = $('settings').querySelector('form');
    for (const [k,v] of Object.entries({font:'dyslexia', size:'large', spacing:'wider', reduce:true, palette:true, contrast:true})) {
      const field = f.elements[k];
      field[typeof v === 'boolean' ? 'checked' : 'value'] = v;
      field.dispatchEvent(new Event('change',{bubbles:true}));
    }
    const saved = await App.storage.loadSettings();
    check('settings',saved.a11y.contrast && saved.a11y.palette && saved.a11y.font==='dyslexia' && saved.a11y.spacing==='wider' && saved.a11y.size==='large' && saved.a11y.reduce);
    check('contrasto',getComputedStyle(document.querySelector('.editor-node text')).fill === 'rgb(255, 255, 255)');
    check('font',getComputedStyle($('new-node')).fontFamily.includes('OpenDyslexic'));
    check('mappa invariata',JSON.stringify(m) === before);
    $('settings').close();
    c.focus();
    key('e',{ctrlKey:true});
    check('export',$('export-dialog').open);
    $('export-dialog').close();
    check('pagina singola',$('export-pages').value==='single');
    document.title = 'PASS '+checks.join(', ');
  } catch(e) { document.title = 'FAIL '+e.message+' '+e.stack+' '+checks.join(', '); }
})();
