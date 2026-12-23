// Eseguire con node --test tests/present.test.cjs. Nessuna dipendenza esterna.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const emit = (target, type, data = {}) => target.dispatchEvent(Object.assign(new Event(type, {cancelable: true}), data));

function setup(clock = performance) {
  const document = new EventTarget(), ids = {};
  const el = (dataset = {}) => {
    const classes = new Set();
    return Object.assign(new EventTarget(), {
      dataset, style: {setProperty() {}}, classes, selectors: {}, attrs: {},
      classList: {toggle(k, v) {if (v) classes.add(k); else classes.delete(k);}, contains: k => classes.has(k)},
      querySelector(k) {return this.selectors[k] ||= el();},
      querySelectorAll(k) {return this.selectors[k] || [];},
      setAttribute(k,v) {this.attrs[k] = v;}, hasAttribute(k) {return k in this.attrs;},
      removeAttribute(k) {delete this.attrs[k];}, contains() {return false;},
      focus() {document.activeElement = this;}, click() {if (!this.disabled) emit(this, 'click');},
      showModal() {this.open = true;}, close() {this.open = false;}, replaceChildren(child) {this.child = child;}
    });
  };
  document.getElementById = id => ids[id] ||= el();
  document.documentElement = el();
  const env = vm.createContext({document, App: {}, AbortController, TextEncoder, structuredClone, setInterval, clearInterval, performance:clock});
  env.window = env;
  for (const name of ['utils','security','model','present-view','present']) vm.runInContext(read('js/' + name + '.js'),env);
  const { App } = env, map = App.model.deserializeMap(read('esempi/Reti.mappa'));
  App.state = {activeMapId: map.id};
  App.workspace = {find: id => id === map.id ? map : null};
  const root = document.getElementById('presentation'), buttons = {};
  for (const [,action] of read('index.html').matchAll(/data-action="(\w+)"/g)) buttons[action] = el({action});
  root.querySelector('.present-controls').selectors['[data-action]'] = Object.values(buttons);
  const svg = el(), items = map.nodes.map(n => el({nodeId:n.id})), lines = map.edges.map(e => el({edgeId:e.id}));
  document.getElementById('canvas').cloneNode = () => svg;
  svg.querySelector('#viewport').getBBox = () => ({x:0,y:0,width:500,height:300});
  svg.selectors['[data-node-id]'] = items;
  svg.selectors['[data-edge-id]'] = lines;
  const trigger = document.getElementById('present-start');
  emit(document, 'DOMContentLoaded');
  return { App, map, root, buttons, svg, items, lines, document, trigger,
    key: key => emit(document, 'keydown', {key}), label: root.querySelector('.present-label strong') };
}

test('Importazione, BFS e ordine personalizzato senza modifiche', () => {
  const {App,map} = setup(), before = JSON.stringify(map);
  assert.deepEqual([...App.present.visitOrder(map)], ['rete','lan','wan','scuola','sedi']);
  assert.deepEqual([...App.present.visitOrder(map,true)], ['rete','lan','scuola','wan','sedi']);
  assert.equal(JSON.stringify(map),before);
});

test('Gerarchie miste, arco associativo, ciclo, nodo isolato e figli condivisi', () => {
  const {App} = setup();
  const nodes = [...'abcdefg'].map(id => ({id}));
  const edges = [['a','b'],['b','a'],['f','e','directed'],['f','d','gerarchica'],
    ['c','f','associative'],['e','g'],['d','g'],['a','a']].map(([source,target,type]) => ({source,target,type}));
  assert.deepEqual([...App.present.visitOrder({nodes,edges})], [...'cfdegab']);
  assert.equal(App.present.visitOrder({nodes:[],edges:[]}).length,0);
});

