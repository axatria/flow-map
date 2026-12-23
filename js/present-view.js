(function (App) {
  'use strict';

  // L'editor rimane intatto, anche se una sincronizzazione lo ridisegna durante la visita.
  function snapshot(canvas) {
    const svg = canvas.cloneNode(true);
    svg.removeAttribute('id');
    for (const attr of ['aria-activedescendant','aria-describedby','role','tabindex']) svg.removeAttribute(attr);
    svg.querySelectorAll('[aria-pressed]').forEach(el => el.removeAttribute('aria-pressed'));
    svg.setAttribute('aria-label', 'Mappa in presentazione');
    svg.querySelectorAll('#grid, #overlay, #grid-pattern, .corner,.node-handle, .edge-hit').forEach(el => el.remove());
    const viewport = svg.querySelector('#viewport');
    viewport.removeAttribute('transform');
    svg.querySelectorAll('[id]').forEach(el => { el.id = 'present-' + el.id; });
    for (const attr of ['marker-start', 'marker-end']) {
      svg.querySelectorAll('[' + attr + ']').forEach(el => {
        el.setAttribute(attr, el.getAttribute(attr).replace('url(#editor-', 'url(#present-editor-'));
      });
    }
    svg.querySelectorAll('.is-selected, .is-search-match').forEach(el => el.classList.remove('is-selected', 'is-search-match'));
    svg.querySelectorAll('[data-edge-id]').forEach(el => {
      el.removeAttribute('tabindex');
      el.setAttribute('role', 'img');
    });
    return { svg, viewport };
  }

  function mount(root, map) {
    const stage = root.querySelector('.present-stage');
    const { svg, viewport } = snapshot(document.getElementById('canvas'));
    stage.replaceChildren(svg);
    const box = viewport.getBBox();
    const pad = 48;
    svg.setAttribute('viewBox', box.width && box.height
      ? [box.x - pad, box.y - pad, box.width + 2 * pad, box.height + 2 * pad].join(' ')
      : '0 0 800 600');
    const nodes = new Map(map.nodes.map(n => [n.id, n]));
    const edges = new Map(map.edges.map(e => [e.id, e]));
    const items = [...svg.querySelectorAll('[data-node-id]')];
    const lines = [...svg.querySelectorAll('[data-edge-id]')];
    const label = root.querySelector('.present-label strong');
    const count = root.querySelector('.present-label span');
    const notes = root.querySelector('.present-notes');
    const noteText = notes.querySelector('p');
    const controls = root.querySelector('.present-controls');
    const buttons = Object.fromEntries([...controls.querySelectorAll('[data-action]')].map(b => [b.dataset.action, b]));

    function highlight(el, visited, current, hide) {
      el.classList.toggle('present-future', !visited);
      el.classList.toggle('present-hidden', !visited && hide);
      el.classList.toggle('present-current', current);
    }
    function render(order, index, hide) {
      const current = nodes.get(order[index]);
      const reached = new Set(order.slice(0, index + 1));
      for (const el of items) {
        const id = el.dataset.nodeId, active = current?.id === id;
        highlight(el, reached.has(id), active, hide);
        el.setAttribute('aria-current', String(active));
        el.setAttribute('tabindex', active ? '0' : '-1');
      }
      for (const el of lines) {
        const e = edges.get(el.dataset.edgeId);
        const reachedBoth = e && reached.has(e.source) && reached.has(e.target);
        highlight(el, reachedBoth, !!reachedBoth && (e.source === current?.id || e.target === current?.id), hide);
      }
      count.textContent = current ? (index + 1) + ' / ' + order.length : '';
      label.textContent = current ? current.text || 'Nodo senza titolo' : 'La mappa non contiene nodi';
      label.title = label.textContent;
      noteText.textContent = String(current?.notes ?? current?.note ?? '').trim() || 'Nessuna nota per questo nodo.';
      notes.scrollTop = 0;
      buttons.prev.disabled = index <= 0;
      buttons.next.disabled = index >= order.length - 1;
      buttons.hide.disabled = order.length < 2;
      buttons.order.disabled = order.length < 2 || !map.nodes.some(n => String(n.order ?? '').trim() && Number.isFinite(Number(n.order)));
      controls.style.setProperty('--progress', (order.length ? 100 * (index + 1) / order.length : 0) + '%');
    }
    return { svg, buttons, notes, render, clear: () => stage.replaceChildren() };
  }

  function clock(el) {
    let elapsed = 0, since = 0, interval = null;
    function tick() {
      const seconds = Math.floor((elapsed + performance.now() - since) / 1000);
      el.textContent = [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
    }
    function stop() {
      if (interval !== null) elapsed += performance.now() - since;
      clearInterval(interval);
      interval = null;
      el.hidden = true;
    }
    function toggle() {
      if (interval !== null) { stop(); return false; }
      since = performance.now();
      tick();
      el.hidden = false;
      interval = setInterval(tick, 250);
      return true;
    }
    return { toggle, stop };
  }

  function navigation(svg, move, jump, signal) {
    let touch = null, swiped = false;
    svg.addEventListener('pointerdown', e => {
      swiped = false;
      touch = e.pointerType === 'touch' && e.isPrimary
        ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
    }, { signal });
    svg.addEventListener('pointercancel', () => { touch = null; }, { signal });
    svg.addEventListener('pointerup', e => {
      if (!touch || touch.id !== e.pointerId) return;
      const dx = e.clientX - touch.x, dy = e.clientY - touch.y;
      touch = null;
      if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.25) {
        swiped = true;
        move(dx < 0 ? 1 : -1);
      }
    }, { signal });
    svg.addEventListener('click', e => {
      const node = e.target.closest('[data-node-id]');
      if (!swiped && node && !node.classList.contains('present-hidden')) jump(node.dataset.nodeId);
    }, { signal });
  }
  App.presentView = { mount, clock, navigation };
})(window.App);
