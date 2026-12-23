// node --expose-gc tests/benchmark-maps.cjs [cartella del progetto]
const path = require('node:path');
const assert = require('node:assert/strict');
if (!global.gc) throw Error('Avvia con --expose-gc');
global.window = global;
global.addEventListener = () => {};
global.document = {addEventListener(){}, getElementById(){return null;}};
global.App = {};
const base=path.resolve(process.argv[2] || path.join(__dirname,'..'));
for (const name of ['utils','security','model','state','events','nodes','layouts','layouts.test']) {
  const file=path.join(base,'js',name+'.js');
  if(name!=='security'||require('node:fs').existsSync(file))require(file);
}
App.editor={getSelection:()=>[]};
App.ready=Promise.resolve();
require(path.join(base,'js/workspace.js'));
const maps=App.state.maps;
for(let i=0;i<12;i++){
  const m=App.layouts.sample(500,3);
  m.title='Mappa '+i;
  m.nodes[0].image='data:image/png;base64,'+'A'.repeat(65536);
  maps.push(m);
  App.workspace.ensure(m);
}
const heap=()=>{global.gc();return process.memoryUsage().heapUsed;};
const initial=heap();
const start=performance.now();
for(let i=0;i<20;i++)for(const m of maps){
  App.workspace.activate(m.id);
  App.nodes.change(map=>{map.nodes[10+i].text='Modifica '+i;});
}
const ms=performance.now()-start, bytes=heap()-initial;
console.log({maps:maps.length,nodes:maps[0].nodes.length,edits:240,ms:Math.round(ms),extraHeapMiB:+(bytes/1048576).toFixed(2)});
for(const m of maps){
  App.workspace.activate(m.id);
  for(let i=19;i>=0;i--){
    assert.equal(m.nodes[10+i].text,'Modifica '+i);
    App.nodes.undo();
    assert.notEqual(m.nodes[10+i].text,'Modifica '+i);
  }
  for(let i=0;i<20;i++)App.nodes.redo();
  assert.equal(m.nodes[29].text,'Modifica 19');
}
