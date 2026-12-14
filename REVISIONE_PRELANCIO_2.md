# REVISIONE PRE-LANCIO 2 — FreeHub (dopo le correzioni)

**Progetto:** `/Users/raffaeleocchipinti/Desktop/FreeHub`
**Branch:** `prelaunch-fixes` (9 commit; `main` intatto)
**Verdetto:** PRONTO AL LANCIO lato codice — restano verifiche manuali sull'ambiente di produzione (elenco in H) e la revisione legale dei testi.

**Controlli automatici eseguiti oggi:**

```
npm run build   → ok (1,0 s); chunk principale 498 kB (era 733), epub/pdf separati
npx vitest run  → 2 file, 23 test passano
npm run lint    → 27 problemi (23 errori, 4 avvisi): tutti refactoring profondi, elencati al §F2
npm audit       → 0 vulnerabilità
curl API viva   → GET /api/projects risponde {"progetti":[],"totale":0,...}
```

---

## A. Bloccanti legali

| # | Stato | Cosa è stato fatto |
|---|-------|--------------------|
| A1 | **FIXED** | Pulsante «Segnala» su commenti, risposte e profili (`Progetto.jsx` componente `Commento`, `Profilo.jsx`); richiede l'accesso come i progetti. |
| A2 | **FIXED** | `POST /api/reports` accetta `target_tipo` in `progetto/commento/utente`, verifica che il target esista, blocca duplicati dello stesso utente sullo stesso target e l'auto-segnalazione; il pannello staff mostra le segnalazioni di tutti e tre i tipi con link. `inviaSegnalazione` in `db.js` supporta entrambi i backend. |
| A3 | **FIXED** | Notifica all'autore a ogni nascondimento/eliminazione/rifiuto (AI o moderatore), con motivo leggibile (nessun punteggio AI mostrato); funzione SQL `notifica_moderazione` in `schema.sql` + migrazione idempotente; l'icona «moderazione» compare nel centro notifiche. |
| A4 | **FIXED** | Checkbox obbligatoria «Confermo di avere i diritti per pubblicare questo contenuto» (link ai Termini) in `/pubblica`; salvata in `projects.diritti_confermati(_at)` (schema.sql, `pb:setup`, db.js) e **fatta rispettare anche dal server** (rifiuta la pubblicazione senza). |
| A5 | **FIXED** | Email di contatto visibile nel footer, da un'unica costante condivisa (`src/lib/contatto.js` → `EMAIL_CONTATTO`) usata anche da Contatti, Privacy e Termini. |

> **Resta valido l'avviso legale:** Termini e Privacy contengono il marker «DA FAR VERIFICARE A UN PROFESSIONISTA». Nessun testo legale inventato. → H6.

## B. Sicurezza

