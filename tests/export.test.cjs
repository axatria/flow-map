const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../js/export.js'),'utf8');
const App = {editor:{dimensions:n=>({w:n.width,h:n.height})}};
vm.runInNewContext(source.replace('  const dialog =', '  App.helpers={plan,offlinePDF,endpoint,filename,frame}; return; const dialog ='),{window:{App},Blob});
const {plan,offlinePDF,endpoint,filename,frame} = App.helpers;

test('Scala PNG e coordinate negative',()=>{
  const attrs = {};
  frame({setAttribute:(k,v)=>attrs[k]=v},-340,-10,724,124,2);
  assert.deepEqual(attrs,{viewBox:'-340 -10 724 124',width:1448,height:248});
});
test('Nomi di file validi con data locale',()=>{
  assert.match(filename({title:'Reti / LAN'},'svg'),/^Reti _ LAN-\d{4}-\d\d-\d\d\.svg$/);
});
test('Le frecce terminano sul bordo senza modificare il nodo',()=>{
  const a=Object.freeze({x:-80,y:-30,width:160,height:60,shape:'ellipse'});
  assert.deepEqual([...endpoint(a,{...a,x:200})],[80,0]);
  assert.deepEqual([...endpoint({...a,shape:'diamond'},{...a,x:240,y:90})],[40,15]);
});
test('A4, A3, orientamenti e riduzione a una pagina',()=>{
  const s={w:1200,h:650};
  assert.equal(plan(s,{}).count,2);
  assert.equal(plan(s,{format:'A3'}).count,1);
  assert.equal(plan(s,{orientation:'portrait'}).w,210);
  assert.equal(plan({w:3000,h:4000},{pages:'single'}).count,1);
});
test('PDF locale con riferimenti binari e metadati Unicode',async()=>{
  const image={width:10,height:10,bytes:new Uint8Array([0,128,255,1])};
  const pdf=offlinePDF({w:297,h:210},[image,image],'Rèti');
  const str=Buffer.from(await pdf.arrayBuffer()).toString('latin1');
  assert.match(str,/\/Count 2 /);
  assert.match(str,/FEFF005200e800740069/);
  const xref=Number(str.match(/startxref\n(\d+)/)[1]);
  assert.equal(str.slice(xref,xref+4),'xref');
  const offsets=[...str.slice(xref).matchAll(/(\d{10}) 00000 n/g)];
  assert.equal(offsets.length,9);
  offsets.forEach(([_,pos],i)=>assert.ok(str.slice(Number(pos)).startsWith((i+1)+' 0 obj')));
});
