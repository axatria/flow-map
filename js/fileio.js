(function (App) {
  'use strict';
  const $ = id => document.getElementById(id);
  const clone = value => JSON.parse(JSON.stringify(value));
  const date = () => new Date().toISOString().slice(0, 10);
  const safeName = title => (title || 'mappa').replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').trim().slice(0, 100) || 'mappa';
  let noticeTimer;
  function notice(message, error = false) {
    const el = $('file-notice'); el.setAttribute('aria-live', error ? 'assertive' : 'polite');
    el.setAttribute('role', error ? 'alert' : 'status');
    el.hidden = false; el.textContent = message + (error ? ' Controlla il file e i permessi, poi riprova.' : '');
    if(el.append){
      clearTimeout(noticeTimer);
      const close=document.createElement('button');close.type='button';close.textContent='Chiudi';
      close.onclick=()=>{el.hidden=true;};el.append(close);
      if(!error&&!message.includes('Sola lettura'))noticeTimer=setTimeout(()=>{el.hidden=true;},5000);
    }
  }
  async function download(data, filename, extension) {
    const blob = new Blob([JSON.stringify(data)], {type:'application/json'});
    filename=App.security.validateFileName(filename,extension);
    if(blob.size>App.security.SECURITY_LIMITS.maxFileSizeBytes)throw Error('File oltre 32 MiB. Esporta le mappe separatamente.');
    if (typeof window.showSaveFilePicker === 'function') {
      try {
        const handle = await window.showSaveFilePicker({suggestedName:filename, types:[{description:'File Flow Map', accept:{'application/json':[extension]}}]});
        const stream = await handle.createWritable();
        try { await stream.write(blob); await stream.close(); }
        catch (error) { await stream.abort().catch(() => {}); throw error; }
        return true;
      } catch (error) { if (error.name === 'AbortError') return false; throw error; }
    }
    const url = URL.createObjectURL(blob), link = document.createElement('a');
    link.href = url; link.download = filename; document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000); return true;
  }
  async function exportMap(map) {
    if (!map) throw new Error('Non ci sono mappe da esportare.');
    return download(App.model.serializeMap(map), `${safeName(map.title)}-${date()}.mappa`, '.mappa');
  }
  function choice(dialog, message) {
    if (dialog.open) return Promise.resolve('cancel');
    if (message) $('import-message').textContent = message;
    dialog.returnValue = 'cancel';
    return new Promise(resolve => {
      dialog.addEventListener('close', () => resolve(dialog.returnValue || 'cancel'), {once:true});
      dialog.showModal();
    });
  }
  const S=App.security;
  async function readFile(file){
    if(!Number.isSafeInteger(file.size)||file.size>S.SECURITY_LIMITS.maxFileSizeBytes)throw Error('Dimensione massima 32 MiB.');
    const text=await file.text();
    try{return JSON.parse(text)}catch{throw Error('File JSON non valido.')}
  }
  function reportList(){
    const issues=[];
    return {add(s){if(issues.length<20)issues.push(s);else if(issues.length===20)issues.push('Altre anomalie omesse.')},
      get summary(){return issues.length?' Sola lettura. '+issues.join(' · '):''}};
  }
  async function openMap(map,review=false) {
    if(review)map={...map,id:App.utils.uuid()};
    let existing = App.workspace.find(map.id), mode = 'new';
    if (existing) {
      mode = await choice($('import-dialog'), `La mappa “${map.title}” è già aperta. Come vuoi procedere?`);
      if (mode === 'cancel') return null;
      if (mode === 'replace') {
        if (!App.sync.canWrite(existing.id)) throw new Error('Impossibile sostituire la mappa: è in sola lettura o occupata da un’altra scheda.');
        if (App.workspace.ensure(existing).dirty && !window.confirm('La mappa aperta contiene modifiche non salvate. Sostituirla?')) return null;
        const previous = clone(existing);
        App.nodes.resetRemote(existing);
        Object.keys(existing).forEach(key => delete existing[key]); Object.assign(existing, map);
        try { await App.storage.saveMap(existing, true); }
        catch (error) { Object.keys(existing).forEach(key => delete existing[key]); Object.assign(existing, previous); throw error; }
        Object.assign(App.workspace.ensure(existing), {dirty:false, baseline:clone(existing), modifiedAt:new Date().toISOString()});
        if (App.state.activeMapId===existing.id) {
          App.editor.render();
          App.nodes.properties();
          App.bus.emit('workspace:changed');
        } else App.workspace.activate(existing.id);
        return existing;
      }
      map = clone(map); map.id = App.utils.uuid();
      if (mode === 'duplicate') map.title = map.title.slice(0,172)+' (copia)';
    }
    // Scrive prima dell'apertura: la sincronizzazione non deve ripristinare
    // una vecchia versione eventualmente presente nell'archivio locale.
    await App.storage.saveMap(map, true);
    App.state.maps.push(map);
    const info = App.workspace.ensure(map);
    if (review || mode === 'readonly') info.readOnly = true;
    App.state.activeMapId = map.id; App.bus.emit('workspace:changed');
    return map;
  }
  async function importMapFile(file) {
    try {
      const issues=reportList();
      const map=App.model.deserializeMap(await readFile(file),issues.add);
      const opened=await openMap(map,!!issues.summary);
      if (opened) notice(`Mappa “${opened.title}” importata.`+issues.summary);
      return opened;
    } catch (error) { notice('Importazione non riuscita: ' + (error.message || 'file non leggibile.'), true); return null; }
  }
  async function exportWorkspace() {
    const data = {formatVersion:'1.0', app:'mappe-webapp-workspace', exportedAt:new Date().toISOString(),
      maps:App.state.maps.map(map => App.model.serializeMap(map)), activeMapId:App.state.activeMapId,
      preferences:clone(App.state.preferences), layout:clone(App.state.layout || {}),
      metadata:Object.fromEntries(App.state.maps.map(map => { const info = App.workspace.ensure(map); return [map.id, {pinned:!!info.pinned, readOnly:!!info.readOnly}]; }))};
    return download(data, `flow-map-backup-${date()}.mappa-workspace`, '.mappa-workspace');
  }
  async function importWorkspaceFile(file) {
    try {
      const data=await readFile(file),issues=reportList();
      S.inspect(data);
      if (!data || data.app !== 'mappe-webapp-workspace' || data.formatVersion !== '1.0') throw new Error('Formato o versione del backup non supportati.');
      if (!Array.isArray(data.maps) || !data.preferences || typeof data.preferences !== 'object' || Array.isArray(data.preferences) || (data.layout !== undefined && (!data.layout || typeof data.layout !== 'object' || Array.isArray(data.layout)))) throw new Error('Backup incompleto o corrotto.');
      if(data.maps.length>500||data.maps.reduce((n,f)=>n+(f?.map?.nodes?.length||0),0)>S.SECURITY_LIMITS.maxNodesImport)throw Error('Backup troppo grande.');
      if(!Number.isFinite(Date.parse(data.exportedAt))||data.activeMapId!=null&&!S.sanitizeId(data.activeMapId))throw Error('Metadati backup non validi.');
      for(const k of Object.keys(data))if(!['app','formatVersion','exportedAt','maps','metadata','activeMapId','preferences','layout'].includes(k))issues.add('Campo extra nel backup.');
      if(Object.keys(data.layout||{}).length)issues.add('Layout non riconosciuto.');
      data.layout={};
      data.preferences=S.preferences(data.preferences,issues.add);
      if(!S.isPlainObject(data.metadata||{}))throw Error('Metadati non validi.');
      for(const [key,value] of Object.entries(data.metadata||{})){
        if(!S.sanitizeId(key)||!S.isPlainObject(value))throw Error('Scheda non valida.');
        for(const k of Object.keys(value))if(!['pinned','readOnly'].includes(k)||typeof value[k]!=='boolean')issues.add('Preferenza scheda scartata.');
      }
      const maps=data.maps.map(item=>App.model.deserializeMap(item,issues.add));
      if (new Set(maps.map(m => m.id)).size !== maps.length) throw new Error('Il backup contiene ID di mappe duplicati.');
      const opened = [];
      for (const map of maps) {
        const result = await openMap(map,!!issues.summary||data.metadata?.[map.id]?.readOnly===true);
        if (result) {
          const saved = data.metadata?.[map.id];
          if (saved && typeof saved === 'object') {
            const info = App.workspace.ensure(result); info.pinned = saved.pinned===true;
            if (saved.readOnly===true) info.readOnly = true;
          }
          opened.push({original:map.id, map:result});
        }
      }
      App.state.preferences = clone(data.preferences); App.state.layout = clone(data.layout || {});
      App.a11y?.restore();
      await App.storage.saveSettings(App.state.preferences);
      const active = opened.find(item => item.original === data.activeMapId);
      if (active) App.state.activeMapId = active.map.id;
      App.bus.emit('workspace:changed');
      notice(`Backup importato: ${opened.length} di ${maps.length} mappe aperte.`+issues.summary);
      return opened.map(item => item.map);
    } catch (error) { notice('Importazione backup non riuscita: ' + (error.message || 'file non leggibile.'), true); return null; }
  }
  async function handle(file) {
    if (!file) return;
    if (/\.mappa-workspace$/i.test(file.name)) await importWorkspaceFile(file);
    else if (/\.mappa$/i.test(file.name)) await importMapFile(file);
    else notice('Seleziona un file .mappa o .mappa-workspace.', true);
  }
  function init() {
    $('export-map').onclick = () => exportMap(App.workspace.find(App.state.activeMapId)).catch(error => notice('Esportazione non riuscita: ' + error.message, true));
    $('open-file').onclick = () => $('file-input').click();
    $('backup-workspace').onclick = async () => {
      const result = await choice($('backup-dialog'));
      if (result === 'import') $('file-input').click();
      if (result === 'export') exportWorkspace().catch(error => notice('Backup non riuscito: ' + error.message, true));
    };
    $('file-input').onchange = async event => { const file = event.target.files[0]; event.target.value = ''; await handle(file); };
    const area = document.querySelector('.canvas');
    area.addEventListener('dragover', event => { if ([...event.dataTransfer.types].includes('Files')) { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; } });
    area.addEventListener('drop', async event => { if (![...event.dataTransfer.types].includes('Files')) return; event.preventDefault(); for (const file of event.dataTransfer.files) await handle(file); });
  }
  App.fileio = {exportMap, importMapFile, exportWorkspace, importWorkspaceFile};
  document.addEventListener('DOMContentLoaded', init);
})(window.App);