| # | Stato | Dettaglio |
|---|-------|-----------|
| B1 | **FIXED** | Validazione server-side di estensione, MIME e dimensione in `server/validazione.mjs` (limiti condivisi in `src/lib/limiti.js`); bucket `freehub` con `file_size_limit` 100 MB in schema.sql; restringere i MIME nel pannello Supabase è documentato (DEPLOY_CHECKLIST §4, lista in `MIME_BUCKETS`). |
| B2 | **FIXED** | `express-rate-limit` su like (60/min), segnalazioni (5/min), download (60/min), commenti (10/min), pubblicazione (30/min), configurabile via `RATE_LIMIT_AL_MINUTO`. **Nota onesta:** registrazione e login non passano dall'API Express (vanno dirette a Supabase Auth dal browser), quindi non sono limitabili qui: la protezione antispam è quella integrata di Supabase (nota in DEPLOY_CHECKLIST §3). Con più istanze serve uno store condiviso (Redis). |
| B3 | **FIXED** | `cors` con allow-list da `ALLOWED_ORIGINS`; in produzione niente wildcard. |
| B4 | **FIXED** | `helmet` con CSP, `X-Content-Type-Options`, frame protections, CORP; iframe sandbox e lettori restano funzionanti (da riverificare in produzione: H1). |
| B5 | **FIXED** | Redirect HTTP→HTTPS solo in produzione con `trust proxy`; verificabile con `curl -I` (H2). |
| B6 | **FIXED** (codice) | `npm run pb` binda su `127.0.0.1:8090`; istruzioni firewall e test da fuori in DEPLOY_CHECKLIST §3/H3. La verifica sull'host reale è manuale. |
| B7 | **FIXED** | Aggiornati **tutti** (scelta confermata): react-router 6→7, epubjs 0.3→0.4 con `@xmldom/xmldom`, vite 5→8, override postcss-selector-parser. `npm audit`: **0 vulnerabilità**; build e rotte ok. Lettore EPUB con un libro vero: H7. |
| B8 | **FIXED** | Dipendenza `mongodb` rimossa. |
| B9 | **FIXED** | (Opzione scelta: la più sicura) Il client inserisce **sempre** `in_attesa`; in modalità API l'approvazione del rischio basso avviene lato server dopo il controllo AI. Coerente con la RLS di Supabase e con PocketBase. |
| B10 | **FIXED** (codice) | `DELETE /api/account` cancella profilo **e** riga `profiles` (via `clientUtente`); con `SUPABASE_SERVICE_ROLE_KEY` impostata cancella anche l'utente Auth; senza, l'API avvisa chiaramente all'avvio. Impostare la chiave in produzione: DEPLOY_CHECKLIST §1. |
| B11 | **FIXED** (non applicabile) | Autenticazione via header `Authorization`, nessun cookie → CSRF non applicabile; nota in DEPLOY_CHECKLIST §7. |

## C. Funzionalità

