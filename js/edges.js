(function (App) {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  function create(source, target) {
    const m = App.nodes.active(); if (!m || !App.sync.canWrite(m.id) || source === target || !m.nodes.some(n => n.id === source) || !m.nodes.some(n => n.id === target)) return null;
    const edge = App.model.createEdge({source, target, relationType:'hierarchical', lineStyle:'solid'});
    if(App.nodes.change(map => map.edges.push(edge))===false)return null; App.editor.select('edge', edge.id, false); return edge;
  }
  function init() {
    const svg = document.getElementById('canvas'); let drag = null;
    svg.addEventListener('pointerdown', e => {
      const handle=e.target.closest('[data-handle]'), node=e.target.closest('[data-node-id]');
      if (svg.dataset.tool === 'pan' || e.target.closest('text') || !App.sync.canWrite(App.state.activeMapId) || (!handle && !(node && e.shiftKey)) || e.button !== 0) return;
      e.stopImmediatePropagation(); const id=handle ? handle.dataset.handle : node.dataset.nodeId, m=App.nodes.active(), source=m?.nodes.find(n=>n.id===id); if(!source) return;
      const line=document.createElementNS(NS,'line'); line.setAttribute('class','connection-preview'); const {w,h}=App.editor.dimensions(source), x=source.x+w/2, y=source.y+h/2; line.setAttribute('x1',x); line.setAttribute('y1',y); line.setAttribute('x2',x); line.setAttribute('y2',y); App.editor.getOverlay().appendChild(line);
      drag={id,pointer:e.pointerId,line,x:e.clientX,y:e.clientY,moved:false,handle:!!handle}; svg.setPointerCapture(e.pointerId);
    },true);
    svg.addEventListener('pointermove', e=>{ if(!drag||drag.pointer!==e.pointerId)return; e.stopImmediatePropagation(); drag.moved ||= Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>4; const p=App.editor.toWorld(e.clientX,e.clientY); drag.line.setAttribute('x2',p.x); drag.line.setAttribute('y2',p.y); },true);
    function end(e,cancel) { if(!drag||drag.pointer!==e.pointerId)return; e.stopImmediatePropagation(); const d=drag; drag=null; d.line.remove(); if(cancel)return; if(!d.moved && !d.handle) { App.editor.select('node',d.id,true); return; } const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-node-id]'); if(target) create(d.id,target.dataset.nodeId); }
    svg.addEventListener('pointerup',e=>end(e,false),true); svg.addEventListener('pointercancel',e=>end(e,true),true);
  }
  App.edges={create}; document.addEventListener('DOMContentLoaded',init);
})(window.App);
