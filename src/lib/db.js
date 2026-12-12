/**
 * LIVELLO DATI — l'unico punto del sito che conosce «da dove vengono i dati»
 * (vincolo n. 5 delle specifiche).
 *
 * In Fase 1 queste funzioni leggono i dati di esempio in src/data/.
 * In Fase 2 la stessa identica API parlerà con Supabase (Postgres):
 * le pagine non dovranno cambiare nemmeno una riga.
 *
 * Tutte le funzioni sono asincrone e restituiscono Promise, proprio come
 * faranno con il database vero.
 */

import { autoriEsempio, commentiEsempio, progettiEsempio } from '@/data/progetti-esempio'
import { punteggioTendenza } from '@/lib/trending'

// Piccolo ritardo simulato: serve solo a far vedere gli stati di caricamento
// in Fase 1. In Fase 2 il ritardo lo farà la rete, per davvero.
const RITARDO_MS = 120

function attendi(ms = RITARDO_MS) {
  return new Promise((risolvi) => setTimeout(risolvi, ms))
}

// Aggiunge al progetto i dati dell'autore (in un database vero sarebbe un JOIN)
function conAutore(progetto) {
  const autore = autoriEsempio.find((a) => a.id === progetto.autore_id) ?? null
  return { ...progetto, autore }
}

// Solo i progetti approvati compaiono nel catalogo
function approvati() {
  return progettiEsempio.filter((p) => p.stato === 'approvato').map(conAutore)
}

// Commenti con i dati dell'autore incorporati
function commentiConAutore(commenti) {
  return commenti.map((c) => ({
    ...c,
    autore: autoriEsempio.find((a) => a.id === c.autore_id) ?? null,
    risposte: (c.risposte ?? []).map((r) => ({
      ...r,
      autore: autoriEsempio.find((a) => a.id === r.autore_id) ?? null,
    })),
  }))
}

/**
 * Elenco dei progetti con filtri e ordinamento.
 * filtri: { tipo, piattaforma, tag: [], ricerca, ordine: 'tendenza'|'novita'|'like'|'download' }
 */
export async function elencoProgetti(filtri = {}) {
  await attendi()
  const {
    tipo = 'tutti',
    piattaforma = 'tutti',
    tag = [],
    ricerca = '',
    ordine = 'tendenza',
  } = filtri

  let lista = approvati()

  if (tipo !== 'tutti') lista = lista.filter((p) => p.tipo === tipo)
  if (piattaforma !== 'tutti') lista = lista.filter((p) => p.piattaforme?.includes(piattaforma))
  if (tag.length > 0) lista = lista.filter((p) => tag.every((t) => p.tag?.includes(t)))

  const q = ricerca.trim().toLowerCase()
  if (q) {
    lista = lista.filter((p) =>
      [
        p.titolo,
        p.descrizione,
        (p.tag ?? []).join(' '),
        p.autore_libro ?? '',
        p.autore?.username ?? '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(q),
    )
  }

  if (ordine === 'tendenza') lista.sort((a, b) => punteggioTendenza(b) - punteggioTendenza(a))
  else if (ordine === 'novita') lista.sort((a, b) => new Date(b.creato_il) - new Date(a.creato_il))
  else if (ordine === 'like') lista.sort((a, b) => b.like_count - a.like_count)
  else if (ordine === 'download') lista.sort((a, b) => b.download_count - a.download_count)

  return lista
}

// Progetti «In evidenza» per il banner della home
export async function progettiInEvidenza(limite = 3) {
  await attendi()
  return approvati()
    .filter((p) => p.in_evidenza)
    .sort((a, b) => punteggioTendenza(b) - punteggioTendenza(a))
    .slice(0, limite)
}

// Righe «Di tendenza» e «Novità» della home
export async function diTendenza(limite = 10) {
  await attendi()
  return approvati()
    .sort((a, b) => punteggioTendenza(b) - punteggioTendenza(a))
    .slice(0, limite)
}

export async function novita(limite = 10) {
  await attendi()
  return approvati()
    .sort((a, b) => new Date(b.creato_il) - new Date(a.creato_il))
    .slice(0, limite)
}

// Riga «Dai creatori che segui»: vuota finché non esistono i follow (Fase 3)
export async function daiCreatoriSeguiti() {
  await attendi()
  return []
}

// Un singolo progetto, col suo slug; null se non esiste (o non è approvato)
export async function progettoPerSlug(slug) {
  await attendi()
  const progetto = progettiEsempio.find((p) => p.slug === slug && p.stato === 'approvato')
  if (!progetto) return null
  const commenti = commentiConAutore(commentiEsempio[slug] ?? [])
  return { ...conAutore(progetto), commenti }
}

// Commenti di un progetto (con risposte), per la pagina del progetto
export async function commentiPerProgetto(slug) {
  await attendi()
  return commentiConAutore(commentiEsempio[slug] ?? [])
}

// Tutti i tag del catalogo, in ordine alfabetico (per i filtri di Esplora)
export async function elencoTag() {
  await attendi(30)
  const insieme = new Set()
  for (const p of progettiEsempio) for (const t of p.tag ?? []) insieme.add(t)
  return [...insieme].sort((a, b) => a.localeCompare(b, 'it'))
}

// Profilo pubblico di un autore, dal suo username (usato da /u/:username)
export async function autorePerUsername(username) {
  await attendi()
  const autore = autoriEsempio.find((a) => a.username === username)
  if (!autore) return null
  return { ...autore, progetti: approvati().filter((p) => p.autore_id === autore.id) }
}
