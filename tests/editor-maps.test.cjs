const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

// Simula soltanto l'albero SVG. Il test controlla identità e sostituzione
// degli elementi, senza fare ipotesi sulle dimensioni reali dei font.
class Element {
  children=[]; attrs={}; dataset={}; style={}; value='';
  classes=new Set();
  classList={
    add:name=>this.classes.add(name),
    contains:name=>this.classes.has(name),
    toggle:(name,on)=>on?this.classes.add(name):this.classes.delete(name)
  };
  setAttribute(k,v){this.attrs[k]=String(v);if(k==='class')this.classes.add(v);}
  getAttribute(k){return this.attrs[k];}
  hasAttribute(k){return k in this.attrs;}
  append(el){this.children.push(el);el.parent=this;}
  appendChild(el){this.append(el);}
  replaceChildren(frag){this.children=[];for(const child of frag.children)this.append(child);}
  replaceWith(el){this.parent.children[this.parent.children.indexOf(this)]=el;el.parent=this.parent;}
  remove(){this.parent.children.splice(this.parent.children.indexOf(this),1);}
  addEventListener(){}
  querySelectorAll(name){return this.children.filter(el=>el.classes.has(name.slice(1)));}
  querySelector(name){return this.querySelectorAll(name)[0];}
}
test('Modifica locale e cambio scheda mantengono isolati SVG, selezione e zoom',()=>{
  let init;
  const elements={},get=id=>elements[id] ||= new Element();
  const env=vm.createContext({crypto,App:{},addEventListener(){},requestAnimationFrame:()=>1,
    document:{documentElement:new Element(),getElementById:get,
      createElementNS:()=>new Element(),createDocumentFragment:()=>new Element(),
      createElement:()=>({getContext:()=>({measureText:s=>({width:s.length*8})})}),
      addEventListener:(name,fn)=>{if(name==='DOMContentLoaded')init=fn;}}});
  env.window=env;
  for(const name of ['utils','security','model','state','events','nodes','editor'])
    vm.runInContext(fs.readFileSync(__dirname+'/../js/'+name+'.js','utf8'),env);
  const a=env.App,e=a.editor;
  const nodes=Array.from({length:500},(_,i)=>a.model.createNode({x:i*200}));
  const first=a.model.createMap({nodes,edges:[a.model.createEdge({source:nodes[0].id,target:nodes[1].id})]});
  const second=a.model.createMap({nodes:[a.model.createNode()]});
  a.state.maps=[first,second];a.state.activeMapId=first.id;
  a.workspace={find:id=>a.state.maps.find(m=>m.id===id)};
  init();
  const layer=get('nodes').children,edge=get('edges').children[0],last=layer[499];
  assert.equal(layer.flatMap(n=>n.querySelectorAll('.corner')).length,0);
  e.select('node',nodes[0].id,false);
  e.setViewport({x:11,y:20,zoom:2});
  a.nodes.change(m=>m.nodes[0].x+=20);
  assert.equal(get('nodes').children[499],last);
  assert.notEqual(get('edges').children[0],edge);
  assert.equal(layer[0].querySelectorAll('.corner').length,4);
  a.nodes.change(m=>m.nodes[0].text='Altra',second);
  assert.equal(get('nodes').children[499],last);
  a.state.activeMapId=second.id;a.bus.emit('workspace:changed');
  assert.equal(get('nodes').children.length,1);
  assert.equal(e.getSelection().length,0);
  assert.equal(e.getViewport().zoom,1);
  a.state.activeMapId=first.id;a.bus.emit('workspace:changed');
  assert.equal(e.getSelection()[0].id,nodes[0].id);
  assert.equal(e.getViewport().zoom,2);
  assert.equal(get('nodes').children[0].querySelectorAll('.corner').length,4);
  e.clearSelection();
  assert.equal(get('nodes').children[0].querySelectorAll('.corner').length,0);
});
