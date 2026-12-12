# FreeHub 🎮📱📖

Condividi **giochi**, **app** e **libri digitali**: gli altri li trovano, li installano (o li leggono nel browser) e interagiscono con like, commenti e «Segui». Gratis e open source.

> **Stato: Fase 1 — «Catalogo» completata.** Il sito funziona con dati di esempio (16 progetti); account, pubblicazione dei file e community arrivano nelle fasi successive.

## Fasi del progetto

| Fase | Cosa contiene | Stato |
| --- | --- | --- |
| 1 | Catalogo: Home, Esplora, Giochi/App/Libri, pagina progetto (dati di esempio) | ✅ completata |
| 2 | Account e pubblicazione: Supabase Auth, caricamento file su Cloudflare R2, stato «in attesa», admin | ⏳ prossima |
| 3 | Community e feed: like, commenti, recensioni, Segui, preferiti | ⏳ |
| 4 | Lettore EPUB/PDF, giochi web in iframe sandbox, PWA | ⏳ |
| 5 | Moderazione AI e pannello admin | ⏳ |
| 6 | Extra: «Per te», statistiche, notifiche, scansione ClamAV | ⏳ |

## Requisiti

- **Node.js 18 o successivo** (consigliata la versione LTS) e **npm**
- Dalla Fase 2: account gratuiti su [Supabase](https://supabase.com) e [Cloudflare](https://www.cloudflare.com)

## Avvio rapido

```bash
cd FreeHub
npm install
npm run dev
```

Apri **http://localhost:5173** nel browser.

Altri comandi:

```bash
npm run build     # crea la versione di produzione nella cartella dist/
npm run preview   # prova la build di produzione in locale
```

In Fase 1 non serve configurare nulla: non ci sono chiavi né database. Il file `.env.example` è già pronto per le fasi successive.

## Struttura delle cartelle

```text
FreeHub/
├── index.html                  Pagina base (il tema scuro è applicato subito)
├── public/
│   ├── favicon.svg
│   └── _redirects              Necessario a Cloudflare Pages per le rotte
├── src/
│   ├── main.jsx                Avvio di React e del router
│   ├── App.jsx                 Tabella delle rotte
│   ├── index.css               Variabili colore (tema scuro e chiaro) e stili globali
│   ├── data/
│   │   └── progetti-esempio.js 16 progetti, 6 autori e commenti di esempio (Fase 1)
│   ├── lib/                    ★ I livelli separati dal resto del sito
│   │   ├── db.js               UNICO accesso ai dati (in Fase 2 parlerà con Supabase)
│   │   ├── storage.js          Accesso ai file (si attiverà in Fase 2 con Cloudflare R2)
│   │   ├── trending.js         Formula del punteggio «Di tendenza», commentata
│   │   ├── markdown.js         Markdown → HTML sicuro con DOMPurify
│   │   ├── limiti.js           Limiti di caricamento in UNICO file (100 MB, quote, WebP)
│   │   ├── hooks.js            Tema chiaro/scuro e titolo della pagina
│   │   └── utils.js            Formattazioni, unione classi CSS, piattaforma del visitatore
│   ├── components/
│   │   ├── layout/Layout.jsx   Header, barra di navigazione da telefono, footer
│   │   ├── ui/                 Componenti in stile shadcn/ui su Radix: bottone, card…
│   │   └── …                   Copertina, CardProgetto, righe orizzontali, banner, chips
│   └── pages/                  Home, Esplora, ListaTipo, Progetto, InArrivo, NonTrovata
├── .env.example                Modello delle variabili d'ambiente (serve dalla Fase 2)
└── LICENSE                     Licenza MIT
```

## Il livello dati (vincolo «un solo livello»)

Tutte le pagine prendono i dati **solo** da `src/lib/db.js`, con funzioni asincrone (`elencoProgetti()`, `progettoPerSlug()`, `diTendenza()`…). In Fase 1 quelle funzioni leggono `src/data/progetti-esempio.js`; in Fase 2 useranno Supabase **senza cambiare una riga nelle pagine**. Lo stesso piano vale per i file con `src/lib/storage.js`.

Il punteggio «Di tendenza» vive in `src/lib/trending.js`, commentato riga per riga:

```
punteggio = (like*1 + commenti*2 + download*0.5) / (ore_dalla_pubblicazione + 2)^1.5
```

## Configurazione per le prossime fasi

### Supabase (Fase 2)

1. Crea un progetto gratuito su supabase.com.
2. In Fase 2 forniremo un unico file `schema.sql` da incollare nell'editor SQL (tabelle + regole di Row Level Security).
3. Copia i valori in `.env` (partendo da `.env.example`): `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`. La chiave «anon» è pensata per il browser; i segreti veri restano nelle funzioni server.

### Cloudflare R2 (Fase 2)

1. Crea un bucket R2 gratuito.
2. Caricamenti e download passeranno da **URL firmati** generati da una funzione server (Supabase Edge Function): le chiavi R2 non arrivano mai nel browser. In `.env` vanno solo nelle variabili **senza** prefisso `VITE_`.
3. L'archivio è pensato per essere sostituibile con MinIO (S3 compatibile) cambiando solo le impostazioni.

### Pubblicare su Cloudflare Pages

1. `npm run build` produce la cartella `dist/`.
2. Su Pages collega il repository e imposta: comando di build `npm run build`, cartella di output `dist`.
3. Il file `public/_redirects` è già pronto per le rotte del sito.
4. Un dominio personale si collega dopo, senza cambiare il codice.

## Scelte fatte (e perché, in una riga)

- **Licenza MIT**: la più semplice tra le due proposte dalle specifiche.
- **Copertine generate** con gradienti e icone: nessuna immagine esterna, tutto resta sul sito.
- **Componenti shadcn/ui scritti a mano** su Radix: stesso stile ufficiale, senza wizard interattivi.
- **Chips e schede** invece di menu a tendina complessi: più semplici, leggeri e accessibili.
- **Date dei dati di esempio relative a oggi**: le tendenze restano credibili anche tra mesi.
- **Piccolo ritardo simulato** nel livello dati: fa vedere gli stati di caricamento che si vedranno anche con il database vero.

## Licenza

MIT — vedi [LICENSE](LICENSE).
