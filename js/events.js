(function (App) {
  'use strict';
  const listeners = new Map();
  App.bus = {
    on: function (event, handler) {
      if (typeof handler !== 'function') throw new TypeError('Il listener deve essere una funzione.');
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(handler);
      return function () { App.bus.off(event, handler); };
    },
    off: function (event, handler) {
      const handlers = listeners.get(event);
      if (!handlers) return;
      handlers.delete(handler);
      if (handlers.size === 0) listeners.delete(event);
    },
    emit: function (event, ...args) {
      const handlers = listeners.get(event);
      if (handlers) Array.from(handlers).forEach(function (handler) { handler(...args); });
    }
  };
})(window.App);
