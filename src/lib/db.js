/**
 * LIVELLO DATI — l'unico punto del sito che conosce «da dove vengono i dati»
 * (vincolo n. 5 delle specifiche).
 *
 * Due modalità, UNA STESSA API per le pagine:
 *  - 'demo'     : nessuna chiave configurata → dati di esempio in memoria
 *                 (perfetto per provare il catalogo senza setup);
 *  - 'mongodb'  : API Node server-side → dati applicativi in MongoDB Atlas.
 *  - 'supabase' : modalità precedente con dati applicativi in Postgres.
 *
 * Tutte le funzioni sono asincrone e restituiscono la stessa forma di dati
 * nelle due modalità, così le pagine non sanno in quale modalità si trova il sito.
 */

import { autoriEsempio, commentiEsempio, progettiEsempio } from '@/data/progetti-esempio'
import { punteggioTendenza } from '@/lib/trending'
import { supabase, modalitaDati as MODALITA } from '@/lib/supabase'

export const modalitaDati = MODALITA
const DEMO = MODALITA === 'demo'
const MONGODB = MODALITA === 'mongodb'
const API_BASE_URL = import.meta.env?.VITE_API_BASE_URL ?? ''

async function richiestaMongo(percorso, opzioni = {}) {
  const intestazioni = { Accept: 'application/json' }
  if (opzioni.body !== undefined) intestazioni['Content-Type'] = 'application/json'

  if (supabase) {
    const { data, error } = await supabase.auth.getSession()
    if (error) throw new Error(messaggioErrore(error))
    if (data.session?.access_token) {
      intestazioni.Authorization = `Bearer ${data.session.access_token}`
    }
  }

  const risposta = await fetch(`${API_BASE_URL}/api${percorso}`, {
    ...opzioni,
    headers: intestazioni,
    body: opzioni.body === undefined ? undefined : JSON.stringify(opzioni.body),
  })
  const dati = await risposta.json()
  if (!risposta.ok) throw new Error(dati.error ?? `Errore API (${risposta.status}).`)
  return dati
}

/* ════════════════════════════════════════════════════════════════════
   AIUTANTI COMUNI (identici nelle due modalità)
   ════════════════════════════════════════════════════════════════════ */

