(function (App) {
  'use strict';
  const clone = value => App.nodes.snapshot(value);
  // Anche gli ID importati come "constructor" devono essere chiavi indipendenti.
  function metadata() {
    const current = App.state.workspaceMetadata;
    if (!current || Object.getPrototypeOf(current) !== null) {
      App.state.workspaceMetadata = Object.assign(Object.create(null), current);
    }
    return App.state.workspaceMetadata;
  }
  const find = id => App.state.maps.find(map => map.id === id);
  const changed = () => App.bus.emit('workspace:changed');
  function ensure(map) {
    return metadata()[map.id] ||= { dirty: false, pinned: false, baseline: clone(map), modifiedAt: new Date().toISOString() };
  }
  function activate(id) {
    if (!find(id) || App.state.activeMapId === id) return;
    App.state.activeMapId = id; changed();
  }
  function create() {
    const map = App.model.createMap({ title: 'Mappa ' + (App.state.maps.length + 1) });
    App.state.maps.push(map); ensure(map); App.state.activeMapId = map.id;
    changed(); return map;
  }
  function rename(id, title) {
    const map = find(id); title = String(title || '').trim();
    if (!map || !title || map.title === title) return;
    App.nodes.change(m => { m.title = title; }, map);
  }
  function duplicate(id) {
    const source = find(id); if (!source) return;
    const map = clone(source); map.id = App.utils.uuid(); map.title = map.title.slice(0,172)+' (copia)';
    App.state.maps.push(map); const info = ensure(map); info.dirty = true;
    App.state.activeMapId = map.id; changed();
  }
  function pin(id) { const map = find(id); if (!map) return; const info = ensure(map); info.pinned = !info.pinned; changed(); }
  async function save(id) {
    const map = find(id); if (!map || !App.sync.canWrite(id)) return false;
    const file = App.model.serializeMap(map), snapshot = file.map;
    const blob = new Blob([JSON.stringify(file)], { type: 'application/json' });
    if(blob.size>App.security.SECURITY_LIMITS.maxFileSizeBytes){App.security.warn('Mappa oltre 32 MiB. Riduci le immagini.');return false;}
    try { await App.storage.saveMap(snapshot, true); } catch (_) { return false; }
    const link = document.createElement('a'); link.href = URL.createObjectURL(blob);
    link.download = App.security.validateFileName(map.title,'mappa');
    link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);

    const info = ensure(map); info.baseline = snapshot; info.dirty = JSON.stringify(map) !== JSON.stringify(snapshot); changed(); return true;
  }
  async function close(id) {
    const map = find(id); if (!map) return;
    const info = ensure(map);
    if (App.sync.conflicted(id)) { activate(id); return; }
    if (info.dirty && App.sync.canWrite(id)) {
      const choice = await App.tabs.confirmClose(map.title);
      if (!App.sync.canWrite(id) || choice === 'cancel') return;
      if (choice === 'save' && !(await save(id))) return;
      if (choice === 'discard') {
        App.storage.cancelPending(id);
        try { await App.storage.saveMap(info.baseline, true); } catch (_) { return; }
      }
    }
    App.nodes.resetRemote(map);
    App.state.maps = App.state.maps.filter(item => item.id !== id);
    delete metadata()[id];
    if (App.state.activeMapId === id) App.state.activeMapId = App.state.maps[0]?.id || null;
    changed();
  }
  App.bus.on('map:changed', input => {
    const map = typeof input === 'string' ? find(input) : input?.map || input || find(App.state.activeMapId);
    if (!map || !find(map.id)) return;
    const info = ensure(map); info.dirty = true; info.modifiedAt = new Date().toISOString();
    App.bus.emit('map:metadata',map);
  });
  window.addEventListener('beforeunload', event => {
    if (App.state.maps.some(map => (ensure(map).dirty && App.sync.canWrite(map.id)) || App.sync.conflicted(map.id))) { event.preventDefault(); event.returnValue = ''; }
  });
  App.workspace = { find, ensure, activate, create, rename, duplicate, pin, save, close };
  App.ready.catch(() => {}).then(() => {
    App.state.maps.forEach(ensure);
    if (!App.state.maps.length) create(); else changed();
  });
})(window.App);
