(function (App) {
  'use strict';
  /*
   * Stato in memoria:
   * maps: elenco delle mappe aperte (inizialmente vuoto).
   * activeMapId: ID della mappa attiva, oppure null.
   * preferences: impostazioni utente; theme = system, light o dark.
   * Il formato dei file è definito in model.js.
   */
  App.state = { get settings() { return this.preferences; }, maps: [], activeMapId: null, preferences: { theme: 'light' } };
  App.stateStore = {
    get: function () { return App.state; },
    set: function (patch) {
      if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new TypeError('Lo stato deve essere un oggetto.');
      Object.assign(App.state, patch);
      return App.state;
    },
    getPreference: function (key) { return App.state.preferences[key]; },
    setPreference: function (key, value) { App.state.preferences[key] = value; return value; }
  };
})(window.App);
