(function (App) {
  'use strict';
  const $ = id => document.getElementById(id);
  const canvas = $('canvas'), root = document.documentElement;
  const form = $('settings').querySelector('form');
  const defaults = {minimap:true,contrast:false, palette:false, reduce:false, size:'medium', spacing:'normal', font:'system'};
  const editor = App.editor, active = App.nodes.active;
  let lastMap, errorTimer;
  function error(message) {
    clearTimeout(errorTimer);
    $('action-error').textContent = message;
    errorTimer = setTimeout(() => $('action-error').textContent = '', 9000);
  }
  function apply() {
    const options = {};
    for (const key of Object.keys(defaults)) {
      const field = form.elements[key];
      if (field.type === 'checkbox') {
        root.toggleAttribute('data-' + key, field.checked);
        options[key] = field.checked;
      } else {
        root.dataset[key] = options[key] = field.value;
      }
    }
    return options;
  }
  const media = matchMedia('(prefers-color-scheme: dark)');
  function applyTheme() {
    const mode = App.security.sanitizeEnum(form.elements.theme.value,['light','dark','system'],'light');
    App.state.settings.theme = mode;
    root.dataset.theme = mode === 'system' ? (media.matches ? 'dark' : 'light') : mode;
    try { localStorage.setItem('flow-theme',mode); } catch {}
    document.dispatchEvent(new Event('flow-theme'));
  }
  media.addEventListener('change',applyTheme);
  function restore() {
    const saved = App.state.preferences?.a11y || {};
    for (const [key, fallback] of Object.entries(defaults)) {
      const field = form.elements[key];
      if (field.type === 'checkbox') field.checked = (saved[key] ?? fallback) === true;
      else field.value = [...field.options].some(o => o.value === saved[key]) ? saved[key] : fallback;
    }
    form.elements.theme.value = ['light','dark','system'].includes(App.state.settings.theme) ? App.state.settings.theme : 'light';
    applyTheme();
    apply();
  }
  form.addEventListener('change', async () => {
    applyTheme();
    const preferences = {...App.state.preferences, a11y:apply()};
    App.state.preferences = preferences;
    $('settings-error').textContent = '';
    try { await App.storage.saveSettings(preferences); }
    catch {
      $('settings-error').textContent = 'Preferenze attive solo in questa sessione. Consenti il salvataggio locale e riprova.';
    }
  });
  $('settings-open').onclick=()=>$('settings').showModal();
  $('settings').onkeydown=e=>e.stopPropagation();
  $('settings-open').disabled = true;
  App.ready.then(restore, restore).then(() => $('settings-open').disabled = false);

  function syncCanvas(items = editor.getSelection()) {
    const selected = new Set(items.map(item => item.type + ':' + item.id));
    const current = items.at(-1);
    let label = '';
    canvas.removeAttribute('aria-activedescendant');
    const colors = new Map();
    canvas.querySelectorAll('.editor-node,.editor-edge').forEach((el,i) => {
      const type = el.hasAttribute('data-node-id') ? 'node' : 'edge';
      const id = el.dataset[type+'Id'];
      if (type === 'node') {
        const color = el.firstElementChild.getAttribute('fill').toLowerCase();
        if (!colors.has(color)) colors.set(color,colors.size % 5);
        const index=String(colors.get(color));
        if(el.dataset.paletteIndex!==index)el.dataset.paletteIndex=index;
      }
      const key='canvas-item-'+i, pressed=String(selected.has(type+':'+id));
      if(el.id!==key)el.id=key;
      if(el.getAttribute('aria-pressed')!==pressed)el.setAttribute('aria-pressed',pressed);
      if (current?.type === type && current.id === id) {
        canvas.setAttribute('aria-activedescendant',el.id);
        label = el.getAttribute('aria-label');
      }
    });
    return label;
  }
  App.bus.on('selection:changed', items => {
    const label = syncCanvas(items);
    $('selection-live').textContent = items.length > 1 ? items.length+' elementi selezionati. '+label :
      items.length ? 'Selezione. '+label : 'Selezione annullata';
  });
  function announceMap() {
    const map = active();
    if (map?.id === lastMap) return;
    lastMap = map?.id;
    $('map-live').textContent = map ? 'Scheda attiva. '+map.title+', nodi '+map.nodes.length : 'Nessuna mappa aperta';
  }
  App.bus.on('workspace:changed',announceMap);
  App.bus.on('storage:restored',announceMap);
  function tabs(e) {
    const all = [...$('map-tabs').querySelectorAll('[role=tab]')];
    const i = all.indexOf(e.target);
    if (i < 0) return;
    const dest = {ArrowLeft:i-1, ArrowRight:i+1, Home:0, End:all.length-1}[e.key];
    if (dest !== undefined) {
      e.preventDefault();
      all[(dest+all.length)%all.length].click();
    } else if (e.key === 'Delete') {
      e.preventDefault();
      e.target.nextElementSibling.click();
    }
  }
  $('map-tabs').addEventListener('keydown',tabs);
  const directions = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
  function navigate(e,map) {
    const key = e.key, dir = directions[key], items = editor.getSelection();
    const edge = key === 'PageDown' || key === 'PageUp';
    const list = edge ? map.edges : map.nodes, type = edge ? 'edge' : 'node';
    if (!list.length) return error(edge ? 'Seleziona due nodi e premi R per creare una relazione.' : 'Premi N per creare il primo nodo.');
    const i = list.findIndex(n => n.id === items.at(-1)?.id && items.at(-1).type === type);
    if (dir && e.altKey) {
      const ids = new Set(items.filter(s => s.type === 'node').map(s => s.id));
      if (!ids.size) return error('Seleziona un nodo con le frecce prima di spostarlo.');
      if (!App.sync.canWrite(map.id)) return error('Mappa in sola lettura. Crea una copia per modificarla.');
      App.nodes.change(m => m.nodes.forEach(n => {
        if (ids.has(n.id)) { n.x += dir[0]*12; n.y += dir[1]*12; }
      }));
      const n = list.find(n => ids.has(n.id));
      $('selection-live').textContent = 'Posizione '+n.x+', '+n.y;
      return;
    }
    const step = ['ArrowLeft','ArrowUp','PageUp'].includes(key) ? -1 : 1;
    let next = i < 0 ? (step > 0 ? 0 : list.length-1) : (i+step+list.length)%list.length;
    if (key === 'Home') next = 0;
    if (key === 'End') next = list.length-1;
    if (dir?.[1] && i >= 0) {
      let best = Infinity;
      list.forEach((n,j) => {
        const dy = (n.y-list[i].y)*step;
        const distance = Math.hypot(n.x-list[i].x,dy);
        if (dy > 0 && distance < best) { best = distance; next = j; }
      });
    }
    const item = list[next];
    editor.select(type,item.id,e.shiftKey);
    if (edge) editor.fitToContent();
    else editor.centerOn(item.id);
  }
  const shortcuts = {n:'new-node',e:'export-as',p:'present-start'};
  for (const [key,id] of Object.entries(shortcuts)) {
    $(id).setAttribute('aria-keyshortcuts','Control+'+key+' Meta+'+key);
  }
  function keyboard(e) {
    if (e.defaultPrevented || e.isComposing || document.querySelector('dialog[open]')) return;
    if (e.target.isContentEditable || e.target.closest('input,textarea,select')) return;
    const inCanvas = canvas.contains(e.target);
    const key = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
    const map = active();
    const chosen=editor.getSelection();
    if ((inCanvas || e.target===document.body) && chosen.length===1 && !mod && !e.altKey &&
        e.key.length===1 && e.key!==' ' && !window.getSelection().toString()) {
      e.preventDefault(); e.stopPropagation();
      App.nodes.editText(chosen[0].id,chosen[0].type,e.key);
      return;
    }
    if ((mod || inCanvas) && !e.shiftKey && !e.altKey && Object.hasOwn(shortcuts,key)) {
      e.preventDefault();
      if (e.repeat) return;
      if (!map) return error('Apri un file o scegli Nuova mappa per iniziare.');
      const control = $(shortcuts[key]);
      if (control.disabled) return error('Comando non disponibile. Verifica la mappa attiva o creane una copia.');
      if (key === 'e') { control.value = 'PDF'; control.dispatchEvent(new Event('change')); }
      else control.click();
      return;
    }
    if (!inCanvas || mod) return;
    if (!(directions[e.key] || ['PageDown','PageUp','Home','End','F2','Enter','Escape',' ','+','=','-','0','r'].includes(e.key))) return;
    e.preventDefault();
    e.stopPropagation();
    if (!map) return error('Scegli Nuova mappa o Apri file per iniziare.');
    const items = editor.getSelection(), item = items.at(-1);
    switch (e.key) {
      case 'Escape': editor.clearSelection(); break;
      case 'F2': case 'Enter': case ' ':
        if (!item) return navigate(e,map);
        if (!App.sync.canWrite(map.id)) return error('Mappa in sola lettura. Duplica la mappa per modificarla.');
        App.nodes.editText(item.id,item.type); break;
      case 'r':
        if (items.length !== 2 || items.some(s => s.type !== 'node')) return error('Seleziona due nodi con Maiusc+freccia e premi R.');
        if (!App.edges.create(items[0].id,items[1].id)) error('Relazione non creata. Verifica i permessi di modifica.');
        break;
      case '0': editor.fitToContent(); break;
      case '+': case '=': case '-': editor.setZoom(editor.getViewport().zoom*(key === '-' ? 0.8 : 1.25)); break;
      default: navigate(e,map);
    }
  }
  document.addEventListener('keydown',keyboard,true);
  document.addEventListener('DOMContentLoaded',() => {
    $('new-node').addEventListener('click',() => {
      if (!active()) return error('Crea o apri una mappa prima di aggiungere un nodo.');
      if (App.sync.canWrite(active().id)) canvas.focus();
    });
    $('new-node').title = 'Nuovo nodo (Ctrl+N)';
    $('present-start').title = 'Presenta (Ctrl+P)';
    $('export-as').title = 'Scegli il formato. Ctrl+E apre il PDF';
    document.querySelectorAll('button:not([title])').forEach(button => {
      button.title = button.getAttribute('aria-label') || button.textContent.trim();
    });
    announceMap();
  });
  App.a11y = {restore,syncCanvas};
})(window.App);
