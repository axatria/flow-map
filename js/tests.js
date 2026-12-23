// Eseguire await App.tests.runAll() in un profilo di prova, con la pagina visibile.
(function (App) {
  'use strict';
  const check = (ok, message) => { if (!ok) throw Error(message); };
  const frame = () => new Promise(resolve => requestAnimationFrame(() => resolve()));
  const file = map => new File([JSON.stringify(App.model.serializeMap(map))], 'test.mappa');
  let running;
  async function suite() {
    const results = [];
    async function test(name, fn) {
      try { results.push({name, ok:true, detail:await fn() || 'OK'}); }
      catch (error) { results.push({name, ok:false, detail:String(error)}); }
    }
    const {storage, workspace, sync, layouts} = App;
    await test('Avvio', () => App.ready.then(() => 'OK'));
    const original = App.state.activeMapId;
    const small = layouts.sample(3, 2);
    await test('Modello', () => {
      const result = App.model.testAll();
      check(result.ok, JSON.stringify(result));
      return result.passed + ' prove';
    });
    await test('Layout', () => layouts.testAll());
    await test('IndexedDB', async () => {
      try {
        await storage.saveMap(small);
        const copy = await storage.loadMap(small.id);
        check(copy?.nodes[1]?.id === small.nodes[1].id, 'Lettura incoerente');
      } finally { await storage.deleteMap(small.id); }
      check(!await storage.loadMap(small.id), 'Eliminazione fallita');
    });
    for (const ext of ['svg','png','pdf']) await test(ext.toUpperCase(), async () => {
      const blob = await App.export.build(small, ext, {scale:1});
      if (ext === 'svg') {
        const doc = new DOMParser().parseFromString(await blob.text(), 'image/svg+xml');
        check(doc.documentElement.localName === 'svg' && doc.querySelector('text'), 'SVG illeggibile');
      } else {
        const bytes = new Uint8Array(await blob.slice(0,5).arrayBuffer());
        const signature = ext === 'pdf' ? [37,80,68,70,45] : [137,80,78,71,13];
        check(signature.every((b,i) => bytes[i] === b), 'Firma errata');
      }
      return blob.size + ' byte';
    });
    const large = layouts.sample(500, 3);
    large.nodes.forEach((n,i) => { n.x = i%25*260; n.y = Math.floor(i/25)*130; });
    const ids = [small.id,large.id];
    try {
      await test('Export/import .mappa', async () => {
        const copy = await App.fileio.importMapFile(file(small));
        check(copy?.id === small.id && copy.edges[0].target === small.edges[0].target, 'Dati diversi');
      });
      await test('500 nodi, apertura < 5 s', async () => {
        const input = file(large);
        const start = performance.now();
        const opened = await App.fileio.importMapFile(input);
        await frame(); await frame();
        const ms = performance.now() - start;
        check(opened?.id === large.id && document.querySelectorAll('#nodes .editor-node').length === 500,
          'Rendering incompleto');
        check(ms < 5000, ms.toFixed(1) + ' ms');
        return ms.toFixed(1) + ' ms';
      });
      await test('Multi-mappa', () => {
        for (const id of ids) {
          workspace.activate(id);
          check(App.nodes.active()?.id === id && document.querySelectorAll('#nodes .editor-node').length ===
            (id === small.id ? 3 : 500), 'Scheda o canvas errati');
        }
      });
      await test('Sync locale', () => {
        check(ids.every(id => sync.tracks(id) && !sync.conflicted(id)), 'Sessione assente o in conflitto');
        return sync.transport;
      });
    } finally {
      await test('Ripristino', async () => {
        if (original) workspace.activate(original);
        for (const id of ids) {
          await workspace.close(id);
          check(!workspace.find(id), 'Scheda di prova ancora aperta');
          await storage.deleteMap(id);
        }
        check(App.state.activeMapId === original, 'Scheda iniziale non ripristinata');
      });
    }
    console.table(results);
    return {ok:results.every(r => r.ok), results};
  }
  App.tests = { runAll() {
    return running ||= suite().finally(() => { running = null; });
  }};
})(window.App);
