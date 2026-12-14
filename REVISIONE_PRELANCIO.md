# REVISIONE PRE-LANCIO — FreeHub

**Progetto:** `/Users/raffaeleocchipinti/Desktop/Freehub`  
**Branch:** `main` (working tree con modifiche non commitate)  
**Verdetto:** NON PRONTO alla messa online — ci sono bloccanti legali e lacune di sicurezza.  
**Nota:** nessun file è stato modificato; questo è solo un report di revisione.

---

## A. Bloccanti legali (NON pubblicare senza averli risolti)

| # | Cosa manca o è sbagliato | Dove | Cosa fare |
|---|---------------------------|------|-----------|
| A1 | Manca il pulsante **Segnala su commenti e profili**. Esiste solo sui progetti. | `src/pages/Progetto.jsx` (componente `Commento`, riga ~92), `src/pages/Profilo.jsx` | Aggiungere pulsante Segnala anche su commenti/risposte e su `/u/:username`. |
| A2 | L’API `/api/reports` accetta solo `target_tipo: 'progetto'`; lo schema SQL permette anche `commento` e `utente`, ma il codice non li supporta. | `server/index.js` POST `/api/reports` (riga 730-746, hardcoded `target_tipo: 'progetto'` riga 737); `src/lib/db.js` `inviaSegnalazione` (riga 457-467) | Estendere API e funzione client così che `target_tipo` possa essere `progetto`, `commento`, `utente`. |
| A3 | Quando un contenuto viene nascosto/rimosso (AI o moderatore), **l’autore non riceve una notifica con il motivo**. Il motivo è salvato (`motivo_ai`, `punteggio_ai`) ma non comunicato. | `server/index.js` moderazione progetti/commenti (righe 437-506); `src/lib/db.js` `cambiaStatoProgetto`, `eliminaProgetto`, `eliminaCommento` | Aggiungere notifica (tabella `notifiche`) all’autore con motivo e data ogni volta che un contenuto viene nascosto, eliminato o approvato con riserva. |
| A4 | Manca la **casella obbligatoria “Confermo di avere i diritti per pubblicare questo contenuto”** nella pagina `/pubblica`, e il valore non viene salvato. | `src/pages/Pubblica.jsx` (intero form, righe 132-672) | Aggiungere checkbox obbligatoria prima del tasto Pubblica e salvare il valore (es. nuovo campo `diritti_confermati` boolean su `projects`). |
| A5 | Nel **piè di pagina non c’è l’email di contatto** (solo link a `/contatti`). L’email c’è solo dentro i testi di Termini/Privacy e nella pagina `/contatti`. | `src/components/layout/Layout.jsx` funzione `PièDiPagina` (riga 197-209) | Aggiungere email di contatto visibile nel footer (oltre a `/contatti`). |

> **Nota legale:** i testi di Termini e Privacy sono presenti e non sono segnaposto, ma vanno fatti verificare a un professionista per il valore giuridico (`DA FAR VERIFICARE A UN PROFESSIONISTA`).

---

## B. Sicurezza (da sistemare prima del deploy)

