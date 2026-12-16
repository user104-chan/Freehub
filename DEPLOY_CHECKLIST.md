# Checklist di messa online — FreeHub

Tutto ciò che serve per passare da «funziona sul mio Mac» a «online e sicuro».
Le voci con ☐ vanno fatte a mano (pannelli web, server, dispositivi reali): il
codice del sito non può farle al posto tuo. Aggiorna questa pagina spuntando
ciò che hai completato.

---

## 1. Variabili d'ambiente (G1)

Copia `.env.example` in `.env` sul server dell'API e compila:

| Variabile | Dove si usa | Note |
| --- | --- | --- |
| `PB_URL` | API | In produzione su disco persistente: `http://127.0.0.1:8090` (mai esposto su Internet) |
| `PB_SUPERUSER_EMAIL` / `PB_SUPERUSER_PASSWORD` | API | **Ruotali** rispetto a quelli di sviluppo; sono segreti solo server-side, MAI con prefisso `VITE_` |
| `MONGODB_DB` | API | Nome logico del database PocketBase (`freehub`) |
| `PORT` | API | Porta dell'API dietro il reverse proxy |
| `PUBLIC_SITE_URL` | Sitemap, feed RSS | Es. `https://freehub.example` (senza slash finale) |
| `ALLOWED_ORIGINS` | API (CORS) | Solo i domini pubblicati, separati da virgola; in produzione **nessun wildcard** |
| `RATE_LIMIT_AL_MINUTO` | API | Facoltativo; predefinito 30 richieste/minuto |
| `NODE_ENV` | API | `production`: attiva CORS restrittivo, redirect HTTP→HTTPS, avvisi avvio |
| `VITE_DATA_BACKEND` | Browser | `mongodb` = passa dall'API (predefinito) |
| `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` | Browser | Solo chiavi **anon** (pubbliche per progetto) |
| `SUPABASE_SERVICE_ROLE_KEY` | API (solo server) | Serve a cancellare davvero l'utente Auth quando un account viene eliminato; **MAI nel browser** |
| `VITE_ARCHIVIO` | Browser | `supabase` (predefinito), `b2` (Backblaze B2) oppure `r2` |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | `r2`: solo nella Edge Function `r2-sign` (via `supabase secrets set`); `b2`: solo API Node | MAI nel browser, niente prefisso `VITE_` |
| `B2_ENDPOINT`, `B2_DOWNLOAD_URL` | API (solo server) | Solo con `b2`: endpoint S3 e dominio pubblico di B2 |

Regole ferree:

- Nessun segreto nelle variabili `VITE_*`: finiscono nel bundle pubblico.
- `.env` non si committa mai: solo `.env.example` (già così).
- Se `SUPABASE_SERVICE_ROLE_KEY` manca in produzione, l'API lo segnala
  all'avvio e la cancellazione dell'account lascia l'utente Auth (senza dati
  personali): considerala obbligatoria.

☐ Compilare `.env` sul server dell'API con i valori di produzione.

---

## 2. PocketBase: backup e ripristino (G2)

PocketBase tiene tutto in `pocketbase/pb_data` (database SQLite + file).
Backup = copiare quella cartella mentre il servizio è attivo è sicuro abbastanza
per un sito piccolo, ma la via più pulita è il comando integrato.

### Backup manuale (da fare subito dopo il deploy, per verificare)

```bash
# Con il superuser: crea un backup zip dentro pb_backups
./pocketbase/pocketbase admin backup
# Oppure, a servizio fermo, semplice copia:
cp -R pocketbase/pb_data backup/pb_data-$(date +%Y%m%d-%H%M)
```

### Backup automatico (cron sul server)

```bash
crontab -e
# Ogni notte alle 3:20, zip di pb_data, tienine 14
20 3 * * * cd /percorso/FreeHub && zip -qr backup/pb_data-$(date +\%Y\%m\%d).zip pocketbase/pb_data && ls -1t backup/pb_data-*.zip | tail -n +15 | xargs rm -f
```

