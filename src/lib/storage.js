/**
 * LIVELLO DI ARCHIVIAZIONE DEI FILE (vincolo n. 5: un solo livello dati).
 *
 * Due modalità, scelta con VITE_ARCHIVIO in .env:
 *  - 'supabase' (predefinita, per provare subito): bucket pubblico «freehub»
 *    su Supabase Storage. Ogni utente scrive solo in utenti/<suo-id>/…
 *  - 'r2' (Cloudflare R2, come da specifiche): il browser chiede a una
 *    funzione server (Edge Function «r2-sign») un URL FIRMATO per caricare
 *    o scaricare: le chiavi R2 non arrivano mai nel browser.
 *
 * In modalità demo (nessuna chiave configurata) le funzioni non toccano
 * la rete e restituiscono valori nulli.
 */

import { supabase } from '@/lib/supabase'

const BUCKET = 'freehub'
const ambiente = import.meta.env ?? {}
const MODALITA = ambiente.VITE_ARCHIVIO === 'r2' ? 'r2' : 'supabase'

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

  if (MODALITA === 'r2') {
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

// URL pubblico stabile (copertine e screenshot). Sincrono: costruisce
// l'indirizzo dal percorso, senza chiamate di rete. Null in demo.
export function urlPubblico(percorso) {
  if (!supabase || !percorso) return null
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(percorso)
  return data?.publicUrl ?? null
}

// URL per SCARICARE un file (il pulsante Installa). Con R2 è un URL
// firmato generato al momento dalla funzione server.
export async function urlDownload(percorso) {
  if (!supabase || !percorso) return null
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
  if (MODALITA === 'r2') {
    await supabase.functions.invoke('r2-sign', { body: { azione: 'delete', percorso } })
    return
  }
  const { error } = await supabase.storage.from(BUCKET).remove([percorso])
  if (error) throw new Error(`Rimozione del file non riuscita: ${erroreLeggibile(error)}`)
}
