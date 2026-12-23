(function (App) {
  'use strict';
  App.utils = {
    uuid: function () {
      if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
      // Identificatore di ripiego per ambienti privi di randomUUID; non per sicurezza.
      return 'map-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2) + '-' + Math.random().toString(36).slice(2);
    },
    debounce: function (fn, delay) {
      let timer;
      return function (...args) {
        const context = this;
        clearTimeout(timer);
        timer = setTimeout(function () { fn.apply(context, args); }, delay);
      };
    },
    throttle: function (fn, delay) {
      let last = 0;
      let called = false;
      return function (...args) {
        const now = Date.now();
        if (!called || now - last >= delay) { called = true; last = now; return fn.apply(this, args); }
      };
    },
    deepClone: function (value) {
      if (typeof structuredClone === 'function') return structuredClone(value);
      // Ripiego per dati JSON; tipi speciali e riferimenti circolari non sono supportati.
      return JSON.parse(JSON.stringify(value));
    },
    formatDate: function (value) { return new Intl.DateTimeFormat('it-IT', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)); },
    downloadBlob: function (blob, filename) {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    },
    readFileAsText: function (file) {
      return new Promise(function (resolve, reject) {
        const reader = new FileReader();
        reader.onload = function () { resolve(reader.result); };
        reader.onerror = function () { reject(reader.error || new Error('Impossibile leggere il file.')); };
        reader.onabort = function () { reject(new Error('Lettura del file annullata.')); };
        reader.readAsText(file, 'UTF-8');
      });
    }
  };
})(window.App);