| # | Gravità | Cosa | Dove | Cosa fare |
|---|---------|------|------|-----------|
| B1 | IMPORTANTE | Nessun controllo **lato server su tipo MIME e dimensione dei file caricati**: il file va diretto a Supabase Storage dal browser; un client malintenzionato può aggirare i limiti di `Pubblica.jsx`. | `src/lib/storage.js` `caricaFile` (riga 48-79); `schema.sql` bucket `freehub` (riga 450-466) | Aggiungere validazione server-side (estensione, MIME, dimensione) prima di salvare i percorsi su `projects`/`project_files`; configurare limiti MIME sul bucket Supabase. |
| B2 | IMPORTANTE | **Rate limit solo sui commenti** (1 al minuto, in memoria, vale per una singola istanza). Like, segnalazioni, download, registrazione non sono protetti. | `server/index.js` riga 831-958 | Aggiungere rate limiting (es. `express-rate-limit`) su registrazione, login, like, segnalazioni, download; preferibilmente condiviso (Redis) se più istanze. |
| B3 | IMPORTANTE | L’API Express **non configura CORS**. Se frontend e API stanno su domini diversi in produzione, le richieste falliscono o sono aperte a tutti senza restrizioni. | `server/index.js` | Aggiungere `cors` con origine restrittiva (dominio di produzione). |
| B4 | IMPORTANTE | Manca intestazioni di sicurezza: **HSTS, X-Frame-Options, X-Content-Type-Options, Content-Security-Policy**. Rischio clickjacking e MIME sniffing. | `server/index.js` (o proxy/Reverse Proxy in produzione) | Aggiungere middleware helmet o intestazioni manuali; verificare CSP per non rompere iframe sandbox e lettori. |
| B5 | IMPORTANTE | **HTTPS sull’API Node non verificato**: in produzione l’host Node deve servire HTTPS (o stare dietro proxy con terminazione TLS). | `server/index.js` `avvia()` (riga 1274-1286), deploy | Configurare TLS o proxy (Cloudflare/Nginx) con redirect HTTP→HTTPS. |
| B6 | IMPORTANTE | Pannello admin PocketBase `http://<host>:8090/_/` potrebbe essere **esposto pubblicamente** se PocketBase non è bound solo a localhost o non è dietro firewall. | `npm run pb` (`127.0.0.1:8090` in dev), README riga 63 | In produzione bindare PocketBase solo su interfaccia privata o proteggerlo con firewall/auth forte. |
| B7 | IMPORTANTE | `npm audit`: **8 vulnerabilità** (3 high: `xmldom` via epubjs, `react-router` open redirect/constructor injection/ReDoS; 5 moderate: `esbuild` dev-only, `postcss-selector-parser` build). | `package.json` | Valutare `npm audit fix --force` (breaking: epubjs 0.4, react-router 7) e testare lettore EPUB e rotte; altrimenti patchare selettivamente. |
| B8 | MINORE | Dipendenza **`mongodb` installata ma non usata** dal codice (solo riferimenti nei commenti). | `package.json` riga 32 | Rimuovere se non serve. |
| B9 | IMPORTANTE | **Incoerenza stato progetti su Supabase**: il codice inserisce progetti direttamente con stato `approvato` (se rischio basso), ma la RLS di `schema.sql` permette l’insert solo con `stato = 'in_attesa'` (riga 346-348). In modalità Supabase i progetti a rischio basso fallirebbero. | `src/lib/db.js` `pubblicaProgetto` (riga 334-345); `schema.sql` policy “Pubblicazione dei propri progetti” (riga 346-348) | Allineare: o inserire sempre `in_attesa` e lasciare che l’admin approvi, oppure modificare la policy RLS per permettere `approvato` quando deciso dall’AI. |
| B10 | IMPORTANTE | **Eliminazione account incompleta senza `SUPABASE_SERVICE_ROLE_KEY`**: l’utente di auth Supabase (email/password) non viene cancellato e la riga `profiles` resta anonimizzata (non c’è policy DELETE su `profiles`). | `server/index.js` DELETE `/api/account` (riga 569-658); `schema.sql` policy profili (riga 301-307, solo UPDATE) | Impostare `SUPABASE_SERVICE_ROLE_KEY` in produzione per cancellare l’utente auth, oppure aggiungere policy delete e anonimizzazione completa. |
| B11 | MINORE | Nessuna protezione contro **CSRF** sulle rotte mutative dell’API (stateful tramite JWT in header, ma da verificare). | `server/index.js` | Valutare CSRF token o SameSite sui cookie se si usano cookie per sessione. |

---

## C. Funzionalità mancanti o incomplete

