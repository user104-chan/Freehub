# Guida: mettere FreeHub online (Mac + tunnel + Netlify, gratis)

Questa è la configurazione che funziona davvero sul Mac dell'autore (dicembre 2026).
Niente carte di credito: Render, Koyeb e Hugging Face Spaces ora chiedono carta o
abbonamento PRO anche per i piani «gratuiti», quindi l'API resta sul Mac pubblico
tramite un tunnel.

```
Visitatori
   │
   ▼
Netlify  ─────────────►  frontend (le pagine statiche), gratis, sempre online
   │                        (cartella dist trascinata su app.netlify.com/drop)
   ▼
Mac di casa  ──────────►  API Node + PocketBase (come in locale)
   │                        pubblico tramite tunnel HTTPS loca.lt
   ▼
Backblaze B2  ─────────►  file degli utenti (bucket privato, servito dall'API)
Supabase  ──────────────►  accessi e profili (già configurato)
```

## Cosa è già pronto

- **API pubblica**: `https://loose-friends-flash.loca.lt` (verificata: elenco
  progetti, avatar, download)
- **Frontend compilato** con l'URL dell'API incorporato: cartella `dist/`
- **Backup del database**: su B2 ogni 10 minuti (`server/pb-backup.mjs`) se in
  futuro si sposta l'API su un server

## Pubblicare le pagine su Netlify (5 minuti)

1. Vai su **app.netlify.com** → **Sign up with GitHub** (account gratuito,
   nessuna carta)
2. Apri **https://app.netlify.com/drop**
3. Trascina la cartella **`dist`** del progetto FreeHub nella pagina
4. Il sito è online su `https://<nome-scelto>.netlify.app`

Per aggiornare il sito: `VITE_API_BASE_URL=<url-api> npm run build` e trascina
nuovamente `dist` (o collega il repository GitHub su Netlify per l'auto-deploy).

## Limiti di questa configurazione (leggere)

- **L'indirizzo del tunnel cambia a ogni riavvio** del tunnel (`localtunnel`
  assegna un sottodominio casuale). Finché il tunnel resta in esecuzione, l'indirizzo
  resta lo stesso.
- **API, PocketBase e tunnel girano come processi di questa sessione**: chiudendo
  l'app di sviluppo si fermano. Per un sito sempre online servono un server
  (Render+VPS) o Tailscale sul Mac (richiede la password del Mac per l'installazione).
- **Il Mac deve restare acceso** e collegato a internet.
- In modalità sviluppo l'API accetta richieste da qualunque origine (CORS aperto):
  antesponi `ALLOWED_ORIGINS` con il dominio Netlify se passi in produzione.

## Passaggi per un sito permanente e stabile

1. **Tailscale sul Mac** (gratuito): `brew install --cask tailscale`, poi
   `tailscale login` e `tailscale funnel 3001` — indirizzo HTTPS fisso
   `https://<mac>.<tailnet>.ts.net`. Richiede la password del Mac una volta sola.
2. **Oppure Render/VPS** con carta: lo script di deploy è già pronto
   (`render.yaml`, `server/render-avvia.mjs`, backup su B2 incluso).
3. Quando l'API avrà un indirizzo fisso, aggiorna `VITE_API_BASE_URL` e
   `ALLOWED_ORIGINS` sul frontend e ricompila.
