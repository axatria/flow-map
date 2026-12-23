const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const env=vm.createContext({App:{},crypto,TextEncoder,document:{
  documentElement:{hasAttribute:()=>true},addEventListener(){},
  createElement:()=>({getContext:()=>({measureText:s=>({width:s.length*10})})})
}});
env.window=env;
for(const name of ['utils','security','model','events','editor'])
  vm.runInContext(fs.readFileSync(__dirname+'/../js/'+name+'.js','utf8'),env);
const {editor,model}=env.App;
test('Il testo lungo cresce in altezza e torna compatto dopo la sostituzione',()=>{
  const n=model.createNode({text:'Reti',width:120});
  const h=editor.dimensions(n).h;
  n.text='Trasmissione'.repeat(30);
  const expanded=editor.dimensions(n).h;
  assert.ok(expanded>h);
  n.width=420;
  assert.ok(editor.dimensions(n).h<expanded);
  n.text='LAN';
  assert.equal(editor.dimensions(n).h,h);
});
test('Le righe della tabella si adattano alla cella più lunga',()=>{
  const n=model.createNode({cells:[['a','b'],['c','d']],width:160});
  const h=editor.dimensions(n).h;
  n.cells[0][1]='abc '.repeat(60);
  assert.ok(editor.dimensions(n).h>h);
  n.cells[0].pop();
  assert.equal(model.validateMap(model.createMap({nodes:[n]})).ok,false);
});
test('Salvataggio e riapertura di tabella, immagine e posizione etichetta',()=>{
  const a=model.createNode({cells:[['LAN','WAN']]}),b=model.createNode({image:'data:image/png;base64,AAAA',imageSize:128});
  const edge=model.createEdge({source:a.id,target:b.id,label:'collega',labelX:-75,labelY:40});
  const m=model.createMap({nodes:[a,b],edges:[edge]});
  const copy=model.deserializeMap(model.serializeMap(m));
  assert.equal(JSON.stringify(copy),JSON.stringify(m));
});
