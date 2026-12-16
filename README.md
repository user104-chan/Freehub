# FreeHub 🎮📱📖

Condividi **giochi**, **app** e **libri digitali**: gli altri li trovano, li installano (o li leggono nel browser) e interagiscono con like, commenti e «Segui». Gratis e open source.

> **Stato: progetto COMPLETO — tutte le 6 fasi attive.** Fase 6 («Extra»): feed «Per te» che impara da ciò che apri e scarichi, statistiche per gli sviluppatori, notifiche con campanella, scansione antivirus ClamAV opzionale. Le fasi 1–5 (catalogo, account, community, lettore/giochi/PWA, moderazione AI) sono attive.

## Fasi del progetto

| Fase | Cosa contiene | Stato |
| --- | --- | --- |
| 1 | Catalogo: Home, Esplora, Giochi/App/Libri, pagina progetto (solo progetti pubblicati dagli utenti) | ✅ |
| 2 | Account e pubblicazione: registrazione/login, profili, caricamento file, approvazione da `/admin` | ✅ |
| 3 | Community e feed: like, commenti, recensioni, Segui, preferiti | ✅ |
| 4 | Lettore EPUB/PDF, giochi web in iframe sandbox, PWA | ✅ |
| 5 | Moderazione AI e pannello admin (il pannello manuale esiste già) | ✅ |
| 6 | Extra: «Per te», statistiche, notifiche, scansione ClamAV | ✅ |

## Requisiti

