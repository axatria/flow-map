# Flow Map · Collaudo del modulo 13

20 dicembre 2026 · macOS · Node 26.1.0 · Accettazione ancora aperta

Il comando node --test tests/*.cjs ha superato 33 test su 33 in tre esecuzioni consecutive. I dieci casi interni del modello sono inclusi in un test aggregato. I test con simulazioni verificano la logica. L’interazione con i dispositivi richiede prove distinte.

| Criterio | Esito | Evidenza o prova residua |
| --- | --- | --- |
| Avvio senza compilazione | Parziale | Risorse locali presenti. Avvio interattivo da verificare |
| Modello e formato | Superato | 10 casi e apertura di esempi/Reti.mappa |
| Storage e ripristino | Parziale | Transazioni simulate, versioni, cancellazione selettiva e ripristino automatico superati. Resta IndexedDB reale |
| Editor e relazioni | Parziale | Logica di selezione e frecce verificata. Provare trascinamento, testo e note |
| Layout | Superato per la logica | Sei modalità e ciclo con misure simulate. Verificare i font reali |
| Multi-mappa | Parziale | Cronologie separate e scarto verificati in Node. Zoom e selezione da controllare nel browser |
| Sync | Parziale | BroadcastChannel e localStorage simulati superati. Ripetere in due finestre |
| Import/export modificabile | Parziale | Serializzazione e validazione superate. Verificare download, duplicato e riapertura |
| Backup | Parziale | Ripristino simulato di due schede, pin e preferenze. Backup alterato rifiutato |
| Presentazione | Parziale | Otto casi simulati inclusi timer, ordine, uscita e invarianza della mappa |
| PDF | Parziale | Generatore locale e paginazione verificati. Controllare stampa e CDN |
| PNG | Parziale | Scala e coordinate verificate. Aprire il file e controllare trasparenza |
| SVG | Parziale | Geometria verificata. Aprire il file e confrontare testo e frecce |
| Tastiera | Parziale | Quattro test di accessibilità inclusi focus sui campi e annunci. Verificare tutto il percorso con Tab e ritorno del focus |
| Screen reader | Aperto | Con VoiceOver o NVDA ascoltare nome del canvas, selezione, cambio scheda e guida |
| Smartphone | Aperto | Quattro prove sintetiche degli eventi puntatore superate. Nessun dispositivo o emulatore disponibile. Provare le due rotazioni e le gesture di TEST-modulo-12.md |
| Tablet e LIM | Aperto | Verificare pannelli, penna e controlli touch |
| 500 nodi in meno di 5 secondi | Aperto | 5,26 / 7,24 / 5,75 ms per sola decodifica e validazione Node di 500 nodi e 499 archi. Il test browser misura da importMapFile a due frame con 500 nodi SVG |
| Chrome | Aperto | Browser assente |
| Firefox | Aperto | Browser assente |
| Safari | Aperto | Avvio in timeout. WKWebView non ha restituito risultati utilizzabili |
| Edge | Aperto | Browser assente |
| Console senza errori | Aperto | Sintassi JS valida. Console reale da osservare anche durante export PDF con e senza rete |
| Guida e documentazione | Parziale | README e registro presenti. Verificare F1, scorrimento e chiusura |
| Revisione | Parziale | Sintassi JS, parentesi CSS, 85 ID univoci e risorse HTML controllati. Aggiornato commento obsoleto. Revisione semantica integrale ancora aperta |
| Non obiettivi | Parziale | Nessun account o backend applicativo individuato. jsPDF usa una CDN. Elenco originale integrale non reperito nella cartella o nella ricerca dei file |
| Percorso completo | Aperto | Eseguire la sequenza sotto in ciascun browser |

Il server locale ha ricevuto un errore di autorizzazione sulla porta. Il browser integrato ha rifiutato il protocollo file. La suite da console è disponibile ma non ha prodotto un esito verificabile in questa sessione.

## Secondo ciclo · 0.13.0-rc.2

Aggiunte 8 prove in tests/workflow.test.cjs e 4 in tests/touch.test.cjs. Tre hanno riprodotto errori prima delle correzioni. Le prove usano il codice applicativo con oggetti simulati per IndexedDB, finestre di dialogo, selettore di file e interfaccia touch.

- Dopo la chiusura di una bozza, Annulla poteva recuperare il titolo della sessione precedente. La chiusura ora azzera la cronologia della mappa. Le viste e le selezioni delle schede chiuse vengono rimosse dalla cache.
- Un ID come constructor poteva impedire la creazione dei metadati. Ora gli ID sono chiavi di un dizionario senza prototipo.
- Il cambio mappa poteva completare un doppio tocco o una relazione iniziati nella scheda precedente. Il cambio di mappa interrompe il gesto.
- README e guida ora indicano anche il download avviato da Salva mappa.

La sintassi di tutti gli script è valida. Il server locale resta bloccato anche su porta assegnata dal sistema. Le prove sintetiche non certificano la resa grafica, il lettore di schermo o il comportamento dei browser.

## Procedura per chiudere il collaudo

1. Registrare versione del browser, sistema e dispositivo. In un profilo di prova aprire l’app, mostrare la console, eseguire await App.tests.runAll() tre volte a scheda visibile e annotare i tre tempi. Verificare che ogni apertura sia sotto 5000 ms.
2. Con la sola tastiera creare due nodi, modificarli, collegarli, annullare e ripetere. Aprire guida e impostazioni, uscire con Esc e controllare il focus. Ripetere con lettore di schermo.
3. Aprire una seconda mappa, copiare il ramo, salvare e ricaricare. Eseguire la prova di conflitto tra finestre di TEST-modulo-7.md.
4. Esportare e riaprire la mappa, provare una copia alterata e verificare che la versione valida resti intatta. Ripristinare un backup separato.
5. Presentare, uscire e confrontare i dati. Aprire PDF, PNG e SVG scaricati. Controllare tagli, bordi e testi. Registrare eventuali errori di console.
6. Ripetere i flussi touch su smartphone reale o emulato, anche in orizzontale. Allegare gli esiti prima dell’approvazione.