test('Comandi, rami, note, uscita e riapertura senza listener duplicati', () => {
  const {trigger,root,key,buttons,items,lines,label,map,document} = setup(), before = JSON.stringify(map);
  trigger.click();
  assert.equal(label.textContent,'Reti di computer');
  buttons.hide.click();
  assert.ok(items[1].classes.has('present-hidden'));
  key('PageDown');
  assert.ok(!lines[0].classes.has('present-hidden'));
  assert.ok(lines[1].classes.has('present-hidden'));
  key('n');
  const notes = root.querySelector('.present-notes');
  assert.equal(notes.hidden,false);
  assert.equal(notes.querySelector('p').textContent, map.nodes[1].notes);
  key('PageUp');
  assert.ok(lines[0].classes.has('present-hidden'));
  buttons.order.click(); key('ArrowRight'); key('ArrowDown');
  assert.equal(label.textContent,'Rete della scuola');
  key('End'); assert.equal(buttons.next.disabled,true);
  key('Escape'); assert.equal(root.open,false); assert.equal(document.activeElement,trigger);
  trigger.click(); key('ArrowRight'); assert.equal(label.textContent,'LAN');
  assert.equal(notes.hidden,true); buttons.exit.click();
  assert.equal(JSON.stringify(map),before);
});

test('Scorrimento touch, clic residuo ignorato e salto a un nodo', () => {
  const {trigger,svg,label,buttons} = setup();
  trigger.click();
  const p = {pointerType:'touch',pointerId:1,isPrimary:true,clientY:45};
  svg.closest = () => ({dataset:{nodeId:'sedi'},classList:{contains:()=>false}});
  emit(svg,'pointerdown',{...p,clientX:240}); emit(svg,'pointerup',{...p,clientX:120});
  emit(svg,'click'); assert.equal(label.textContent,'LAN');
  emit(svg,'pointerdown',{...p,clientX:50}); emit(svg,'click');
  assert.equal(label.textContent,'Sedi distanti'); buttons.exit.click();
});

test('Rifiuto del fullscreen e uscita nativa', async () => {
  const {document,trigger,root,key} = setup();
  document.documentElement.requestFullscreen = async () => { throw Error('Rifiutato'); };
  trigger.click(); await new Promise(resolve => setImmediate(resolve));
  assert.equal(root.open,true); key('Escape');
  document.documentElement.requestFullscreen = async () => {document.fullscreenElement=document.documentElement;};
  trigger.click(); document.fullscreenElement=null; emit(document,'fullscreenchange');
  assert.equal(root.open,false);
});

test('Timer in pausa e ripresa', t => {
  t.mock.timers.enable({apis:['setInterval']});
  let time = 0;
  const {root,trigger,buttons} = setup({now:()=>time}), timer = root.querySelector('.present-timer');
  trigger.click(); buttons.timer.click();
  assert.equal(timer.hidden,false); assert.equal(timer.textContent,'00:00');
  time = 61500; t.mock.timers.tick(250); assert.equal(timer.textContent,'01:01');
  buttons.timer.click(); assert.equal(timer.hidden,true);
  time += 8000;
  buttons.timer.click(); assert.equal(timer.hidden,false);
  assert.equal(timer.textContent,'01:01');
  time += 500; t.mock.timers.tick(250); assert.equal(timer.textContent,'01:02');
  buttons.exit.click(); assert.equal(timer.hidden,true);
});

test('Mappa vuota e nodo singolo con campo note al singolare', () => {
  const {trigger,map,label,buttons,root,items,lines} = setup();
  map.edges.length = lines.length = map.nodes.length = items.length = 0;
  trigger.click();
  assert.ok(buttons.prev.disabled && buttons.next.disabled);
  assert.equal(label.textContent,'La mappa non contiene nodi');
  buttons.exit.click();
  map.nodes.push({id:'solo',text:'Unico',note:'Nota importata'});
  trigger.click(); buttons.notes.click();
  assert.equal(root.querySelector('.present-notes').querySelector('p').textContent,'Nota importata');
  assert.ok(buttons.prev.disabled && buttons.next.disabled);
  buttons.exit.click();
});

test('La sessione conserva la copia iniziale se la mappa cambia altrove', () => {
  const {trigger,key,map,label,buttons,document} = setup();
  document.fullscreenElement=document.documentElement;
  let exitCount=0;
  document.exitFullscreen=async () => {exitCount++;};
  trigger.click(); map.nodes[1].text='Modifica remota'; key('PageDown');
  assert.equal(label.textContent,'LAN');
  buttons.exit.click(); assert.equal(exitCount,0);
});
