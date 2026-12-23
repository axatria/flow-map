(function (App) {
  'use strict';
  const $ = name => document.getElementById('export-' + name);
  const ns = 'http://www.w3.org/2000/svg';
  const xml = svg => new XMLSerializer().serializeToString(svg);
  const source = svg => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml(svg));
  const day = () => {
    const d = new Date();
    return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  };
  function filename(map, ext) {
    const name = (map.title || '').replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').trim().slice(0, 100);
    return (name || 'mappa') + '-' + day() + '.' + ext;
  }

  // Intersezione del segmento con il bordo, per evitare frecce sotto i nodi.
  function endpoint(node, other) {
    const a = App.editor.dimensions(node), b = App.editor.dimensions(other);
    const x = node.x + a.w / 2, y = node.y + a.h / 2;
    const dx = other.x + b.w / 2 - x, dy = other.y + b.h / 2 - y;
    const u = Math.abs(2 * dx / a.w), v = Math.abs(2 * dy / a.h);
    const ratio = node.shape === 'ellipse' ? Math.hypot(u, v)
      : node.shape === 'diamond' ? u + v : Math.max(u, v);
    const t = ratio ? Math.min(.5, 1 / ratio) : 0;
    return [x + t * dx, y + t * dy];
  }

  function embedFonts(svg) {
    // Conserva i font già incorporati. I font di sistema restano riferimenti locali.
    const fonts = new Set([...svg.querySelectorAll('text')].map(t => t.style.fontFamily));
    for (const sheet of document.styleSheets) {
      let rules;
      try { rules = sheet.cssRules; } catch { continue; }
      for (const rule of rules) {
        if (rule.type !== 5 || !fonts.has(rule.style.fontFamily)) continue;
        if (!/^url\(["']?data:/.test(rule.style.getPropertyValue('src'))) continue;
        const style = document.createElementNS(ns, 'style');
        style.textContent = rule.cssText;
        svg.prepend(style);
      }
    }
  }

  function scene(map, background) {
    if (!map?.nodes.length) throw Error('Aggiungi almeno un nodo alla mappa da esportare.');
    const svg = document.createElementNS(ns, 'svg');
    const lookup = new Map(map.nodes.map(n => [n.id, n]));
    const group = document.createElementNS(ns, 'g');
    svg.append(group);
    for (const e of map.edges) {
      const edge = App.editor.renderEdge(e, lookup);
      if (!edge) continue;
      const line = edge.querySelector('.edge-line');
      line.style.stroke = '#64748b';
      line.style.strokeWidth ||= '2';
      if (line.localName === 'line') {
        const a = lookup.get(e.source), b = lookup.get(e.target);
        const points = [...endpoint(a, b), ...endpoint(b, a)];
        ['x1','y1','x2','y2'].forEach((key,i) => line.setAttribute(key, points[i]));
      }
      const text = edge.querySelector('text');
      if (text) {
        text.style.cssText = 'font:12px system-ui,sans-serif;fill:#202a3a;stroke:white;stroke-width:3;paint-order:stroke';
      }
      group.append(edge);
    }
    for (const n of map.nodes) group.append(App.editor.renderNode(n));
    group.querySelectorAll('.edge-hit,.corner,.node-handle').forEach(el => el.remove());
    group.querySelectorAll('g').forEach(el => {
      for (const attr of [...el.attributes]) if (attr.name !== 'transform') el.removeAttribute(attr.name);
    });
    group.querySelectorAll('.edge-line').forEach(line => line.removeAttribute('class'));
    embedFonts(svg);
    svg.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none';
    document.body.append(svg);
    let box;
    try { box = group.getBBox(); } finally { svg.remove(); svg.removeAttribute('style'); }
    const defs = document.createElementNS(ns, 'defs');
    document.querySelectorAll('#canvas defs marker').forEach(marker => {
      const copy = marker.cloneNode(true);
      copy.querySelector('path').setAttribute('fill', '#64748b');
      defs.append(copy);
    });
    svg.prepend(defs);
    const x = Math.floor(box.x)-32, y = Math.floor(box.y)-32;
    const w = Math.ceil(box.x + box.width)-x+32, h = Math.ceil(box.y + box.height)-y+32;
    if (background && background !== 'transparent') {
      const rect = document.createElementNS(ns, 'rect');
      rect.setAttribute('fill', background === 'paper' ? '#f1f5fb' : 'white');
      for (const [k,v] of Object.entries({x,y,width:w,height:h})) rect.setAttribute(k,v);
      group.prepend(rect);
    }
    frame(svg, x,y,w,h,1);
    return {svg,x,y,w,h,map};
  }

  function frame(svg,x,y,w,h,scale) {
    svg.setAttribute('viewBox', [x,y,w,h].join(' '));
    svg.setAttribute('width', Math.ceil(w*scale));
    svg.setAttribute('height', Math.ceil(h*scale));
  }
  function load(svg) {
    return new Promise((resolve,reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(Error('Impossibile leggere l’immagine SVG.'));
      img.src = source(svg);
    });
  }
  function canvas(w,h) {
    if (w*h > 16777216 || Math.max(w,h)>16384) throw Error('Immagine troppo grande. Riduci la scala o scegli SVG o PDF.');
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    if (!c.getContext('2d')) throw Error('Memoria grafica insufficiente.');
    return c;
  }
  async function png(s, scale) {
    const c = canvas(s.w*scale,s.h*scale);
    frame(s.svg,s.x,s.y,s.w,s.h,scale);
    try {
      c.getContext('2d').drawImage(await load(s.svg),0,0);
      const blob = await new Promise(resolve => c.toBlob(resolve,'image/png'));
      if (!blob) throw Error('PNG non disponibile. Prova una scala inferiore.');
      return blob;
    } finally { c.width = 0; }
  }

  function plan(s,o) {
    const [short,long] = o.format === 'A3' ? [297,420] : [210,297];
    const [w,h] = o.orientation === 'portrait' ? [short,long] : [long,short];
    const top = o.includeTitle ? 21 : 10;
    const aw = w-20, ah = h-top-14;
    const unit = o.pages === 'single' ? Math.min(aw/s.w,ah/s.h) : 25.4/96;
    const cols = Math.ceil(s.w*unit/aw-1e-9), rows = Math.ceil(s.h*unit/ah-1e-9);
    return {w,h,top,aw,ah,cols,rows,unit,count:cols*rows};
  }
  let loading;
  function library() {
    if (window.jspdf?.jsPDF) return Promise.resolve(window.jspdf.jsPDF);
    if (!loading) loading = new Promise(resolve => {
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/jspdf@4.2.0/dist/jspdf.umd.min.js';
      script.referrerPolicy = 'no-referrer';
      const finish = () => resolve(window.jspdf?.jsPDF);
      script.onload = script.onerror = finish;
      document.head.append(script);
      setTimeout(finish,5000);
    });
    return loading;
  }

  // In assenza della CDN, ogni pagina JPEG diventa un oggetto immagine PDF.
  function offlinePDF(p, images, title) {
    const parts = [], offsets = [0];
    let size = 0;
    function write(data) {
      parts.push(data);
      size += data.length;
    }
    function object(id,body,bytes) {
      offsets[id] = size;
      write(id + ' 0 obj\n' + body + '\n');
      if (bytes) { write('stream\n'); write(bytes); write('\nendstream\n'); }
      write('endobj\n');
    }
    write('%PDF-1.4\n');
    object(1,'<< /Type /Catalog /Pages 2 0 R >>');
    object(2,'<< /Type /Pages /Count '+images.length+' /Kids ['+images.map((_,i)=> (3+i*3)+' 0 R').join(' ')+'] >>');
    const w = (p.w*72/25.4).toFixed(3), h = (p.h*72/25.4).toFixed(3);
    images.forEach(({bytes,width,height},i) => {
      const id = 3+i*3;
      object(id,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+w+' '+h+'] /Resources << /XObject << /Im '+(id+1)+' 0 R >> >> /Contents '+(id+2)+' 0 R >>');
      object(id+1,'<< /Type /XObject /Subtype /Image /Width '+width+' /Height '+height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+bytes.length+' >>',bytes);
      const cmd = 'q '+w+' 0 0 '+h+' 0 0 cm /Im Do Q';
      object(id+2,'<< /Length '+cmd.length+' >>',cmd);
    });
    let info = '';
    if (title) {
      info = ' /Info '+offsets.length+' 0 R';
      const hex = title.split('').map(ch=>ch.charCodeAt(0).toString(16).padStart(4,'0')).join('');
      object(offsets.length,'<< /Title <FEFF'+hex+'> /Creator (Flow Map) >>');
    }
    const start = size;
    write('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
    offsets.slice(1).forEach(n=>write(String(n).padStart(10,'0')+' 00000 n \n'));
    write('trailer\n<< /Size '+offsets.length+' /Root 1 0 R'+info+' >>\nstartxref\n'+start+'\n%%EOF\n');
    return new Blob(parts,{type:'application/pdf'});
  }

  async function pdf(s,o) {
    const p = plan(s,o);
    if (p.count>100) throw Error('Oltre 100 pagine. Scegli pagina unica o un formato più grande.');
    const PDF = await library();
    const doc = PDF && new PDF({format:o.format,orientation:o.orientation,unit:'mm',compress:true});
    const images = [], title = s.map.title || 'Mappa';
    if (o.metadata) doc?.setProperties({title,creator:'Flow Map',subject:day()});
    const density = 8; // 203 dpi
    const c = canvas(p.w*density,p.h*density), ctx = c.getContext('2d');
    ctx.scale(density,density);
    try {
      for (let i=0;i<p.count;i++) {
        const col = i%p.cols, row = Math.floor(i/p.cols);
        const x = col*p.aw/p.unit, y = row*p.ah/p.unit;
        const w = Math.min(s.w-x,p.aw/p.unit), h = Math.min(s.h-y,p.ah/p.unit);
        frame(s.svg,s.x+x,s.y+y,w,h,p.unit*density);
        ctx.fillStyle = o.background === 'paper' ? '#f1f5fb' : 'white';
        ctx.fillRect(0,0,p.w,p.h);
        ctx.drawImage(await load(s.svg),10+(p.cols===1?(p.aw-w*p.unit)/2:0),
          p.top+(p.rows===1?(p.ah-h*p.unit)/2:0),w*p.unit,h*p.unit);
        ctx.fillStyle = '#172033';
        ctx.font = 'bold 5px sans-serif';
        if (o.includeTitle) ctx.fillText(title,10,14,p.aw);
        ctx.font = '3.2px sans-serif';
        if (o.metadata) ctx.fillText('Flow Map   ·   '+day()+'   ·   '+s.map.nodes.length+' nodi   ·   '+s.map.edges.length+' relazioni',10,p.h-6);
        if (p.count>1) ctx.fillText((i+1)+' / '+p.count,p.w-30,p.h-6);
        const jpeg = await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',.97));
        if (!jpeg) throw Error('Errore durante la creazione della pagina.');
        const bytes = new Uint8Array(await jpeg.arrayBuffer());
        if (doc) {
          if (i) doc.addPage(o.format,o.orientation);
          doc.addImage(bytes,'JPEG',0,0,p.w,p.h);
        } else images.push({bytes,width:c.width,height:c.height});
      }
      return doc ? doc.output('blob') : offlinePDF(p,images,o.metadata && title);
    } finally { c.width = 0; }
  }

  function download(blob,name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  }
  async function build(map,ext,options={}) {
    const o = {scale:2,background:'white',format:'A4',orientation:'landscape',
      pages:'single',includeTitle:true,metadata:true,...options};
    if (!['A3','A4'].includes(o.format)) o.format = 'A4';
    if (![1,2,3].includes(o.scale)) o.scale = 2;
    await document.fonts?.ready;
    const s = scene(map,o.background);
    if (ext==='pdf') return pdf(s,o);
    if (ext==='png') return png(s,o.scale);
    return new Blob([xml(s.svg)],{type:'image/svg+xml;charset=utf-8'});
  }
  async function save(map,ext,o) {
    const blob = await build(map,ext,o);
    download(blob,filename(map,ext));
    return blob;
  }
  App.export = {
    exportSVG:(map,o)=>save(map,'svg',o),
    exportPNG:(map,o)=>save(map,'png',o),
    exportPDF:(map,o)=>save(map,'pdf',o),
    build
  };

  const dialog = $('dialog'), status = dialog.querySelector('p'), preview = dialog.querySelector('img');
  const button = $('download');
  let ext, revision = 0, ready;
  function options() {
    return {scale:Number($('scale').value), background:$('background').value,
      pages:$('pages').value, format:$('paper').value, orientation:$('orientation').value,
      includeTitle:$('title').checked, metadata:$('meta').checked};
  }
  async function refresh() {
    const token = ++revision, id = $('source').value, o = options();
    ready = null;
    button.disabled = true;
    preview.removeAttribute('src');
    preview.style.visibility = 'hidden';
    status.textContent = 'Preparazione anteprima…';
    try {
      const map = App.workspace.find(id) || (id && await App.storage.loadMap(id));
      if (!map) throw Error('Mappa non disponibile. Attendi il salvataggio e riprova.');
      const copy = JSON.parse(JSON.stringify(map));
      await document.fonts?.ready;
      if (revision !== token) return;
      const s = scene(copy,o.background);
      const scale = ext==='png' ? o.scale : 1;
      const detail = ext==='pdf' ? 'Pagine previste: '+plan(s,o).count
        : s.w*scale+' × '+s.h*scale+' px';
      frame(s.svg,s.x,s.y,s.w,s.h,Math.min(2,1440/s.w,900/s.h));
      const img = await load(s.svg);
      if (revision !== token) return;
      preview.src = img.src;
      preview.style.visibility = 'visible';
      status.textContent = filename(copy,ext)+' · '+detail;
      ready = {copy,o};
      button.disabled = false;
    } catch (e) { if (token===revision) status.textContent = e.message; }
  }
  $('as').onchange = event => {
    ext = event.target.value.toLowerCase();
    if (!ext) return;
    event.target.value = '';
    dialog.querySelector('h2 span').textContent = ext.toUpperCase();
    dialog.querySelectorAll('[data-for]').forEach(label=>label.hidden = label.dataset.for!==ext);
    $('background').replaceChildren(new Option('Bianco','white'),ext==='pdf'
      ? new Option('Azzurro chiaro','paper') : new Option('Trasparente','transparent'));
    const list = $('source');
    list.replaceChildren();
    for (const map of App.state.maps) list.add(new Option(map.title,map.id,false,map.id===App.state.activeMapId));
    for (const [id,title] of App.sync.peerMaps()) {
      if (!App.workspace.find(id)) list.add(new Option(title+' · altra finestra, ultima copia salvata',id));
    }
    dialog.showModal();
    refresh();
  };
  dialog.onchange = refresh;
  dialog.onkeydown = e => e.stopPropagation();
  dialog.onclose = () => { revision++; ready = null; preview.removeAttribute('src'); };
  $('cancel').onclick = () => dialog.close();
  button.onclick = async () => {
    if (!ready) return;
    const {copy,o} = ready, token = revision, name = filename(copy,ext);
    button.disabled = true;
    status.textContent = 'Generazione del file…';
    try {
      const blob = await build(copy,ext,o);
      if (token!==revision || !dialog.open) return;
      download(blob,name);
      dialog.close();
    } catch (e) {
      if (token!==revision) return;
      status.textContent = e.message;
      button.disabled = false;
    }
  };
})(window.App);
