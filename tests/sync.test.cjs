// Eseguire con node tests/sync.test.cjs. Nessun accesso alle mappe personali.
const vm = require('node:vm');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const wait = () => new Promise(resolve => setTimeout(resolve, 40));

async function test(fallback) {
  const tabs = [], records = new Map(), channels = [];
  const element = () => ({dataset:{},children:[],append(...items){this.children.push(...items)},
    replaceChildren(){this.children=[]},addEventListener(){}});
  function open(map) {
    const dom = {}, handlers = {};
    const get = id => dom[id] ||= element();
    const env = vm.createContext({console, crypto, TextEncoder, URLSearchParams, location:{search:""}, setInterval(){},
      document:{getElementById:get,createElement:element,addEventListener(){}},
      addEventListener(type, cb){handlers[type] = cb},
      localStorage:{setItem(key,newValue){
        for (const tab of tabs) if (tab.handlers !== handlers)
          setImmediate(() => tab.handlers.storage({key,newValue}));
      }, removeItem(){}}
    });
    if (!fallback) env.BroadcastChannel = class extends BroadcastChannel {
      constructor(name) { super(name); channels.push(this); }
    };
    env.window = env;
    function load(name) {
      vm.runInContext(fs.readFileSync(path.join(__dirname,'../js',name+'.js'),'utf8'),env);
    }
    for (const module of ['main','utils','security','model','state','events','nodes']) load(module);
    const app = env.App;
    app.editor = {render(){},getSelection:()=>[],snapPoint:p=>p,select(){}};
    app.tabs = {render(){},confirmClose:async ()=>'discard'};
    // Archivio simulato con transazioni atomiche.
    app.storage = {saveMap:(m,e)=>app.sync.save(m,e),cancelPending(){},transaction(stores,mode,action){
      return new Promise(resolve => {
        const store = {
          get(id) {
            const req = {};
            queueMicrotask(()=>{req.result=structuredClone(records.get(id));req.onsuccess()});
            return req;
          },
          put(entry){records.set(entry.id,structuredClone(entry))}
        };
        action({objectStore:()=>store},resolve);
      });
    }};
    app.bus.on('map:changed', m => app.sync.save(m,false).catch(()=>{}));
    app.ready = Promise.resolve();
    app.state.maps = [map || app.model.createMap()];
    app.state.activeMapId = app.state.maps[0].id;
    load('workspace'); load('sync');
    const tab = {app, handlers, get, map:app.nodes.active()};
    tabs.push(tab);
    return tab;
  }
  try {
    const a = open(); await wait();
    const id = a.map.id;
    const b = open(structuredClone(a.map)); await wait();
    assert.equal(a.app.sync.transport, fallback ? 'localStorage' : 'BroadcastChannel');
    assert(a.app.sync.canWrite(id) && !b.app.sync.canWrite(id));
    assert.equal(a.get('remote-maps').children.length,1);
    b.app.nodes.create(0,0);
    assert.equal(b.map.nodes.length,0);
    // Modifiche ravvicinate e salvataggio esplicito devono mantenere
    // il proprio ordine anche se IndexedDB non ha ancora risposto.
    const counter={writes:0};
    const serialize=a.app.model.serializeMap;
    a.app.model.serializeMap=m=>{counter.writes++;return serialize(m);};
    for(let i=0;i<30;i++)a.app.workspace.rename(id,'Titolo '+i);
    await wait();
    assert.equal(b.map.title,'Titolo 29');
    assert.equal(counter.writes,1);
    a.app.model.serializeMap=serialize;
    a.app.workspace.rename(id,'Nuova mappa');
    const saved=a.app.sync.save(a.map,true);
    a.app.nodes.create(10,20);
    a.app.workspace.rename(id,'Prima'); await wait();
    await saved;
    assert.equal(records.get(id).baseline.title,'Nuova mappa');
    assert.equal(records.get(id).baseline.nodes.length,0);
    assert.equal(b.map.title,'Prima'); assert.equal(b.map.nodes.length,1);
    b.get('sync-force').onclick(); await wait();
    assert(!a.app.sync.canWrite(id) && b.app.sync.canWrite(id));
    b.app.workspace.rename(id,'Seconda'); await wait();
    assert.equal(a.map.title,'Seconda');
    // Simula un editor con una revisione ormai superata.
    records.get(id).stamp++;
    b.app.workspace.rename(id,'Bozza'); await wait();
    assert(b.app.sync.conflicted(id)); assert.equal(records.get(id).title,'Seconda');
    b.get('sync-copy').onclick(); await wait();
    assert.equal(b.map.title,'Seconda');
    assert.equal(b.app.nodes.active().title,'Bozza (copia)');
    assert.equal(records.get(b.app.state.activeMapId).title,'Bozza (copia)');
    b.app.workspace.activate(id);
    records.get(id).stamp++;
    b.app.workspace.rename(id,'Scarta'); await wait();
    b.get('sync-reload').onclick(); await wait();
    assert.equal(b.map.title,'Seconda'); assert(!b.app.sync.conflicted(id));
    await b.app.workspace.close(id); await wait();
    assert(a.app.sync.canWrite(id)); assert.equal(a.map.title,'Nuova mappa');
    const c = open(structuredClone(a.map)); await wait();
    // Una modifica tardiva non può superare il passaggio di proprietà.
    c.get('sync-force').onclick();
    a.app.workspace.rename(id,'Tardiva'); await wait();
    assert(a.app.sync.conflicted(id));
    assert.equal(records.get(id).title,'Nuova mappa');
    assert(c.app.sync.canWrite(id));
    a.get('sync-reload').onclick(); await wait();
    assert.equal(a.map.title, 'Nuova mappa');
    console.log(a.app.sync.transport,'OK');
  } finally { channels.forEach(c=>c.close()); }
}
test(false).then(()=>test(true)).catch(e=>{console.error(e);process.exitCode=1});