| # | Stato | Dettaglio |
|---|-------|-----------|
| C1 | **FIXED** (parziale su PocketBase) | «Password dimenticata»: link su `/accedi` + pagine `/recupera-password` e `/nuova-password` con `resetPasswordForEmail` e messaggi neutrali. In modalità Supabase funziona; in modalità PocketBase mostra un messaggio onesto («non è attivo: manca la configurazione del backend») — il ripristino via PocketBase richiederebbe un server SMTP, rimandato. |
| C2 | **FIXED** | Rotta `/admin` duplicata rimossa (una sola, coerente con l'Area staff). |
| C3 | **FIXED** | `contaLikeCommento` in modalità API chiama `GET /api/comments/:id/like` (conteggio reale, non più 0). |
| C4 | **FIXED** (decisione confermata) | Collezioni tenute come segnaposto onesto (biglietto «in arrivo»); tabelle in schema.sql pronte per il completamento futuro. |
| C5 | **FIXED** | Paginazione reale `page`/`limit` su `GET /api/projects` e su `elencoProgettiPagine` (anche Supabase), filtri tipo/piattaforma/tag/ricerca/ordine; `/esplora` usa «Carica altri». Provata via curl (risposte 200 con `{"progetti":[],"totale":0,...}`). |

## D. Coerenza codice/database

| # | Stato | Dettaglio |
|---|-------|-----------|
| D1 | **FIXED** | Vedi B9. |
| D2 | **FIXED** | Commenti «MongoDB» aggiornati in `server/index.js`, `db.js`, `supabase.js`. |
| D3 | **FIXED** | Vedi D2. |

**Bug extra trovati e corretti durante le fasi 2–4** (non previsti dalla revisione):

1. Contatore download era incrementato su `GET /api/collezioni` invece di `POST /api/projects/:id/download` → corretto.
2. In `Progetto.jsx` un `useEffect` dei like sui commenti era nel componente sbagliato → crash (ReferenceError) a ogni pagina progetto, mascherato dal catalogo vuoto → spostato nel componente giusto.
3. Il cuore «mi piace» dei commenti non si aggiornava mai: la UI leggeva `commento.likeMio` (mai impostato) invece della mappa `likeCommenti` → corretto (stato + conteggio da `db.cambiaLikeCommento`/`contaLikeCommento`).
4. Lettore PDF in crash: la dipendenza dell'effetto di rendering usava `pronto` (variabile del componente EPUB) invece di `pronta` → corretto.

## E. UX e privacy

| # | Stato | Dettaglio |
|---|-------|-----------|
| E1 | **NEEDS MANUAL VERIFICATION** | Contrasto su dispositivi reali → DEPLOY_CHECKLIST §5 (H5). |
| E2 | **NEEDS MANUAL VERIFICATION** | Responsive su telefono/tablet reali → H5. |
| E3 | **FIXED** | Testo 404 neutro: «L'indirizzo che hai aperto non corrisponde a nessuna pagina…». |
| E4 | **FIXED (verificato a codice)** | `profiles` non ha colonna email; nessun endpoint pubblico la espone; nessuna email in `/u/:username`, pagine progetto, commenti o feed. |
| E5 | **FIXED** | Procedura del primo admin documentata in DEPLOY_CHECKLIST §6 (SQL o admin PocketBase, senza scorciatoie pubbliche). |

## F. Prestazioni e build

| # | Stato | Dettaglio |
|---|-------|-----------|
| F1 | **FIXED** | Tutte le pagine tranne Home con `React.lazy` + fallback di caricamento; chunk principale **733 → 498 kB** (gzip 212 → 147 kB); epub (365 kB) e pdf (444 kB) caricati solo nelle pagine che li usano. Avviso innocuo `INEFFECTIVE_DYNAMIC_IMPORT` su `storage.js` (importato anche staticamente). |
| F2 | **PARTIALLY FIXED** | ESLint (flat config) + Vitest con script `lint`/`test`/`test:guarda`; **23 test** su validazione pubblicazione, moderazione AI, riassunto segnalazioni, formula di tendenza. Lint: da 66 a **27 problemi**; corretti tutti quelli rapidi (import/variabili inutilizzati, hook rinominato `useTitoloPagina`, blocchi vuoti commentati, escape regex). Restano **23 errori + 4 avvisi** che richiedono refactoring profondo, non fatti per non rischiare regressioni a ridosso del lancio: 19× `react-hooks/set-state-in-effect` (caricamento dati/azzeramento stato negli effect), 2× «Cannot create components during render» (`Azioni` e `PulsantiPrincipali` in `Progetto.jsx`), 1× funzione impura durante il render (`Date.now()` in `Leggi.jsx`), 4 avvisi di dipendenze in `Libreria.jsx`. Nessuno è un bug noto; elencati per un futuro passaggio di pulizia. |
| F3 | **NON FIXED (per scelta)** | Cache 30 s: nessuna azione urgente, come da revisione originale. |

## G. Deploy e documentazione

| # | Stato | Dettaglio |
|---|-------|-----------|
| G1 | **FIXED** | `.env.example` completo: `PUBLIC_SITE_URL`, `ALLOWED_ORIGINS`, `SUPABASE_SERVICE_ROLE_KEY`, `PB_SUPERUSER_*` (da ruotare, mai in `VITE_*`), `RATE_LIMIT_AL_MINUTO`, `NODE_ENV`; tabella riassuntiva in DEPLOY_CHECKLIST §1. Compilare il `.env` reale: manuale. |
| G2 | **FIXED** (documenti) | Backup `pb_data` con cron + retention 14 giorni + **procedura di ripristino da provare** in DEPLOY_CHECKLIST §2. |
| G3 | **FIXED** (documenti) | Architettura di produzione passo-passo (Pages + host Node + PocketBase su disco persistente + firewall) in DEPLOY_CHECKLIST §3. |
| G4 | **FIXED** | `supabase/functions/r2-sign` **esiste** ed è già documentata nel README; istruzioni di attivazione in DEPLOY_CHECKLIST §4. |
| G5 | **FIXED** | Rotazione credenziali superuser in produzione: DEPLOY_CHECKLIST §1. |

## H. Verifiche manuali residue (tutte in DEPLOY_CHECKLIST §5)

| # | Stato | Cosa |
|---|-------|------|
| H1 | **NEEDS MANUAL VERIFICATION** | Header di sicurezza sull'host reale (`curl -sI`). |
| H2 | **NEEDS MANUAL VERIFICATION** | Redirect HTTP→HTTPS (`curl -I http://…`). |
| H3 | **NEEDS MANUAL VERIFICATION** | PocketBase `:8090` NON raggiungibile da Internet. |
| H4 | **NEEDS MANUAL VERIFICATION** | Limiti MIME/dimensione del bucket Supabase nel pannello. |
| H5 | **NEEDS MANUAL VERIFICATION** | Contrasto e responsive su iPhone/Android/tablet reali. |
| H6 | **NEEDS MANUAL VERIFICATION** | Revisione legale di Termini e Privacy (marker nel codice). |
| H7 | **NEEDS MANUAL VERIFICATION** | Lettore EPUB con un EPUB reale su `/leggi/<slug>` (dopo l'upgrade a epubjs 0.4, API verificata a codice e build ok, ma non testato con un libro vero). |
| H8 | **FIXED** | `supabase/functions/r2-sign` esiste (G4). |

---

## Commit (branch `prelaunch-fixes`)

1. `88b6495` WIP snapshot del lavoro in corso (34 file)
2. `bc84b3a` fix(legal): A1–A5
3. `46c9ca4` fix(security): B1–B5, B8, B10 + bug contatore download
4. `0cd588a` chore(deps): override postcss-selector-parser
5. `164e96c` chore(deps): react-router-dom 6→7
6. `79726fd` chore(deps): epubjs 0.3→0.4 + @xmldom/xmldom
7. `8a387c3` chore(deps): vite 5→8
8. `52d8c8d` feat(fase3): C1–C5, D2/D3
9. `6459d5b` fix(quality): F1/F2, E3 + 3 bug runtime (like commenti, PDF reader) + lint rapidi

**File principali toccati:** `server/index.js`, `server/validazione.mjs` (nuovo), `server/validazione.test.mjs` (nuovo), `server/pb-setup.mjs`, `server/pb-mongo.mjs`, `src/lib/db.js`, `src/lib/moderazione.js` + test (nuovo), `src/lib/contatto.js` (nuovo), `src/lib/limiti.js`, `src/lib/hooks.js`, `schema.sql`, `src/App.jsx`, `src/pages/{Progetto,Pubblica,Profilo,Admin,Esplora,Accedi,RecuperaPassword,NuovaPassword,NonTrovata,Leggi,Tag,Impostazioni,Notifiche,Collezione}.jsx`, `src/components/layout/{Layout,StaffLayout}.jsx`, `.env.example`, `package.json`, `eslint.config.js` (nuovo), `README.md`, `DEPLOY_CHECKLIST.md` (nuovo).

**Nuove variabili d'ambiente:** `ALLOWED_ORIGINS`, `SUPABASE_SERVICE_ROLE_KEY`, `RATE_LIMIT_AL_MINUTO` (facoltativa), `NODE_ENV` (già previste: `PUBLIC_SITE_URL`, `PB_SUPERUSER_*`).

**Nuove dipendenze:** `express-rate-limit`, `helmet`, `cors`, `eslint` + plugin, `vitest`; aggiornate react-router-dom, epubjs, vite; rimossa `mongodb`.

## Decisioni che restano a te

1. **F2**: i 27 problemi di lint residui richiedono refactoring (effect → hook dedicati, componenti estratti): farli ora o dopo il lancio?
2. **C1/PocketBase**: attivare il ripristino password anche in modalità PocketBase serve un SMTP: vuoi un server email gratuito (es. Resend/Brevo) o resta il messaggio onesto?
3. **Produzione**: scelta dell'host per API + PocketBase (Railway/Fly/VPS) e impostazione di `SUPABASE_SERVICE_ROLE_KEY` e credenziali ruotate.
4. **Supabase bucket**: restringere i tipi MIME nel pannello (lista pronta in `src/lib/limiti.js`).
