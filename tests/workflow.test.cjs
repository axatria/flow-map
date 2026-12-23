const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

// Simula soltanto le operazioni IndexedDB usate qui, senza dati personali.
function database() {
  const stores = new Map();
  const db = {
    objectStoreNames:{contains:key => stores.has(key)},
    createObjectStore(key) { stores.set(key,new Map()); return {createIndex(){}}; },
    transaction() {
      const tx = {objectStore(name) {
        const map = stores.get(name);
        function read(value) {
          const req = {result:structuredClone(value)};
          queueMicrotask(() => req.onsuccess?.());
          return req;
        }
        return {
          put(value,key) { map.set(key ?? value.id,structuredClone(value)); },
          get:key => read(map.get(key)), getAll:() => read([...map.values()]),
          delete:key => map.delete(key),
          add(value) { const key = map.size+1; map.set(key,structuredClone(value)); return read(key); },
          index:() => ({
            getAll:id => read([...map.values()].filter(v => v.mapId === id)),
            openKeyCursor(id) {
              const req = {};
              const keys = [...map.keys()].filter(k => map.get(k).mapId === id);
              function next() {
                req.result = keys.length ? {primaryKey:keys.shift(),continue:next} : null;
                queueMicrotask(() => req.onsuccess());
              }
              next();
              return req;
            }
          })
        };
      }};
      setImmediate(() => tx.oncomplete());
      return tx;
    }
  };
  return {open() {
    const req = {result:db};
    queueMicrotask(() => { if (!stores.size) req.onupgradeneeded(); req.onsuccess(); });
    return req;
  }};
}
async function boot(t, indexedDB=database()) {
  const dialog = {addEventListener(_,fn){this.finish=fn;},showModal(){this.returnValue=this.mode;this.finish();}};
  const notice = {setAttribute(){}};
  const env = vm.createContext({crypto, console, Blob, TextEncoder, setTimeout, clearTimeout,
    indexedDB, IDBKeyRange:{only:id=>id}, addEventListener(){},
    document:{addEventListener(){},getElementById:id=>id==='properties'?null:id==='import-dialog'?dialog:notice},
    showSaveFilePicker:async () => ({createWritable:async()=>({write(blob){env.file=blob;},close(){}})})
  });
  env.window = env;
  for (const name of ['main','utils','security','state','events','model','storage','nodes','workspace','fileio'])
    vm.runInContext(fs.readFileSync(__dirname+'/../js/'+name+'.js','utf8'),env,{filename:name+'.js'});
  const a = env.App;
  a.editor = {getSelection:()=>[]};
  a.tabs = {confirmClose:async()=> 'discard'};
  a.sync = {tracks:()=>false,canWrite:id=>!a.state.workspaceMetadata?.[id]?.readOnly,conflicted:()=>false};
  await a.ready;
  await new Promise(resolve=>setImmediate(resolve));
  t.after(()=>{clearTimeout(a.storage.workspaceTimer);for(const m of a.state.maps)a.storage.cancelPending(m.id);});
  return {a,env,dialog,notice};
}
const file = obj => new Blob([JSON.stringify(obj)]);
test('Salvataggi in ordine, versioni e cancellazione selettiva',async t=>{
  const {a}=await boot(t), m=a.nodes.active(), b=a.workspace.create(), s=a.storage;
  await Promise.all([s.saveMap(m),s.saveMap({...m,title:'Ultima'})]);
  assert.equal((await s.loadMap(m.id)).title,'Ultima');
  await s.saveVersion(m.id,m); await s.saveVersion(b.id,b);
  await s.deleteMap(m.id);
  assert.equal(await s.loadMap(m.id),null);
  assert.equal((await s.listVersions(m.id)).length,0);
  assert.equal((await s.listVersions(b.id)).length,1);
});
test('Autosave su due schede e riavvio del workspace',async t=>{
  const db=database(), {a}=await boot(t,db);
  const x=a.nodes.active(), y=a.workspace.create();
  a.workspace.rename(x.id,'Prima'); a.workspace.rename(y.id,'Seconda');
  a.workspace.pin(x.id);
  await new Promise(resolve=>setTimeout(resolve,650));
  const {a:b}=await boot(t,db);
  assert.equal(b.nodes.active().title,'Seconda');
  assert.equal(b.workspace.find(x.id).title,'Prima');
  assert.ok(b.workspace.ensure(b.workspace.find(x.id)).pinned);
});
test('Annulla e ripeti restano separati tra schede',async t=>{
  const {a}=await boot(t), x=a.nodes.active(), initial=x.title, y=a.workspace.create();
  a.workspace.rename(x.id,'A'); a.workspace.rename(y.id,'B');
  a.workspace.activate(x.id); a.nodes.undo();
  assert.equal(x.title,initial); assert.equal(y.title,'B');
  a.nodes.redo(); assert.equal(x.title,'A');
});
test('Esportazione, duplicazione e sola lettura',async t=>{
  const {a,env,dialog}=await boot(t), m=a.nodes.active();
  await a.fileio.exportMap(m);
  dialog.mode='duplicate';
  const copy=await a.fileio.importMapFile(env.file);
  assert.notEqual(copy.id,m.id); assert.match(copy.title,/copia/);
  dialog.mode='readonly';
  const locked=await a.fileio.importMapFile(env.file);
  a.workspace.rename(locked.id,'Modifica');
  assert.equal(locked.title,m.title);
});
test('Backup ripristina preferenze, scheda attiva e pin',async t=>{
  const {a,env}=await boot(t), x=a.nodes.active();
  a.workspace.create(); a.workspace.pin(x.id); a.workspace.activate(x.id);
  a.state.preferences.theme='dark';
  await a.fileio.exportWorkspace();
  const {a:b}=await boot(t);
  const maps=await b.fileio.importWorkspaceFile(env.file);
  assert.equal(maps.length,2); assert.equal(b.nodes.active().id,x.id);
  assert.ok(b.workspace.ensure(b.nodes.active()).pinned);
  assert.equal(b.state.preferences.theme,'dark');
});
test('Backup con una mappa alterata rifiutato prima della scrittura',async t=>{
  const {a,env,notice}=await boot(t);
  a.workspace.create(); await a.fileio.exportWorkspace();
  const data=JSON.parse(await env.file.text()); data.maps[1].map.title+='!';
  assert.equal(await a.fileio.importWorkspaceFile(file(data)),null);
  assert.equal((await a.storage.listMaps()).length,0);
  assert.match(notice.textContent,/checksum/i);
});
test('Riapertura dopo scarto senza cronologia della vecchia sessione',async t=>{
  const {a}=await boot(t), m=a.nodes.active();
  const input=file(a.model.serializeMap({...m,title:'Dal file'}));
  a.workspace.rename(m.id,'Bozza'); await a.workspace.close(m.id);
  const reopened=await a.fileio.importMapFile(input); a.nodes.undo();
  assert.equal(reopened.title,'Dal file');
});
test('ID testuale coincidente con una proprietà ereditata',async t=>{
  const {a}=await boot(t);
  const m=a.model.createMap({id:'constructor'});
  const info=a.workspace.ensure(m);
  assert.equal(info.baseline?.id,m.id);
});
test('La cronologia conserva ordine, celle, immagini, collegamenti e rami di annullamento',async t=>{
  const {a}=await boot(t), m=a.nodes.active();
  const first=a.model.createNode({cells:[['a','b']],image:'data:image/png;base64,AAAA'});
  const other=a.model.createNode({text:'secondo'});
  m.nodes.push(first,other);
  m.edges.push(a.model.createEdge({source:first.id,target:other.id}));
  const original=JSON.stringify(m);
  a.nodes.change(x=>{
    x.nodes.reverse();
    x.nodes[1].cells[0][1]='c';
    x.edges[0].labelX=33;
    x.title='Titolo nuovo';
    x.areas=[{nodeIds:[first.id]}];
  });
  const edited=JSON.stringify(m);
  a.nodes.change(x=>{x.nodes.pop();x.edges.length=0;delete x.areas;});
  const reduced=JSON.stringify(m);
  for(let i=0;i<3;i++){
    a.nodes.undo();assert.equal(JSON.stringify(m),edited);
    a.nodes.undo();assert.equal(JSON.stringify(m),original);
    a.nodes.redo();assert.equal(JSON.stringify(m),edited);
    a.nodes.redo();assert.equal(JSON.stringify(m),reduced);
  }
  a.nodes.undo();
  a.nodes.change(x=>{x.nodes[0].text='Modifica alternativa';});
  a.nodes.redo();
  assert.equal(m.nodes[0].text,'Modifica alternativa');
  assert.equal(m.nodes.length,2);
});
test('Riavvio e scarto recuperano il file salvato senza duplicarlo nei metadati',async t=>{
  const db=database(),{a}=await boot(t,db);
  const x=a.nodes.active(),original=x.title;
  a.workspace.rename(x.id,'Prova');
  const y=a.workspace.create();
  a.workspace.rename(y.id,'Altra scheda');
  await new Promise(resolve=>setTimeout(resolve,630));
  const workspace=await a.storage.loadWorkspace();
  assert.equal(Object.hasOwn(workspace.metadata[x.id],'baseline'),false);
  const {a:b}=await boot(t,db);
  assert.equal(b.workspace.find(x.id).title,'Prova');
  await b.workspace.close(x.id);
  assert.equal((await b.storage.loadMap(x.id)).title,original);
  assert.equal(b.nodes.active().title,'Altra scheda');
});
test('Annulla conserva le ultime cento operazioni anche dopo cambi di scheda',async t=>{
  const {a}=await boot(t),x=a.nodes.active(),y=a.workspace.create();
  for(let i=0;i<110;i++)a.workspace.rename(x.id,'Titolo '+i);
  a.workspace.activate(x.id);
  for(let i=0;i<105;i++)a.nodes.undo();
  assert.equal(x.title,'Titolo 9');
  a.workspace.activate(y.id);
  a.nodes.undo();
  assert.equal(y.title,'Mappa 2');
});
test('Importazione con stili non validi isolata in sola lettura',async t=>{
  const {a,notice}=await boot(t), original=a.nodes.active();
  const data=a.model.serializeMap({...original,nodes:[a.model.createNode()]});
  Object.assign(data.map.nodes[0],{shape:'invalid',color:'url(x)',font:'x;y',unknown:true});
  data.checksum=a.model.checksum(data.map);
  const copy=await a.fileio.importMapFile(file(data));
  assert.notEqual(copy.id,original.id);
  assert.equal(original.nodes.length,0);
  assert.equal(copy.nodes[0].shape,'rounded');
  assert.equal(copy.nodes[0].color,'#DBEAFE');
  assert.equal(copy.nodes[0].font,undefined);
  assert.equal(a.sync.canWrite(copy.id),false);
  assert.match(notice.textContent,/Sola lettura.*shape/);
});
test('File eccessivo bloccato prima della lettura',async t=>{
  const {a}=await boot(t);let read=false;
  const f={size:33554433,text(){read=true}};
  assert.equal(await a.fileio.importMapFile(f),null);
  assert.equal(await a.fileio.importWorkspaceFile(f),null);
  assert.equal(read,false);
});
test('Ciclo gerarchico conservato e segnalato',async t=>{
  const {a}=await boot(t),m=a.model;
  const nodes=[m.createNode(),m.createNode()];
  const edges=nodes.map((n,i)=>m.createEdge({source:n.id,target:nodes[1-i].id,relationType:'hierarchical'}));
  const copy=await a.fileio.importMapFile(file(m.serializeMap(m.createMap({nodes,edges}))));
  assert.equal(copy.edges.length,2);
  assert.equal(a.sync.canWrite(copy.id),false);
});
test('Un titolo troppo lungo lascia intatta la mappa',async t=>{
  const {a}=await boot(t),m=a.nodes.active(),before=JSON.stringify(m);
  a.workspace.rename(m.id,'x'.repeat(181));
  assert.equal(JSON.stringify(m),before);
});