// Da titolo a slug: «Il Giardino di Vetro» → «il-giardino-di-vetro»
export function slugDaTitolo(titolo) {
  const base = String(titolo ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // via gli accenti
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return base || 'progetto'
}

// Iniziali per l'avatar: «Mara Fontana» → «MF»
export function inizialiDaNome(nome) {
  const parti = String(nome ?? '').trim().split(/\s+/).filter(Boolean)
  if (parti.length === 0) return '?'
  if (parti.length === 1) return parti[0].slice(0, 2).toUpperCase()
  return (parti[0][0] + parti[parti.length - 1][0]).toUpperCase()
}

// Colore stabile dell'avatar, dall'username
export function coloreDaUsername(username) {
  let somma = 0
  for (const c of String(username ?? '')) somma = (somma + c.charCodeAt(0)) % 6
  return somma
}

// Converte una riga della tabella profiles nella forma usata dall'interfaccia
function personaDaProfilo(profilo) {
  if (!profilo) return null
  const username = profilo.username ?? 'utente'
  const nome = profilo.nome || username
  return {
    id: profilo.id,
    username,
    nome,
    bio: profilo.bio ?? '',
    avatar_url: profilo.avatar_url ?? null,
    creato_il: profilo.creato_il,
    avatar_iniziali: inizialiDaNome(nome),
    colore_avatar: coloreDaUsername(username),
  }
}

// Ricostruisce l'albero dei commenti (risposte) da un elenco piatto
export function alberoCommenti(righe) {
  const mappa = new Map()
  for (const r of righe) mappa.set(r.id, { ...r, risposte: [] })
  const radici = []
  for (const nodo of mappa.values()) {
    nodo.autore = personaDaProfilo(nodo.autore)
    if (nodo.parent_id && mappa.has(nodo.parent_id)) {
      mappa.get(nodo.parent_id).risposte.push(nodo)
    } else {
      radici.push(nodo)
    }
  }
  return radici
}

// Messaggi d'errore leggibili per i problemi tipici
function messaggioErrore(errore) {
  const testo = errore?.message ?? String(errore)
  if (testo.includes('row-level security') || testo.includes('permission denied')) {
    return 'Operazione non consentita: servono i permessi giusti (moderatore o admin).'
  }
  if (testo.includes('duplicate key')) {
    return 'Elemento già esistente: titolo o username sono già in uso.'
  }
  return testo
}

// Filtri e ordinamento condivisi (usati sia in demo sia con Supabase)
function filtraEOrdina(lista, filtri = {}) {
  const {
    tipo = 'tutti',
    piattaforma = 'tutti',
    tag = [],
    ricerca = '',
    ordine = 'tendenza',
  } = filtri

  let elenco = lista
  if (tipo !== 'tutti') elenco = elenco.filter((p) => p.tipo === tipo)
  if (piattaforma !== 'tutti') elenco = elenco.filter((p) => p.piattaforme?.includes(piattaforma))
  if (tag.length > 0) elenco = elenco.filter((p) => tag.every((t) => p.tag?.includes(t)))

  const q = ricerca.trim().toLowerCase()
  if (q) {
    elenco = elenco.filter((p) =>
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

  const ordinata = [...elenco]
  if (ordine === 'tendenza') ordinata.sort((a, b) => punteggioTendenza(b) - punteggioTendenza(a))
  else if (ordine === 'novita') ordinata.sort((a, b) => new Date(b.creato_il) - new Date(a.creato_il))
  else if (ordine === 'like') ordinata.sort((a, b) => b.like_count - a.like_count)
  else if (ordine === 'download') ordinata.sort((a, b) => b.download_count - a.download_count)
  return ordinata
}

// Aggiunge l'autore «pronto all'uso» a una riga del database
function elaboraProgetto(riga) {
  return { ...riga, autore: personaDaProfilo(riga.autore) }
}

/* ════════════════════════════════════════════════════════════════════
   MODALITÀ DEMO — i dati di esempio, come in Fase 1
   ════════════════════════════════════════════════════════════════════ */

const RITARDO_MS = 120

function attendi(ms = RITARDO_MS) {
  return new Promise((risolvi) => setTimeout(risolvi, ms))
}

function demoApprovati() {
  return progettiEsempio
    .filter((p) => p.stato === 'approvato')
    .map((p) => ({ ...p, autore: autoriEsempio.find((a) => a.id === p.autore_id) ?? null }))
}

function demoCommentiConAutore(commenti) {
  return commenti.map((c) => ({
    ...c,
    autore: autoriEsempio.find((a) => a.id === c.autore_id) ?? null,
    risposte: (c.risposte ?? []).map((r) => ({
      ...r,
      autore: autoriEsempio.find((a) => a.id === r.autore_id) ?? null,
    })),
  }))
}

const RICHIEDE_SUPABASE = 'Questa funzione richiede un account configurato: completa .env (vedi README).'

/* ════════════════════════════════════════════════════════════════════
   API PUBBLICA — una funzione per pagina, modalità decisa qui dentro
   ════════════════════════════════════════════════════════════════════ */

/** Elenco dei progetti con filtri e ordinamento. */
export async function elencoProgetti(filtri = {}) {
  if (DEMO) {
    await attendi()
    return filtraEOrdina(demoApprovati(), filtri)
  }
  if (MONGODB) {
    const righe = await richiestaMongo('/projects')
    return filtraEOrdina(righe.map(elaboraProgetto), filtri)
  }
  const { data, error } = await supabase
    .from('projects')
    .select('*, autore:profiles(*)')
    .eq('stato', 'approvato')
    .limit(500)
  if (error) throw new Error(messaggioErrore(error))
  return filtraEOrdina((data ?? []).map(elaboraProgetto), filtri)
}

/** Progetti «In evidenza» per il banner della home. */
export async function progettiInEvidenza(limite = 3) {
  if (DEMO) {
    await attendi()
    return demoApprovati()
      .filter((p) => p.in_evidenza)
      .sort((a, b) => punteggioTendenza(b) - punteggioTendenza(a))
      .slice(0, limite)
  }
  const tutti = await elencoProgetti({})
  return tutti
    .filter((p) => p.in_evidenza)
    .sort((a, b) => punteggioTendenza(b) - punteggioTendenza(a))
    .slice(0, limite)
}

/** Righe «Di tendenza» della home. */
export async function diTendenza(limite = 10) {
  if (DEMO) {
    await attendi()
    return demoApprovati()
      .sort((a, b) => punteggioTendenza(b) - punteggioTendenza(a))
      .slice(0, limite)
  }
  const tutti = await elencoProgetti({})
  return tutti
    .sort((a, b) => punteggioTendenza(b) - punteggioTendenza(a))
    .slice(0, limite)
}

/** Righe «Novità» della home. */
export async function novita(limite = 10) {
  if (DEMO) {
    await attendi()
    return demoApprovati()
      .sort((a, b) => new Date(b.creato_il) - new Date(a.creato_il))
      .slice(0, limite)
  }
  const tutti = await elencoProgetti({ ordine: 'novita' })
  return tutti.slice(0, limite)
}

/** Riga «Dai creatori che segui»: si riempirà con i follow (Fase 3). */
export async function daiCreatoriSeguiti() {
  await attendi()
  return []
}

/** Un singolo progetto col suo slug; null se non esiste o non è visibile. */
export async function progettoPerSlug(slug) {
  if (DEMO) {
    await attendi()
    const p = progettiEsempio.find((x) => x.slug === slug && x.stato === 'approvato')
    if (!p) return null
    const commenti = demoCommentiConAutore(commentiEsempio[slug] ?? [])
    return { ...p, autore: autoriEsempio.find((a) => a.id === p.autore_id) ?? null, commenti }
  }
  if (MONGODB) {
    const progetto = await richiestaMongo(`/projects/slug/${encodeURIComponent(slug)}`)
    if (!progetto) return null
    return {
      ...elaboraProgetto(progetto),
      commenti: alberoCommenti(progetto.commenti ?? []),
    }
  }
  const { data: p, error } = await supabase
    .from('projects')
    .select('*, autore:profiles(*)')
    .eq('slug', slug)
    .maybeSingle()
  if (error) throw new Error(messaggioErrore(error))
  if (!p) return null
  const { data: righe, error: erroreCommenti } = await supabase
    .from('comments')
    .select('*, autore:profiles(*)')
    .eq('project_id', p.id)
    .eq('nascosto', false)
    .order('creato_il', { ascending: true })
  if (erroreCommenti) throw new Error(messaggioErrore(erroreCommenti))
  return { ...elaboraProgetto(p), commenti: alberoCommenti(righe ?? []) }
}

/** Commenti di un progetto (con risposte), indipendenti dalla pagina. */
export async function commentiPerProgetto(slug) {
  const p = await progettoPerSlug(slug)
  return p?.commenti ?? []
}

/** Tutti i tag del catalogo, in ordine alfabetico (per i filtri di Esplora). */
export async function elencoTag() {
  if (DEMO) {
    await attendi(30)
    const insieme = new Set()
    for (const p of progettiEsempio) for (const t of p.tag ?? []) insieme.add(t)
    return [...insieme].sort((a, b) => a.localeCompare(b, 'it'))
  }
  const tutti = await elencoProgetti({})
  const insieme = new Set()
  for (const p of tutti) for (const t of p.tag ?? []) insieme.add(t)
  return [...insieme].sort((a, b) => a.localeCompare(b, 'it'))
}

/** Profilo pubblico + progetti approvati di un autore, dal suo username. */
export async function autorePerUsername(username) {
  if (DEMO) {
    await attendi()
    const autore = autoriEsempio.find((a) => a.username === username)
    if (!autore) return null
    return {
      persona: autore,
      progetti: demoApprovati().filter((p) => p.autore_id === autore.id),
    }
  }
  if (MONGODB) {
    const risultato = await richiestaMongo(`/authors/${encodeURIComponent(username)}`)
    if (!risultato) return null
    return {
      persona: personaDaProfilo(risultato.persona),
      progetti: (risultato.progetti ?? []).map(elaboraProgetto),
    }
  }
  const { data: profilo, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('username', username)
    .maybeSingle()
  if (error) throw new Error(messaggioErrore(error))
  if (!profilo) return null
  const { data: progetti, error: erroreProgetti } = await supabase
    .from('projects')
    .select('*, autore:profiles(*)')
    .eq('autore_id', profilo.id)
    .eq('stato', 'approvato')
    .order('creato_il', { ascending: false })
  if (erroreProgetti) throw new Error(messaggioErrore(erroreProgetti))
  return { persona: personaDaProfilo(profilo), progetti: (progetti ?? []).map(elaboraProgetto) }
}

/** Aggiorna il proprio profilo (nome, username, bio). */
export async function aggiornaProfilo(id, campi) {
  if (DEMO) throw new Error(RICHIEDE_SUPABASE)
  if (!supabase) throw new Error(RICHIEDE_SUPABASE)
  const { error } = await supabase.from('profiles').update(campi).eq('id', id)
  if (error) throw new Error(messaggioErrore(error))
}

/**
 * Pubblica un progetto: lo inserisce con stato «in_attesa».
 * `dati` contiene tutti i campi già pronti (percorsi dei file inclusi).
 * Restituisce { id, slug } del progetto creato.
 */
export async function pubblicaProgetto(dati, idUtente) {
  if (DEMO) throw new Error(RICHIEDE_SUPABASE)
  if (MONGODB) return richiestaMongo('/projects', { method: 'POST', body: dati })

  // Slug unico: dal titolo; se occupato si aggiunge -2, -3, …
  const base = slugDaTitolo(dati.titolo)
  let slug = base
  for (let n = 2; n < 50; n += 1) {
    const { data: occupato } = await supabase.from('projects').select('id').eq('slug', slug).maybeSingle()
    if (!occupato) break
    slug = `${base}-${n}`
  }

  const { data, error } = await supabase
    .from('projects')
    .insert({ ...dati, autore_id: idUtente, slug, stato: 'in_attesa' })
    .select('id, slug')
    .single()
  if (error) throw new Error(messaggioErrore(error))
  return data
}

/** Coda di moderazione: progetti «in_attesa» e «nascosto» (solo moderatori). */
export async function elencoModerazione() {
  if (DEMO) throw new Error(RICHIEDE_SUPABASE)
  if (MONGODB) {
    const righe = await richiestaMongo('/moderation/projects')
    return righe.map(elaboraProgetto)
  }
  const { data, error } = await supabase
    .from('projects')
    .select('*, autore:profiles(*)')
    .in('stato', ['in_attesa', 'nascosto'])
    .order('creato_il', { ascending: true })
  if (error) throw new Error(messaggioErrore(error))
  return (data ?? []).map(elaboraProgetto)
}

/** Approva o nasconde un progetto (solo moderatori: lo protegge un trigger). */
export async function cambiaStatoProgetto(id, stato) {
  if (DEMO) throw new Error(RICHIEDE_SUPABASE)
  if (MONGODB) {
    await richiestaMongo(`/moderation/projects/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: { stato },
    })
    return
  }
  const { error } = await supabase.from('projects').update({ stato }).eq('id', id)
  if (error) throw new Error(messaggioErrore(error))
}

/** Elimina un progetto e i suoi file dall'archivio. */
export async function eliminaProgetto(progetto) {
  if (DEMO) throw new Error(RICHIEDE_SUPABASE)
  if (MONGODB) {
    await richiestaMongo(`/projects/${encodeURIComponent(progetto.id)}`, { method: 'DELETE' })
  } else {
    const { error } = await supabase.from('projects').delete().eq('id', progetto.id)
    if (error) throw new Error(messaggioErrore(error))
  }
  // Il database è già pulito: i file si possono rimuovere anche dopo
  const percorsi = [progetto.cover_path, ...(progetto.immagini ?? []), progetto.file_path].filter(Boolean)
  for (const percorso of percorsi) {
    try {
      const { eliminaFile } = await import('@/lib/storage')
      await eliminaFile(percorso)
    } catch {
      // Se un file non si rimuove, il progetto è comunque eliminato
    }
  }
}

/** Pulsante «Segnala»: registra una segnalazione (la gestione: Fase 5). */
export async function inviaSegnalazione({ target_id, motivo, idUtente }) {
  if (DEMO) throw new Error(RICHIEDE_SUPABASE)
  if (MONGODB) {
    await richiestaMongo('/reports', { method: 'POST', body: { target_id, motivo } })
    return
  }
  const { error } = await supabase
    .from('reports')
    .insert({ target_tipo: 'progetto', target_id, motivo, user_id: idUtente })
  if (error) throw new Error(messaggioErrore(error))
}

/** Elenco delle segnalazioni aperte (solo moderatori e admin). */
export async function elencoSegnalazioni() {
  if (DEMO) throw new Error(RICHIEDE_SUPABASE)
  if (MONGODB) return richiestaMongo('/moderation/reports')
  const { data, error } = await supabase
    .from('reports')
    .select('*')
    .order('creato_il', { ascending: false })
    .limit(100)
  if (error) throw new Error(messaggioErrore(error))
  return data ?? []
}

/** Segna una segnalazione come risolta. */
export async function risolviSegnalazione(id) {
  if (DEMO) throw new Error(RICHIEDE_SUPABASE)
  if (MONGODB) {
    await richiestaMongo(`/moderation/reports/${encodeURIComponent(id)}/resolve`, { method: 'PATCH' })
    return
  }
  const { error } = await supabase.from('reports').update({ stato: 'risolta' }).eq('id', id)
  if (error) throw new Error(messaggioErrore(error))
}

/** Conta un download (funzione SQL sicura, chiamabile anche senza account). */
export async function incrementaDownload(id) {
  if (DEMO) return
  if (MONGODB) {
    await richiestaMongo(`/projects/${encodeURIComponent(id)}/download`, { method: 'POST' })
    return
  }
  const { error } = await supabase.rpc('incrementa_download', { p_id: id })
  if (error) throw new Error(messaggioErrore(error))
}
