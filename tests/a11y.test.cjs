const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync(require.resolve('../js/a11y.js'),'utf8');
function setup() {
  const elements = new Map(), events = {};
  function element(id) {
    if (!elements.has(id)) elements.set(id,{
      dataset:{}, attrs:{}, contains(t){return this === t},
      closest(){return null}, querySelector(){return element('form')}, querySelectorAll(){return []},
      addEventListener(name,fn){this[name]=fn}, setAttribute(k,v){this.attrs[k]=v},
      removeAttribute(k){delete this.attrs[k]}, toggleAttribute(k,v){this.attrs[k]=v}
    });
    return elements.get(id);
  }
  const form = element('form');
  form.elements = {theme:{value:"light"}};
  for (const name of ['minimap','palette','contrast','reduce']) form.elements[name]={type:'checkbox'};
  for (const [key,values] of Object.entries({font:['system','readable','dyslexia'],size:['small','medium','large'],spacing:['normal','wide','wider']}))
    form.elements[key]={options:values.map(value=>({value}))};
  const document = Object.assign(element('document'),{getElementById:element, documentElement:element('html'),querySelector:()=>null});
  const map = {id:'m',title:'Reti',nodes:[{id:'a',x:0,y:0},{id:'b',x:20,y:80}],edges:[]};
  let selection=[];
  const App = {
    editor:{getSelection:()=>selection,centerOn(){},select(type,id,add){selection=add?[...selection,{type,id}]:[{type,id}]},clearSelection(){selection=[]}},
    state:{get settings(){return this.preferences},preferences:{theme:'dark'}},nodes:{active:()=>map,change:fn=>fn(map)},sync:{canWrite:()=>true},
    bus:{on:(name,fn)=>events[name]=fn},storage:{saveSettings:async p=>{App.saved=p}},ready:Promise.resolve()
  };
  vm.runInNewContext(fs.readFileSync(require.resolve('../js/security.js'),'utf8'),{window:{App},document});
  vm.runInNewContext(source,{window:{App},matchMedia:()=>element("media"),Event,document:Object.assign(document,{dispatchEvent(){}}),setTimeout,clearTimeout});
  const key=(key,opts={})=>document.keydown({target:element('canvas'),key,preventDefault(){},stopPropagation(){},...opts});
  return {App,element,form,map,key,events};
}
test('Frecce, selezione multipla, spostamento ed Esc',()=>{
  const {key,App,map}=setup();
  key('ArrowRight'); key('ArrowDown',{shiftKey:true});
  assert.equal(App.editor.getSelection().length,2);
  key('ArrowLeft',{altKey:true});
  assert.deepEqual(map.nodes.map(n=>n.x),[-12,8]);
  key('Escape'); assert.equal(App.editor.getSelection().length,0);
});
test('Campi di testo esclusi dalle scorciatoie',()=>{
  const {key,App}=setup();
  key('ArrowDown',{target:{closest:()=>true}});
  assert.equal(App.editor.getSelection().length,0);
});
test('Ripristino, valori non validi e salvataggio senza perdere il tema',async()=>{
  const {App,element,form}=setup();
  App.state.preferences.a11y={font:'dyslexia',contrast:true,size:'altro'};
  await App.ready;
  assert.equal(element('html').dataset.font,'dyslexia');
  assert.equal(element('html').dataset.size,'medium');
  assert.equal(element('html').attrs['data-contrast'],true);
  form.elements.palette.checked=true;
  await form.change();
  assert.equal(App.saved.theme,'dark');
  assert.equal(App.saved.a11y.palette,true);
  assert.equal(App.saved.a11y.minimap,true);
});
test('Annunci della scheda e della selezione',()=>{
  const {element,events}=setup();
  const node=element('node');
  node.firstElementChild={getAttribute:()=>'#fff'}; node.hasAttribute=()=>true; node.dataset.nodeId='a';
  node.getAttribute=()=> 'Nodo, LAN';
  element('canvas').querySelectorAll=()=>[node];
  events['workspace:changed']();
  events['selection:changed']([{type:'node',id:'a'}]);
  assert.match(element('map-live').textContent,/Reti/);
  assert.match(element('selection-live').textContent,/LAN/);
  assert.equal(node.attrs['aria-pressed'],'true');
});

test('Tema Sistema segue il dispositivo e conserva la preferenza dopo il ripristino',async()=>{
  const {App,element,form}=setup();
  await App.ready;
  const html=element('html'), media=element('media');
  assert.equal(html.dataset.theme,'dark');
  form.elements.theme.value='system';
  media.matches=false;
  await form.change();
  assert.equal(html.dataset.theme,'light');
  assert.equal(App.saved.theme,'system');
  media.matches=true;
  media.change();
  assert.equal(html.dataset.theme,'dark');
  App.a11y.restore();
  assert.equal(form.elements.theme.value,'system');
  form.elements.theme.value='light';
  await form.change();
  media.change();
  assert.equal(html.dataset.theme,'light');
});

test('Il testo non cattura il puntatore. Il bordo sposta il nodo da 4 px e Annulla lo ripristina',()=>{
  const listeners={},controls={},map={id:'a',title:'Mappa',nodes:[{id:'n',text:'',x:10,y:15}],edges:[]};
  let captures=0,selection=[],frame,paints=0;
  const svg={dataset:{},addEventListener(k,f){listeners[k]=f},setPointerCapture(){captures++}};
  controls.canvas=svg;
  const node={dataset:{nodeId:'n'},setPointerCapture(){captures++}};
  const document={addEventListener(k,f){listeners[k]=f},getElementById(id){if(id==='properties')return null;return controls[id]||={}}};
  const App={state:{maps:[map],activeMapId:'a'},bus:{on(){},emit(){}},editor:{
    getSelection:()=>selection,select:(type,id)=>selection=[{type,id}],
    toWorld:(x,y)=>({x,y}),getViewport:()=>({zoom:1}),snapPoint:p=>p,
    redraw(){paints++;},getOverlay:()=>({replaceChildren(){}})
  }};
  vm.runInNewContext(fs.readFileSync(require.resolve('../js/security.js'),'utf8'),{window:{App},document});
  vm.runInNewContext(fs.readFileSync(require.resolve('../js/nodes.js'),'utf8'),{window:{App,addEventListener(){}},document,requestAnimationFrame(fn){frame=fn;return 1;},cancelAnimationFrame(){frame=null;}});
  listeners.DOMContentLoaded();
  function send(type,x,text=false){
    listeners[type]({clientX:x,clientY:0,button:0,pointerId:1,stopImmediatePropagation(){},
      target:{closest:q=>q==='[data-node-id]'?node:q==='text'&&text?{}:null}});
  }
  send('pointerdown',0,true);send('pointermove',30,true);send('pointerup',30,true);
  assert.equal(captures,0);assert.equal(map.nodes[0].x,10);
  send('pointerdown',0);send('pointermove',3);
  assert.equal(map.nodes[0].x,10);
  send('pointermove',4);send('pointermove',5);send('pointermove',4);
  assert.equal(paints,0);frame();assert.equal(paints,1);send('pointerup',4);
  assert.equal(map.nodes[0].x,14);
  App.nodes.undo();
  assert.equal(map.nodes[0].x,10);
});
