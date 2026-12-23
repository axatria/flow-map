const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
global.window=global;global.App={};
const handlers={};
global.document={addEventListener:(k,fn)=>handlers[k]=fn};
for(const name of ['utils','security','model'])require('../js/'+name+'.js');
const {security:s,model:m}=App;
test('URL e colori ammessi',()=>{
  for(const u of ['javascript:alert(1)','data:text/html,x','file:///etc/passwd','vbscript:x','blob:x','mailto:x%0abcc:y'])assert.equal(s.sanitizeUrl(u),null);
  assert.equal(s.sanitizeUrl('https://example.com'),'https://example.com/');
  assert.ok(s.sanitizeUrl('mailto:a@example.com'));
  for(const c of ['#abc','#aabbccdd','rgb(0, 4, 255)','rgba(1,2,3,.5)'])assert.equal(s.sanitizeColor(c),c);
  for(const c of ['url(x)','red;opacity:0','rgb(256,0,0)','rgba(1,1,1,2)'])assert.equal(s.sanitizeColor(c),null);
});
test('Unicode, caratteri di controllo, ID e nomi dei file',()=>{
  assert.equal(s.sanitizeText('e\u0301\u0000\u202e'),'é');
  assert.equal(s.sanitizeId('constructor'),null);
  assert.equal(s.validateFileName('../rete.mappa','mappa'),'_rete.mappa');
  assert.equal(s.escapeXml('<a>&"'), '&lt;a&gt;&amp;&quot;');
});
test('Incolla legge solo text/plain e conserva la selezione',()=>{
  const el={value:'ABC',matches:()=>true,closest:()=>false,tagName:'TEXTAREA',selectionStart:1,selectionEnd:2,
    setRangeText(t,start,end){this.value=this.value.slice(0,start)+t+this.value.slice(end)},dispatchEvent(){}};
  handlers.paste({target:el,type:'paste',preventDefault(){},clipboardData:{getData:k=>k==='text/plain'?'x':'<b>x</b>'}});
  assert.equal(el.value,'AxC');
});
test('Profondità e proprietà riservate',()=>{
  for(const k of ['__proto__','constructor','prototype'])assert.throws(()=>s.inspect({nodes:[{[k]:{}}]}));
  let o={};for(let i=0;i<30;i++)o={x:o};assert.throws(()=>s.inspect(o));
});
test('Dimensioni, coordinate e campi non ammessi',()=>{
  for(const patch of [{x:Infinity},{x:NaN},{y:-Infinity},{text:'x'.repeat(8193)},{width:-5},{url:'data:x'},{font:'bad;'},{image:'data:image/svg+xml,test'}])
    assert.equal(m.validateMap(m.createMap({nodes:[m.createNode(patch)]})).ok,false);
  assert.equal(m.validateMap(m.createMap({nodes:Array(100000)})).ok,false);
});
test('Messaggi di scheda con dati incompleti o sconosciuti',()=>{
  const valid={from:'a',id:'a',active:'a',hello:false,type:'map:saved',timestamp:Date.now(),nonce:'n',maps:[{id:'a',title:'Mappa'}]};
  assert.ok(s.message(valid));
  for(const v of [null,{}, {type:'bad'},{maps:[null]},{id:'constructor'},{timestamp:NaN},{extra:1}]){
    assert.ok(!s.message(v&&Object.keys(v).length?{...valid,...v}:v));
  }
});
test('Risorse locali, CSP, ordine degli script e sintassi',()=>{
  const html=fs.readFileSync(__dirname+'/../index.html','utf8');
  assert.match(html,/script-src 'self';/);assert.match(html,/connect-src 'none'/);
  assert.doesNotMatch(html,/<script[^>]*>\s*[^<\s]/);
  assert.ok(html.indexOf('security.js')<html.indexOf('model.js'));
  for(const [,name] of html.matchAll(/(?:src|href)="((?:css|js)\/[^"]+)"/g)){
    const content=fs.readFileSync(__dirname+'/../'+name,'utf8');
    if(name.endsWith('.js'))new (require('node:vm').Script)(content,{filename:name});
  }
});
