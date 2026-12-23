(function (App) {
  'use strict';
  // I dati della mappa sono JSON. Le stringhe immutabili (incluse le immagini)
  // possono essere condivise senza ricodificarle a ogni operazione.
  function clone(value) {
    if (!value || typeof value !== 'object') return value;
    if (Array.isArray(value)) return value.map(clone);
    const copy = {...value};
    for (const key of Object.keys(copy)) {
      if (typeof copy[key] === 'object') copy[key] = clone(copy[key]);
    }
    return copy;
  }
  function same(a,b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a)!==Array.isArray(b)) return false;
    const keys = Object.keys(a);
    if (keys.length !== Object.keys(b).length) return false;
    for (const key of keys) if (!Object.hasOwn(b,key) || !same(a[key],b[key])) return false;
    return true;
  }
  const active = () => App.state.maps.find(m => m.id === App.state.activeMapId);
  const writable = m => m && App.sync?.canWrite(m.id) !== false;
  const history = new Map();
  let clipboard = null, drag = null, editor = null, space = false;
  const stack = m => { if (!history.has(m.id)) history.set(m.id, { undo: [], redo: [] }); return history.get(m.id); };
  function snapshot(m) { return clone(m); }
  function restore(m, data) { Object.keys(m).forEach(k => delete m[k]); Object.assign(m, clone(data)); }

  // Una voce contiene solo gli elementi modificati. L'ordine serve solo se
  // l'operazione inserisce, elimina o riordina nodi o collegamenti.
  function difference(before, after) {
    const {nodes,edges,...oldFields} = before;
    const {nodes:nextNodes,edges:nextEdges,...fields} = after;
    const patch = {};
    if (!same(oldFields,fields)) { patch.fields = oldFields; patch.keys = Object.keys(before); }
    function compare(key, old, current) {
      const changed = new Map();
      const structural = old.length !== current.length || old.some((v,i)=>v.id!==current[i].id);
      const lookup = structural && new Map(current.map(v=>[v.id,v]));
      old.forEach((v,i)=>{
        if (!same(v,structural ? lookup.get(v.id) : current[i])) changed.set(v.id,v);
      });
      if (structural || changed.size) patch[key] = {changed, order:structural ? old.map(v=>v.id) : null};
    }
    compare('nodes',nodes,nextNodes);
    compare('edges',edges,nextEdges);
    return patch;
  }
  function applyPatch(m,patch) {
    if (patch.fields) {
      const values = {...patch.fields,nodes:m.nodes,edges:m.edges};
      for (const k of Object.keys(m)) delete m[k];
      for (const k of patch.keys) {
        Object.defineProperty(m,k,{value:values[k],enumerable:true,configurable:true,writable:true});
      }
    }
    for (const key of ['nodes','edges']) {
      if (!patch[key]) continue;
      const {changed,order} = patch[key];
      if (order) {
        const lookup = new Map(m[key].map(v=>[v.id,v]));
        m[key] = order.map(id=>changed.get(id) || lookup.get(id));
      } else {
        m[key].forEach((v,i)=>{if(changed.has(v.id)) m[key][i]=changed.get(v.id);});
      }
    }
  }
  function notify(m,patch) { App.bus.emit('map:changed', m, patch); }
  function commit(m, before) {
    try {
      const safe=App.security.cleanMap(m);
      m.title=safe.title;
      if(safe.areas)m.areas=safe.areas;
      for(const key of ['nodes','edges'])safe[key].forEach((value,i)=>Object.assign(m[key][i],value));
    } catch(e) { restore(m,before); App.security.warn(e.message); App.editor.render?.(); return false; }
    const patch = difference(before,m);
    if (!Object.keys(patch).length) return;
    const h = stack(m);
    h.undo.push(patch);
    if (h.undo.length > 100) h.undo.shift();
    h.redo.length = 0;
    notify(m,patch);
    return true;
  }
  function change(fn, target) {
    const m = target || active();
    if (!writable(m)) return;
    const before = snapshot(m);
    fn(m);
    return commit(m,before);
  }
  function undo(redo = false) {
    const m = active();
    if (!writable(m)) return;
    const h = stack(m), from = redo ? h.redo : h.undo, to = redo ? h.undo : h.redo;
    if (!from.length) return;
    const before = snapshot(m), patch = from.pop();
    applyPatch(m,patch);
    const inverse = difference(before,m);
    to.push(inverse);
    notify(m,inverse);
    properties();
  }
  function create(x, y) { const m = active(); if (!writable(m)) return; const p = App.editor.snapPoint({x, y}), n = App.model.createNode({x:p.x, y:p.y, text:'Nuovo nodo'}); if(change(map => map.nodes.push(n))===false)return null; App.editor.select('node', n.id, false); return n; }
  function editText(id, type = 'node', initial) {
    const m = active(), item = m && (type === 'node' ? m.nodes : m.edges).find(n => n.id === id); if (!writable(m) || !item || editor) return;
    if(item.cells) return;
    const selector = type === 'node' ? `[data-node-id="${CSS.escape(id)}"]` : `[data-edge-id="${CSS.escape(id)}"]`;
    const element = document.querySelector(selector); if (!element) return;
    const r = (type === 'node' ? element.firstElementChild : element.querySelector('text') || element).getBoundingClientRect(), input = document.createElement('textarea'); editor = input; input.dataset.mapId = m.id;
    input.keepDraft = () => {
      const field = type === 'node' ? 'text' : 'label';
      if (item[field] === input.value) return false;
      item[field] = input.value;
      return true;
    };
    input.value = type === 'node' ? item.text : item.label; input.className = 'inline-editor'; input.setAttribute('aria-label', type === 'node' ? 'Testo nodo' : 'Etichetta relazione');
    Object.assign(input.style, { position:'fixed', left:Math.max(0,Math.min(innerWidth-Math.max(120,r.width),r.left))+'px', top:Math.max(0,Math.min(innerHeight-48,r.top))+'px', width:Math.max(120,r.width)+'px', height:Math.max(45,r.height)+'px', zIndex:1000 }); document.body.appendChild(input); input.focus(); input.select();
    if(type==='edge'){
      input.style.width='220px'; input.style.height='46px';
      input.style.left=Math.max(0,Math.min(innerWidth-222,r.left+r.width/2-110))+'px';
      input.style.top=Math.max(0,Math.min(innerHeight-48,r.top+r.height/2-23))+'px';
    }
    if(initial!==undefined) {input.value=initial;input.setSelectionRange(initial.length,initial.length);}
    input.oninput=()=>{input.style.height=Math.max(46,input.scrollHeight+6)+'px';};
    let cancelled = false; function finish() { if (editor !== input) return; const value = input.value; editor = null; input.remove(); if (!cancelled && writable(m)) { const before = snapshot(m); item[type === 'node' ? 'text' : 'label'] = value; commit(m, before); properties(); } }
    input.addEventListener('keydown', e => { if (e.isComposing) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); input.select(); return; }
      if (e.key === 'Escape') { cancelled = true; input.blur(); document.getElementById('canvas').focus(); } else if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); input.blur(); document.getElementById('canvas').focus(); } }); input.addEventListener('blur', finish);
  }
  function field(container, label, name, value, options) {
    const wrap = document.createElement('label'); wrap.textContent = label; let input;
    if (Array.isArray(options)) { input = document.createElement('select'); options.forEach(([v, t]) => { const o = document.createElement('option'); o.value=v; o.textContent=t; input.appendChild(o); }); }
    else if (options === 'textarea') input = document.createElement('textarea');
    else { input = document.createElement('input'); input.type = options || 'text'; }
    input.name = name; if (input.type === 'checkbox') input.checked = !!value; else input.value = value ?? ''; wrap.appendChild(input); container.appendChild(wrap); return input;
  }
  function removeSelected() {
    const selection=App.editor.getSelection();
    if(!selection.length)return;
    const nodes=new Set(selection.filter(s=>s.type==='node').map(s=>s.id));
    const edges=new Set(selection.filter(s=>s.type==='edge').map(s=>s.id));
    change(m=>{
      m.nodes=m.nodes.filter(n=>!nodes.has(n.id));
      m.edges=m.edges.filter(e=>!edges.has(e.id)&&!nodes.has(e.source)&&!nodes.has(e.target));
      for(const area of m.areas||[])area.nodeIds=(area.nodeIds||[]).filter(id=>!nodes.has(id));
    });
  }
  function properties() {
    const panel = document.getElementById('properties'), sel = App.editor.getSelection(), m = active(); if (!panel) return;
    const previous = document.activeElement && panel.contains(document.activeElement) ? document.activeElement.name : null;
    panel.replaceChildren(); if (!m || sel.length !== 1) { panel.textContent = 'Seleziona un nodo o una relazione.'; return; }
    const s = sel[0], item = (s.type === 'node' ? m.nodes : m.edges).find(x => x.id === s.id); if (!item) return;
    const form = document.createElement('div'); form.className = 'property-fields'; panel.appendChild(form);
    if (previous) queueMicrotask(() => form.querySelector('[name="' + CSS.escape(previous) + '"]')?.focus());
    const add = (label, key, fallback, options, convert = x => x) => { const input = field(form, label, key, item[key] ?? fallback, options); input.addEventListener(options==='color'?'input':'change', () => { if (!writable(m)) return; const before = snapshot(m); item[key] = convert(input.type === 'checkbox' ? input.checked : input.value); commit(m, before); }); };
    if (s.type === 'node') {
      if(!item.cells)       add('Forma','shape','rounded', [['rectangle','Rettangolo'],['rounded','Arrotondato'],['ellipse','Ellisse'],['diamond','Diamante'],['cut','Angoli tagliati']]);
      add('Dimensione testo','fontSize',16,'number',v=>Math.min(120,Math.max(8,+v||16)));
      if(item.image)add('Dimensione immagine','imageSize',96,'number',v=>Math.min(480,Math.max(32,+v||96)));
      add('Testo','textColor','#172033','color');
      add('Riempimento','color','#ffffff','color');
    } else {
      add('Etichetta','label','','text'); add('Tipo','relationType','hierarchical', [['hierarchical','Gerarchica'],['associative','Associativa'],['cross','Trasversale']]); add('Direzione','type','directed', [['undirected','Nessuna'],['directed','Freccia'],['bidirectional','Doppia freccia']]); add('Linea','lineStyle','solid', [['solid','Solida'],['dashed','Tratteggiata'],['thick','Spessa']]);
    }
    const remove=document.createElement('button');
    remove.type='button';remove.className='delete-item';
    remove.textContent=s.type==='edge'?'Elimina collegamento':item.cells?'Elimina tabella':'Elimina nodo';
    remove.onclick=()=>{removeSelected();App.touch?.closePanels();};
    form.append(remove);
  }
  function copy(cut = false, branch = false) {
    const m = active(); if (!m) return; const ids = new Set(App.editor.getSelection().filter(s => s.type === 'node').map(s => s.id)); if (!ids.size) return;
    if (branch) { let added = true; while (added) { added = false; m.edges.forEach(e => { if (ids.has(e.source) && !ids.has(e.target)) { ids.add(e.target); added = true; } }); } }
    clipboard = {nodes: clone(m.nodes.filter(n => ids.has(n.id))), edges: clone(m.edges.filter(e => ids.has(e.source) && ids.has(e.target)))};
    if (cut) change(map => { map.nodes = map.nodes.filter(n => !ids.has(n.id)); map.edges = map.edges.filter(e => !ids.has(e.source) && !ids.has(e.target)); });
  }
  function paste() { if (!clipboard || !active()) return; change(m => { const ids = new Map(); clipboard.nodes.forEach(n => ids.set(n.id, App.utils.uuid())); const nodes = clipboard.nodes.map(n => ({...clone(n), id:ids.get(n.id), x:n.x+32, y:n.y+32})); const edges = clipboard.edges.map(e => ({...clone(e), id:App.utils.uuid(), source:ids.get(e.source), target:ids.get(e.target)})); m.nodes.push(...nodes); m.edges.push(...edges); clipboard = {nodes:clone(nodes), edges:clone(edges)}; }); }
  function init() {
    const svg = document.getElementById('canvas');
    svg.addEventListener('pointerdown',e=>{if(e.target.closest('[data-node-id],[data-edge-id]'))svg.focus({preventScroll:true});},true);
    document.getElementById('new-node').onclick = () => { const r=svg.getBoundingClientRect(), p=App.editor.toWorld(r.left+r.width/2,r.top+r.height/2); create(p.x-80,p.y-30); };
    document.getElementById('undo').onclick = () => undo(); document.getElementById('redo').onclick = () => undo(true);
    svg.addEventListener('dblclick',e=>{
      if(App.touch?.recentTap())return;
      const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-node-id],[data-edge-id]');
      if(hit) App.compose.open(hit.dataset.nodeId||hit.dataset.edgeId,hit.dataset.nodeId?'node':'edge');
      else if(svg.contains(document.elementFromPoint(e.clientX,e.clientY))){
        const p=App.editor.toWorld(e.clientX,e.clientY);create(p.x-80,p.y-30);
      }
    });
    svg.addEventListener('pointerdown', e => { const el=e.target.closest('[data-node-id]'); if (svg.dataset.tool === 'pan') return;
      // Preserve native SVG ranges. The textarea handles editing independently of SVG zoom.
      if (el && (e.target.closest('text') || (e.altKey && !e.target.closest('[data-handle]'))) && !space && e.button === 0) {
        e.stopImmediatePropagation();
        App.editor.select('node', el.dataset.nodeId, e.shiftKey);
        if(e.altKey) editText(el.dataset.nodeId);
        return;
      }
      if (!el || e.target.closest('[data-handle]') || e.shiftKey || space || e.button !== 0 || !writable(active())) return;
      e.stopImmediatePropagation();
      const id=el.dataset.nodeId;
      if (!App.editor.getSelection().some(s=>s.type==='node'&&s.id===id)) App.editor.select('node',id,false);
      const m=active(),ids=new Set(App.editor.getSelection().filter(s=>s.type==='node').map(s=>s.id));
      drag={m,ids,start:App.editor.toWorld(e.clientX,e.clientY),pointer:e.pointerId};
      el.setPointerCapture(e.pointerId);
    },true);
    function paintDrag() {
      drag.frame=0;
      App.editor.redraw(drag.m,drag.ids,null,true,true);
      const overlay=App.editor.getOverlay();
      overlay.replaceChildren();
      for(const [v,axis] of [[drag.gx,'x'],[drag.gy,'y']]){
        if(v===null)continue;
        const line=document.createElementNS('http://www.w3.org/2000/svg','line');
        const attrs=axis==='x'?{x1:v,x2:v,y1:-10000,y2:10000}:{y1:v,y2:v,x1:-10000,x2:10000};
        for(const [k,val] of Object.entries(attrs))line.setAttribute(k,val);
        line.setAttribute('class','alignment-guide');
        overlay.appendChild(line);
      }
    }
    svg.addEventListener('pointermove', e=>{
      if(!drag||drag.pointer!==e.pointerId)return;
      e.stopImmediatePropagation();
      const p=App.editor.toWorld(e.clientX,e.clientY),dx=p.x-drag.start.x,dy=p.y-drag.start.y;
      if(!drag.moved){
        if(Math.hypot(dx,dy)*App.editor.getViewport().zoom<4)return;
        svg.setPointerCapture(e.pointerId);
        drag.before=snapshot(drag.m);
        drag.positions=drag.m.nodes.filter(n=>drag.ids.has(n.id)).map(n=>({n,x:n.x,y:n.y}));
        drag.others=drag.m.nodes.filter(n=>!drag.ids.has(n.id));
        drag.moved=true;
      }
      const first=drag.positions[0], pos=App.editor.snapPoint({x:first.x+dx,y:first.y+dy});
      let x=pos.x-first.x,y=pos.y-first.y;
      drag.gx=drag.gy=null;
      for(const n of drag.others){
        if(Math.abs(first.x+x-n.x)<6){x=n.x-first.x;drag.gx=n.x;}
        if(Math.abs(first.y+y-n.y)<6){y=n.y-first.y;drag.gy=n.y;}
      }
      for(const a of drag.positions){a.n.x=a.x+x;a.n.y=a.y+y;}
      if(!drag.frame)drag.frame=requestAnimationFrame(paintDrag);
    },true);
    function end(e,cancel){
      if(!drag||drag.pointer!==e.pointerId)return;
      e.stopImmediatePropagation();
      const d=drag; drag=null;
      if(!d.moved)return;
      if(d.frame)cancelAnimationFrame(d.frame);
      App.editor.getOverlay().replaceChildren();
      if(cancel){
        for(const a of d.positions){a.n.x=a.x;a.n.y=a.y;}
      }
      // Tornando esattamente sul punto iniziale non ci sarà map:changed.
      if(cancel||d.positions.every(a=>a.x===a.n.x&&a.y===a.n.y))App.editor.redraw(d.m,d.ids,null,true);
      else commit(d.m,d.before);
    }
    svg.addEventListener('pointerup',e=>end(e,false),true);
    svg.addEventListener('pointercancel',e=>end(e,true),true);
    document.addEventListener('keyup', e => { if(e.code === 'Space') space = false; }); window.addEventListener('blur', () => { space = false; });
    document.addEventListener('keydown', e => { if(e.code === 'Space' && !e.target.isContentEditable && !/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(e.target.tagName)) space = true; if(document.querySelector('dialog[open]') || e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return; const mod=e.ctrlKey||e.metaKey, k=e.key.toLowerCase(); if(mod && k==='c' && !window.getSelection().isCollapsed && svg.contains(window.getSelection().anchorNode)) return;
    if(mod&&['z','y','c','x','v'].includes(k)) { e.preventDefault(); if(k==='z') undo(e.shiftKey); if(k==='y') undo(true); if(k==='c') copy(false,e.shiftKey); if(k==='x') copy(true,e.shiftKey); if(k==='v') paste(); } });
    App.bus.on('selection:changed',properties);
  }
  function resetRemote(m, preserve = false) {
    let draft = false;
    history.delete(m.id);
    if (drag?.m === m) {
      if (preserve && drag.moved) draft = true;
      else if(drag.moved) restore(m,drag.before);
      if(drag.frame)cancelAnimationFrame(drag.frame);
      drag = null; App.editor.getOverlay().replaceChildren();
    }
    if (editor?.dataset.mapId === m.id) {
      const input = editor; editor = null;
      if (preserve && input.keepDraft()) draft = true;
      input.remove();
    }
    return draft;
  }
  App.nodes = {removeSelected, resetRemote, properties, create, editText, change, undo, redo:()=>undo(true), copy, paste, active, snapshot, commit};
  document.addEventListener('DOMContentLoaded',init);
})(window.App);