☐ Cartella `backup/` fuori dal web root e inclusa in backup esterni (es. disco separato).
☐ Conservazione: 14 giorni (regola semplice: abbastanza da accorgersi di un problema).

### Ripristino provato (obbligatorio almeno una volta)

```bash
# Ferma PocketBase, sostituisci i dati, riavvia
npm run pb-stop 2>/dev/null; pkill -f 'pocketbase serve' ; sleep 2
rm -rf pocketbase/pb_data && unzip -q backup/pb_data-ESempio.zip -d pocketbase/
npm run pb        # riparte su 127.0.0.1:8090
curl -s http://127.0.0.1:8090/api/health   # deve rispondere 200
```

☐ Ripristino provato con un backup reale (non solo creato).

---

## 3. Architettura di produzione (G3)

```
Browser
  → Netlify (frontend statico, HTTPS incluso)               sito
  → Node API su host separato (server/index.js, :3001)      dati/moderazione
      → PocketBase su disco persistente (127.0.0.1:8090)    SQLite
      → Supabase Auth/Storage o Backblaze B2                account e file
```

> Cloudflare Pages va bene uguale (il file `public/_redirects` è compatibile
> con entrambi). Le istruzioni qui sotto usano **Netlify**: piano gratuito
> senza carta di credito, dominio `nome.netlify.app`.

### Passi

1. **Frontend su Netlify**: collegare il repository Git (build `npm run build`,
   cartella `dist`) e impostare SOLO le variabili `VITE_*` nel pannello
   (Site settings → Environment variables), fra cui `VITE_API_BASE_URL` con
   l'URL pubblico dell'API. In alternativa: `netlify deploy --prod --dir=dist`.
2. **API su un host Node** (Railway/Fly/VPS): `npm ci --omit=dev` poi
   `node server/index.js`; inserisci `.env` (sez. 1). Davanti all'API metti un
   reverse proxy HTTPS (Caddy/Nginx o quello della piattaforma).
3. **PocketBase sullo stesso host dell'API**, disco **persistente**, avvio:
   ```bash
   ./pocketbase/pocketbase serve --http=127.0.0.1:8090
   ```
   (lo script `npm run pb` già fa così). Con systemd: `Restart=always`.
4. **Firewall**: porta dell'API aperta solo via proxy; **8090 non raggiungibile
   da Internet** (B6): tienilo su `127.0.0.1` o su rete privata.
   ```bash
   curl -m 3 http://IP-PUBBLICO:8090/api/health   # DEVE fallire (timeout)
   ```

