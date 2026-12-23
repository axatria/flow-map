(function (App) {
  'use strict';
  let dialog, resolveDialog;
  function button(text, title, action) {
    const el = document.createElement('button'); el.type = 'button'; el.textContent = text;
    el.title = title; el.setAttribute('aria-label', title); el.addEventListener('click', action); return el;
  }
  // Ogni coppia scheda/riga vive quanto la mappa. Cambiare titolo o stato
  // non ricrea gli altri pulsanti e non azzera lo scorrimento della barra.
  const entries = new Map();
  let nextId=0, selectedId;
  const formatter=new Intl.DateTimeFormat('it-IT',{dateStyle:'short',timeStyle:'medium'});
  function createEntry(id) {
    const activate=()=>App.workspace.activate(id),close=()=>App.workspace.close(id);
    const tab=document.createElement('div'),row=document.createElement('li');
    tab.className='map-tab'; row.className='map-list-row';
    tab.dataset.mapKey=row.dataset.mapKey=id;
    tab.setAttribute('role','presentation');
    const select=button('','',activate);
    select.id='map-tab-'+nextId++;
    select.setAttribute('role','tab');
    select.setAttribute('aria-controls','map-panel');
    tab.append(select,button('×','',close));
    tab.lastChild.tabIndex=-1;
    row.append(button('','',activate),button('✎','',()=>{
      const name=prompt('Nuovo nome della mappa:',App.workspace.find(id).title);
      if(name!==null)App.workspace.rename(id,name);
    }),button('⧉','',()=>App.workspace.duplicate(id)),button('','',()=>App.workspace.pin(id)),button('×','',close));
    const entry={tab,row,select};
    entries.set(id,entry);
    return entry;
  }
  function label(control,title,accessible=title) {
    control.title=title;
    control.setAttribute('aria-label',accessible);
  }
  function update(map) {
    const entry=entries.get(map.id);
    if(!entry)return;
    const {tab,row,select}=entry, info=App.workspace.ensure(map);
    const active=map.id===App.state.activeMapId, title=map.title;
    if(entry.active!==active){
      tab.classList.toggle('is-active',active);
      select.setAttribute('aria-selected',String(active));
      select.tabIndex=active?0:-1;
      if(active)document.getElementById('map-panel').setAttribute('aria-labelledby',select.id);
      entry.active=active;
    }
    const locked=!App.sync?.canWrite(map.id);
    if(row.children[1].disabled!==locked)row.children[1].disabled=locked;
    if(entry.title!==title||entry.pinned!==info.pinned||entry.dirty!==info.dirty){
      const text=title+(info.dirty?' ●':'');
      select.textContent=(info.pinned?'📌 ':'')+text;
      label(select,'Attiva '+title,title+(info.dirty?', modifiche non salvate':'')+(info.pinned?', fissata':''));
      label(tab.lastChild,'Chiudi '+title);
      row.children[0].textContent=text;
      row.children[3].textContent=info.pinned?'📌':'☆';
      ['Attiva ','Rinomina ','Duplica ',info.pinned?'Rimuovi pin da ':'Fissa ','Chiudi '].forEach((prefix,i)=>label(row.children[i],prefix+title));
      Object.assign(entry,{title,pinned:info.pinned,dirty:info.dirty});
    }
    if(active){
      const date=new Date(info.modifiedAt);
      const time=Number.isFinite(date.getTime())?formatter.format(date):'—';
      const text=title+' · v'+App.model.FORMAT_VERSION+' · Ultima modifica: '+time;
      const status=document.getElementById('active-map-info');
      if(status.textContent!==text)status.textContent=text;
    }
  }
  function render() {
    const bar=document.getElementById('map-tabs'),list=document.getElementById('map-list');
    if(!bar||!list)return;
    const query=document.getElementById('map-filter').value.toLocaleLowerCase();
    const focus=document.activeElement,wasTab=bar.contains(focus);
    const maps=[...App.state.maps].sort((a,b)=>Number(App.workspace.ensure(b).pinned)-Number(App.workspace.ensure(a).pinned));
    const open=new Set(maps.map(m=>m.id));
    for(const [id,entry] of entries){
      if(open.has(id))continue;
      entry.tab.remove();entry.row.remove();entries.delete(id);
    }
    maps.forEach((map,i)=>{
      const {tab,row}=entries.get(map.id)||createEntry(map.id);
      if(bar.children[i]!==tab)bar.insertBefore(tab,bar.children[i]||null);
      if(list.children[i]!==row)list.insertBefore(row,list.children[i]||null);
      row.hidden=!!query&&!map.title.toLocaleLowerCase().includes(query);
      update(map);
    });
    if(!maps.length){
      document.getElementById('map-panel').removeAttribute('aria-labelledby');
      document.getElementById('active-map-info').textContent='Nessuna mappa aperta';
    }
    const active=entries.get(App.state.activeMapId);
    if(wasTab&&active)active.select.focus({preventScroll:true});
    else if(focus.isConnected && list.contains(focus) && focus!==document.activeElement)focus.focus({preventScroll:true});
    if(active && selectedId!==App.state.activeMapId){
      active.tab.scrollIntoView({block:'nearest',inline:'nearest'});
    }
    selectedId=App.state.activeMapId;
  }
  function confirmClose(title) {
    if (resolveDialog) return Promise.resolve('cancel');
    document.getElementById('close-message').textContent = `Vuoi salvare le modifiche a “${title}” prima di chiudere?`;
    dialog.returnValue = 'cancel'; dialog.showModal(); return new Promise(resolve => { resolveDialog = resolve; });
  }
  function init() {
    dialog = document.getElementById('close-dialog');
    dialog.addEventListener('close', () => { const resolve = resolveDialog; resolveDialog = null; if (resolve) resolve(dialog.returnValue || 'cancel'); });
    document.getElementById('map-filter').addEventListener('input', App.utils.debounce(render,100));
    document.getElementById('new-map').addEventListener('click', () => App.workspace.create());
    document.getElementById('save-map').addEventListener('click', () => App.workspace.save(App.state.activeMapId));
    render();
  }
  App.tabs = { render, update, confirmClose };
  App.bus.on('map:metadata',update);
  App.bus.on('workspace:changed', render);
  document.addEventListener('DOMContentLoaded', init);
})(window.App);
