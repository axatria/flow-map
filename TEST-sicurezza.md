# Verifica prima di aggiornare GitHub Pages

Usa un profilo di prova senza mappe personali. Estrai l'intera cartella e apri index.html. Conserva la versione precedente finché le verifiche non sono concluse.

1. Controlla che l’editor appaia anche senza Internet. Alterna tema chiaro e scuro, ricarica e verifica che la preferenza sia conservata se il browser consente lo spazio locale.
2. Apri esempi/Reti.mappa. Crea una seconda mappa, aggiungi due nodi e collegali. Scrivi un titolo, modificalo e prova Annulla e Ripeti. Verifica che la prima scheda sia rimasta invariata.
3. Incolla nel titolo il testo `<b>Prova</b>`. Deve restare testo visibile. Aggiungi una nota, un'immagine PNG e una tabella. Verifica Ctrl+A o ⌘A nell’editor e la ricerca con parentesi e asterischi.
4. Nel campo link prova un indirizzo file locale. La conferma deve essere bloccata. Prova poi https://example.com e verifica che l’apertura avvenga solo con il pulsante.
5. Esporta la mappa, riaprila con Duplica, controlla testo, note e collegamenti. Esporta e ripristina un backup. Su una copia del file cambia una lettera del titolo senza correggere il checksum e verifica il rifiuto senza variazioni alla mappa aperta.
6. Esporta SVG, PNG e PDF. Apri i file e verifica testo e immagini. Avvia Presenta, usa le frecce e poi Esc. Controlla Tab, contrasto, rotazione e zoom a due dita su un dispositivo touch.
7. Nella console del profilo di prova esegui separatamente `await App.security.testAll()` e `await App.tests.runAll()`. Entrambe devono restituire `ok: true`, senza errori CSP. La seconda crea e rimuove mappe di prova. Tieni la pagina visibile.
8. Se un controllo fallisce, conserva il sito attuale e annota il browser e il passaggio. Per ripetere i test automatici con Node recente usa `node --test tests/*.test.cjs` e `node --expose-gc tests/benchmark-maps.cjs`.

## Caricamento manuale

Sul repository axatria/flow-map, usa Add file → Upload files. Carica insieme il contenuto estratto, con index.html alla radice e le sottocartelle intatte. Escludi lo ZIP e qualsiasi mappa personale. Scegli un nuovo ramo, ad esempio security/input-hardening, per controllare le differenze prima di integrare su main. Dopo l’integrazione verifica Pages, ricarica la pagina e ripeti l’apertura della mappa di esempio.
