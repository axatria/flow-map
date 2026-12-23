// Test manuali. Aprire index.html e chiamare App.model.testAll() dalla console.
(function (m) {
  'use strict';
  function assert(condition, message) {
    if (!condition) throw new Error(message);
  }
  function example() {
    const a = m.createNode({ text: 'Città 🌍' });
    const b = m.createNode({ text: 'Roma', x: 120 });
    const edge = m.createEdge({ source: a.id, target: b.id, label: 'esempio' });
    return m.createMap({ nodes: [a, b], edges: [edge] });
  }
  function reject(input, pattern) {
    const result = m.tryImport(input);
    assert(!result.ok && result.map === null && pattern.test(result.errors[0]),
      'Errore inatteso o file accettato. ' + result.errors.join(' '));
  }
  const tests = {
    nodo() {
      const node = m.createNode({ text: 'Idea' });
      assert(node.id && node.text === 'Idea' && node.id !== m.createNode().id, 'Nodo non valido');
    },
    collegamento() {
      const map = example();
      const [edge] = map.edges;
      assert(edge.source === map.nodes[0].id && edge.target === map.nodes[1].id &&
        m.validateMap(map).ok, 'Collegamento non valido');
    },
    roundTrip() {
      const map = example();
      const file = m.serializeMap(map);
      const copy = m.deserializeMap(file);
      const json = JSON.stringify(map);
      assert(JSON.stringify(copy) === json &&
        JSON.stringify(m.deserializeMap(JSON.stringify(file))) === json, 'Dati modificati');
      copy.nodes[0].text = 'Modifica';
      assert(JSON.stringify(map) === json && JSON.stringify(file.map) === json, 'Riferimenti condivisi');
    },
    contenutoAlterato() {
      const file = m.serializeMap(example());
      file.map.nodes[0].text += '!';
      reject(file, /checksum/i);
    },
    checksumAssente() {
      const file = m.serializeMap(example());
      delete file.checksum;
      reject(file, /checksum/i);
    },
    versioneSconosciuta() {
      reject({ ...m.serializeMap(example()), formatVersion: '2.0' }, /versione.*2\.0/i);
    },
    jsonTroncato() { reject('{"map":', /JSON/); },
    nodoMancante() {
      const file = m.serializeMap(example());
      file.map.nodes.pop();
      file.checksum = m.checksum(file.map);
      reject(file, /inesistente/);
    },
    idDuplicato() {
      const map = example();
      map.nodes.push({ ...map.nodes[0] });
      assert(m.validateMap(map).errors.some(e => e.includes('duplicato')), 'Duplicato accettato');
    },
    workspaceETemplate() {
      const workspace = m.createWorkspace();
      workspace.maps.push(m.createTemplate().map);
      assert(m.validateMap(workspace.maps[0]).ok && !m.createWorkspace().maps.length, 'Stato condiviso');
    }
  };
  m.tests = tests;
  m.testAll = function () {
    const results = Object.entries(tests).map(([test, run]) => {
      try { run(); return { test, ok: true, errore: '' }; }
      catch (error) { return { test, ok: false, errore: error.message }; }
    });
    console.table(results);
    const passed = results.filter(r => r.ok).length;
    return { ok: passed === results.length, passed, total: results.length };
  };
})(window.App.model);
