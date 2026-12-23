# Flow Map · Modulo 11 · Accessibilità

Apri index.html in un browser con archiviazione locale abilitata. Usa una mappa di prova. Su macOS abilita la navigazione da tastiera tra tutti i controlli.

## Prova manuale

1. Premi Tab, poi Invio sul collegamento “Vai alla mappa”. Verifica il contorno del canvas. Tab e Maiusc+Tab devono permettere di entrare e uscire senza blocchi.
2. Premi N, Invio, scrivi “Reti” e conferma con Invio. Sposta il nodo con Alt+←. Crea “LAN” con N e Invio. Con Home torna al primo nodo. Premi Invio, scrivi un altro nome e annulla con Esc. Deve restare “Reti”.
3. Usa Maiusc+→ per aggiungere “LAN”, poi R per collegare i nodi. Pagina giù seleziona la relazione. Invio permette di darle un nome. Prova +, − e 0. Esc azzera la selezione.
4. Crea una seconda mappa. Con Tab raggiungi la scheda attiva e usa ← e →. Verifica che il focus resti sulle schede. Canc chiude la scheda, Esc annulla se compare una richiesta di salvataggio.
5. Con VoiceOver o NVDA attivo, ripeti i passaggi precedenti in modalità interazione. Verifica a voce istruzioni del canvas, nomi, selezione, relazione e titolo della scheda. Premi Esc e poi R senza selezione. Deve essere annunciato il suggerimento per selezionare due nodi.
6. Apri Impostazioni. Prova ciascun carattere, dimensione e spaziatura. Verifica menu, dialoghi, pannelli e nodi. Il carattere per dislessia usa OpenDyslexic se installato, altrimenti Comic Sans MS, Verdana o il sans-serif di sistema. Per ingrandire la mappa usa lo zoom del canvas.
7. Assegna colori diversi ai nodi e attiva la palette. I colori identici devono restare raggruppati. La palette riutilizza cinque tinte. Attiva il contrasto e controlla sfondo nero, testo bianco e selezione gialla. Disattivalo per rivedere la palette.
8. Attiva Riduci animazioni e applica un layout. Ripeti con la preferenza di sistema attiva e l’opzione locale disattivata. Il layout deve cambiare senza transizioni in entrambi i casi.
9. Ricarica nella stessa origine e verifica le sei preferenze. Prova anche l’importazione di un backup. Controlla che la scelta dei colori originali della mappa sia intatta.
10. Apri F1, scorri la guida e chiudila con Esc. Prova Ctrl+N, Ctrl+E e Ctrl+P. Se intercettati dal browser, usa N, E e P nel canvas. Controlla anche al 200% di zoom del browser e con finestra stretta.

## Test automatici

Dalla cartella del progetto esegui `node --test tests/*.cjs`. I test di accessibilità simulano il DOM e gli eventi. La prova vocale e il controllo del contrasto effettivo richiedono un browser.

Per la prova aggiuntiva in un profilo temporaneo vuoto, apri una copia di index.html e, quando la mappa è modificabile, esegui il contenuto di tests/a11y.browser.js nella console. Il titolo della pagina riporta PASS oppure FAIL. Lo script crea dati e cambia preferenze nel profilo di prova.
