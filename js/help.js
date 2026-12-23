(function (App) {
  'use strict';
  // Il pulsante e F1 condividono la gestione del dialogo in a11y.js.
  const dialog = document.getElementById('help');
  const region = dialog.querySelector('[role=region]');
  region.setAttribute('aria-label', 'Primi passi e scorciatoie');
  const steps = document.createElement('section');
  steps.innerHTML = `
    <h3>La prima mappa</h3>
    <p>Fai doppio clic sullo spazio vuoto o premi Nuovo nodo. Fai doppio clic sul nodo per scrivere. Trascina la maniglia verso un secondo nodo per collegarli.</p>
    <p>Su telefono tocca due volte per modificare. Per collegare due nodi seleziona il primo, tocca Relazione e poi il secondo. Usa due dita per lo zoom.</p>
    <h3>Conserva e riapri</h3>
    <p>Salva mappa aggiorna il browser e scarica una copia .mappa. Esporta .mappa crea una copia modificabile sul dispositivo. Trascinala sul canvas o usa Apri file. Se è già aperta, scegli Duplica per mantenere entrambe le versioni.</p>
    <h3>Presenta e condividi</h3>
    <p>Scegli Presenta, usa le frecce per avanzare e premi Esc per uscire. In Esporta come scegli PDF per la stampa, PNG per un’immagine o SVG per la grafica vettoriale.</p>
    <h3>Scorciatoie</h3>`;
  region.prepend(steps);
  dialog.addEventListener('close', () => { region.scrollTop = 0; });
  App.help = { open() { if (!dialog.open) dialog.showModal(); } };
})(window.App);
