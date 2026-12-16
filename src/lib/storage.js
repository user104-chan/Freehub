/**
 * LIVELLO DI ARCHIVIAZIONE DEI FILE (vincolo n. 5: un solo livello dati).
 *
 * Tre modalità, scelta con VITE_ARCHIVIO in .env:
 *  - 'supabase' (predefinita, per provare subito): bucket pubblico «freehub»
 *    su Supabase Storage. Ogni utente scrive solo in utenti/<suo-id>/…
 *  - 'b2' (Backblaze B2, compatibile S3): il browser chiede all'API Node
 *    (POST /api/archivio/firma) un URL FIRMATO per caricare o cancellare:
 *    le chiavi non arrivano mai nel browser. I download sono pubblici
 *    il browser parla solo con l'API (/api/archivio/firma per i caricamenti,
 *    /api/archivio/file per lettura e download: il bucket resta privato).
 *  - 'r2' (Cloudflare R2, come da specifiche): stesso schema, ma la firma
 *    arriva dalla Edge Function «r2-sign» di Supabase.
 *
 * In modalità demo (nessuna chiave configurata) le funzioni non toccano
 * la rete e restituiscono valori nulli.
 */

import { supabase } from '@/lib/supabase'

const BUCKET = 'freehub'
const ambiente = import.meta.env ?? {}
const MODALITA = ['b2', 'r2'].includes(ambiente.VITE_ARCHIVIO) ? ambiente.VITE_ARCHIVIO : 'supabase'
// Base dell'API Node (modalità b2): in sviluppo il proxy di Vite la inoltra,
// in produzione è il dominio dell'API (VITE_API_BASE_URL).
const API_BASE = ambiente.VITE_API_BASE_URL ?? ''

// 'demo' | 'supabase' | 'r2' — usato per i messaggi all'utente
export function archivioAttivo() {
  if (!supabase) return 'demo'
  return MODALITA
}

// Percorso casuale e ordinato: utenti/<id>/prefisso/<tempo>-<casuale>.<est>
function generaPercorso(idUtente, nomeFile, prefisso = '') {
  const pulito = String(nomeFile ?? 'file').replace(/[^a-zA-Z0-9._-]/g, '_')
  const est = (pulito.split('.').pop() ?? 'bin').toLowerCase().slice(0, 10)
  const base = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  return `utenti/${idUtente}/${prefisso}${base}.${est}`
}

// Messaggi d'errore leggibili per i problemi comuni
function erroreLeggibile(errore) {
  const testo = errore?.message ?? String(errore)
  if (testo.includes('security policy') || testo.includes('row-level')) {
    return "l'archivio ha rifiutato l'operazione: le regole di sicurezza del bucket bloccano questa cartella (riesegui la sezione «ARCHIVIO FILE» di schema.sql nell'editor SQL di Supabase)"
  }
  return testo
}

// Chiede all'API Node un URL firmato per l'archivio esterno (modalità b2).
async function firmaDaApi(azione, percorso, tipoContenuto) {
  const { data, error } = await supabase.auth.getSession()
  if (error || !data.session?.access_token) {
    throw new Error("Per caricare i file devi aver effettuato l'accesso.")
  }
  const apiBase = ambiente.VITE_API_BASE_URL ?? ''
  const risposta = await fetch(`${apiBase}/api/archivio/firma`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${data.session.access_token}`,
    },
    body: JSON.stringify({ azione, percorso, tipoContenuto }),
  })
  const dati = await risposta.json().catch(() => ({}))
  if (!risposta.ok) throw new Error(dati.error ?? `Firma dell'archivio non riuscita (codice ${risposta.status}).`)
  return dati.url
}

/**
 * Carica un file e restituisce il percorso da salvare nel database.
 * opzioni: { prefisso: 'coperture/' | 'immagini/' | '' }
 */
export async function caricaFile(file, opzioni = {}) {
  if (!supabase) {
    throw new Error('Archivio non configurato: aggiungi le chiavi Supabase in .env (vedi README).')
  }
  const { data: datiSessione } = await supabase.auth.getUser()
  const utente = datiSessione?.user
  if (!utente) throw new Error("Per caricare i file devi aver effettuato l'accesso.")

  const percorso = generaPercorso(utente.id, file.name, opzioni.prefisso ?? '')
  const tipoContenuto = file.type || 'application/octet-stream'

  if (MODALITA === 'b2') {
    // 1) chiedi l'URL firmato alla nostra API  2) carica direttamente su B2
    const url = await firmaDaApi('put', percorso, tipoContenuto)
    const risposta = await fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': tipoContenuto },
      body: file,
    })
    if (!risposta.ok) throw new Error(`Caricamento sull'archivio non riuscito (codice ${risposta.status}).`)
  } else if (MODALITA === 'r2') {
    // 1) chiedi l'URL firmato alla funzione server  2) carica direttamente su R2
    const { data, error } = await supabase.functions.invoke('r2-sign', {
      body: { azione: 'put', percorso, tipoContenuto },
    })
    if (error) throw new Error(`Funzione r2-sign: ${erroreLeggibile(error)}`)
    const risposta = await fetch(data.url, {
      method: 'PUT',
      headers: { 'Content-Type': tipoContenuto },
      body: file,
    })
    if (!risposta.ok) throw new Error(`Caricamento su R2 non riuscito (codice ${risposta.status}).`)
  } else {
    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(percorso, file, { contentType: tipoContenuto, upsert: false })
    if (error) throw new Error(`Caricamento non riuscito: ${erroreLeggibile(error)}`)
  }

  return percorso
}

// URL pubblico stabile (copertine, avatar, screenshot). Sincrono: costruisce
// l'indirizzo dal percorso, senza chiamate di rete. Null in demo.
// In modalità b2 il bucket resta PRIVATO: il file viene distribuito dalla
// nostra API (/api/archivio/file), che lo legge con un URL firmato.
export function urlPubblico(percorso) {
  if (!supabase || !percorso) return null
  if (MODALITA === 'b2') return `${API_BASE}/api/archivio/file/${percorso}`
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(percorso)
  return data?.publicUrl ?? null
}

// URL per SCARICARE un file (il pulsante Installa). In modalità b2 passa
// dalla stessa rotta dell'API, con ?scarica=1 per riceverlo come allegato.
export async function urlDownload(percorso) {
  if (!supabase || !percorso) return null
  if (MODALITA === 'b2') {
    const nome = encodeURIComponent(percorso.split('/').pop() ?? 'file')
    return `${API_BASE}/api/archivio/file/${percorso}?scarica=1&nome=${nome}`
  }
  if (MODALITA === 'r2') {
    const { data, error } = await supabase.functions.invoke('r2-sign', {
      body: { azione: 'get', percorso },
    })
    if (error) throw new Error(`Funzione r2-sign: ${erroreLeggibile(error)}`)
    return data.url
  }
  return urlPubblico(percorso)
}

// Rimuove un file (usato quando l'admin o l'autore eliminano un progetto)
export async function eliminaFile(percorso) {
  if (!supabase || !percorso) return
  if (MODALITA === 'b2') {
    await firmaDaApi('delete', percorso)
    return
  }
  if (MODALITA === 'r2') {
    await supabase.functions.invoke('r2-sign', { body: { azione: 'delete', percorso } })
    return
  }
  const { error } = await supabase.storage.from(BUCKET).remove([percorso])
  if (error) throw new Error(`Rimozione del file non riuscita: ${erroreLeggibile(error)}`)
}
