# FreeHub 🎮📱📖

Condividi **giochi**, **app** e **libri digitali**: gli altri li trovano, li installano (o li leggono nel browser) e interagiscono con like, commenti e «Segui». Gratis e open source.

> **Stato: progetto COMPLETO — tutte le 6 fasi attive.** Fase 6 («Extra»): feed «Per te» che impara da ciò che apri e scarichi, statistiche per gli sviluppatori, notifiche con campanella, scansione antivirus ClamAV opzionale. Le fasi 1–5 (catalogo, account, community, lettore/giochi/PWA, moderazione AI) sono attive.

## Fasi del progetto

| Fase | Cosa contiene | Stato |
| --- | --- | --- |
| 1 | Catalogo: Home, Esplora, Giochi/App/Libri, pagina progetto (dati di esempio) | ✅ |
| 2 | Account e pubblicazione: registrazione/login, profili, caricamento file, approvazione da `/admin` | ✅ |
| 3 | Community e feed: like, commenti, recensioni, Segui, preferiti | ✅ |
| 4 | Lettore EPUB/PDF, giochi web in iframe sandbox, PWA | ✅ |
| 5 | Moderazione AI e pannello admin (il pannello manuale esiste già) | ✅ |
| 6 | Extra: «Per te», statistiche, notifiche, scansione ClamAV | ✅ |

## Requisiti

- **Node.js 20.19 o successivo** (consigliata la versione LTS)

### Popolare il catalogo di esempio (database reale)

Il catalogo parte vuoto. Per riempirlo con i 16 progetti, i commenti e le recensioni di esempio:

```bash
node server/seed.mjs
```

