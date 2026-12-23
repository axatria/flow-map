# Flow Map · Modalità presentazione

Estrai tutta la cartella, apri `index.html` in un browser aggiornato e scegli **Apri file**. Seleziona `esempi/Reti.mappa` e premi **Presenta**. Puoi usare anche una tua mappa. Se il browser rifiuta lo schermo intero, la presentazione occupa la finestra.

## Prova guidata

1. **Percorso per livelli**. Parti da *Reti di computer*. Premi due volte **Avanti**. Dovresti vedere prima *LAN* e poi *WAN*. Il contatore indica 3 / 5. Il bordo evidenzia il nodo corrente e i rami già percorsi restano visibili.
2. **Percorso personalizzato**. Premi **Ordine**. La visita ricomincia dal primo nodo numerato. Dopo *LAN* apparirà *Rete della scuola*, seguita da *WAN* e *Sedi distanti*. Disattiva **Ordine** per tornare alla visita per livelli. Per definire il percorso, imposta il campo **Ordine** dei nodi nell’editor. I nodi senza numero seguono quelli numerati. Il comando è disabilitato se nessun nodo è numerato.
3. **Rami**. Premi **R** per nascondere i nodi futuri. Avanza e torna indietro. Ogni collegamento deve apparire quando entrambi i nodi sono stati raggiunti e sparire quando uno torna nascosto. Premi di nuovo **R** e fai clic su un nodo per raggiungerlo.
4. **Note**. Premi **N** e cambia nodo. Il testo deve aggiornarsi. Le note sono visibili a chiunque guardi lo schermo condiviso. Premi di nuovo **N** prima di proiettare se sono riservate.
5. **Timer**. Premi **T** e attendi qualche secondo. Premi di nuovo **T** per sospendere il conteggio e nasconderlo. Alla riattivazione il conteggio deve riprendere dal tempo trascorso. Una nuova sessione riparte da zero.
6. **Uscita**. Premi **Esc** o **Esci**. Confronta zoom, posizione, selezione e indicatore delle modifiche con quelli precedenti. Ripeti dopo avere selezionato un nodo e attivato la ricerca nell’editor. In presentazione non devono comparire maniglie, selezioni o risultati di ricerca.
7. **Dispositivi**. Prova le frecce e Pagina su/giù con la tastiera o un telecomando. Inizio e Fine raggiungono il primo e l’ultimo nodo. Su touch, scorri a sinistra per avanzare e a destra per tornare. Un singolo gesto deve spostarti di un solo passo. Su telefono controlla anche le note in verticale e in orizzontale.
8. **Accessibilità**. Con Tab e Maiusc+Tab verifica che i pannelli dell’editor restino fuori dalla navigazione. Con Invio o Spazio attiva il comando selezionato. All’uscita il focus torna a **Presenta**.

## Verifiche automatiche

Dalla cartella del progetto, con Node.js 26, esegui `node --test tests/*.cjs`. Non occorrono pacchetti aggiuntivi. L’app funziona senza Node.js.

I test usano una simulazione del documento, degli eventi touch e dello schermo intero. Grafica, comportamento del browser, proiettore e telecomando fisico richiedono le prove manuali.
