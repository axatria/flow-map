const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

function setup() {
  const events={}, controls={}, edits=[], edges=[];
  let active={id:'a',nodes:[{id:'x',x:10,y:15}]}, view={x:0,y:0,zoom:1}, selected=[];
  const element = key => controls[key] ||= {
    dataset:{},addEventListener(){},classList:{add(){},remove(){}}, appendChild(){}, setAttribute(k,v){this[k]=v;},
    contains:()=>true, setPointerCapture(){}, getBoundingClientRect:()=>({left:0,top:0})
  };
  let commits=0,paint;
  const env = vm.createContext({setTimeout,clearTimeout,innerWidth:390,requestAnimationFrame:fn=>{paint=fn;return 1;},cancelAnimationFrame:()=>paint=null,addEventListener:(k,f)=>events[k]=f,
    document:{addEventListener:(k,f)=>events[k]=f,body:element('body'),createElement:element,
      querySelector:element,querySelectorAll:()=>[],getElementById:element}});
  env.window=env;
  env.App={sync:{canWrite:()=>true},nodes:{active:()=>active,change:fn=>{commits++;fn(active);}},compose:{open:id=>edits.push(id)},edges:{create:(x,y)=>edges.push([x,y])},
    editor:{snapPoint:p=>p,previewMove(){},getViewport:()=>view,setViewport:v=>view=v,getSelection:()=>selected,
      select:(type,id)=>selected=[{type,id}],clearSelection:()=>selected=[]}};
  for (const name of ['events','touch']) vm.runInContext(fs.readFileSync(__dirname+'/../js/'+name+'.js','utf8'),env);
  events.DOMContentLoaded();
  function send(action,id,x,y,nodeId,pointerType='touch') {
    const type='pointer'+action;
    events[type]({type,pointerId:id,clientX:x,clientY:y,pointerType,stopPropagation(){},preventDefault(){},
      target:{closest:()=>nodeId?{dataset:{nodeId}}:null}});
  }
  return {send,edits,edges,lock:()=>env.App.sync.canWrite=()=>false,commits:()=>commits,node:()=>active.nodes[0],zoom:z=>view.zoom=z,view:()=>view,selected:()=>selected,
    tap(id,kind){for(const k of ['down','up'])send(k,1,50,50,id,kind);},
    edge:()=>element('[data-touch=edge]').onclick(),
    switchMap(){active={id:'b'};selected=[];env.App.bus.emit('workspace:changed');}};
}
test('Pinch centrato e pan dopo il rilascio del secondo dito',()=>{
  const {send,view}=setup();
  send('down',1,0,50);send('down',2,100,50);send('move',2,200,50);
  assert.deepEqual({...view()},{zoom:2,x:0,y:-50});
  send('up',2,200,50);send('move',1,12,56);send('up',1,12,56);
  assert.deepEqual({...view()},{zoom:2,x:12,y:-44});
});
test('Penna, doppio tocco e cancellazione del gesto',()=>{
  const s=setup();
  s.send('down',1,0,0,'x');s.send('cancel',1,0,0,'x');
  assert.equal(s.selected().length,0);
  s.tap('x','pen');s.tap('x','pen');
  assert.deepEqual(s.edits,['x']);
});
test('Relazione tra due nodi tramite barra touch',()=>{
  const s=setup();s.tap('x');s.edge();s.tap('y');
  assert.deepEqual(s.edges,[['x','y']]);
});
test('Cambio mappa interrompe il doppio tocco e la relazione in corso',()=>{
  const s=setup();s.tap('x');s.switchMap();s.tap('x');
  assert.deepEqual(s.edits,[]);
  const r=setup();r.tap('x');r.edge();r.switchMap();r.tap('y');
  assert.deepEqual(r.edges,[]);
});

test('Trascinare un nodo a zoom doppio conferma una sola modifica e non sposta la vista',()=>{
  const s=setup();s.zoom(2);
  s.send('down',1,20,20,'x');
  s.send('move',1,30,30);s.send('move',1,80,40);
  assert.equal(s.node().x,10);
  s.send('up',1,80,40);
  assert.deepEqual(s.node(),{id:'x',x:40,y:25});
  assert.equal(s.commits(),1);
  assert.deepEqual({...s.view()},{x:0,y:0,zoom:2});
});
test('Un secondo dito o la cancellazione lasciano il nodo nella posizione originale',()=>{
  for(const pinch of [true,false]){
    const s=setup();
    s.send('down',1,40,40,'x');s.send('move',1,60,55);
    if(pinch){s.send('down',2,100,100);s.send('move',2,150,150);s.send('up',2,150,150);}
    s.send(pinch?'up':'cancel',1,60,55);
    assert.deepEqual(s.node(),{id:'x',x:10,y:15});
    assert.equal(s.commits(),0);
    if(pinch)assert.ok(s.view().zoom>1);
  }
});
test('Su una mappa in sola lettura il gesto scorre la vista',()=>{
  const s=setup();s.lock();
  s.send('down',1,20,20,'x');s.send('move',1,80,40);s.send('up',1,80,40);
  assert.equal(s.commits(),0);
  assert.deepEqual({...s.view()},{x:60,y:20,zoom:1});
});