Lo script è idempotente e "collega" anche i creatori: i contenuti portano un marcatore `autore_demo`; quando un creatore di esempio esiste su Supabase (stesso username: `nova-dev`, `pixelmara`, `codicelibero`, `storie-perdute`, `audio-lab`, `marta-disegna`), un nuovo lancio collega i suoi progetti e commenti al profilo vero. Per crearli direttamente dallo script: `node server/seed.mjs --crea-autori` (richiede «Confirm email» disattivato in Authentication → Sign In / Providers → Email, altrimenti il piano gratuito blocca le email di conferma). Password comune degli account demo: `FreeHubDemo-2025`; email segnaposto `@freehub.test`. Per rimuovere dal catalogo i soli progetti di esempio (i tuoi restano): `node server/seed.mjs --svuota`. e **npm**
- Un cluster su [MongoDB Atlas](https://cloud.mongodb.com/) per progetti, commenti e segnalazioni
- Un progetto su [Supabase](https://supabase.com) per accesso, profili/ruoli e archivio file

## Avvio rapido

```bash
cd FreeHub
npm install
npm run dev
```

Apri **http://localhost:5173** nel browser. Senza configurazione il sito gira in **modalità demo** con i 16 progetti di esempio.

Altri comandi:

```bash
npm run build     # crea la versione di produzione nella cartella dist/
npm run preview   # prova la build di produzione in locale
```

## Configurare MongoDB Atlas e Supabase

1. In Atlas, seleziona il cluster **Test** e crea un utente database con ruolo `readWrite` sul database `freehub`.
2. In **Network Access**, consenti l'indirizzo IP del computer/server che eseguirà l'API. Evita `0.0.0.0/0`.
3. Apri **Connect → Drivers → Node.js** e copia la stringa di connessione. In `.env`, inseriscila solo in `MONGODB_URI` (sostituisci `<password>`); imposta `MONGODB_DB=freehub`.
4. Crea/configura il progetto Supabase come prima. Esegui [`schema.sql`](schema.sql) dall'SQL Editor e compila `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` dal pannello **Project Settings → API**.
5. Copia `.env.example` in `.env`, completa i valori e avvia:
   ```bash
   npm install
   npm run dev
   ```
   Vite avvia il sito e l'API Node; l'API verifica l'accesso Supabase e si collega ad Atlas. Puoi controllarla su `http://127.0.0.1:3001/api/health`.
6. **Registrati** dal sito (`Accedi → Registrati`). Se Supabase chiede la conferma via email, troverai il messaggio in casella; per provare subito puoi disattivarla in Authentication → Providers → Email → «Confirm email».
7. **Diventa admin** (una volta sola): nel SQL Editor, sostituisci il tuo username ed esegui:
   ```sql
   update public.profiles set ruolo = 'admin' where username = 'tuo-username';
   ```
   Poi apri `/admin` per approvare i progetti in attesa.

La stringa Atlas resta solo nel processo Node: non usare `VITE_MONGODB_URI` e non inserirla nel codice del browser. Supabase conserva account, profili/ruoli e file; MongoDB conserva progetti, commenti e segnalazioni. I progetti creati in un vecchio database Supabase non vengono copiati automaticamente.

### Come funziona la pubblicazione

- La pagina **Pubblica** ha i 5 campi principali (file, titolo, tipo, descrizione Markdown, tag) più autore/lingua per i libri e versione/licenza facoltative, con anteprima della card in tempo reale.
- Le immagini vengono **compresse in WebP nel browser** (max 2 MB); il file principale non supera **100 MB** (limiti centralizzati in `src/lib/limiti.js`).
- Ogni progetto nasce **«in attesa»**: l'autore lo vede con un banner giallo, il catalogo no. Un moderatore lo approva (o lo nasconde/elimina) da **/admin**.
- I file vivono nel bucket **freehub**: ogni utente può scrivere solo nella propria cartella (regole sul bucket dentro `schema.sql`).

### Come funziona la community

- **Like**: uno per utente per progetto (vincolo nel database); il contatore si aggiorna da solo e il progetto finisce nei tuoi **Preferiti** (`/preferiti`, nel menu account).
- **Commenti e risposte**: si risponde solo ai commenti di primo livello; l'autore (o un moderatore) può eliminare il proprio commento, e le risposte spariscono insieme.
- **Recensioni**: sui libri il commento diventa una recensione con voto a stelle 1–5.
- **Segui**: dal profilo o dalla pagina di un progetto; la home mostra «Dai creatori che segui» con i loro nuovi progetti.
- **Limite anti-spam**: un commento al minuto per utente, controllato sia nel browser sia nell'API (le API rispondono «Rallenta…» oltre il limite).

### Lettore di libri, giochi web e PWA

- **`/leggi/:slug`** (pulsante «Leggi online»): lettore a schermo (quasi) intero con EPUB (epub.js), PDF (PDF.js) e TXT. Grandezza del testo regolabile, tema chiaro/scuro, **segnalibri** (🔖 nella barra), **evidenziazioni** selezionando del testo negli EPUB e **ripresa automatica** dall'ultima posizione, tutto salvato nell'account (tabella `reading` su Supabase, collezione `reading` su MongoDB).
- **`/gioca/:slug`** (pulsante «Gioca nel browser»): il file HTML autonomo del progetto gira in un `iframe` con `sandbox="allow-scripts allow-pointer-lock allow-fullscreen"` — senza `allow-same-origin`, quindi il gioco non può leggere i dati del sito. Ricarica e schermo intero nella barra.
- **Demo senza setup**: senza chiavi configurate, «Leggi online» apre `public/esempi/libro-demo.pdf` e «Gioca» apre `public/esempi/gioco-demo.html` (un mini-gioco di reazione), così si provano lettore e sandbox anche in modalità demo.
- **PWA**: il sito si installa come app (manifest + service worker in `public/`). Le pagine visitate restano apribili offline; l'API e i dati non vengono mai messi in cache. Il service worker si registra solo nella build di produzione (`npm run build && npm run preview`).
- I font standard di PDF.js (Helvetica e soci) sono copiati in `public/pdfjs/standard_fonts/`: anche i libri girano senza collegamenti esterni.

### Moderazione AI (Fase 5)

- Il filtro vive in **`src/lib/moderazione.js`**: un classificatore a regole (gratuito, senza servizi esterni), importato sia dall'API Node sia dal browser — una sola lista di regole per tutto il sito.
- Pubblicazione: **basso** → approvato subito; **medio** → «in attesa» in coda; **alto** → nascosto. Il punteggio e i motivi restano sul progetto (`punteggio_ai`, `motivo_ai`) e in `moderation_queue`.
- Commenti: rischio **alto** → nascosto subito (non conta nel contatore), medio → visibile ma in coda; entrambi revisionabili dalla scheda «Commenti» di `/admin`.
- L'AI **non cancella e non banna**: nasconde e propone; l'admin riapre, approva o elimina con un click.
- **Segnalazioni**: raggruppate per contenuto, ordinate per gravità e riassunte in una riga con le parole chiave; «Risolvi tutte» chiude il gruppo.
- Il modello linguistico «per i casi dubbi» delle specifiche resta un'aggiunta futura in blocco; per i file vedi la scansione ClamAV qui sotto.

### Extra (Fase 6)

- **Feed «Per te»**: ogni apertura di pagina progetto («vista») e ogni download registrano un'interazione nel tuo account (`interazioni`); la formula di consiglio vive accanto a quella di tendenza in **`src/lib/trending.js`** (`punteggioConsiglio`, commentata): un download vale 3, una vista 1; il tipo del progetto pesa triplo, poi i tag in comune. Nella home la riga «Per te» compare solo con l'account e solo dopo le prime interazioni.
- **Statistiche sviluppatore**: sul tuo profilo, la somma di like, download e commenti dei tuoi progetti (calcolata sui dati già caricati, zero chiamate nuove).
- **Notifiche**: like, commenti/risposte e «Segui» ricevuti generano una notifica (campanella in alto con badge). Su Supabase le creano i trigger SQL in `schema.sql` (`nuova_notifica`); in modalità API le crea il server. Aprendo `/notifiche` tutto viene segnato come letto dopo un attimo.
- **Scansione ClamAV (opzionale)**: il sito funziona anche senza. Per attivarla: `brew install clamav`, copia la configurazione di esempio e avvia il demone:
  ```bash
  cp /opt/homebrew/etc/clamav/clamd.conf.sample /opt/homebrew/etc/clamav/clamd.conf
  clamd
  ```
  poi scommenta `CLAMAV_HOST` e `CLAMAV_PORT` in `.env` e riavvia l'API. Da `/admin` ogni progetto in coda avrà il bottone **Scansiona**: il server scarica il file dall'archivio e lo passa a clamd (protocollo INSTREAM, vedi `server/clamav.js`); esito «pulito» → badge verde sul progetto, «infetto» → progetto nascosto subito e voce in coda per l'admin (che conferma o riapre: l'antivirus non cancella mai da solo). Disponibile solo in modalità API (`VITE_DATA_BACKEND=mongodb`).
- **Secondo database**: non serve oggi. Il vincolo n. 5 (tutto l'accesso ai dati passa da `src/lib/db.js`, `src/lib/storage.js` e `server/index.js`) è pensato esattamente per questo: quando servirà, si aggiunge una modalità senza toccare le pagine.

## Archivio file: Supabase Storage oggi, Cloudflare R2 domani

- **Predefinito (`VITE_ARCHIVIO=supabase`)**: bucket pubblico «freehub» su Supabase Storage — subito funzionante, zero configurazioni extra.
- **Cloudflare R2 (`VITE_ARCHIVIO=r2`)**, come da specifiche: caricamenti e download passano da **URL firmati** generati dalla funzione server `supabase/functions/r2-sign/index.ts` — le chiavi R2 non arrivano mai nel browser. Attivazione:
  ```bash
  brew install supabase/tap/supabase
  supabase login
  supabase link --project-ref IL-TUO-PROJECT-REF
  supabase secrets set R2_ACCOUNT_ID=... R2_ACCESS_KEY_ID=... R2_SECRET_ACCESS_KEY=... R2_BUCKET=freehub
  supabase functions deploy r2-sign
  ```
  Poi in `.env`: `VITE_ARCHIVIO=r2`. L'archivio resta sostituibile con MinIO (S3 compatibile) cambiando solo le impostazioni.

## Struttura delle cartelle

```text
FreeHub/
├── schema.sql                  TUTTO il SQL: tabelle, RLS, trigger, funzioni, bucket
├── supabase/functions/r2-sign  Edge Function: URL firmati R2 (chiavi solo sul server)
├── index.html                  Pagina base (tema scuro applicato subito)
├── public/                     favicon.svg · _redirects (per Cloudflare Pages)
├── src/
│   ├── main.jsx                Avvio di React e del router
│   ├── App.jsx                 Tabella delle rotte
│   ├── index.css               Variabili colore (temi) e stili globali
│   ├── context/
│   │   └── AuthContext.jsx     Sessione, profilo e ruolo dell'utente corrente
│   ├── data/
│   │   └── progetti-esempio.js 16 progetti di esempio (modalità demo)
│   ├── lib/                    ★ I livelli separati dal resto del sito
│   │   ├── supabase.js         Client Supabase (null in modalità demo)
│   │   ├── db.js               UNICO accesso ai dati, due modalità stessa API
│   │   ├── storage.js          UNICO accesso ai file (Storage o R2 via URL firmati)
│   │   ├── trending.js         Formula «Di tendenza», commentata
│   │   ├── markdown.js         Markdown → HTML sicuro con DOMPurify
│   │   ├── limiti.js           Limiti di caricamento in UNICO file
│   │   ├── hooks.js            Tema chiaro/scuro e titolo pagina
│   │   └── utils.js            Formattazioni, slug, avatar, piattaforma del visitatore
│   ├── components/
│   │   ├── layout/Layout.jsx   Header con account, nav da telefono, footer
│   │   ├── ui/                 Componenti stile shadcn/ui su Radix
│   │   └── …                   Copertina, CardProgetto, banner, chips…
│   └── pages/                  Home, Esplora, ListaTipo, Progetto, Accedi, Pubblica,
│                               Admin, Profilo, Preferiti, Impostazioni, InArrivo, NonTrovata
├── .env.example                Modello delle variabili d'ambiente
└── LICENSE                     Licenza MIT
```

## Il livello dati (vincolo «un solo livello»)

Tutte le pagine passano da `src/lib/db.js` e per i file da `src/lib/storage.js`. Il browser usa l'API Node per i dati MongoDB; le pagine non ricevono mai la URI Atlas. Le funzioni conservano la stessa firma per `demo` (dati di esempio) e `mongodb`. Supabase resta responsabile di account, profili/ruoli e archivio file.

Il punteggio «Di tendenza» esiste in due forme identiche: in JavaScript in `src/lib/trending.js` e in SQL in `schema.sql` (funzione `punteggio_tendenza`):

```
punteggio = (like*1 + commenti*2 + download*0.5) / (ore_dalla_pubblicazione + 2)^1.5
```

## Pubblicare il sito su Cloudflare Pages

1. `npm run build` produce la cartella `dist/`.
2. Su Pages collega il repository: comando di build `npm run build`, cartella `dist`.
3. Cloudflare Pages statico serve solo il frontend: per la modalità MongoDB pubblica anche `server/index.js` su un host Node e inoltra `/api` a quel servizio; configura lì `MONGODB_URI`, `MONGODB_DB`, `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`. Non mettere `MONGODB_URI` nelle variabili `VITE_*`.
4. Il file `public/_redirects` è già pronto per le rotte frontend. Un dominio personale si collega dopo, senza cambiare il codice.

## Scelte fatte (e perché, in una riga)

- **Licenza MIT**: la più semplice tra le due proposte dalle specifiche.
- **Database server-side**: MongoDB Atlas è raggiunto solo dall'API Node; auth e file restano in Supabase.
- **Due modalità nel livello dati** (demo/MongoDB): provi il catalogo demo senza setup oppure abiliti Atlas con `.env`.
- **Supabase Storage come archivio predefinito**: la via più semplice e gratuita per provare subito; il passaggio a Cloudflare R2 con URL firmati è già pronto (`VITE_ARCHIVIO=r2`).
- **Copertine generate** con gradienti e icone quando l'utente non carica un'immagine: nessun file esterno, tutto resta sul sito.
- **Colonna «nome» in più** su profiles: serve per il nome visualizzato nel profilo.
- **Componenti shadcn/ui scritti a mano** su Radix: stesso stile ufficiale, senza wizard interattivi.
- **Piccolo ritardo simulato** nel livello dati demo: mostra gli stati di caricamento come con il database vero.

## Licenza

MIT — vedi [LICENSE](LICENSE).