| # | Gravità | Cosa | Dove | Cosa fare |
|---|---------|------|------|-----------|
| C1 | IMPORTANTE | **Recupero password (“password dimenticata”) mancante**: non c’è pagina né link da `/accedi`, anche se Supabase lo supporta. | `src/pages/Accedi.jsx` | Aggiungere link “Password dimenticata” e pagina che chiama `supabase.auth.resetPasswordForEmail`. |
| C2 | MINORE | Route **`/admin` dichiarata due volte** in `App.jsx` (riga 97 e 114): la seconda è codice morto che reindirizza a `/staff`. | `src/App.jsx` riga 97 e 114 | Rimuovere la seconda dichiarazione e tenere una sola rotta coerente. |
| C3 | MINORE | `contaLikeCommento` in modalità MongoDB/PocketBase **restituisce sempre 0** (“endpoint non esposto”). | `src/lib/db.js` riga 644-655 | Esporre endpoint `/api/comments/:id/like/count` o usare un conteggio alternativo. |
| C4 | MINORE | Collezioni: tabelle presenti in `schema.sql` ma il codice frontend non le usa pienamente (pagine Collezioni/Collezione/CreaCollezione non cablate o “in arrivo”). | `src/pages/Collezioni.jsx`, `Collezione.jsx`, `CreaCollezione.jsx`; `src/App.jsx` riga 84-86 | Completare o togliere le rotte/tabelle non usate. |
| C5 | MINORE | Nessuna **paginazione vera**: `elencoProgetti` carica fino a 500 righe e filtra in memoria. | `src/lib/db.js` `elencoProgetti` (riga 184-209); `server/index.js` GET `/api/projects` (riga 274-281, limit 500) | Aggiungere paginazione (`page`/`limit`) se il catalogo cresce. |

---

## D. Coerenza tra codice e database / bug logici

| # | Gravità | Cosa | Dove | Cosa fare |
|---|---------|------|------|-----------|
| D1 | IMPORTANTE | Vedasi B9: stato progetto all’inserimento non coerente con RLS Supabase. | `src/lib/db.js` / `schema.sql` | Allineare. |
| D2 | MINORE | Commento in `server/index.js` riga 778 parla di “MongoDB” ma il motore è ora PocketBase; commento datato. | `server/index.js` riga 778-780 | Aggiornare commento. |
| D3 | MINORE | `src/lib/db.js` cita `mongodb` come modalità attiva ma non c’è implementazione MongoDB reale (solo PocketBase e Supabase). | `src/lib/supabase.js` riga 16-18; `src/lib/db.js` riga 20 | Pulire riferimenti a MongoDB se non serve. |

---

## E. UX, accessibilità, interfaccia

| # | Gravità | Cosa | Dove | Cosa fare |
|---|---------|------|------|-----------|
| E1 | MINORE | Contrasto e tema chiaro/scuro: **da verificare visivamente** su dispositivi reali (WCAG AA). Non rilevabile solo dal codice. | `src/index.css`, `src/lib/hooks.js` | Test con strumento di contrasto e su dispositivi reali. |
| E2 | MINORE | Responsive: **da verificare su telefono/tablet reali** (il codice sembra predisposto, ma non testato). | `src/components/layout/Layout.jsx` | Test su dispositivi reali. |
| E3 | COSMETICO | Pagina 404 (`NonTrovata.jsx`) testo “ancora?” un po’ informale. | `src/pages/NonTrovata.jsx` riga 14 | Opzionale: rendere più neutro. |
| E4 | MINORE | Verificare che l’email dell’utente non compaia in pagine pubbliche (`/u/:username` o nei progetti pubblici). | `src/pages/Profilo.jsx`, `src/pages/Progetto.jsx` | Confermare che email non appaia in pagine pubbliche. |
| E5 | COSMETICO | Pulsante “Diventa admin” in `/admin` richiede di eseguire SQL manuale: spartano ma funzionante. | `src/pages/Admin.jsx` riga 236-239 | Documentare meglio o creare procedura guidata per il primo admin. |

---

## F. Prestazioni e build

| # | Gravità | Cosa | Dove | Cosa fare |
|---|---------|------|------|-----------|
| F1 | MINORE | Chunk principale **733 kB** (> 500 kB warning Rollup). | `vite build` output | Valutare `manualChunks` o code-split per ridurre il caricamento iniziale. |
| F2 | MINORE | Nessuno script di **lint né di test** in `package.json`. | `package.json` scripts | Aggiungere `eslint` e test (vitest/jest) per CI. |
| F3 | MINORE | Cache progetti lato client dura solo 30s; accettabile ma da tenere monitorato. | `src/lib/db.js` riga 24-28 | Nessuna azione urgente. |