- **Node.js 20.19 o successivo** (consigliata la versione LTS, include `npm`)
- **PocketBase** (incluso in `pocketbase/`): motore dati con SQLite, gira in locale e non dipende da servizi esterni
- Un progetto su [Supabase](https://supabase.com) per accesso, profili/ruoli e archivio file

Il catalogo parte vuoto: non sono inclusi progetti, profili, commenti o recensioni fittizi. Solo i contenuti pubblicati dagli utenti compaiono nel sito.
## Avvio rapido

```bash
cd FreeHub
npm install
npm run dev
```

Apri **http://localhost:5173** nel browser. Senza configurazione il catalogo resta vuoto: nessun contenuto dimostrativo viene mostrato.

Altri comandi:

```bash
npm run build     # crea la versione di produzione nella cartella dist/
npm run preview   # prova la build di produzione in locale
npm run pb        # avvia PocketBase (il database SQLite) su http://127.0.0.1:8090
npm run pb:setup  # crea/aggiorna le collezioni del sito in PocketBase
npm run lint      # controlla la qualità del codice (ESLint)
npm run test      # lancia i test automatici (Vitest)
```

## Configurare PocketBase e Supabase

Il database è **PocketBase**: un solo eseguibile con SQLite, API REST e pannello di amministrazione, tutto in `pocketbase/`. Non serve nessun servizio esterno per i dati.

1. **PocketBase** è già scaricato. Se serve reinstallarlo (macOS Apple Silicon):
   ```bash
   curl -LO https://github.com/pocketbase/pocketbase/releases/download/v0.40.6/pocketbase_0.40.6_darwin_arm64.zip
   unzip pocketbase_0.40.6_darwin_arm64.zip -d pocketbase && rm pocketbase_0.40.6_darwin_arm64.zip
   chmod +x pocketbase/pocketbase
   ```
2. Avvia il database e crea le sue collezioni (idempotente: si può rilanciare):
   ```bash
   npm run pb        # PocketBase in ascolto su http://127.0.0.1:8090
   npm run pb:setup  # crea le 9 collezioni del sito con indici e regole
   ```
3. Crea l'**account amministratore di PocketBase** (una volta sola; serve anche a `.env`):
   ```bash
   ./pocketbase/pocketbase superuser upsert admin@freehub.local una-password-lunga
   ```
   Poi metti le stesse credenziali in `.env` (`PB_SUPERUSER_EMAIL`, `PB_SUPERUSER_PASSWORD`). Il pannello di amministrazione è su `http://127.0.0.1:8090/_/`.
4. Crea/configura il progetto Supabase come prima. Esegui [`schema.sql`](schema.sql) dall'SQL Editor e compila `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` dal pannello **Project Settings → API**.
5. Copia `.env.example` in `.env`, completa i valori e avvia:
   ```bash
   npm install
   npm run dev
   ```
   Vite avvia il sito e l'API Node; l'API verifica l'accesso Supabase e si collega a PocketBase. Puoi controllarla su `http://127.0.0.1:3001/api/health`.
6. **Registrati** dal sito (`Accedi → Registrati`). Se Supabase chiede la conferma via email, troverai il messaggio in casella; per provare subito puoi disattivarla in Authentication → Providers → Email → «Confirm email».
7. **Diventa admin** (una volta sola): nel SQL Editor, sostituisci il tuo username ed esegui:
   ```sql
   update public.profiles set ruolo = 'admin' where username = 'tuo-username';
   ```
   Poi apri `/admin` per approvare i progetti in attesa.

Le credenziali superuser di PocketBase restano solo nel processo Node: non usare `VITE_PB_*` e non inserirle nel codice del browser. Supabase conserva account, profili/ruoli e file; PocketBase (SQLite, file `pocketbase/pb_data/`) conserva progetti, commenti, like, segnalazioni e notifiche. Il browser parla solo con l'API del sito (`/api`), mai direttamente con PocketBase.

**Migrare i dati**: il passaggio da MongoDB a PocketBase non copia automaticamente i vecchi documenti; con il catalogo vuoto non serve migrare nulla. Se in futuro servirà, i dati Atlas restano scaricabili dalla dashboard di Atlas (esportazione JSON/CSV).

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
- Il lettore e il player usano esclusivamente i file caricati dagli autori; senza backend o file pubblicati non vengono mostrati contenuti di esempio.
- **PWA**: il sito si installa come app (manifest + service worker in `public/`). Le pagine visitate restano apribili offline; l'API e i dati non vengono mai messi in cache. Il service worker si registra solo nella build di produzione (`npm run build && npm run preview`).
- I font standard di PDF.js (Helvetica e soci) sono copiati in `public/pdfjs/standard_fonts/`: anche i libri girano senza collegamenti esterni.

### Libreria personale

- `/libreria` raccoglie i libri salvati, con sezioni **Da leggere**, **In lettura**, **Completati** e **Preferiti**. Il pulsante «Salva per dopo» nella pagina di un libro lo aggiunge alla lista; aprendo il lettore passa a «In lettura» e la posizione continua a essere salvata.
- I progressi e gli stati sono per-account. Per Supabase, riesegui `schema.sql` per aggiungere la colonna `reading.stato`; MongoDB salva il campo direttamente nei documenti di lettura.

### SEO, tag e feed

- `/tag` mostra gli argomenti più usati; `/tag/:slug` mostra conteggio, tag correlati e progetti più popolari.
- Le pagine aggiornano titolo, descrizione, canonical, Open Graph/Twitter e JSON-LD. Poiché il frontend è una SPA, i crawler social che non eseguono JavaScript vedono solo i metadati generici di `index.html`: per anteprime social specifiche per progetto serve ancora SSR o una regola edge che generi HTML per i crawler.
- Il server Node espone `/sitemap.xml`, `/feed.xml`, `/feed/gioco.xml`, `/feed/app.xml`, `/feed/libro.xml` e `/u/:username/feed.xml`. Per Atom aggiungi `?format=atom` a uno di questi feed. Il sitemap e i feed includono solo progetti approvati.
- Imposta `PUBLIC_SITE_URL` in `.env` con il dominio pubblico (senza slash finale), avvia anche `npm run dev:api` in sviluppo e pubblica le rotte del server Node insieme al frontend. Se frontend e API hanno domini diversi, configura il proxy/rewrite del deployment perché questi URL pubblici arrivino al server.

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

## Un file per ogni sistema

I giochi e le app possono avere un **file diverso per piattaforma**: macOS, Windows, Linux, Android, iOS e Web.

- In **/pubblica** la scheda «Il file» mostra una casella per ogni sistema: trascini o scegli il file in ciascuna e lasci vuote le piattaforme che non supporti. Per il Web il file deve essere un `.html` autonomo. I libri restano a file unico (EPUB, PDF o TXT).
- Nella pagina del progetto il pulsante verde diventa **«Installa per …»** col sistema di chi visita (rilevato dal browser): un visitatore da Android scarica il file Android. Sotto ci sono i bottoni per le altre piattaforme disponibili; se per il tuo sistema non c'è ancora un file, un avviso lo dice chiaramente.
- Per **iOS** il download funziona, ma Apple non permette di installare dal browser: dopo il download compare un avviso che spiega come usare il file `.ipa` con Xcode o TestFlight.
- In archivio i file per piattaforma vivono nella tabella **`project_files`** (una riga per sistema, vedi `schema.sql`). Il campo `file_path` su «projects» resta il file principale per compatibilità con i progetti pubblicati prima: chi ha un progetto vecchio con un file unico lo vede proposto per tutte le piattaforme dichiarate.
- **Supabase**: se avevi già eseguito `schema.sql`, rieseguilo — è idempotente e aggiunge solo la nuova tabella con le sue regole di accesso.

## Archivio file: Supabase Storage, Backblaze B2 o Cloudflare R2

Il livello file è sostituibile senza toccare il resto del sito: si sceglie con `VITE_ARCHIVIO` in `.env`.

- **Predefinito (`VITE_ARCHIVIO=supabase`)**: bucket pubblico «freehub» su Supabase Storage — subito funzionante, zero configurazioni extra.
- **Backblaze B2 (`VITE_ARCHIVIO=b2`)**, S3-compatibile e con 10 GB gratuiti: il bucket può restare **privato**. Il browser chiede all'**API Node** (`POST /api/archivio/firma`) un URL firmato per caricare, e legge/scarica i file dalla rotta `GET /api/archivio/file/…`, che li ridistribuisce con URL firmati lato server — le chiavi non arrivano mai nel browser e i file non sono raggiungibili da fuori. Attivazione:
  1. Su backblaze.com crea un bucket (es. `Freehub1`) e una **Application Key** limitata a quel bucket.
  2. In `.env`:
     ```
     VITE_ARCHIVIO=b2
     B2_ENDPOINT=https://s3.TUO-REGIONE.backblazeb2.com
     B2_DOWNLOAD_URL=https://fXXX.backblazeb2.com
     R2_ACCESS_KEY_ID=…          # keyID dell'Application Key
     R2_SECRET_ACCESS_KEY=…      # applicationKey
     R2_BUCKET=NomeBucket
     ```
  3. CORS sul bucket: regole per PUT/DELETE dall'origin del sito (i download passano dall'API, non toccano B2 direttamente). Possono essere impostate dall'API S3 di B2 (`PutBucketCors`).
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
├── public/                     favicon.svg · _redirects (per Netlify/Pages)
├── src/
│   ├── main.jsx                Avvio di React e del router
│   ├── App.jsx                 Tabella delle rotte
│   ├── index.css               Variabili colore (temi) e stili globali
│   ├── context/
│   │   └── AuthContext.jsx     Sessione, profilo e ruolo dell'utente corrente
│   ├── data/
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
├── server/                     API Node (Express) usata dal sito via /api
│   ├── index.js                Le rotte: progetti, like, commenti, segui, admin…
│   ├── pb-mongo.mjs            Livello compatibile MongoDB sopra PocketBase (REST)
│   ├── pb-setup.mjs            Crea/aggiorna collezioni e indici in PocketBase
│   └── clamav.js               Scansione antivirus opzionale (protocollo INSTREAM)
├── pocketbase/                 PocketBase (eseguibile + pb_data con il file SQLite,
│                               non è nel repository: vedi «Requisiti»)
├── .env.example                Modello delle variabili d'ambiente
└── LICENSE                     Licenza MIT
```

## Il livello dati (vincolo «un solo livello»)

Tutte le pagine passano da `src/lib/db.js` e per i file da `src/lib/storage.js`. Il browser usa l'API Node per i dati; le pagine non vedono mai le credenziali del database. Dietro l'API c'è **PocketBase (SQLite)**: `server/pb-mongo.mjs` traduce le chiamate (find, updateOne, `$inc`…) in richieste REST verso PocketBase, `server/pb-setup.mjs` ne definisce collezioni e indici. Senza backend configurato il catalogo è vuoto; Supabase resta responsabile di account, profili/ruoli e archivio file.

Il punteggio «Di tendenza» esiste in due forme identiche: in JavaScript in `src/lib/trending.js` e in SQL in `schema.sql` (funzione `punteggio_tendenza`):

```
punteggio = (like*1 + commenti*2 + download*0.5) / (ore_dalla_pubblicazione + 2)^1.5
```

## Pubblicare il sito (Netlify, gratuito — Cloudflare Pages va bene uguale)

1. `npm run build` produce la cartella `dist/`.
2. Su **Netlify** (piano gratuito, senza carta) collega il repository: comando di build `npm run build`, cartella `dist`; oppure trascina la cartella `dist` su app.netlify.com/drop. Ottieni `nome.netlify.app`.
3. Il frontend è statico: pubblica anche `server/index.js` e PocketBase su un host Node (Render, Koyeb o un VPS) e imposta lì `PB_URL`, `PB_SUPERUSER_EMAIL`, `PB_SUPERUSER_PASSWORD`, `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`. Non mettere le credenziali PocketBase nelle variabili `VITE_*` (in produzione `pb_data/` va su disco persistente e va fatto un backup regolare).
4. Sul frontend imposta `VITE_API_BASE_URL` con l'URL pubblico dell'API; sull'API imposta `ALLOWED_ORIGINS` con il dominio Netlify (es. `https://nome.netlify.app`).
5. Il file `public/_redirects` è già pronto per le rotte frontend (formato condiviso con Cloudflare Pages). Un dominio personale si collega dopo, senza cambiare il codice.

