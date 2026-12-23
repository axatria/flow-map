(function (App) {
  'use strict';
  let session = null;
  const byId = id => document.getElementById(id);
  const number = n => String(n.order ?? '').trim() && Number.isFinite(Number(n.order)) ? Number(n.order) : Infinity;

  function visitOrder(map, custom = false) {
    // A parità di ordine resta stabile la posizione nell'elenco della mappa.
    const sorted = [...map.nodes].sort((a, b) => number(a) - number(b)).map(n => n.id);
    const children = new Map(sorted.map(id => [id, []])), incoming = new Set();
    for (const e of map.edges || []) {
      const kind = e.relationType ?? e.type;
      if (!['hierarchical', 'gerarchica', 'directed', undefined].includes(kind)) continue;
      if (!children.has(e.source) || !children.has(e.target) || e.source === e.target) continue;
      children.get(e.source).push(e.target);
      incoming.add(e.target);
    }
    const rank = new Map(sorted.map((id, i) => [id, i]));
    const queue = sorted.filter(id => !incoming.has(id)), seen = new Set(queue);
    let cursor = 0;
    function traverse() {
      while (cursor < queue.length) {
        const branch = children.get(queue[cursor++]).sort((a, b) => rank.get(a) - rank.get(b));
        for (const id of branch) if (!seen.has(id)) { seen.add(id); queue.push(id); }
      }
    }
    traverse();
    // Una componente senza radice può contenere un ciclo.
    for (const seed of sorted) {
      if (seen.has(seed)) continue;
      seen.add(seed);
      queue.push(seed);
      traverse();
    }
    if (!custom) return queue;
    const explicit = new Set(map.nodes.filter(n => number(n) !== Infinity).map(n => n.id));
    return sorted.filter(id => explicit.has(id)).concat(queue.filter(id => !explicit.has(id)));
  }

  async function fullscreen(s) {
    const html = document.documentElement;
    if (document.fullscreenElement || !html.requestFullscreen) return;
    s.ownsScreen = true;
    try {
      await html.requestFullscreen();
      if (!session && document.fullscreenElement === html) await document.exitFullscreen();
    } catch { s.ownsScreen = false; } // La finestra modale occupa già l'area disponibile.
  }

  function end() {
    if (!session) return;
    const s = session;
    session = null;
    s.controller.abort();
    s.timer.stop();
    s.view.clear();
    s.root.close();
    if (s.ownsScreen && document.fullscreenElement === document.documentElement) {
      document.exitFullscreen()?.catch(() => {});
    }
    byId('present-start').focus({ preventScroll: true });
  }

  function start() {
    if (session) return;
    const active = App.workspace.find(App.state.activeMapId);
    if (!active) { alert('Apri una mappa prima di avviare la presentazione.'); return; }
    const map = App.utils.deepClone(active), root = byId('presentation');
    const controller = new AbortController(), { signal } = controller;
    root.showModal();
    const view = App.presentView.mount(root, map), { buttons, notes, svg } = view;
    const timer = App.presentView.clock(root.querySelector('.present-timer'));
    const s = session = { root, view, timer, controller, ownsScreen: false };
    let order = visitOrder(map), index = 0, hide = false, custom = false;
    notes.hidden = true;
    for (const b of Object.values(buttons)) if (b.hasAttribute('aria-pressed')) b.setAttribute('aria-pressed', 'false');

    function go(i) {
      const focusNode = svg.contains(document.activeElement);
      const focusButton = document.activeElement;
      index = Math.max(0, Math.min(i, order.length - 1));
      view.render(order, index, hide);
      if (focusNode) svg.querySelector('.editor-node.present-current')?.focus({ preventScroll: true });
      if (focusButton?.disabled) (buttons.next.disabled ? buttons.prev : buttons.next).focus();
    }
    const move = delta => go(index + delta);
    const actions = {
      prev: () => move(-1), next: () => move(1), exit: end,
      hide() { hide = !hide; go(index); return hide; },
      order() { custom = !custom; order = visitOrder(map, custom); go(0); return custom; },
      notes() { notes.hidden = !notes.hidden; return !notes.hidden; },
      timer: timer.toggle
    };
    for (const [name, button] of Object.entries(buttons)) {
      button.addEventListener('click', () => {
        const pressed = actions[name]();
        if (typeof pressed === 'boolean') button.setAttribute('aria-pressed', String(pressed));
      }, { signal });
    }
    App.presentView.navigation(svg, move, id => {
      const i = order.indexOf(id);
      if (i >= 0) go(i);
    }, signal);
    const shortcuts = { r: 'hide', n: 'notes', t: 'timer' };
    document.addEventListener('keydown', e => {
      // Evita che le scorciatoie globali dell'editor modifichino la mappa.
      e.stopImmediatePropagation();
      if (e.key === 'Escape') { e.preventDefault(); end(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (['arrowright', 'arrowdown', 'pagedown'].includes(key)) move(1);
      else if (['arrowleft', 'arrowup', 'pageup'].includes(key)) move(-1);
      else if (key === 'home') go(0);
      else if (key === 'end') go(order.length - 1);
      else if (Object.hasOwn(shortcuts, key)) { if (!e.repeat) buttons[shortcuts[key]].click(); }
      else if (key === ' ' && !e.target.closest?.('button')) move(e.shiftKey ? -1 : 1);
      else return;
      e.preventDefault();
    }, { capture: true, signal });
    root.addEventListener('cancel', e => { e.preventDefault(); end(); }, { signal });
    root.addEventListener('close', () => { if (!root.open) end(); }, { signal });
    document.addEventListener('fullscreenchange', () => {
      if (s.ownsScreen && !document.fullscreenElement) end();
    }, { signal });
    go(0);
    (buttons.next.disabled ? buttons.exit : buttons.next).focus();
    fullscreen(s);
  }

  document.addEventListener('DOMContentLoaded', () => byId('present-start').addEventListener('click', start));
  App.present = { start, end, visitOrder };
})(window.App);
