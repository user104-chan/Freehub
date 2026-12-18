# Guida: mettere FreeHub online (Mac + Tailscale + Netlify, gratis)

Configurazione funzionante sul Mac dell'autore (dicembre 2026).
Niente carte di credito: Render, Koyeb e Hugging Face Spaces ora chiedono carta
o abbonamento PRO anche per i piani «gratuiti».

```
Visitatori
   │
   ▼
Netlify  ─────────────►  frontend (pagine statiche), gratis, sempre online
   │
   ▼
Tailscale Funnel  ────►  https://macbook-air-di-jay-jay.taileec28e.ts.net
   │                        indirizzo HTTPS fisso del Mac
   ▼
Mac di casa  ──────────►  API Node + PocketBase (come in locale)
   ▼
Backblaze B2  ─────────►  file degli utenti (bucket privato, servito dall'API)
Supabase  ──────────────►  accessi e profili (già configurato)
```

## Stato attuale (verificato)

- **API pubblica**: `https://macbook-air-di-jay-jay.taileec28e.ts.net`
  (elenco progetti, avatar e download verificati con risposta 200)
- **Frontend compilato** con l'URL dell'API incorporato: cartella `dist/`
- **Tailscale installato** sul Mac, account `ciaouserloso@`, Funnel abilitato
- **Backup del database** su B2 ogni 10 minuti (`server/pb-backup.mjs`)

## Pubblicare le pagine su Netlify (5 minuti)

1. **app.netlify.com** → **Sign up with GitHub** (account gratuito)
2. **https://app.netlify.com/drop** → trascina la cartella **`dist`** del progetto
3. Il sito è online su `https://<nome-scelto>.netlify.app`

Per aggiornare: `VITE_API_BASE_URL=<url-api> npm run build` e trascina di nuovo
`dist` (o collega GitHub su Netlify per l'auto-deploy a ogni push).

## Come è fatto Tailscale (per riattivarlo)

```bash
open -a Tailscale        # avvia l'app (menu bar)
tailscale status         # verifica il login
tailscale funnel 3001    # riattiva il tunnel pubblico verso l'API
```

## Limiti di questa configurazione

- **API, PocketBase e Funnel girano come processi di una sessione di sviluppo**:
  chiudendo l'app di sviluppo si fermano e l'indirizzo pubblico va offline.
  Per la permanenza serve registrarli come servizi di avvio di macOS
  (LaunchAgent, senza password) — vede il punto successivo.
- **Il Mac deve restare acceso** e collegato a internet.
- In modalità sviluppo l'API accetta richieste da qualunque origine (CORS
  aperto): antesponi `ALLOWED_ORIGINS` con il dominio Netlify in produzione.

## Per un sito sempre online (prossimo passo)

Registrare API, PocketBase e Funnel come **LaunchAgent** di macOS (avvio
automatico a ogni login, senza password): lo script e i file di configurazione
si preparano sul repository. In alternativa, su un host con carta (Render/VPS)
lo schema è già pronto: `render.yaml`, `server/render-avvia.mjs`, backup su B2.
