# Flow Map · Prova manuale del modulo 7

Usa una mappa di prova e due schede dello stesso profilo del browser. Servi la cartella Flow Map tramite HTTP. Se hai Python 3, apri il terminale nella cartella ed esegui `python3 -m http.server 8000 --bind 127.0.0.1`. Apri [Flow Map](http://127.0.0.1:8000/index.html). L’apertura diretta da disco può isolare le schede.

1. In A crea una mappa e aggiungi un nodo. Aspetta un secondo. Apri lo stesso indirizzo in B. Se necessario, seleziona la mappa in «Mappe aperte in altre schede».
2. Controlla la presenza della mappa nella barra laterale di entrambe. In B deve apparire «Aperta in un'altra scheda — modalità sola lettura». Prova doppio clic, trascinamento, incolla, rinomina e layout. Il contenuto deve restare invariato. Zoom e selezione devono funzionare.
3. In A modifica il testo del nodo e premi Invio. Spostalo e aggiungi un secondo nodo. B deve aggiornarsi dopo ogni operazione senza ricaricare la pagina.
4. In B premi «Forza modifica». Solo B deve poter scrivere. Cambia il titolo in B e controlla che A si aggiorni.
5. Per simulare una modifica tardiva in modo ripetibile, nella console di A, solo sulla mappa di prova, esegui il codice qui sotto. Verifica che B conservi il titolo originale e A mostri il conflitto.
6. In A scegli «Duplica mappa». La copia deve avere un ID diverso e il titolo «Bozza locale (copia)». Torna all’originale, ripeti la simulazione e scegli «Ricarica dall'ultima versione». Il titolo deve tornare uguale a quello in B.
7. Chiudi la mappa originale in B con la × della mappa, salvandola se richiesto. A deve ottenere la scrittura. Chiudi tutte le schede di prova e ripeti con [fallback storage](http://127.0.0.1:8000/index.html?sync=storage) in entrambe. Controlla il trasporto con `App.sync.transport`.

```js
(() => {
  const m = App.nodes.active();
  if (App.sync.canWrite(m.id)) throw new Error('Usa la scheda in sola lettura');
  m.title = 'Bozza locale';
  App.bus.emit('map:changed', m);
})();
```

## Verifica automatica

Dalla cartella Flow Map esegui `node tests/sync.test.cjs` con Node 22 o successivo. Il test usa contesti JavaScript isolati e BroadcastChannel di Node. Simula DOM, transazioni dell’archivio ed eventi storage.

## Comportamento

Le mappe sincronizzate sono registrate in IndexedDB a ogni modifica confermata. Il pallino indica modifiche rispetto al file esportato. Il canale trasmette gli avvisi e le schede leggono la versione confermata dall’archivio condiviso. Dopo una chiusura anomala il blocco scade in 90 secondi, con controllo periodico ogni 20 secondi. Si può usare «Forza modifica» anche prima della scadenza.
