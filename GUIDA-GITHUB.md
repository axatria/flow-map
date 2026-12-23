# Pubblicare Flow Map su GitHub

Questa guida usa il sito GitHub: non occorre installare Git. La cartella da caricare è **Flow Map**, quella che contiene `index.html`. Il file ZIP del modulo 17 è una copia di riserva e non va caricato come sito.

## 1. Crea il repository

1. Accedi a [GitHub](https://github.com/) o crea un account e verifica il tuo indirizzo email.
2. In alto a destra premi **+ → New repository**.
3. Inserisci `flow-map` come nome e, se vuoi, una descrizione.
4. Seleziona **Public** se desideri condividere il codice e usare GitHub Pages con GitHub Free. Un repository pubblico rende visibili i file a chiunque.
5. Non selezionare la creazione automatica di README, .gitignore o licenza: questi file si gestiscono nel progetto. Premi **Create repository**.

## 2. Carica i file

1. Nella pagina del repository vuoto seleziona **uploading an existing file**. Se il repository contiene già file, seleziona **Add file → Upload files**.
2. Nel Finder apri la cartella **Flow Map**, seleziona **il suo contenuto** e trascinalo nell’area di caricamento, mantenendo le cartelle `css`, `js`, `tests` ed `esempi` con i loro file. Non caricare la cartella esterna come sottocartella: `index.html` deve trovarsi nella radice del repository, accanto a `README.md`.
3. Controlla l’elenco dei file: devono comparire i file dentro ogni cartella. Inserisci come messaggio `Prima pubblicazione di Flow Map` e premi **Commit changes**.
4. Nella pagina principale verifica che `index.html`, `css` e `js` siano visibili al primo livello. Se il browser non carica le cartelle, carica i file anche in più passaggi mantenendo la struttura.

Su macOS i file con nome che inizia con un punto, come `.gitignore`, possono essere nascosti nel Finder: premi **⌘ Maiusc .** per mostrarli. `.gitignore` è utile per gli aggiornamenti con Git, ma non è necessario al funzionamento del sito.

## 3. Attiva il sito con GitHub Pages

1. Nel repository apri **Settings → Pages**.
2. In **Build and deployment**, seleziona **Deploy from a branch**.
3. In **Branch**, scegli `main` e `/ (root)`, quindi premi **Save**.
4. Attendi qualche minuto e ricarica la pagina. GitHub mostrerà il collegamento al sito; normalmente sarà `https://NOMEUTENTE.github.io/flow-map/`, sostituendo `NOMEUTENTE` con il tuo nome GitHub e rispettando il nome del repository.
5. Apri il collegamento su computer e telefono. Il sito è pubblico; sul telefono basta il collegamento a Internet, senza lasciare acceso il Mac. La pubblicazione può richiedere fino a circa 10 minuti.

Se non compare, controlla **Actions** e **Settings → Pages**, verifica che il repository sia pubblico e che `index.html` sia nella radice. Consulta la [guida ufficiale GitHub Pages](https://docs.github.com/en/pages/quickstart).

## 4. Aggiorna il progetto

Dopo una modifica, torna nel repository e usa **Add file → Upload files** per caricare i file modificati nelle stesse posizioni, quindi conferma con **Commit changes**. Per aggiornare un file dentro una cartella, apri prima quella cartella nel repository. Attendi che Pages pubblichi le modifiche e aggiorna la pagina del sito.

## Mappe, privacy e licenza

Le mappe salvate nel browser locale non vengono trasferite automaticamente sul sito: prima esporta un file `.mappa` o un backup del workspace, poi aprilo nell’indirizzo online. Browser e dispositivi conservano archivi separati; esporta regolarmente una copia dei tuoi lavori. Il codice e tutti i file caricati in un repository pubblico sono visibili: non caricare mappe personali, password o chiavi. Il progetto non contiene una licenza scelta dal proprietario; aggiungine una solo dopo aver deciso le condizioni di utilizzo e verificato i diritti sui materiali inclusi.

Documentazione ufficiale: [caricare file](https://docs.github.com/en/repositories/working-with-files/managing-files/adding-a-file-to-a-repository) · [configurare GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).
