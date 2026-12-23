(function (App) {
  'use strict';
  let context;
  function size(n) {
    context ||= document.createElement('canvas').getContext('2d');
    const font = Number(n.fontSize) || 16;
    context.font = font + 'px ' + (n.font || 'sans-serif');
    const text = (n.icon ? n.icon + ' ' : '') + (n.text || '') + (n.url ? ' 🔗' : '');
    const lines=text.split('\n');
    const metrics = {width:lines.reduce((w,line)=>Math.max(w,context.measureText(line).width),0)};
    const factor = n.shape === 'diamond' ? 2 : n.shape === 'ellipse' ? Math.SQRT2 : 1;
    const border = Number(n.borderWidth) || 1;
    n.width = Math.max(88, Math.ceil((metrics.width + 32 + border) * factor));
    n.height = Math.max(48, Math.ceil((font * 1.4 * lines.length + 20 + border) * factor));
  }

  // Ordine topologico stabile. Un arco di ritorno non può bloccare un ciclo.
  function forest(map, timeline) {
    const items = map.nodes.map((n, i) => {
      size(n);
      const date = Date.parse(n.date || '');
      const order = n.order == null || n.order === '' ? NaN : Number(n.order);
      return { n, i, date: Number.isFinite(date) ? date : Infinity,
        order: Number.isFinite(order) ? order : Infinity,
        next: [], children: [], incoming: 0, depth: 0 };
    });
    const byId = new Map(items.map(v => [v.n.id, v]));
    for (const e of map.edges || []) {
      const kind = e.relationType ?? e.type;
      if (!['hierarchical','gerarchica','directed',undefined].includes(kind)) continue;
      const a = byId.get(e.source), b = byId.get(e.target);
      if (a && b && a !== b) { a.next.push(b); b.incoming++; }
    }
    const compare = (a,b) => a.date - b.date || a.order - b.order || a.i - b.i;
    const pending = new Set(items), ready = items.filter(v => !v.incoming);
    const sorted = [], roots = [], levels = [];
    let conflict = false;
    while (pending.size) {
      if (!ready.length) { ready.push(pending.values().next().value); conflict = true; }
      if (timeline) ready.sort(compare);
      const v = ready.shift();
      pending.delete(v);
      sorted.push(v);
      (levels[v.depth] ||= []).push(v);
      (v.parent ? v.parent.children : roots).push(v);
      for (const child of v.next) {
        if (!pending.has(child)) continue;
        if (v.depth + 1 > child.depth) {
          child.parent = v;
          child.depth = v.depth + 1;
        }
        if (!--child.incoming) ready.push(child);
      }
    }
    if (timeline && sorted.some((v,i) => i && (sorted[i-1].date - v.date ||
        sorted[i-1].order - v.order) > 0 && sorted[i-1].date >= v.date)) conflict = true;
    return { sorted, roots, levels, byId, conflict };
  }

  function place(n, x, y) { n.x = x - n.width/2; n.y = y - n.height/2; }
  const max = (list, fn) => list.reduce((m,v) => Math.max(m,fn(v)), 0);
  const sum = (list, fn) => list.reduce((s,v) => s + fn(v), 0);

  function radial({sorted, roots, levels}, gap) {
    // Ogni foglia occupa un settore. Le diagonali limitano la distanza
    // sia sulla stessa circonferenza sia fra anelli consecutivi.
    const root = roots[0];
    for (const v of sorted.slice().reverse()) v.weight = sum(v.children,c => c.weight) || 1;
    if (roots.length > 1) {
      root.children.push(...roots.slice(1));
      root.weight = sum(root.children,c => c.weight);
      levels.length = 0;
      for (const v of sorted) {
        v.depth = v === root ? 0 : (v.parent?.depth || 0) + 1;
        (levels[v.depth] ||= []).push(v);
      }
    }
    root.start = -Math.PI / 2;
    const step = 2 * Math.PI / root.weight;
    let radius = 0, previous = 0;
    for (const level of levels) {
      const diameter = max(level,v => Math.hypot(v.n.width,v.n.height));
      if (level !== levels[0]) {
        radius += (previous + diameter)/2 + gap;
        if (level.length > 1) radius = Math.max(radius,(diameter + gap)/(2*Math.sin(step/2)));
      }
      previous = diameter;
      for (const v of level) {
        const angle = v.start + step*v.weight/2;
        place(v.n, radius*Math.cos(angle), radius*Math.sin(angle));
        let start = v.start;
        for (const c of v.children) { c.start = start; start += c.weight*step; }
      }
    }
  }

  function branches({sorted, roots, levels}, gap, horizontal, tree) {
    const across = v => horizontal ? v.n.height : v.n.width;
    const along = v => horizontal ? v.n.width : v.n.height;
    const span = list => sum(list,v => v.span + gap) - gap;
    // L'albero riserva una fascia per ramo, il gerarchico compatta ogni livello.
    if (tree) {
      for (const v of sorted.slice().reverse()) v.span = Math.max(across(v),span(v.children));
    } else for (const v of sorted) v.span = across(v);
    function distribute(list, center) {
      let x = center - span(list)/2;
      for (const v of list) { v.cross = x + v.span/2; x += v.span + gap; }
    }
    distribute(roots,0);
    let offset = 0;
    for (const level of levels) {
      if (!tree) distribute(level,0);
      const depth = max(level,along);
      for (const v of level) {
        const pos = offset + depth/2;
        if (horizontal) place(v.n,pos,v.cross);
        else place(v.n,v.cross,pos);
        if (tree) distribute(v.children,v.cross);
      }
      offset += depth + gap;
    }
  }

  function line({sorted}, gap, horizontal) {
    let pos = 0;
    for (const {n} of sorted) {
      if (horizontal) place(n,pos + n.width/2,0);
      else place(n,0,pos + n.height/2);
      pos += (horizontal ? n.width : n.height) + gap;
    }
  }

  function comparison({roots,sorted}, gap, count) {
    const cols = Array.from({length:count}, () => []);
    const single = roots.length === 1;
    const heads = single ? roots[0].children : roots;
    const chain = single && heads.length === 1;
    heads.forEach((v,i) => v.col = i % count);
    for (const v of sorted) {
      if (single && v === roots[0]) continue;
      if (chain) v.col = (v.depth-1) % count;
      v.col ??= v.parent.col;
      if (chain) {
        const col = cols[v.col];
        col[Math.max(col.length,v.parent.row ?? 0)] = v;
        v.row = col.length;
      } else cols[v.col].push(v);
    }
    const width = max(sorted,v => v.n.width);
    let y = 0;
    if (single) {
      place(roots[0].n,0,0);
      y = roots[0].n.height/2 + gap;
    }
    const rows = max(cols,c => c.length);
    for (let i=0; i<rows; i++) {
      let height = 0;
      cols.forEach((col,j) => {
        const n = col[i]?.n;
        if (!n) return;
        place(n,(j-(count-1)/2)*(width+gap), y+n.height/2);
        height = Math.max(height,n.height);
      });
      y += height + gap;
    }
  }

  function updateAreas(map, byId) {
    for (const area of map.areas || []) {
      const nodes = (area.nodeIds || []).map(id => byId.get(id)?.n).filter(Boolean);
      if (!nodes.length) continue;
      area.x = Math.min(...nodes.map(n => n.x))-30;
      area.y = Math.min(...nodes.map(n => n.y))-40;
      area.width = Math.max(...nodes.map(n => n.x+n.width))-area.x+30;
      area.height = Math.max(...nodes.map(n => n.y+n.height))-area.y+30;
    }
  }

  // Il modello contiene già le coordinate definitive. Solo l'SVG interpola.
  function animate(before, map) {
    if (document.documentElement.hasAttribute('data-reduce') || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const old = new Map(before.nodes.map(n => [n.id,n]));
    const edges = new Map(map.edges.map(e => [e.id,e]));
    function tween(el, name, from, to) {
      if (from === to) return;
      const move = name === 'transform';
      const a = document.createElementNS('http://www.w3.org/2000/svg',move?'animateTransform':'animate');
      if (move) a.setAttribute('type','translate');
      const attrs = {attributeName:name, from, to, dur:'360ms', begin:'indefinite',
        calcMode:'spline', keyTimes:'0;1', keySplines:'0.22 0.61 0.36 1'};
      for (const [k,v] of Object.entries(attrs)) a.setAttribute(k,v);
      a.addEventListener('endEvent', () => a.remove(), {once:true});
      el.appendChild(a);
      a.beginElement();
    }
    const centers = new Map();
    for (const n of map.nodes) {
      const p = old.get(n.id);
      centers.set(n.id,[p.x+(p.width||160)/2,p.y+(p.height||60)/2]);
    }
    const lookup = new Map(map.nodes.map(n => [n.id,n]));
    for (const el of document.querySelectorAll('#nodes [data-node-id]')) {
      const n = lookup.get(el.dataset.nodeId), [x,y] = centers.get(n.id);
      tween(el,'transform',[x-n.width/2,y-n.height/2].join(' '),[n.x,n.y].join(' '));
    }
    for (const el of document.querySelectorAll('#edges [data-edge-id]')) {
      const e = edges.get(el.dataset.edgeId);
      const [x1,y1] = centers.get(e.source), [x2,y2] = centers.get(e.target);
      for (const l of el.querySelectorAll('line')) {
        for (const [key,val] of Object.entries({x1,y1,x2,y2})) tween(l,key,val,+l.getAttribute(key));
      }
      const label = el.querySelector('text');
      if (label) {
        tween(label,'x',(x1+x2)/2,+label.getAttribute('x'));
        tween(label,'y',(y1+y2)/2-6,+label.getAttribute('y'));
      }
    }
  }

  function apply(map,type,options={}) {
    if ((App.sync?.tracks(map?.id) && !App.sync.canWrite(map.id)) || !map?.nodes.length || type === 'free') return map;
    const active = App.nodes?.active() === map;
    const before = active && App.nodes.snapshot(map);
    const gap = Math.max(12,Number(options.spacing) || 40);
    const horizontal = (options.direction || (type==='timeline'?'horizontal':'vertical')) === 'horizontal';
    const graph = forest(map,type==='timeline');
    if (type==='radial') radial(graph,gap);
    if (type==='hierarchical' || type==='tree') branches(graph,gap,horizontal,type==='tree');
    if (type==='timeline') line(graph,gap,horizontal);
    if (type==='comparison') comparison(graph,gap,Math.min(100,Math.max(2,Math.floor(options.columns)||2)));
    updateAreas(map,graph.byId);
    if (active) {
      App.nodes.commit(map,before);
      App.editor.fitToContent();
      animate(before,map);
    }
    if (graph.conflict) options.warn?.();
    return map;
  }

  App.layouts = {
    layoutRadial: (m,o) => apply(m,'radial',o),
    layoutHierarchical: (m,o) => apply(m,'hierarchical',o),
    layoutTree: (m,o) => apply(m,'tree',o),
    layoutTimeline: (m,o) => apply(m,'timeline',o),
    layoutFree: m => m,
    layoutComparison: (m,o) => apply(m,'comparison',o)
  };

  document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('layout-form');
    const {layout,spacing,direction,columns} = form.elements;
    const status = form.querySelector('output');
    function configure() {
      const type = layout.value;
      direction.value = type==='timeline'?'horizontal':'vertical';
      direction.parentElement.hidden = !['hierarchical','tree','timeline'].includes(type);
      columns.parentElement.hidden = columns.disabled = type !== 'comparison';
      spacing.disabled = type === 'free';
      status.textContent = '';
    }
    configure();
    layout.onchange = configure;
    App.bus.on('workspace:changed', () => status.textContent = '');
    form.onsubmit = event => {
      event.preventDefault();
      const m = App.nodes.active();
      if (!m?.nodes.length) { status.textContent = 'Aggiungi almeno un nodo.'; return; }
      let warning = false;
      apply(m,layout.value,{spacing:spacing.value,direction:direction.value,
        columns:columns.value,warn:() => warning=true});
      status.textContent = layout.value==='free' ? 'Posizioni mantenute. Trascina i nodi liberamente.' :
        warning ? 'Controlla cicli o date in conflitto con la gerarchia.' : 'Layout applicato.';
    };
  });
})(window.App);
