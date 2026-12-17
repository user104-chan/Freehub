# Guida: mettere FreeHub online (Netlify + Render, gratis)

Questa guida porta il sito da «funziona sul mio Mac» a «raggiungibile da tutti»,
usando solo piani gratuiti. Niente carta di credito.

```
Visitatori
   │
   ▼
Netlify  ─────────────►  frontend (le pagine), gratis, sempre acceso
   │
   ▼
Render  ──────────────►  API Node + PocketBase, gratis*
   │                      (*si "addormenta" dopo 15 minuti senza visite:
   ▼                       la prima visita dopo la pausa attende ~1 minuto)
Backblaze B2  ────────►  file degli utenti + COPIA DI SICUREZZA del database
Supabase  ────────────►  accessi e profili (già configurato)
```

**Perché c'è il backup su B2:** su Render gratuito il disco si svuota a ogni
riavvio. Il sito è già preparato (`server/pb-backup.mjs`): ogni 10 minuti
salva il database su B2 e lo ripristina automaticamente quando il servizio
riparte. I dati non si perdono.

---

## Passo 1 — Metti il codice su GitHub (15 minuti, una volta sola)

Render e Netlify prendono il codice da GitHub (gratuito).

1. Crea un account su **github.com** (se non ce l'hai).
2. Su GitHub, in alto a destra: **+ → New repository**.
   - Nome: `FreeHub`
   - Visibilità: **Private** (oppure Public: il codice è open source, ma
     attenzione: restano fuori le chiavi, che stanno solo nel `.env` locale)
   - NON aggiungere README né altre impostazioni: lascia tutto vuoto.
   - Clicca **Create repository**.
3. Nel Terminale, dentro la cartella del progetto:

   ```bash
   git checkout prelaunch-fixes
   git remote add origin https://github.com/TUO-NOME/FreeHub.git
   git push -u origin prelaunch-fixes
   ```

   (Ti chiederà l'accesso a GitHub: segui le istruzioni a schermo.)

> ⚠️ Il file `.env` (con le chiavi) e la cartella `pocketbase/` (database
> locale) NON vengono pubblicati: sono esclusi dal repository da `.gitignore`.

---

## Passo 2 — Crea l'API su Render (15 minuti)

1. Vai su **render.com** e crea un account gratuito (puoi accedere con GitHub).
2. In alto: **New + → Web Service**.
3. Seleziona il repository **FreeHub** (ti farà collegare GitHub).
4. Render legge il file `render.yaml` del progetto e precompila quasi tutto:
   - **Branch**: `prelaunch-fixes`
   - **Build command**: `npm ci --omit=dev`
   - **Start command**: `node server/render-avvia.mjs`
5. Ti chiederà le **variabili d'ambiente** (quelle segnate `sync: false`).
   Copiale dal file `.env` del tuo Mac (mai incollare il file intero!):

   | Variabile | Valore |
   | --- | --- |
   | `PB_SUPERUSER_EMAIL` | quella del tuo `.env` |
   | `PB_SUPERUSER_PASSWORD` | quella del tuo `.env` |
   | `VITE_SUPABASE_URL` | quella del tuo `.env` |
   | `VITE_SUPABASE_ANON_KEY` | quella del tuo `.env` |
   | `SUPABASE_SERVICE_ROLE_KEY` | quella del tuo `.env` |
   | `B2_ENDPOINT` | `https://s3.eu-central-003.backblazeb2.com` |
   | `B2_DOWNLOAD_URL` | `https://f003.backblazeb2.com` |
   | `R2_ACCESS_KEY_ID` | la keyID B2 |
   | `R2_SECRET_ACCESS_KEY` | l'applicationKey B2 |
   | `R2_BUCKET` | `Freehub1` |
   | `ALLOWED_ORIGINS` | *(lo compili al Passo 3)* |
   | `PUBLIC_SITE_URL` | *(lo compili al Passo 3)* |

6. Clicca **Apply** / **Create Web Service**.
7. Guarda i log: vedrai scaricare PocketBase, ripristinare il database dal
   backup B2 (col progetto «test» già dentro) e avviare l'API. Quando leggi
   qualcosa come «Your service is live», segna l'indirizzo del servizio:
   qualcosa tipo `https://freehub-xxxx.onrender.com` — è **l'URL dell'API**.

**Prova:** apri `https://freehub-xxxx.onrender.com/api/projects` nel browser:
deve rispondere con un elenco JSON.

---

## Passo 3 — Pubblica il frontend su Netlify (10 minuti)

1. Vai su **app.netlify.com** e crea un account gratuito.
2. **Add new site → Import an existing project → GitHub** → scegli **FreeHub**.
3. Impostazioni:
   - **Branch to deploy**: `prelaunch-fixes`
   - **Build command**: `npm run build`
   - **Publish directory**: `dist`
4. Apri **Advanced → Add environment variable** e aggiungi SOLO queste
   (sono variabili pubbliche del browser, nessun segreto):

   | Variabile | Valore |
   | --- | --- |
   | `VITE_DATA_BACKEND` | `mongodb` |
   | `VITE_USE_REMOTE_DATA` | `true` |
   | `VITE_API_BASE_URL` | `https://freehub-xxxx.onrender.com` *(URL del Passo 2)* |
   | `VITE_SUPABASE_URL` | quella del tuo `.env` |
   | `VITE_SUPABASE_ANON_KEY` | quella del tuo `.env` |
   | `VITE_ARCHIVIO` | `b2` |

5. Clicca **Deploy site**. Dopo qualche minuto il sito è online su
   `https://<nome-scelto>.netlify.app` — segna questo indirizzo.

---

## Passo 4 — Completa i due indirizzi incrociati (5 minuti)

1. Su **Render** → il tuo servizio → **Environment** → modifica:
   - `ALLOWED_ORIGINS` = `https://<nome-scelto>.netlify.app`
   - `PUBLIC_SITE_URL` = `https://<nome-scelto>.netlify.app`
   - **Save** (riavvia da solo).
2. Su **Netlify** non serve nulla d'altro: l'aggiornamento è già pubblicato.

**Prova finale:** apri `https://<nome-scelto>.netlify.app`, cerca «test»,
apri il progetto e clicca **Installa per Mac**: il DMG si scarica.

---

## Cose da sapere

- **Il sonno di Render**: dopo 15 minuti senza visite il servizio si spegne;
  alla visita successiva riparte in ~1 minuto (il pulsante Installa darà
  l'impressione di girare al vuoto un attimo: è normale). Se ti annoia,
  il piano a 7 $/mese di Render non dorme mai.
- **Il database è protetto**: backup su B2 ogni 10 minuti e a ogni spegnimento;
  le ultime 7 copie vengono conservate. Per ripristinare manualmente: i file
  `backup-pocketbase/*.zip` nel bucket `Freehub1`.
- **Il dominio vero**: quando comprerai un dominio (es. `freehub.it`), lo
  colleghi da Netlify (Domain settings) senza cambiare il codice.
- **Aggiornare il sito**: basta fare `git push` — Netlify e Render ridistribuiscono da soli.
