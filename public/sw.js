/*
 * Service worker di FreeHub (Fase 4): permette l'installazione come PWA e
 * tiene in cache l'interfaccia per aprirla anche offline.
 *
 * Strategie, in due righe:
 *  - navigazioni (le pagine): prima la rete, poi la cache — così dopo un
 *    aggiornamento del sito si vede subito la versione nuova;
 *  - file statici (script, stili, immagini con nome a hash): prima la cache,
 *    che è più rapida — essendo a hash, restano validi per sempre.
 *
 * Le chiamate a /api/ e tutto ciò che viene da altri domini (Supabase,
 * archivio file) non toccano la cache: i dati restano sempre freschi.
 */

const CACHE = 'freehub-v1'
// L'«app shell»: ciò che serve per mostrare l'interfaccia senza rete
const ESSENZIALI = ['/', '/manifest.webmanifest', '/favicon.svg']

self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(ESSENZIALI))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((tutte) => Promise.all(tutte.filter((nome) => nome !== CACHE).map((nome) => caches.delete(nome))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (evento) => {
  const richiesta = evento.request
  // Solo GET, solo il nostro dominio, mai l'API: i dati non si mettono in cache
  if (richiesta.method !== 'GET') return
  const url = new URL(richiesta.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/')) return

  // Pagine: rete prima, cache come riserva
  if (richiesta.mode === 'navigate') {
    evento.respondWith(
      fetch(richiesta)
        .then((risposta) => {
          const copia = risposta.clone()
          caches.open(CACHE).then((cache) => cache.put(richiesta, copia))
          return risposta
        })
        .catch(() => caches.match(richiesta).then((inCache) => inCache ?? caches.match('/'))),
    )
    return
  }

  // File statici: cache prima, poi rete (e si aggiorna la cache)
  evento.respondWith(
    caches.match(richiesta).then(
      (inCache) =>
        inCache ??
        fetch(richiesta).then((risposta) => {
          if (risposta.ok) {
            const copia = risposta.clone()
            caches.open(CACHE).then((cache) => cache.put(richiesta, copia))
          }
          return risposta
        }),
    ),
  )
})
