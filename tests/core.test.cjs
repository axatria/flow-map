const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
global.window = global;
global.App = {};
// La misura simulata verifica la geometria, non la resa del font.
global.document = {
  addEventListener() {},
  createElement: () => ({getContext: () => ({measureText: text => ({width:text.length*10})})})
};
for (const name of ['utils','security','model','model.test','layouts','layouts.test']) require('../js/'+name+'.js');
test('Modello e file di esempio', () => {
  assert.ok(App.model.testAll().ok);
  assert.ok(App.model.deserializeMap(fs.readFileSync(__dirname+'/../esempi/Reti.mappa','utf8')).nodes.length);
});
test('Layout e cicli', () => assert.match(App.layouts.testAll(), /^OK/));
test('500 nodi, solo decodifica e validazione', () => {
  const input = JSON.stringify(App.model.serializeMap(App.layouts.sample(500,3)));
  const start = performance.now();
  const copy = App.model.deserializeMap(input);
  console.log('Decodifica in ms', (performance.now()-start).toFixed(2));
  assert.equal(copy.nodes.length,500);
  assert.equal(copy.edges.length,499);
});
