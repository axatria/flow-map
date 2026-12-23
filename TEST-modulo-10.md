# Flow Map · Verifica manuale del modulo 10

Estrai lo ZIP, apri index.html e importa esempi/Reti.mappa con **Apri file**. Ripeti la procedura in Chrome, Firefox, Safari ed Edge.

1. Seleziona un nodo e ingrandisci la vista fino a nascondere parte della mappa. Apri **Esporta come → SVG**. L’anteprima deve includere tutti i nodi senza griglia, selezione o maniglie. Scarica e riapri il file nel browser. Verifica colori, testi, etichette e frecce. I font di sistema dipendono dal dispositivo.
2. Scegli **PNG** e prova 1×, 2× e 3×. Confronta le dimensioni in pixel con quelle indicate. A 2× verifica la nitidezza dei testi al 100%. Sovrapponi il PNG trasparente a un fondo colorato e ripeti con il bianco.
3. Per il **PDF**, distanzia i nodi di oltre 1.200 pixel. In A4 orizzontale con pagine automatiche controlla il numero di fogli indicato e la continuità tra pagine. Ripeti con A3 verticale e pagina unica. Disattiva titolo e metadati. Verifica il risultato anche senza rete. Le pagine contengono immagini a circa 203 dpi e la suddivisione può attraversare un nodo.
4. Con due mappe aperte seleziona quella inattiva nella finestra di esportazione. Verifica il titolo e la data del file. La scheda attiva, la selezione, lo zoom e le modifiche pendenti devono restare invariati. In una seconda finestra sullo stesso sito prova una mappa appena salvata e sincronizzata.
5. Con una mappa vuota verifica che il download sia disabilitato. Chiudi con Esc e riapri il menu. Prova anche Annulla durante la preparazione del PDF.

## Verifiche automatiche

Dalla cartella Flow Map esegui `node --test tests/*.cjs`. I cinque test del modulo coprono scala, coordinate, nomi, frecce, paginazione e struttura PDF locale. Anteprima, resa grafica, CDN e download richiedono un browser.

Per contenere l’uso di memoria, il PNG accetta fino a 16.777.216 pixel e 16.384 pixel per lato. Il PDF automatico accetta fino a 100 pagine. Per mappe più estese scegli SVG o PDF a pagina unica.
