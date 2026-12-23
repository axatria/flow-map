(function (App) {
  'use strict';
  const DB_NAME = 'mappe-app';
  const DB_VERSION = 1;
  let connection;
  const pending = new Map();
  const timers = new Map();
  const writes = new Map();

  function openDB() {
    if (connection) return connection;
    connection = new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error('IndexedDB non è disponibile in questo browser.')); return; }
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('maps')) db.createObjectStore('maps', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('workspace')) db.createObjectStore('workspace');
        if (!db.objectStoreNames.contains('versions')) {
          const versions = db.createObjectStore('versions', { autoIncrement: true });
          versions.createIndex('mapId', 'mapId', { unique: false });
        }
        if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings');
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); connection = null; };
        resolve(db);
      };
      request.onerror = () => reject(request.error);
      request.onblocked = () => { console.warn('Apertura archivio bloccata da un’altra scheda.'); };
    }).catch(error => { connection = null; throw error; });
    return connection;
  }

  function report(error) {
    const quota = error && error.name === 'QuotaExceededError';
    const message = quota
      ? 'Spazio di archiviazione esaurito. Esporta un backup delle mappe e libera spazio nel browser.'
      : 'Impossibile accedere all’archivio locale: ' + (error && error.message || 'errore sconosciuto');
    if(App.debug)console.error(quota?'Quota superata':'Archivio non disponibile');
    App.bus.emit('storage:error', { error, message });
    const notice = document.getElementById('storage-notice');
    if (notice) { notice.textContent = message; notice.hidden = false; }
  }

  async function transaction(stores, mode, action) {
    const db = await openDB().catch(error => { report(error); throw error; });
    return new Promise((resolve, reject) => {
      let tx, result;
      try {
        tx = db.transaction(stores, mode);
        action(tx, value => { result = value; });
      } catch (error) {
        if (tx) { try { tx.abort(); } catch (_) {} }
        reject(error); return;
      }
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error || new Error('Transazione annullata.'));
      tx.onerror = () => {};
    }).catch(error => { report(error); throw error; });
  }
  function read(store, key) {
    return transaction([store], 'readonly', (tx, done) => {
      const request = tx.objectStore(store).get(key);
      request.onsuccess = () => done(request.result);
    });
  }
  function write(store, value, key) {
    return transaction([store], 'readwrite', tx => {
      const objectStore = tx.objectStore(store);
      if (key === undefined) objectStore.put(value); else objectStore.put(value, key);
    });
  }
  async function saveMap(map, explicit = false) {
    if (App.sync?.tracks(map.id)) return App.sync.save(map, explicit);
    const serialized = App.model.serializeMap(map);
    const record = { id: map.id, title: map.title, updatedAt: new Date().toISOString(), map: serialized };
    const info = App.state.workspaceMetadata?.[map.id];
    if (info) {
      record.dirty = !explicit;
      if (!explicit) record.baseline = info.baseline;
    }
    const previous = writes.get(map.id) || Promise.resolve();
    const operation = previous.catch(() => {}).then(async () => {
      const saved = await transaction(['maps'], 'readwrite', (tx, done) => {
        const store = tx.objectStore('maps'), request = store.get(map.id);
        request.onsuccess = () => {
          if (request.result?.owner) return done(false);
          store.put(record); done(true);
        };
      });
      if (!saved) throw new Error('Mappa già gestita da una scheda aperta.');
    });
    writes.set(map.id, operation);
    try { await operation; } finally { if (writes.get(map.id) === operation) writes.delete(map.id); }
  }
  async function loadMap(id) {
    const entry = await read('maps', id);
    return entry ? App.security.verifyEntry(entry,id) : null;
  }
  function listMaps() {
    return transaction(['maps'], 'readonly', (tx, done) => {
      const request = tx.objectStore('maps').getAll();
      request.onsuccess = () => done(request.result);
    });
  }
  function deleteMap(id) {
    clearTimeout(timers.get(id)); timers.delete(id); pending.delete(id);
    return transaction(['maps', 'versions'], 'readwrite', tx => {
      tx.objectStore('maps').delete(id);
      const request = tx.objectStore('versions').index('mapId').openKeyCursor(IDBKeyRange.only(id));
      request.onsuccess = () => {
        const cursor = request.result;
        if (cursor) { tx.objectStore('versions').delete(cursor.primaryKey); cursor.continue(); }
      };
    });
  }
  function saveVersion(mapId, snapshot) {
    return transaction(['versions'], 'readwrite', (tx, done) => {
      const request = tx.objectStore('versions').add({ mapId, timestamp: new Date().toISOString(), snapshot });
      request.onsuccess = () => done(request.result);
    });
  }
  function listVersions(mapId) {
    return transaction(['versions'], 'readonly', (tx, done) => {
      const request = tx.objectStore('versions').index('mapId').getAll(IDBKeyRange.only(mapId));
      request.onsuccess = () => done(request.result);
    });
  }
  const saveWorkspace = ws => write('workspace', ws, 'current');
  const loadWorkspace = () => read('workspace', 'current');
  const saveSettings = settings => write('settings', settings, 'user');
  const loadSettings = () => read('settings', 'user');

  // Ogni mappa ha il proprio timer, così modifiche ravvicinate su schede diverse non si perdono.
  App.bus.on('map:changed', input => {
    const map = typeof input === 'string' ? App.state.maps.find(item => item.id === input)
      : input && input.map ? input.map : input || App.state.maps.find(item => item.id === App.state.activeMapId);
    if (!map || !map.id) return;
    if (App.sync?.tracks(map.id)) {
      saveMap(map).catch(() => {});
      return;
    }
    pending.set(map.id, map);
    clearTimeout(timers.get(map.id));
    timers.set(map.id, setTimeout(() => {
      timers.delete(map.id);
      const latest = pending.get(map.id); pending.delete(map.id);
      saveMap(latest).catch(() => {});
    }, 500));
  });

  // L'originale da ripristinare con "Non salvare" vive nel record della
  // singola mappa. Cambiare scheda non deve riscrivere tutte le mappe.
  function scheduleWorkspace() {
    clearTimeout(App.storage.workspaceTimer);
    App.storage.workspaceTimer = setTimeout(() => {
      const metadata = Object.create(null);
      for (const map of App.state.maps) {
        const info = App.state.workspaceMetadata?.[map.id];
        if (!info) continue;
        const {baseline,...flags} = info;
        metadata[map.id] = flags;
      }
      saveWorkspace({maps:App.state.maps.map(map=>map.id),
        activeMapId:App.state.activeMapId,layout:App.state.layout||{},metadata}).catch(()=>{});
    },500);
  }
  App.bus.on('workspace:changed',scheduleWorkspace);
  App.bus.on('map:metadata',scheduleWorkspace);

  async function restore() {
    const [workspace, settings] = await Promise.all([loadWorkspace(), loadSettings()]);
    if(settings)try{App.state.preferences=App.security.preferences(settings,()=>{});}catch{App.security.warn('Preferenze locali ignorate.');}
    if (workspace) {
      const ids = Array.isArray(workspace.maps) ? workspace.maps.map(item => typeof item === 'string' ? item : item.id) : [];
      if(ids.length>500||!ids.every(App.security.sanitizeId)||new Set(ids).size!==ids.length)throw Error('Schede salvate non valide.');
      const metadata = Object.create(null);
      // Limita le letture contemporanee e conserva l'ordine delle schede.
      const maps = [];
      for (let i=0;i<ids.length;i+=4) {
        const batch = await Promise.all(ids.slice(i,i+4).map(id=>read('maps',id)));
        for (const [j,entry] of batch.entries()) {
          if (!entry) continue;
          let map;
          try{map=App.security.verifyEntry(entry,ids[i+j]);}
          catch{report(Error('Una mappa non valida è rimasta in archivio.'));continue;}
          const old = App.security.isPlainObject(workspace.metadata?.[map.id]) ? workspace.metadata[map.id] : {};
          const dirty = entry.dirty ?? old.dirty ?? false;
          metadata[map.id] = {
            readOnly:old.readOnly===true, dirty:!!dirty, pinned:!!old.pinned, modifiedAt:entry.updatedAt || old.modifiedAt,
            baseline:(dirty && (entry.baseline || (old.baseline?.id===map.id && App.model.validateMap(old.baseline).ok && App.security.cleanMap(old.baseline)))) || App.nodes.snapshot(map)
          };
          maps.push(map);
        }
      }
      App.state.maps = maps;
      App.state.activeMapId = maps.some(map => map.id === workspace.activeMapId) ? workspace.activeMapId : (maps[0]?.id || null);
      App.state.layout = {};
      App.state.workspaceMetadata = metadata;
    }
    App.bus.emit('storage:restored', { workspace, settings, state: App.state });
    return App.state;
  }
  function cancelPending(id) { clearTimeout(timers.get(id)); timers.delete(id); pending.delete(id); }
  App.storage = { transaction, cancelPending, openDB, saveMap, loadMap, listMaps, deleteMap, saveWorkspace,
    loadWorkspace, saveVersion, listVersions, saveSettings, loadSettings, restore };
  App.ready = restore();
  // Segna il rifiuto come gestito anche se nessun modulo osserva App.ready.
  App.ready.catch(() => {});
})(window.App);
