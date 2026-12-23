(function (App) {
  'use strict';
  const name = 'mappe-app-sync', me = App.utils.uuid();
  const sessions = new Map(), peers = new Map();
  const $ = id => document.getElementById(id);
  const current = () => App.state.activeMapId;
  const canWrite = id => !App.state.workspaceMetadata?.[id]?.readOnly && !!sessions.get(id)?.writer && !sessions.get(id).conflict;
  const conflicted = id => !!sessions.get(id)?.conflict;
  const ttl = 90000;
  let channel, active, suspended = false;
  try {
    if (new URLSearchParams(location.search).get('sync') !== 'storage') {
      channel = new BroadcastChannel(name);
    }
  } catch (_) {}
  if (channel) channel.onmessage = event => receive(event.data);
  window.addEventListener('storage', event => {
    if (event.key !== name || !event.newValue || event.newValue.length>1000000) return;
    try { receive(JSON.parse(event.newValue)); } catch (_) {}
  });

  // I messaggi sono avvisi. La versione verificata è condivisa in IndexedDB,
  // così il fallback non deve trasferire mappe intere in localStorage.
  function send(type, id, hello = false) {
    const maps = Array.from(sessions, ([id,s]) => ({id, title:s.map.title}));
    const data = {type, id, maps, hello, from:me, active:current(),
      timestamp:sessions.get(id)?.stamp || Date.now(), nonce:App.utils.uuid()};
    if (channel) return channel.postMessage(data);
    try {
      localStorage.setItem(name, JSON.stringify(data));
      localStorage.removeItem(name);
    } catch (_) {
      $('storage-notice').hidden = false;
      $('storage-notice').textContent = 'Comunicazione tra schede bloccata. Verifica le impostazioni del browser.';
    }
  }

  function receive(msg) {
    if (suspended || !App.security.message(msg) || msg.from === me || !Array.isArray(msg.maps)) return;
    if (msg.maps.length) peers.set(msg.from, {maps:msg.maps, seen:Date.now()});
    else peers.delete(msg.from);
    renderPeers();
    if (msg.hello) send('workspace:changed');
    const s = sessions.get(msg.id);
    if (!s || s.conflict) return;
    if (msg.type === 'map:closed' || msg.type === 'map:opened' ||
        (['map:changed','map:saved'].includes(msg.type) && msg.timestamp > s.stamp)) {
      refresh(s);
    }
  }

  // Serializza le operazioni locali. Tra schede il confronto e la scrittura
  // sono indivisibili perché avvengono nella stessa transazione readwrite.
  function enqueue(s, action) {
    s.queuedAuto = null;
    const next = s.tail.then(action);
    s.tail = next.catch(() => {
      if (sessions.get(s.map.id) === s) {
        s.error = true; s.writer = false; render();
      }
    });
    return next;
  }
  function update(id, action) {
    return App.storage.transaction(['maps'], 'readwrite', (tx, done) => {
      const store = tx.objectStore('maps'), request = store.get(id);
      request.onsuccess = () => {
        try {
          const record = request.result;
          if (record) App.security.verifyEntry(record,id);
          const next = action(record);
          if (next) store.put(next);
          done(next || record);
        } catch (error) { if(App.debug)console.error('Record locale non valido'); tx.abort(); }
      };
    });
  }
  function refresh(s, force = false, reload = false) {
    return enqueue(s, async () => {
      const map = s.map, id = map.id;
      if (sessions.get(id) !== s || (s.conflict && !reload)) return;
      const record = await update(id, old => {
        const now = Date.now();
        if (old?.owner && old.owner !== me && old.expires > now && !force) return;
        if (old?.owner === me && old.expires > now + ttl / 2) return;
        const entry = old || {id, title:map.title, map:App.model.serializeMap(map),
          stamp:now, updatedAt:new Date(now).toISOString(), dirty:App.workspace.ensure(map).dirty};
        return {...entry, owner:me, expires:now + ttl};
      });
      if (sessions.get(id) !== s || (s.conflict && !reload)) return;
      const writer = record.owner === me, stamp = record.stamp || 0;
      s.expires = record.expires;
      const transition = s.writer !== writer || !s.ready || s.error;
      if (!reload && s.pending && (stamp !== s.stamp || !writer)) return conflict(s);
      if (!transition && stamp <= s.stamp && !reload) return;
      if (s.writer && writer && !reload && stamp > s.stamp && App.workspace.ensure(map).dirty) return conflict(s);
      if (s.writer && !writer && App.nodes.resetRemote(map, !reload)) return conflict(s);
      let replaced=false;
      if (reload || stamp > s.stamp || !s.ready) {
        const latest = record.map.map; // Già verificata in update, letta come copia da IndexedDB.
        if (JSON.stringify(map) !== JSON.stringify(latest)) {
          replaced=true;
          App.nodes.resetRemote(map);
          for (const key of Object.keys(map)) delete map[key];
          Object.assign(map, latest);
        }
        const info = App.workspace.ensure(map);
        info.modifiedAt = record.updatedAt;
        if (record.dirty !== undefined) info.dirty = record.dirty;
        if (record.baseline) info.baseline = record.baseline === latest ? App.nodes.snapshot(latest) : record.baseline;
        else if (!info.dirty) info.baseline = App.nodes.snapshot(map);
      }
      Object.assign(s, {ready:true, writer, stamp, conflict:false, error:false});
      if (transition && writer) send('map:opened', id);
      render(id,replaced||!writer);
    });
  }

  function conflict(s) {
    App.nodes.resetRemote(s.map, true);
    s.conflict = true; s.writer = false;
    App.storage.cancelPending(s.map.id);
    App.workspace.activate(s.map.id);
    render();
  }
  function save(map, explicit) {
    const id = map.id, s = sessions.get(id);
    if (!canWrite(id)) {
      if (s && !explicit && map === s.map) conflict(s);
      return Promise.reject(new Error('Mappa in sola lettura'));
    }
    // Gli autosalvataggi ancora in coda possono essere sostituiti dall'ultimo.
    // Una lettura, un salvataggio esplicito o un rilascio separano sempre i gruppi.
    const snapshot = App.nodes.snapshot(map);
    if (!explicit && s.queuedAuto) {
      s.queuedAuto.snapshot = snapshot;
      return s.queuedAuto.promise;
    }
    const job = {snapshot};
    s.pending++;
    job.promise = enqueue(s, async () => {
      if (s.queuedAuto===job) s.queuedAuto=null;
      try {
        if (s.conflict || !s.writer) return false;
        const file = App.model.serializeMap(job.snapshot);
        job.snapshot=null;
        let accepted = false;
        const result = await update(id, old => {
          if (old?.owner !== me || (old.stamp || 0) !== s.stamp) return;
          const stamp = Math.max(Date.now(), s.stamp + 1);
          accepted = true;
          const baseline = explicit ? null : old.baseline || (old.dirty===false ? old.map.map : App.workspace.ensure(s.map).baseline);
          return {...old, title:file.map.title, map:file, stamp, baseline,
            dirty:!explicit, updatedAt:new Date(stamp).toISOString(), expires:Date.now()+ttl};
        });
        if (!accepted) { conflict(s); return false; }
        s.stamp = result.stamp;
        s.expires = result.expires;
        send('map:changed', id);
        send('map:saved', id);
        return true;
      } finally { s.pending--; }
    }).then(ok => { if (!ok) throw new Error('Conflitto di salvataggio'); });
    if (!explicit) s.queuedAuto=job;
    return job.promise;
  }

  function release(id,s) {
    sessions.delete(id);
    App.storage.cancelPending(id);
    enqueue(s, async () => {
      await update(id, old => old?.owner === me ? {...old, owner:null, expires:0} : null);
      send('map:closed', id);
    });
  }
  function reconcile() {
    if (suspended) return;
    const open = new Set(App.state.maps.map(m=>m.id));
    for (const [id,s] of sessions) if (!open.has(id)) release(id,s);
    for (const map of App.state.maps) {
      if (sessions.has(map.id)) continue;
      const s = {map, stamp:0, pending:0, tail:Promise.resolve()};
      sessions.set(map.id,s);
      refresh(s);
      send('map:opened', map.id, true);
    }
    if (active !== current()) {
      active = current(); send('tab:activated',active);
    }
    send('workspace:changed');
    controls();
  }
  function peerMaps() {
    const titles = new Map();
    for (const peer of peers.values()) {
      for (const item of peer.maps) titles.set(item.id,item.title);
    }
    return titles;
  }
  function renderPeers() {
    const titles = peerMaps();
    const list = $('remote-maps');
    const key = JSON.stringify([...titles]);
    if (list.dataset.key === key) return;
    list.dataset.key = key; list.replaceChildren();
    for (const [id,title] of titles) {
      const row = document.createElement('li'), button = document.createElement('button');
      button.textContent = title;
      button.onclick = async () => {
        if (!App.workspace.find(id)) {
          const map = await App.storage.loadMap(id);
          if (!map) return;
          if (!App.workspace.find(id)) App.state.maps.push(map);
        }
        App.workspace.activate(id);
      };
      row.append(button); list.append(row);
    }
  }
  function controls() {
    const s = sessions.get(current()), locked = !canWrite(current());
    for (const id of ['new-node','undo','redo','save-map']) $(id).disabled = locked;
    $('layout-form').inert = $('properties').inert = locked;
    $('sync-banner').hidden = !s || !locked;
    $('sync-force').hidden = !!App.state.workspaceMetadata?.[current()]?.readOnly || !s?.ready || s.conflict || s.error;
    $('sync-reload').hidden = !s?.conflict && !s?.error;
    $('sync-copy').hidden = !s?.conflict;
    $('sync-message').textContent = s?.error ? 'Archivio non disponibile. Modifica sospesa.' :
      s?.conflict ? 'Conflitto con un’altra scheda. Ricarica per scartare le modifiche locali o duplica la mappa per conservarle.' :
      App.state.workspaceMetadata?.[current()]?.readOnly ? 'Mappa importata in sola lettura.' : s?.ready ? "Aperta in un'altra scheda — modalità sola lettura" : 'Verifica accesso alla mappa…';
  }
  function render(id=current(),redraw=true) {
    const map=App.workspace.find(id);
    if (map && App.tabs.update) App.tabs.update(map);
    else App.tabs.render();
    if (id===current()) {
      if(redraw) App.editor.render();
      App.nodes.properties();
      controls();
    }
  }
  $('sync-force').onclick = () => refresh(sessions.get(current()),true);
  $('sync-reload').onclick = () => refresh(sessions.get(current()),false,true);
  $('sync-copy').onclick = () => {
    const s = sessions.get(current());
    App.workspace.duplicate(current());
    const copy = sessions.get(current());
    copy.tail.then(() => {
      if (copy.ready && !copy.error) refresh(s,false,true);
    });
  };
  App.sync = {peerMaps, canWrite, conflicted, tracks:id => sessions.has(id), save,
    transport:channel ? 'BroadcastChannel' : 'localStorage'};
  App.bus.on('workspace:changed', reconcile);
  window.addEventListener('pagehide', () => {
    suspended = true;
    for (const [id,s] of sessions) release(id,s);
    send('workspace:changed');
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) { suspended = false; reconcile(); }
  });
  function check(force=false) {
    if (suspended) return;
    for (const [id,peer] of peers) if (Date.now()-peer.seen > ttl) peers.delete(id);
    renderPeers();
    for (const s of sessions.values()) {
      if (s.conflict || s.error) continue;
      if (!force && s.writer && s.expires>Date.now()+ttl/2) continue;
      refresh(s);
    }
    send('workspace:changed');
  }
  setInterval(check, 20000);
  window.addEventListener('focus', () => check(true));
  if (App.state.maps.length) reconcile();
})(window.App);
