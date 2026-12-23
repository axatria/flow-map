(function (App) {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const svgEl = (name, attrs = {}) => {
    const el = document.createElementNS(NS, name);
    Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, value));
    return el;
  };
  let svg, viewport, grid, edgesLayer, nodesLayer, overlay, mini, search;
  let view = { x: 0, y: 0, zoom: 1 }, gridSize = 24, gridVisible = true, snap = false;
  let selection = new Map(), nodeElements = new Map(), edgeElements = new Map();
  // Solo la mappa visibile conserva elementi SVG e indici di disegno.
  let miniElements = new Map(), cachedBounds = null;
  let matches = [], matchIndex = -1, space = false, gesture = null, pointers = new Map(), frame = 0;
  let currentMapId = null, savedViews = new Map(), savedSelections = new Map(), miniBounds = null, miniNodes, miniView;
  const map = () => App.state.maps.find(item => item.id === App.state.activeMapId) || null;
  // Mantiene le stesse righe nel canvas e nelle esportazioni SVG, PNG e PDF.
  const metrics = new WeakMap();
  let measuring;
  function textBox(n) {
    const size = Number(n.fontSize)||16, font=(n.italic?'italic ':'')+(n.bold?'bold ':'')+size+'px '+(n.font||'sans-serif');
    const text=(n.icon ? n.icon+' ' : '')+(n.text||'')+(n.url ? ' 🔗' : '');
    const key=JSON.stringify([font,text,n.width,n.height,n.shape,n.cells,n.imageSize,!!n.image]);
    if(metrics.get(n)?.key===key) return metrics.get(n);
    const image=n.image?Math.min(480,Math.max(32,+n.imageSize||96))+8:0;
    const columns=n.cells?.[0].length||1;
    const factor=n.shape==='diamond'?2:n.shape==='ellipse'?Math.SQRT2:1;
    const w=Math.max(+n.width||160,columns*Math.max(n.cells?64:40,(size*1.6+20)*factor),(image+16)*factor);
    const limit=w/columns/factor-16;
    measuring ||= document.createElement('canvas').getContext('2d');
    measuring.font=font;
    function wrap(value){
      const lines=[];
      for(const paragraph of value.split('\n')){
        let line='';
        for(const token of paragraph.split(/(\s+)/)){
          if(line && measuring.measureText(line+token).width>limit){
            lines.push(line.trimEnd()); line='';
            if(!token.trim())continue;
          }
          for(const char of token){
            if(line && measuring.measureText(line+char).width>limit){lines.push(line);line='';}
            line+=char;
          }
        }
        lines.push(line);
      }
      return lines;
    }
    const rows=n.cells?n.cells.map(row=>row.map(wrap)):[[wrap(text)]];
    const step=size*1.32;
    const heights=rows.map(row=>Math.max(...row.map(lines=>lines.length))*step+16+image);
    const min=heights.reduce((sum,h)=>sum+h,0);
    const h=Math.max(+n.height||60,min*factor);
    const result={key,w,h,rows,step,image,factor,heights:heights.map(v=>v+(h-min)/rows.length)};
    metrics.set(n,result); return result;
  }
  const dimensions = n => {const {w,h}=textBox(n);return {w,h};};
  const rect = n => { const { w, h } = dimensions(n); return { x: n.x, y: n.y, w, h }; };
  const point = e => { const r = svg.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const world = p => ({ x: (p.x - view.x) / view.zoom, y: (p.y - view.y) / view.zoom });
  const isEditing = target => target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(target.tagName));
  function bounds() {
    if (cachedBounds) return cachedBounds;
    const nodes = map()?.nodes || [];
    if (!nodes.length) return { x: -200, y: -150, w: 400, h: 300 };
    let x = Infinity, y = Infinity, right = -Infinity, bottom = -Infinity;
    nodes.forEach(n => { const r = rect(n); x = Math.min(x, r.x); y = Math.min(y, r.y); right = Math.max(right, r.x + r.w); bottom = Math.max(bottom, r.y + r.h); });
    edgeElements.forEach(el=>{
      const b=el.querySelector('text')?.getBBox();
      if(b){x=Math.min(x,b.x);y=Math.min(y,b.y);right=Math.max(right,b.x+b.width);bottom=Math.max(bottom,b.y+b.height);}
    });
    return cachedBounds = { x, y, w: Math.max(1, right - x), h: Math.max(1, bottom - y) };
  }
  function visibleRect() { return { x: -view.x / view.zoom, y: -view.y / view.zoom, w: svg.clientWidth / view.zoom, h: svg.clientHeight / view.zoom }; }
  function drawMini() {
    if (!mini) return;
    const b = bounds(), v = visibleRect(), pad = 30;
    const x = Math.min(b.x, v.x) - pad, y = Math.min(b.y, v.y) - pad;
    const right = Math.max(b.x + b.w, v.x + v.w) + pad, bottom = Math.max(b.y + b.h, v.y + v.h) + pad;
    miniBounds = { x, y, w: right - x, h: bottom - y };
    mini.setAttribute('viewBox', `${x} ${y} ${right - x} ${bottom - y}`);
    Object.entries({ x: v.x, y: v.y, width: v.w, height: v.h }).forEach(([key, value]) => miniView.setAttribute(key, value));
  }
  function applyView() {
    frame = 0;
    viewport.setAttribute('transform', `translate(${view.x} ${view.y}) scale(${view.zoom})`);
    const v = visibleRect();
    grid.setAttribute('x', v.x - gridSize); grid.setAttribute('y', v.y - gridSize);
    grid.setAttribute('width', v.w + 2 * gridSize); grid.setAttribute('height', v.h + 2 * gridSize);
    drawMini();
    App.bus.emit('viewport:changed', { ...view });
  }
  function scheduleView() { if (!frame) frame = requestAnimationFrame(applyView); }
  function zoomAt(z, p) {
    z = Math.max(0.1, Math.min(4, z));
    const w = world(p); view.zoom = z; view.x = p.x - w.x * z; view.y = p.y - w.y * z; scheduleView();
  }
  function center(x, y) { view.x = svg.clientWidth / 2 - x * view.zoom; view.y = svg.clientHeight / 2 - y * view.zoom; scheduleView(); }
  // Il punto di collegamento resta disponibile al passaggio del mouse.
  // Le quattro maniglie di ridimensionamento servono solo sui nodi selezionati.
  function mark(el,selected) {
    if (!el || el.classList.contains('is-selected')===selected) return;
    el.classList.toggle('is-selected',selected);
    if (!el.hasAttribute('data-node-id')) return;
    if (!selected) {
      el.querySelectorAll('.corner').forEach(handle=>handle.remove());
      return;
    }
    const handle=el.querySelector('.node-handle');
    const w=Number(handle.getAttribute('cx')),h=2*Number(handle.getAttribute('cy'));
    for (const [cx,cy] of [[0,0],[w,0],[0,h],[w,h]]) {
      el.append(svgEl('circle',{cx,cy,r:7,class:'corner','data-resize':(cy?'s':'n')+(cx?'e':'w')}));
    }
  }
  function selectedElement(item) {
    return (item.type==='node'?nodeElements:edgeElements).get(item.id);
  }
  function syncSelection(previous = selection) {
    previous.forEach((v,key)=>{if(!selection.has(key))mark(selectedElement(v),false);});
    selection.forEach(v=>mark(selectedElement(v),true));
    previous.forEach((value, key) => { if (!selection.has(key) && value.type === 'node') App.bus.emit('node:deselected', value.id); });
    selection.forEach((value, key) => { if (!previous.has(key) && value.type === 'node') App.bus.emit('node:selected', value.id); });
    App.bus.emit('selection:changed', Array.from(selection.values()).map(item => ({ ...item })));
  }
  function select(type, id, additive) {
    const old = new Map(selection), key = type + ':' + id;
    if (!additive) selection.clear();
    if (additive && selection.has(key)) selection.delete(key); else selection.set(key, { type, id });
    syncSelection(old);
  }
  function clearSelection() { if (selection.size) { const old = new Map(selection); selection.clear(); syncSelection(old); } }
  function renderNode(n) {
    const { w, h } = dimensions(n), group = svgEl('g', { class: 'editor-node', 'data-node-id': n.id, transform: `translate(${n.x} ${n.y})`, tabindex: '-1', role: 'button', 'aria-label': ['Nodo', n.icon, n.text || 'senza testo', n.url && 'con collegamento', (n.notes || n.note) && 'con note'].filter(Boolean).join(', ') });
    let shape;
    if (n.shape === 'ellipse') shape = svgEl('ellipse', { cx: w / 2, cy: h / 2, rx: w / 2, ry: h / 2 });
    else if (n.shape === 'diamond') shape = svgEl('polygon', { points: `${w / 2},0 ${w},${h / 2} ${w / 2},${h} 0,${h / 2}` });
    else if (n.shape === 'cut') shape = svgEl('polygon', { points: `12,0 ${w-12},0 ${w},12 ${w},${h-12} ${w-12},${h} 12,${h} 0,${h-12} 0,12` });
    else shape = svgEl('rect', { width: w, height: h, rx: n.shape === 'rounded' ? 12 : 0 });
    shape.setAttribute('fill', !n.color || n.color.toUpperCase()==='#DBEAFE' ? '#FFFFFF' : n.color); shape.style.stroke = n.borderColor || '#64748b'; shape.style.strokeWidth = n.borderWidth ?? 1; if (n.shadow) shape.style.filter = 'drop-shadow(2px 3px 3px #0005)'; group.appendChild(shape);
    if (!n.color || n.color.toUpperCase()==='#DBEAFE') group.classList.add('paper');
    if (!n.borderColor) shape.classList.add('plain-border');
    const {rows,step,image,factor,heights}=textBox(n);
    let top=0;
    rows.forEach((row,i)=>{
      const cw=w/row.length;
      row.forEach((lines,j)=>{
        const left=j*cw, center=left+cw/2;
        if(n.cells)group.append(svgEl('rect',{x:left,y:top,width:cw,height:heights[i],stroke:'#8291a6',fill:'none'}));
        const align=n.align==='left'?'start':n.align==='right'?'end':'middle';
        const x=center+(align==='middle'?0:(align==='start'?-1:1)*(cw/factor/2-8));
        const y=top+heights[i]/2+image/2;
        if(image)group.append(svgEl('image',{x:center-(image-8)/2,y:y-lines.length*step/2-image,width:image-8,height:image-8,href:n.image}));
        const label=svgEl('text',{'text-anchor':align,'dominant-baseline':'central'});
        lines.forEach((value,k)=>{
          const part=svgEl('tspan',{x,y:y+(k-(lines.length-1)/2)*step});
          part.textContent=value;label.append(part);
        });
        Object.assign(label.style,{fill:n.textColor||'#172033',fontFamily:n.font||'sans-serif',fontSize:(n.fontSize||16)+'px',fontWeight:n.bold?'bold':'normal',fontStyle:n.italic?'italic':'normal',textDecoration:n.underline?'underline':'none',whiteSpace:'pre'});
        if(!n.textColor)label.classList.add('plain-text');
        group.append(label);
      });
      top+=heights[i];
    });
    const handle = svgEl('circle', {cx:w, cy:h/2, r:7, class:'node-handle', 'data-handle':n.id, 'aria-label':'Crea relazione'}); group.appendChild(handle); return group;
  }
  function renderEdge(e, lookup) {
    const a = lookup.get(e.source), b = lookup.get(e.target); if (!a || !b) return null;
    const ar = rect(a), br = rect(b), x1 = ar.x + ar.w / 2, y1 = ar.y + ar.h / 2, x2 = br.x + br.w / 2, y2 = br.y + br.h / 2;
    const group = svgEl('g', { class: 'editor-edge', 'data-edge-id': e.id, tabindex: '-1', role: 'button', 'aria-label': ['Relazione', a.text || 'senza testo', 'verso', b.text || 'senza testo', e.label].filter(Boolean).join(' ') });
    const horizontal = Math.abs(x2-x1) >= Math.abs(y2-y1);
    const dx = horizontal ? Math.sign(x2-x1) : 0, dy = horizontal ? 0 : Math.sign(y2-y1);
    const ax=x1+dx*ar.w/2, ay=y1+dy*ar.h/2, bx=x2-dx*br.w/2, by=y2-dy*br.h/2;
    const mx=(ax+bx)/2, my=(ay+by)/2;
    const d = horizontal ? `M${ax} ${ay} C${mx} ${ay} ${mx} ${by} ${bx} ${by}` :
      `M${ax} ${ay} C${ax} ${my} ${bx} ${my} ${bx} ${by}`;
    const hit = svgEl('path', {d,fill:'none',class:'edge-hit'}), line = svgEl('path', {d,fill:'none',class:'edge-line'});
    if (e.lineStyle === 'dashed') line.setAttribute('stroke-dasharray', '7 5'); if (e.lineStyle === 'thick') line.style.strokeWidth = '4';
    if (e.type !== 'undirected') line.setAttribute('marker-end', 'url(#editor-arrow)');
    if (e.type === 'bidirectional') line.setAttribute('marker-start', 'url(#editor-arrow-start)');
    group.append(hit, line);
    if (e.label) { const label = svgEl('text', { x: mx+(+e.labelX||0), y: my-6+(+e.labelY||0), 'text-anchor': 'middle' }); label.textContent = e.label; group.appendChild(label); }
    return group;
  }
  function updateSearch(reset = true) {
    const query = search.value.trim().toLocaleLowerCase();
    if (!query && !matches.length) return;
    matches = query ? (map()?.nodes || []).filter(n => [n.text, n.notes, n.note, ...(Array.isArray(n.tags) ? n.tags : [n.tags])].some(v => String(v || '').toLocaleLowerCase().includes(query))).map(n => n.id) : [];
    if (reset) matchIndex = -1;
    const found = new Set(matches); nodeElements.forEach((el, id) => el.classList.toggle('is-search-match', found.has(id)));
    document.getElementById('search-status').textContent = query ? `${matches.length} risultati` : '';
  }
  function miniature(n) {
    const {w,h}=dimensions(n);
    return svgEl('rect',{x:n.x,y:n.y,width:w,height:h,fill:n.color||'#8da8d8'});
  }
  function replaceElement(index,id,next) {
    const old=index.get(id);
    next.id=old.id;
    mark(next,old.classList.contains('is-selected'));
    next.setAttribute('aria-pressed',old.getAttribute('aria-pressed')||'false');
    if(old.dataset.paletteIndex!=null) next.dataset.paletteIndex=old.dataset.paletteIndex;
    old.replaceWith(next);
    index.set(id,next);
  }
  // Il trascinamento aggiorna solo le posizioni e i collegamenti coinvolti.
  // Al rilascio, la modifica confermata aggiorna anche i dati accessibili.
  function redraw(m,nodes,edges,moving=false,preview=false) {
    if (!svg || m.id!==currentMapId) return;
    cachedBounds=null;
    const lookup=new Map();
    for (const n of m.nodes) {
      lookup.set(n.id,n);
      if (!nodes?.has(n.id)) continue;
      if (moving) {
        nodeElements.get(n.id).setAttribute('transform',`translate(${n.x} ${n.y})`);
        miniElements.get(n.id).setAttribute('x',n.x);
        miniElements.get(n.id).setAttribute('y',n.y);
      } else {
        replaceElement(nodeElements,n.id,renderNode(n));
        const small=miniature(n);
        miniElements.get(n.id).replaceWith(small);
        miniElements.set(n.id,small);
      }
    }
    for (const e of m.edges) {
      if (edges?.has(e.id)||nodes?.has(e.source)||nodes?.has(e.target)) {
        const next=renderEdge(e,lookup);
        if (!next||!edgeElements.has(e.id)) return render();
        replaceElement(edgeElements,e.id,next);
      }
    }
    if (!preview) {
      if (document.documentElement.hasAttribute('data-palette')) App.a11y?.syncCanvas();
      updateSearch();
    }
    scheduleView();
  }
  function previewMove(id,to) {
    const m=map();
    if(!m||!nodeElements.has(id))return;
    const nodes=m.nodes.map(n=>n.id===id?{...n,x:to.x,y:to.y}:n);
    redraw({...m,nodes},new Set([id]),null,true,true);
  }
  function changed(input,patch) {
    const id=typeof input==='string'?input:input?.map?.id||input?.id;
    if(id && id!==App.state.activeMapId)return;
    const m=map();
    if(!patch || !m || m.id!==currentMapId || patch.nodes?.order || patch.edges?.order || patch.fields) return render();
    redraw(m,patch.nodes?.changed,patch.edges?.changed);
  }
  function render() {
    if (!svg) return;
    cachedBounds=null;
    const m = map(), id = m?.id || null;
    const switching=id!==currentMapId, previousSelection=selection;
    if (switching) {
      if (currentMapId && App.workspace.find(currentMapId)) { savedViews.set(currentMapId, { ...view }); savedSelections.set(currentMapId, new Map(selection)); }
      currentMapId = id; view = savedViews.get(id) ? { ...savedViews.get(id) } : { x: 0, y: 0, zoom: 1 }; selection = new Map(savedSelections.get(id) || []);
    }
    const nodes = m?.nodes || [], lookup = new Map(nodes.map(n => [n.id, n]));
    const nodeFrag = document.createDocumentFragment(), edgeFrag = document.createDocumentFragment();
    (m?.areas || []).forEach(a => { const g = svgEl('g', {class:'map-area'}); g.appendChild(svgEl('rect', {x:a.x,y:a.y,width:a.width,height:a.height,rx:14})); const t = svgEl('text', {x:a.x+12,y:a.y+22}); t.textContent=a.title || 'Area'; g.appendChild(t); edgeFrag.appendChild(g); });
    nodeElements = new Map(); edgeElements = new Map();
    nodes.forEach(n => { const el = renderNode(n); nodeElements.set(n.id, el); nodeFrag.appendChild(el); });
    (m?.edges || []).forEach(e => { const el = renderEdge(e, lookup); if (el) { edgeElements.set(e.id, el); edgeFrag.appendChild(el); } });
    nodesLayer.replaceChildren(nodeFrag); edgesLayer.replaceChildren(edgeFrag);
    const miniFrag = document.createDocumentFragment();
    miniElements=new Map();
    for(const n of nodes){
      const small=miniature(n);
      miniElements.set(n.id,small);
      miniFrag.append(small);
    }
    miniNodes.replaceChildren(miniFrag);
    const previous = new Map(selection);
    selection.forEach((v, key) => { if (!(v.type === 'node' ? nodeElements : edgeElements).has(v.id)) selection.delete(key); });
    selection.forEach(v=>mark(selectedElement(v),true));
    if (switching || previous.size !== selection.size) syncSelection(switching ? previousSelection : previous);
    else App.a11y?.syncCanvas();
    if(switching && nodes.length && !savedViews.has(id) && svg.clientWidth>0 && svg.clientWidth<=1200){
      const b=bounds();
      view.zoom=Math.min(1,Math.max(.1,Math.min((svg.clientWidth-48)/b.w,(svg.clientHeight-48)/b.h)));
      center(b.x+b.w/2,b.y+b.h/2);
    }
    updateSearch(); scheduleView();
  }
  function fitToContent() { const b = bounds(), padding = 50; view.zoom = Math.max(0.1, Math.min(4, Math.min(Math.max(1, svg.clientWidth - padding * 2) / b.w, Math.max(1, svg.clientHeight - padding * 2) / b.h))); center(b.x + b.w / 2, b.y + b.h / 2); }
  function centerOn(id) { const n = map()?.nodes.find(item => item.id === id); if (!n) return false; const r = rect(n); center(r.x + r.w / 2, r.y + r.h / 2); return true; }
  function init() {
    svg = document.getElementById('canvas'); viewport = document.getElementById('viewport'); grid = document.getElementById('grid-rect');
    edgesLayer = document.getElementById('edges'); nodesLayer = document.getElementById('nodes'); overlay = document.getElementById('overlay'); mini = document.getElementById('minimap'); miniNodes = document.getElementById('minimap-nodes'); miniView = document.getElementById('minimap-view'); search = document.getElementById('canvas-search');
    svg.addEventListener('wheel', e => { e.preventDefault(); zoomAt(view.zoom * Math.exp(-e.deltaY * 0.0015), point(e)); }, { passive: false });
    svg.addEventListener('pointerdown', e => {
      if (e.button !== 0 && e.pointerType !== 'touch') return;
      svg.setPointerCapture(e.pointerId); pointers.set(e.pointerId, point(e));
      if (pointers.size === 2) { const [a, b] = Array.from(pointers.values()); gesture = { mode: 'pinch', distance: Math.hypot(a.x - b.x, a.y - b.y), zoom: view.zoom, anchor: world({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }) }; overlay.replaceChildren(); return; }
      if (pointers.size > 2) return;
      const p = point(e), node = e.target.closest('[data-node-id]'), edge = e.target.closest('[data-edge-id]');
      if (!space && svg.dataset.tool !== 'pan' && (node || edge)) { const el = node || edge; select(node ? 'node' : 'edge', node ? el.dataset.nodeId : el.dataset.edgeId, e.shiftKey); gesture = { mode: 'selected' }; return; }
      gesture = { mode: (e.shiftKey || svg.dataset.tool === 'box') && !space ? 'box' : 'pan', start: p, last: p, moved: false, additive: e.shiftKey };
      if (gesture.mode === 'box') { gesture.startWorld = world(p); gesture.box = svgEl('rect', { class: 'selection-box' }); overlay.appendChild(gesture.box); }
    });
    svg.addEventListener('pointermove', e => {
      if (!pointers.has(e.pointerId)) return;
      const p = point(e); pointers.set(e.pointerId, p); if (!gesture) return;
      if (gesture.mode === 'pinch' && pointers.size >= 2) { const [a, b] = Array.from(pointers.values()), mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; view.zoom = Math.max(0.1, Math.min(4, gesture.zoom * Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, gesture.distance))); view.x = mid.x - gesture.anchor.x * view.zoom; view.y = mid.y - gesture.anchor.y * view.zoom; scheduleView(); return; }
      if (gesture.mode === 'pan') { view.x += p.x - gesture.last.x; view.y += p.y - gesture.last.y; gesture.last = p; gesture.moved ||= Math.hypot(p.x - gesture.start.x, p.y - gesture.start.y) > 3; scheduleView(); }
      if (gesture.mode === 'box') { const w = world(p), s = gesture.startWorld; gesture.moved ||= Math.hypot(p.x - gesture.start.x, p.y - gesture.start.y) > 3; Object.entries({ x: Math.min(s.x, w.x), y: Math.min(s.y, w.y), width: Math.abs(s.x - w.x), height: Math.abs(s.y - w.y) }).forEach(([k, v]) => gesture.box.setAttribute(k, v)); }
    });
    function end(e, cancelled) {
      if (!pointers.has(e.pointerId)) return;
      pointers.delete(e.pointerId);
      if (gesture?.mode === 'pinch') { if (pointers.size === 1) { const p = Array.from(pointers.values())[0]; gesture = { mode: 'pan', start: p, last: p, moved: true }; } else if (!pointers.size) gesture = null; return; }
      if (gesture?.mode === 'box') {
        if (!cancelled && gesture.moved) { const b = gesture.box, x = +b.getAttribute('x'), y = +b.getAttribute('y'), w = +b.getAttribute('width'), h = +b.getAttribute('height'), old = new Map(selection); (map()?.nodes || []).forEach(n => { const r = rect(n); if (r.x <= x + w && r.x + r.w >= x && r.y <= y + h && r.y + r.h >= y) selection.set('node:' + n.id, { type: 'node', id: n.id }); }); syncSelection(old); }
        else if (!cancelled && !gesture.moved) clearSelection();
        gesture.box.remove();
      } else if (!cancelled && gesture?.mode === 'pan' && !gesture.moved) clearSelection();
      gesture = null;
    }
    svg.addEventListener('pointerup', e => end(e, false)); svg.addEventListener('pointercancel', e => end(e, true));
    svg.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-node-id], [data-edge-id]')) { e.preventDefault(); const node = e.target.dataset.nodeId; select(node ? 'node' : 'edge', node || e.target.dataset.edgeId, e.shiftKey); } });
    document.addEventListener('keydown', e => { if (e.code === 'Space' && !isEditing(e.target)) { space = true; e.preventDefault(); svg.classList.add('is-panning'); } });
    document.addEventListener('keyup', e => { if (e.code === 'Space') { space = false; svg.classList.remove('is-panning'); } });
    window.addEventListener('blur', () => { space = false; svg.classList.remove('is-panning'); });
    mini.addEventListener('pointerdown', e => { e.preventDefault(); const p = mini.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; const ctm = mini.getScreenCTM(); if (ctm) { const w = p.matrixTransform(ctm.inverse()); center(w.x, w.y); } });
    search.addEventListener('input', App.utils.debounce(()=>updateSearch(),100));
    search.addEventListener('keydown', e => { if(e.key==='Enter')updateSearch(false); if (e.key === 'Enter' && matches.length) { e.preventDefault(); matchIndex = (matchIndex + (e.shiftKey ? -1 : 1) + matches.length) % matches.length; centerOn(matches[matchIndex]); document.getElementById('search-status').textContent = `${matchIndex + 1} di ${matches.length}`; } });
    let width=svg.clientWidth,height=svg.clientHeight;
    function resize(){
      const w=svg.clientWidth,h=svg.clientHeight;
      if(!w||!h)return;
      if(width && height && (width<=1200||w<=1200)){
        for(const v of [view,...savedViews.values()]){
          v.x+=(w-width)/2; v.y+=(h-height)/2;
        }
      }
      width=w;height=h;
      cachedBounds=null;
      scheduleView();
    }
    if (window.ResizeObserver) new ResizeObserver(resize).observe(svg); else window.addEventListener('resize',resize);
    render();
  }
  App.editor = { previewMove, redraw, renderNode, renderEdge, dimensions, render, fitToContent, centerOn, setZoom(z) { if (Number.isFinite(z)) zoomAt(z, { x: svg.clientWidth / 2, y: svg.clientHeight / 2 }); }, getViewport() { return { ...view }; }, setViewport(next) { if ([next.x, next.y, next.zoom].every(Number.isFinite)) { view = { x: next.x, y: next.y, zoom: Math.max(.1, Math.min(4, next.zoom)) }; scheduleView(); } },
    setGrid(options = {}) { if (Number.isFinite(options.size) && options.size > 0) gridSize = options.size; if (typeof options.visible === 'boolean') gridVisible = options.visible; if (typeof options.snap === 'boolean') snap = options.snap; const pattern = document.getElementById('grid-pattern'); pattern.setAttribute('width', gridSize); pattern.setAttribute('height', gridSize); pattern.setAttribute('viewBox','0 0 24 24'); grid.style.display = gridVisible ? '' : 'none'; scheduleView(); },
    select, clearSelection, toWorld(clientX, clientY) { return world(point({clientX, clientY})); }, getOverlay() { return overlay; }, snapPoint(p) { return snap ? { x: Math.round(p.x / gridSize) * gridSize, y: Math.round(p.y / gridSize) * gridSize } : { x: p.x, y: p.y }; }, getSelection() { return Array.from(selection.values()).map(item => ({ ...item })); } };
  App.bus.on('map:changed', changed); App.bus.on('workspace:changed', () => {
    const open=new Set(App.state.maps.map(m=>m.id));
    for (const id of savedViews.keys()) {
      if (!open.has(id)) {
        savedViews.delete(id);
        savedSelections.delete(id);
      }
    }
    if (currentMapId!==App.state.activeMapId) render();
  }); App.bus.on('storage:restored', render);
  document.addEventListener('DOMContentLoaded', init);
})(window.App);