**Prima di aprire al pubblico**, segui la [DEPLOY_CHECKLIST.md](DEPLOY_CHECKLIST.md):
variabili d'ambiente complete, backup di PocketBase, sicurezza (CORS, HTTPS,
PocketBase non esposto), verifiche su dispositivi reali e revisione legale di
Termini e Privacy.

## Scelte fatte (e perché, in una riga)

- **Licenza MIT**: la più semplice tra le due proposte dalle specifiche.
- **Database server-side**: PocketBase (SQLite) è raggiunta solo dall'API Node (regole chiuse al superuser); auth e file restano in Supabase.
- **Catalogo reale**: abilita il backend con `.env`; senza configurazione non vengono caricati dati fittizi.
- **Supabase Storage come archivio predefinito**: la via più semplice e gratuita per provare subito; il passaggio a Cloudflare R2 con URL firmati è già pronto (`VITE_ARCHIVIO=r2`).
- **Copertine**: il sito mostra immagini caricate dagli autori; in loro assenza appare un segnaposto neutro, non un'immagine sintetica.
- **Colonna «nome» in più** su profiles: serve per il nome visualizzato nel profilo.
- **Componenti shadcn/ui scritti a mano** su Radix: stesso stile ufficiale, senza wizard interattivi.

## Licenza

MIT — vedi [LICENSE](LICENSE).
