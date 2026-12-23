# Flow Map

Editor di mappe concettuali in HTML, CSS e JavaScript. Puoi collegare concetti, cambiare disposizione, lavorare su più schede e presentare un ramo alla volta. I dati di lavoro restano nel browser. Conserva una copia .mappa sul dispositivo per trasferire o recuperare il lavoro.

## Pubblicazione su GitHub

Per caricare il progetto e renderlo disponibile online, segui [GUIDA-GITHUB.md](GUIDA-GITHUB.md). Apri la cartella `Flow Map` e carica il suo contenuto nella radice del repository.

## Avvio

### Telefono e tablet sulla rete di casa

Sul Mac fai doppio clic su **Avvia-Flow-Map-WiFi.command**. Collega il telefono alla stessa rete Wi-Fi e inquadra il QR che si apre in Safari sul Mac. In alternativa digita nel browser del telefono l’indirizzo HTTP mostrato dal Terminale. Una rete ospiti può impedire il collegamento tra dispositivi. Se cambi rete, riavvia il comando e usa il nuovo QR. Puoi usare questo comando anche mentre il server per il solo Mac è in esecuzione. Se macOS chiede il permesso di accettare connessioni in ingresso, è necessario consentirle per collegarsi. Lascia il Mac attivo e il Terminale aperto. Ctrl+C interrompe la condivisione.

Il comando condivide l'editor con la sottorete locale. Ogni browser ha il proprio archivio. Per passare una mappa dal Mac al telefono esporta il file .mappa, trasferiscilo e usa **File → Apri file**. Se cambia l'indirizzo del Mac, il browser potrebbe usare un archivio diverso. Salva il file sul telefono prima di cambiare rete.

### Solo Mac

Su Mac fai doppio clic su **Avvia-Flow-Map.command** nel Finder. Il file richiede Python 3 e apre Safari su http://127.0.0.1:8000/index.html. Lascia aperta la finestra del Terminale mentre lavori. Per fermare il server premi Ctrl+C. Se il server è già attivo, un altro doppio clic riapre la pagina.

Il primo avvio tramite server usa un archivio distinto da quello di una pagina aperta direttamente dal disco. Per trasferire le tue mappe, esporta un backup dalla vecchia scheda e importalo nella nuova con **File → Backup workspace**.

