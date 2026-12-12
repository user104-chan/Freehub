# FreeHub 🎮📱📖

Condividi **giochi**, **app** e **libri digitali**: gli altri li trovano, li installano (o li leggono nel browser) e interagiscono con like, commenti e «Segui». Gratis e open source.

> **Stato: Fase 2 — «Account e pubblicazione» completata.** Il catalogo funziona anche senza configurazione (modalità demo); con Supabase configurato arrivano registrazione, profili, pubblicazione dei file con stato «in attesa» e approvazione da `/admin`.

## Fasi del progetto

| Fase | Cosa contiene | Stato |
| --- | --- | --- |
| 1 | Catalogo: Home, Esplora, Giochi/App/Libri, pagina progetto (dati di esempio) | ✅ |
| 2 | Account e pubblicazione: registrazione/login, profili, caricamento file, approvazione da `/admin` | ✅ |
| 3 | Community e feed: like, commenti, recensioni, Segui, preferiti | ⏳ prossima |
| 4 | Lettore EPUB/PDF, giochi web in iframe sandbox, PWA | ⏳ |
| 5 | Moderazione AI e pannello admin (il pannello manuale esiste già) | ⏳ |
| 6 | Extra: «Per te», statistiche, notifiche, scansione ClamAV | ⏳ |

## Requisiti

- **Node.js 18 o successivo** (consigliata la versione LTS) e **npm**
- Un progetto gratuito su [Supabase](https://supabase.com) per account e pubblicazione (il catalogo in modalità demo funziona anche senza)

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

## Configurare Supabase (per account e pubblicazione)

1. **Crea il progetto** su supabase.com (piano gratuito).
2. **Esegui il database**: apri l'editor SQL di Supabase (SQL Editor → New query), incolla **tutto** il file [`schema.sql`](schema.sql) di questa cartella e premi Run. Crea tabelle, regole di sicurezza (RLS), trigger dei contatori, la funzione di tendenza e il bucket dei file.
3. **Copia le chiavi**: dashboard → Project Settings → API. Crea un file `.env` (partendo da `.env.example`) e riempi:
   ```
   VITE_SUPABASE_URL=https://TUO-PROGETTO.supabase.co
   VITE_SUPABASE_ANON_KEY=la-tua-chiave-anon
   ```
4. **Riavvia** il server (`npm run dev`).
5. **Registrati** dal sito (`Accedi → Registrati`). Se Supabase chiede la conferma via email, troverai il messaggio in casella; per provare subito puoi disattivarla in Authentication → Providers → Email → «Confirm email».
6. **Diventa admin** (una volta sola): nel SQL Editor, sostituisci il tuo username ed esegui:
   ```sql
   update public.profiles set ruolo = 'admin' where username = 'tuo-username';
   ```
   Poi apri `/admin` per approvare i progetti in attesa.

### Come funziona la pubblicazione

- La pagina **Pubblica** ha i 5 campi principali (file, titolo, tipo, descrizione Markdown, tag) più autore/lingua per i libri e versione/licenza facoltative, con anteprima della card in tempo reale.
- Le immagini vengono **compresse in WebP nel browser** (max 2 MB); il file principale non supera **100 MB** (limiti centralizzati in `src/lib/limiti.js`).
- Ogni progetto nasce **«in attesa»**: l'autore lo vede con un banner giallo, il catalogo no. Un moderatore lo approva (o lo nasconde/elimina) da **/admin**.
- I file vivono nel bucket **freehub**: ogni utente può scrivere solo nella propria cartella (regole sul bucket dentro `schema.sql`).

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
│                               Admin, Profilo, Impostazioni, InArrivo, NonTrovata
├── .env.example                Modello delle variabili d'ambiente
└── LICENSE                     Licenza MIT
```

## Il livello dati (vincolo «un solo livello»)

Tutte le pagine passano da `src/lib/db.js` e per i file da `src/lib/storage.js`. Le funzioni hanno la **stessa firma** nelle due modalità: `demo` (dati di esempio, senza setup) e `supabase` (database vero con regole RLS). Le pagine non sanno in quale modalità si trova il sito.

Il punteggio «Di tendenza» esiste in due forme identiche: in JavaScript in `src/lib/trending.js` e in SQL in `schema.sql` (funzione `punteggio_tendenza`):

```
punteggio = (like*1 + commenti*2 + download*0.5) / (ore_dalla_pubblicazione + 2)^1.5
```

## Pubblicare il sito su Cloudflare Pages

1. `npm run build` produce la cartella `dist/`.
2. Su Pages collega il repository: comando di build `npm run build`, cartella `dist`.
3. Il file `public/_redirects` è già pronto per le rotte; le variabili `.env` si impostano nelle Settings del progetto Pages.
4. Un dominio personale si collega dopo, senza cambiare il codice.

## Scelte fatte (e perché, in una riga)

- **Licenza MIT**: la più semplice tra le due proposte dalle specifiche.
- **Due modalità nel livello dati** (demo/supabase): provi tutto senza setup e passi al database vero aggiungendo solo le chiavi.
- **Supabase Storage come archivio predefinito**: la via più semplice e gratuita per provare subito; il passaggio a Cloudflare R2 con URL firmati è già pronto (`VITE_ARCHIVIO=r2`).
- **Copertine generate** con gradienti e icone quando l'utente non carica un'immagine: nessun file esterno, tutto resta sul sito.
- **Colonna «nome» in più** su profiles: serve per il nome visualizzato nel profilo.
- **Componenti shadcn/ui scritti a mano** su Radix: stesso stile ufficiale, senza wizard interattivi.
- **Piccolo ritardo simulato** nel livello dati demo: mostra gli stati di caricamento come con il database vero.

## Licenza

MIT — vedi [LICENSE](LICENSE).