---

## G. Deploy, produzione, README, manutenzione

| # | Gravità | Cosa | Dove | Cosa fare |
|---|---------|------|------|-----------|
| G1 | IMPORTANTE | `PUBLIC_SITE_URL` va impostato in `.env` per sitemap e feed corretti in produzione. | `.env.example` riga 16-18; `server/index.js` `basePubblica` riga 151-153 | Compilare `.env` con dominio pubblico. |
| G2 | IMPORTANTE | Backup del database PocketBase (`pocketbase/pb_data/`, singolo file SQLite) **non documentato come procedura operativa** (solo menzionato “backup regolare” in README). | `README.md` riga 217 | Documentare backup programmato del file SQLite e test di ripristino. |
| G3 | IMPORTANTE | Produzione richiede **host Node separato per l’API** + PocketBase su disco persistente; Cloudflare Pages serve solo il frontend. | `README.md` riga 213-218 | Preparare documento di deploy con variabili d’ambiente produzione. |
| G4 | NON VERIFICATO | Esistenza della funzione Supabase `r2-sign` citata in `README.md` (Cloudflare R2) non verificata nel repository. | `README.md` riga 152-159; `src/lib/storage.js` riga 59-69 | Verificare che `supabase/functions/r2-sign` esista se si usa `VITE_ARCHIVIO=r2`. |
| G5 | MINORE | `npm run pb:setup` crea le collezioni PocketBase, ma in produzione le credenziali superuser (`PB_SUPERUSER_*`) devono essere ruotate e non finite mai in `VITE_*` variabili. | `.env.example`, README riga 63 | Ruffare variabili segrete in produzione. |

---

## H. Cose NON VERIFICATE (da controllare prima del lancio)

| # | Cosa | Come verificare |
|---|------|-----------------|
| H1 | Esposizione pubblica del pannello PocketBase `http://<host>:8090/_/` | Provare a raggiungerlo dall’esterno; deve essere irraggiungibile o protetto. |
| H2 | CORS e intestazioni sicurezza sull’host Node di produzione | Effettuare richieste da dominio diverso e controllare header risposta (`curl -I`). |
| H3 | Forzatura HTTPS sull’API | Accedere via HTTP e verificare redirect a HTTPS. |
| H4 | Limiti MIME/dimensione bucket Supabase `freehub` | Dashboard Supabase → Storage → bucket `freehub` → impostazioni. |
| H5 | Responsive e contrasto su dispositivi reali | Aprire su iPhone/Android/Tablet e usare strumento di contrasto (es. DevTools). |
| H6 | Efficacia legale di Termini e Privacy | Far revisionare a un avvocato (`DA FAR VERIFICARE A UN PROFESSIONISTA`). |
| H7 | `npm audit fix --force` non rompe il lettore EPUB | Eseguire in un branch di prova e testare `/leggi` con un EPUB. |
| H8 | Esistenza funzione `supabase/functions/r2-sign` (se si usa R2) | `ls supabase/functions/` o dashboard Supabase. |

---

## Output comandi eseguiti (riassunto)

```
npm install        → ok, 327 pacchetti, 8 vulnerabilità (5 moderate, 3 high)
npm run build      → ok, 6,2 s, dist/ generata (chunk principale 733 kB)
npm audit          → 8 vulnerabilità (elencate al §B7)
```

Non sono presenti script di lint né di test in `package.json` (né `eslint` né `vitest`): da aggiungere se si vuole CI di qualità.

---

**Prossimi passi consigliati:** risolvere prima i 5 bloccanti legali (A1-A5), poi le voci di sicurezza critiche (B1-B5, B7, B9, B10), infine il resto. Dopo ogni intervento, rieseguire `npm run build` e `npm audit` e riconsegnare il report aggiornato.
