(function (App) {
  'use strict';
  const FORMAT_VERSION = '1.0';
  const APP_ID = 'mappe-webapp';
  const NODE_TYPES = Object.freeze(['text', 'image', 'link', 'note']);
  const EDGE_TYPES = Object.freeze(['directed', 'undirected', 'bidirectional']);
  const SHAPES = Object.freeze(['rectangle', 'rounded', 'ellipse', 'diamond', 'cut']);
  const PALETTE = Object.freeze(['#DBEAFE', '#D1FAE5', '#FEF3C7', '#FCE7F3', '#EDE9FE', '#FFFFFF']);
  const { uuid } = App.utils;
  const createNode = (options = {}) => ({
    id: uuid(), type: 'text', text: '', x: 0, y: 0, shape: 'rounded', color: PALETTE[0], ...options
  });
  const createEdge = (options = {}) => ({
    id: uuid(), type: 'directed', source: '', target: '', label: '', ...options
  });
  const createMap = (options = {}) => ({
    id: uuid(), title: 'Nuova mappa', nodes: [], edges: [], ...options
  });
  const createWorkspace = (options = {}) => ({
    maps: [], activeMapId: null, preferences: { theme: 'system' }, ...options
  });
  const createTemplate = (options = {}) => ({
    id: uuid(), map: createMap(), ...options, name:App.security.sanitizeText(options.name??'Nuovo modello',{maxLength:180})
  });

  const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const string = value => typeof value === 'string';
  const validId = App.security.sanitizeId;

  function validateMap(map) {
    const errors = [];
    if (!record(map)) return { ok: false, errors: ['La mappa deve essere un oggetto.'] };
    if (!validId(map.id)) errors.push('ID mappa mancante o non valido');
    if (!string(map.title)) errors.push('Titolo non valido');
    try { App.security.cleanMap(map); } catch(error) { errors.push(error.message); }
    if(map.nodes?.length>App.security.SECURITY_LIMITS.maxNodesPerMap||map.edges?.length>App.security.SECURITY_LIMITS.maxEdgesPerMap)return {ok:false,errors};
    const nodes = new Set();
    function checkItems(key, ids, check) {
      if (!Array.isArray(map[key])) return errors.push(key + ' deve essere un array');
      for (const [i, item] of map[key].entries()) {
        const fail = msg => errors.push(key + '[' + i + '] ' + msg);
        if (!record(item)) { fail('oggetto non valido'); continue; }
        if (!validId(item.id)) fail('ID non valido');
        else if (ids.has(item.id)) fail('ID duplicato');
        else ids.add(item.id);
        check(item, fail);
      }
    }
    checkItems('nodes', nodes, (node, fail) => {
      if (!NODE_TYPES.includes(node.type)) fail('tipo di nodo sconosciuto');
      if (!SHAPES.includes(node.shape)) fail('forma sconosciuta');
      if (node.cells !== undefined && !(Array.isArray(node.cells) && node.cells.length && node.cells.length<=50 &&
          node.cells.every(row=>Array.isArray(row)&&row.length>0&&row.length<=20&&row.length===node.cells[0].length&&row.every(string)))) fail('tabella non valida');
      if(node.image && (!string(node.image)||!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(node.image))) fail('immagine non valida');
      if (!string(node.text)) fail('testo non valido');
      if (![node.x, node.y].every(Number.isFinite)) fail('coordinate non valide');
      if (!App.security.sanitizeColor(node.color)) fail('colore non valido');
    });
    checkItems('edges', new Set(), (edge, fail) => {
      if (!EDGE_TYPES.includes(edge.type)) fail('tipo di collegamento sconosciuto');
      if (!string(edge.label)) fail('etichetta non valida');
      if (!nodes.has(edge.source) || !nodes.has(edge.target)) fail('riferimento a un nodo inesistente');
    });
    return { ok: !errors.length, errors };
  }

  // FNV-1a 32 bit sui byte UTF-8 di JSON.stringify(map), senza metadati.
  function checksum(map) { return checksumJSON(JSON.stringify(map)); }
  function checksumJSON(json) {
    let hash = 0x811c9dc5;
    for (const byte of new TextEncoder().encode(json)) {
      hash = Math.imul(hash ^ byte, 0x01000193);
    }
    return (hash >>> 0).toString(16).padStart(8, '0');
  }

  function encodeMap(map) {
    const { ok, errors } = validateMap(map);
    if (!ok) throw new Error('Mappa non valida. ' + errors.join('. '));
    try {
      return JSON.stringify(map, (_, value) => {
        if (['function', 'undefined', 'symbol'].includes(typeof value) ||
            (typeof value === 'number' && !Number.isFinite(value))) throw new TypeError();
        return value;
      });
    } catch {
      throw new Error('La mappa contiene dati non serializzabili in JSON.');
    }
  }

  function serializeMap(input) {
    const json = encodeMap(input);
    return { formatVersion: FORMAT_VERSION, app: APP_ID,
      exportedAt: new Date().toISOString(), checksum: checksumJSON(json), map:JSON.parse(json) };
  }

  function migrate(file) {
    if (!record(file) || !string(file.formatVersion)) throw new Error('Versione del file mancante o non valida.');
    switch (file.formatVersion) {
      case '1.0': return file;
      default: throw new Error('Versione .mappa non supportata: ' + file.formatVersion);
    }
  }

  function verifiedJSON(input, report) {
    if (string(input)) {
      if(input.length>App.security.SECURITY_LIMITS.maxFileSizeBytes)throw Error('File oltre 32 MiB.');
      try { input = JSON.parse(input); }
      catch { throw new Error('File .mappa corrotto. JSON non valido.'); }
    }
    const file = migrate(input);
    App.security.limits(file.map);
    App.security.inspect(file);
    for(const k of Object.keys(file))if(!['app','formatVersion','exportedAt','checksum','map'].includes(k)){
      if(!report)throw Error('Metadati non validi.');
      report('Campo extra nel file rimosso.');
    }
    if (file.app !== APP_ID) throw new Error('Applicazione di origine non valida.');
    if (!string(file.exportedAt) || !Number.isFinite(Date.parse(file.exportedAt))) {
      throw new Error('Data di esportazione non valida.');
    }
    const json = JSON.stringify(file.map);
    if (file.checksum !== checksumJSON(json)) throw new Error('Checksum errato o mancante. File .mappa corrotto.');
    return encodeMap(App.security.cleanMap(file.map,report));
  }
  function deserializeMap(input,report) { return JSON.parse(verifiedJSON(input,report)); }

  // Per la UI: un errore di lettura non modifica la mappa aperta.
  function tryImport(input) {
    try { return { ok: true, map: deserializeMap(input), errors: [] }; }
    catch (error) { return { ok: false, map: null, errors: [error.message] }; }
  }

  App.model = { FORMAT_VERSION, NODE_TYPES, EDGE_TYPES, SHAPES, PALETTE,
    createMap, createNode, createEdge, createWorkspace, createTemplate,
    validateMap, serializeMap, deserializeMap, verifiedJSON, migrate, checksum, tryImport };
})(window.App);