☐ Sito su Pages, API su host Node con HTTPS, PocketBase su disco persistente.
☐ ☐ Test `:8090` da fuori fatto e fallito (com'è giusto che sia).

Nota antispam: nella dashboard Supabase → Authentication, imposta una
conferma email e considera CAPTCHA/limiti se noti iscrizioni fake.

### Rate limit su più istanze

`express-rate-limit` conta in memoria: con **una sola istanza** API va bene.
Se ne esegui più copie dietro load balancer, serve un store condiviso
(es. `rate-limit-redis`): altrimenti ogni istanza avrebbe il suo contatore.

---

## 4. Archivio file R2 (G4/H8)

La funzione `supabase/functions/r2-sign/index.ts` **esiste** ed è documentata
nel README («Archivio file: Supabase Storage oggi, Cloudflare R2 domani»).
Attivazione (solo quando `VITE_ARCHIVIO=r2`):

```bash
supabase secrets set R2_ACCOUNT_ID=... R2_ACCESS_KEY_ID=... R2_SECRET_ACCESS_KEY=... R2_BUCKET=freehub
supabase functions deploy r2-sign
```

☐ Con `VITE_ARCHIVIO=supabase`: bucket `freehub` creato da `schema.sql`,
limite 100 MB/file incluso; i **tipi MIME** si restringono nel pannello
Supabase (Storage → bucket freehub → Allowed MIME types; la lista condivisa è
in `src/lib/limiti.js` → `MIME_BUCKETS`). ☐ Fallo nel pannello.
☐ Con `VITE_ARCHIVIO=b2` (Backblaze B2): il bucket può restare **privato**
(i file sono distribuiti dall'API con `GET /api/archivio/file/…`, lettura
firmata lato server); CORS con regole PUT/DELETE dall'origin del sito
(PutBucketCors); limite file lato API (200 MB in `src/lib/limiti.js`);
B2 non offre limiti MIME per chiave: la convalida è solo server-side.
☐ Controlla anche il cap di banda del piano gratuito.
☐ Con `VITE_ARCHIVIO=r2`: funzione distribuita e caricamento provato.

---

## 5. Verifiche manuali prima di aprire al pubblico (H1–H7)

Comandi e controlli da eseguire sull'ambiente di produzione.

### H1 · Header di sicurezza

```bash
curl -sI https://TUO-DOMINIO/api/health | grep -iE 'content-security|x-frame|x-content|strict-transport|cross-origin'
```

☐ CSP presente, `X-Content-Type-Options: nosniff`, HSTS sulle pagine.

### H2 · Redirect HTTP→HTTPS

```bash
curl -sI http://TUO-DOMINIO | head -3    # deve rispondere 301/308 verso https
```

☐ Redirect attivo (in produzione, con `trust proxy`).

### H3 · PocketBase non esposto

```bash
curl -m 3 http://IP-PUBBLICO:8090/api/health   # timeout = perfetto
```

☐ Non raggiungibile da fuori.

### H4 · Limiti del bucket Supabase

☐ Pannello → Storage → `freehub`: file_size_limit 100 MB, MIME restringibili.
Prova: carica un file > 100 MB e verifica il rifiuto (anche lato client c'è lo
stesso limite in `src/lib/limiti.js`).

### H5 · Contrasto e responsive su dispositivi veri

☐ iPhone: navigazione in basso, lettore EPUB, tema chiaro/scuro.
☐ Android: come sopra + PWA «installa» su un gioco web.
☐ Tablet: griglie a 3–4 colonne, nessun testo tagliato.

### H6 · Revisione legale di Termini e Privacy

☐ Un professionista legge `src/pages/Termini.jsx` e `src/pages/Privacy.jsx`
(dentro il codice c'è il marker «DA FAR VERIFICARE A UN PROFESSIONISTA»).
Nessun testo legale è stato inventato durante lo sviluppo: la revisione è
obbligatoria prima di aprire al pubblico.

### H7 · Lettore EPUB con un libro vero

☐ `/leggi/<slug>` con un EPUB reale: apertura, cambio testo, segnalibro,
chiusura e riapertura → riprende dalla pagina letta.

---

## 6. Primo admin (E5)

Dopo la registrazione del tuo account:

1. Apri il **SQL Editor di Supabase**:
   ```sql
   update profiles set ruolo = 'admin' where username = 'il-tuo-username';
   ```
2. Con PocketBase puro (modalità API): apri la collezione `profiles` nell'admin
   di PocketBase (`http://127.0.0.1:8090/_/`, solo dal server) e imposta
   `ruolo = "admin"` al tuo record.
3. Esci e rientra nel sito: compare la voce «Staff» nel menu.

Non esistono scorciatoie pubbliche per diventare admin: la promozione avviene
solo dal database da parte tua.

---

## 7. Nota su CSRF (B11)

L'autenticazione usa token **nell'header Authorization** (mai cookie): un sito
esterno non può far partire richieste autenticate a nome dell'utente, quindi la
protezione CSRF classica non è necessaria. Se in futuro si passasse a cookie di
sessione: `HttpOnly`, `Secure`, `SameSite=Lax` **e** token CSRF da verificare
server-side.