Estrai tutta la cartella e apri index.html con doppio clic (file://). Se il browser limita la memoria locale o lo scambio tra schede, avvia un server dalla cartella che contiene index.html con Python 3.

    python3 -m http.server 8000 --bind 127.0.0.1

Apri http://127.0.0.1:8000/ e usa sempre lo stesso indirizzo, porta e profilo per ritrovare il workspace. Ctrl+C arresta il server. Prima di cambiare indirizzo o cancellare i dati del browser esporta un backup. Non serve compilare il progetto.

## Prima mappa

1. Apri esempi/Reti.mappa con **Apri file**, oppure crea due nodi con doppio clic sullo spazio vuoto. Fai doppio clic su un nodo per modificarlo.
2. Trascina la maniglia dal primo nodo al secondo. Fai doppio clic sulla freccia per scrivere, premi Invio e trascina la scritta. Usa Inquadra per vedere tutta la mappa.
3. Crea una seconda mappa e passa da una scheda all’altra. Per trasferire nodi selezionali, copiali e incollali nella scheda di destinazione.
4. Su telefono e tablet tocca il titolo per passare a un’altra mappa. Usa la barra inferiore per aggiungere nodi e tabelle, gestire lo stile o inquadrare la mappa.
5. Trascina un nodo per spostarlo, trascina lo sfondo per scorrere e usa due dita per lo zoom. Fai doppio tocco sul nodo per modificarlo e tieni premuto per mostrare le azioni.
6. Tocca **Collega** e poi i due nodi. Se uno è già selezionato, tocca solo il secondo. Un tocco sullo sfondo annulla il collegamento.
5. Con **Presenta** avanza con le frecce o con uno scorrimento. Esc chiude la presentazione.

## File e recupero

- **Salva mappa** aggiorna la copia locale in IndexedDB e avvia il download di un file .mappa. Il salvataggio automatico non aggiorna un file già scaricato.
- **Esporta .mappa** genera il file modificabile. Scegli la destinazione se richiesto, altrimenti controlla i download. Ripeti dopo ogni modifica da conservare.
- Trascina il file sul canvas o usa **Apri file**. In caso di duplicato scegli Duplica, Sostituisci o sola lettura. Sostituisci cambia la versione aperta. Se il controllo di integrità fallisce, recupera una copia integra.
- **Backup workspace** esporta le schede e le preferenze in .mappa-workspace. Prima di ripristinare un backup salva quello corrente.
- **Esporta come** offre SVG vettoriale, PNG a scala variabile e PDF A4/A3. Il PDF usa una pagina salvo scelta esplicita di più fogli. Controlla l’anteprima e l’orientamento. Il PDF viene creato interamente sul dispositivo, con una pagina immagine per foglio.
- Due finestre dello stesso profilo e origine comunicano tramite BroadcastChannel o localStorage. Se la mappa è occupata, usa una copia per lavorare separatamente.

## Tastiera

| Comando | Azione |
| --- | --- |
| Esc | Chiudi o annulla |
| Tab, Maiusc+Tab | Passa tra i controlli |
| Frecce, Home, Fine | Naviga tra le schede o tra i nodi nel canvas |
| Maiusc+freccia, R | Seleziona più nodi, collega i due selezionati |
| Alt+freccia | Sposta la selezione |
| Pagina su/giù | Scorri le relazioni nel canvas |
| Invio, Maiusc+Invio | Modifica o conferma, vai a capo nel testo |
| +, −, 0 | Ingrandisci, riduci, inquadra |
| Ctrl+N, Ctrl+E, Ctrl+P | Nuovo nodo, PDF, presentazione |
| Ctrl+C/X/V, Ctrl+Z/Y | Copia, taglia, incolla, annulla, ripeti |

Su Mac prova anche ⌘. Se il browser intercetta una combinazione usa N, E o P con il focus sul canvas e nessun elemento selezionato oppure i pulsanti. Nelle impostazioni puoi regolare contrasto, caratteri, spaziatura e movimento.

## Struttura

- index.html contiene l’interfaccia e stabilisce l’ordine degli script.
- css/ raccoglie base, layout, componenti, presentazione, esportazione, accessibilità e touch.
- js/main.js, utils.js, events.js, state.js, model.js e storage.js gestiscono avvio, dati e persistenza.
- js/editor.js, nodes.js, edges.js e layouts.js gestiscono il disegno SVG.
- js/workspace.js, tabs.js, sync.js e fileio.js gestiscono schede e file.
- js/present.js, present-view.js, export.js, a11y.js, touch.js e compose.js gestiscono presentazione, esportazioni e interazione.
- js/tests.js coordina le prove nel browser con model.test.js e layouts.test.js. tests/ contiene i test Node e la prova di accessibilità nel browser.

## Test e contributi

Con Node recente esegui dalla cartella del progetto:

    node --test $(find tests -name "*.test.cjs" -print)

In un profilo di prova, con la pagina visibile e senza modifiche in corso, apri la console ed esegui:

    await App.tests.runAll()

La suite crea mappe temporanee, cambia scheda, prova IndexedDB, costruisce i file in memoria e tenta di eliminare le mappe di prova. Leggi la tabella e il campo ok. Per i test tra finestre segui TEST-modulo-7.md. Per la tastiera esegui tests/a11y.browser.js su un profilo vuoto separato perché modifica mappa e preferenze. L’esito appare nel titolo della pagina.

Per contribuire riproduci il problema con dati di esempio, modifica il modulo interessato e aggiungi un test di regressione. Mantieni compatibili i file esistenti, aggiorna CHANGELOG.md e indica nel contributo browser, passi, risultato atteso e osservato. Consulta REPORT.md per i controlli ancora aperti.

## Modulo 15 · Nodi e tabelle

- Premi **+** e scegli Nodo o Tabella. Sul telefono trovi entrambi i comandi in basso.
- Un clic seleziona il nodo. Digita per sostituirne il titolo e premi Invio per confermare oppure Esc per annullare. Con F2 modifichi il testo esistente.
- Il doppio clic o doppio tocco apre la finestra completa. La formattazione si applica al titolo intero. Le immagini PNG, JPEG e WebP vengono incorporate nella mappa con il lato maggiore fino a 1024 pixel.
- Trascina un angolo per ridimensionare. Le righe di testo determinano l’altezza minima. Nelle tabelle puoi modificare i contenuti e le dimensioni della griglia con un doppio clic.
- Dal menu Strumenti apri Impostazioni per cambiare tema o nascondere la minimappa. Usa Mappe aperte per gestire le schede.

## Modulo 16 · Più mappe aperte

Apri le mappe con File → Apri file nella stessa finestra di Flow Map. Passa da una mappa all'altra con le schede sopra il canvas. La scheda attiva scorre in vista e il pannello Mappe aperte permette di ritrovare le mappe fissate. Ogni mappa conserva fino a 100 operazioni durante la sessione. Chiudendo una mappa viene liberata la sua cronologia.

Per ripetere la prova di memoria su dati sintetici, dalla cartella del progetto esegui

    node --expose-gc tests/benchmark-maps.cjs

Per confrontare una versione precedente, aggiungi come ultimo argomento il percorso della sua cartella estratta. Usa lo stesso Node e lo stesso computer. La prova crea 12 mappe da 500 nodi e 499 collegamenti con una stringa immagine simulata per mappa. Alterna le schede a ogni modifica, misura l'incremento della memoria heap dopo 240 modifiche di testo e verifica i passaggi di annulla e ripeti. Il risultato varia con il gestore della memoria. Sono esclusi la memoria iniziale delle mappe, il disegno nel browser, le immagini decodificate e IndexedDB. I tempi comprendono solo il ciclo di modifica e cambio scheda nel modello.

Per eseguire le prove di regressione

    node --test tests/*.test.cjs

## Modulo 15 · Sicurezza dei dati

Questa estensione si applica al progetto fino al modulo 17. Il formato resta 1.0.
Il tema iniziale viene applicato da `js/theme-init.js`. I controlli di input, file e messaggi tra schede sono raccolti in `js/security.js`.
La CSP consente gli script della stessa origine e gli stili in linea usati per SVG, ridimensionamento e tema. Le immagini locali e gli URL data e blob servono alle anteprime e agli export. Le connessioni di rete dell'app sono disabilitate. I link si aprono solo su richiesta. Su GitHub Pages mantieni insieme index.html, js e css con percorsi relativi.

- Una mappa può contenere 3.000 nodi, 9.000 relazioni e 20.000 celle. Il limite per file è 32 MiB e un backup può avere fino a 10.000 nodi complessivi.
- Titoli mappa fino a 180 caratteri, testo del nodo fino a 8.192, note fino a 32.768, ricerca fino a 200. I link ammettono HTTP, HTTPS e mailto. Verifica la destinazione prima di aprirla.
- Le anomalie recuperabili producono una copia separata in sola lettura con rapporto. I file eccessivi, incompleti o con checksum errato vengono respinti. Conserva l’originale. FNV-1a serve a rilevare alterazioni accidentali e non dimostra l’autenticità del mittente.
- Usa un profilo di prova per i controlli manuali. Prima di pubblicare confronta i risultati con le prove riportate in [TEST-sicurezza.md](TEST-sicurezza.md).
