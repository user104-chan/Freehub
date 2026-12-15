/**
 * LIVELLO DATI — l'unico punto del sito che conosce «da dove vengono i dati»
 * (vincolo n. 5 delle specifiche).
 *
 * Due modalità, UNA STESSA API per le pagine:
 *  - 'demo'     : nessun backend configurato → catalogo vuoto, senza dati fittizi;
 *  - 'mongodb'  : API Node server-side → dati applicativi in PocketBase (SQLite).
 *  - 'supabase' : modalità precedente con dati applicativi in Postgres.
 *
 * Tutte le funzioni sono asincrone e restituiscono la stessa forma di dati
 * nelle due modalità, così le pagine non sanno in quale modalità si trova il sito.
 */

import { punteggioTendenza, punteggioConsiglio } from '@/lib/trending'
import { valutaContenuto } from '@/lib/moderazione'
import { EMAIL_CONTATTO } from '@/lib/contatto'
import { supabase, modalitaDati as MODALITA } from '@/lib/supabase'

export const modalitaDati = MODALITA
const DEMO = MODALITA === 'demo'
const MONGODB = MODALITA === 'mongodb'
const API_BASE_URL = import.meta.env?.VITE_API_BASE_URL ?? ''

// Cache semplice per evitare richieste duplicate di elencoProgetti nello stesso render.
const cacheProgetti = { dati: null, timestamp: 0, ttl: 30_000 }

function progettiCacheValidi() {
  return cacheProgetti.dati && Date.now() - cacheProgetti.timestamp < cacheProgetti.ttl
}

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
    ruolo: profilo.ruolo ?? 'utente',
    avatar_url: profilo.avatar_url ?? null,
    cover_url: profilo.cover_url ?? null,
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

/**
 * Notifica di moderazione all'autore di un contenuto (solo in modalità
 * Supabase; in modalità API la scrive il server da solo). Passa dalla
 * funzione SQL «notifica_moderazione» di schema.sql, che verifica che chi
 * chiama sia moderatore o admin: un utente qualunque non può inventare
 * notifiche. Se la funzione non è ancora stata creata nel database, l'errore
 * resta silenzioso: la notifica è un extra, non deve bloccare l'azione.
 */
async function notificaModerazioneSupabase({ destinatario, testo, progettoId = null, progettoSlug = null }) {
  if (!destinatario || !testo) return
  try {
    const { error } = await supabase.rpc('notifica_moderazione', {
      id_destinatario: destinatario,
      testo_notifica: testo,
      id_progetto: progettoId,
      slug_progetto: progettoSlug,
    })
    if (error) console.warn('Notifica di moderazione non inviata:', error.message)
  } catch (e) {
    console.warn('Notifica di moderazione non inviata:', e?.message)
  }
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
   MODALITÀ SENZA BACKEND — nessun contenuto fittizio
   ════════════════════════════════════════════════════════════════════ */

const RICHIEDE_SUPABASE = 'Questa funzione richiede un account configurato: completa .env (vedi README).'

/* ════════════════════════════════════════════════════════════════════
   API PUBBLICA — una funzione per pagina, modalità decisa qui dentro
   ════════════════════════════════════════════════════════════════════ */

/** Elenco dei progetti con filtri e ordinamento. */
export async function elencoProgetti(filtri = {}) {
  if (DEMO) return []

  // Usa la cache se valida, altrimenti rifetch
  if (progettiCacheValidi()) {
    return filtraEOrdina([...cacheProgetti.dati], filtri)
  }

  let righe
  if (MONGODB) {
    righe = await richiestaMongo('/projects')
  } else {
    const { data, error } = await supabase
      .from('projects')
      .select('*, autore:profiles(*), files:project_files(*)')
      .eq('stato', 'approvato')
      .limit(500)
    if (error) throw new Error(messaggioErrore(error))
    righe = data ?? []
  }

  const elaborati = righe.map(elaboraProgetto)
  cacheProgetti.dati = elaborati
  cacheProgetti.timestamp = Date.now()
  return filtraEOrdina([...elaborati], filtri)
}

/**
 * Elenco paginato con filtri applicati LATO DATI (C5): restituisce
 * { progetti, totale } e una pagina di progetti. Serve a «Esplora» e al suo
 * pulsante «Carica altri» quando il catalogo cresce oltre la prima pagina.
 */
export async function elencoProgettiPagine({ pagina = 1, perPagina = 60, tipo, piattaforma, tag, ricerca, ordine } = {}) {
  if (DEMO) return { progetti: [], totale: 0 }

  if (MONGODB) {
    const parametri = new URLSearchParams({ page: String(pagina), limit: String(perPagina) })
    if (tipo) parametri.set('tipo', tipo)
    if (piattaforma) parametri.set('piattaforma', piattaforma)
    if (tag?.length) parametri.set('tag', tag.join(','))
    if (ricerca) parametri.set('ricerca', ricerca)
    if (ordine) parametri.set('ordine', ordine)
    const risposta = await richiestaMongo(`/projects?${parametri}`)
    return { ...risposta, progetti: (risposta.progetti ?? []).map(elaboraProgetto) }
  }

  // Supabase diretto: gli stessi filtri, tradotti in query PostgREST
  let richiesta = supabase
    .from('projects')
    .select('*, autore:profiles(*), files:project_files(*)', { count: 'exact' })
    .eq('stato', 'approvato')
  if (tipo) richiesta = richiesta.eq('tipo', tipo)
  if (piattaforma) richiesta = richiesta.contains('piattaforme', [piattaforma])
  if (tag?.length) richiesta = richiesta.contains('tag', tag)
  if (ricerca) {
    const sicura = String(ricerca).replace(/[%_,()]/g, ' ').trim()
    if (sicura) richiesta = richiesta.or(`titolo.ilike.%${sicura}%,descrizione.ilike.%${sicura}%`)
  }
  if (ordine === 'like') richiesta = richiesta.order('like_count', { ascending: false })
  else if (ordine === 'download') richiesta = richiesta.order('download_count', { ascending: false })
  else if (ordine !== 'tendenza') richiesta = richiesta.order('creato_il', { ascending: false })

  // Nell'ordine «tendenza» il punteggio si calcola a parte (formula in
  // src/lib/trending.js): si portano a casa al massimo 500 righe filtrate e
  // si taglia la pagina qui. Per cataloghi oltre il migliaio serve una vista
  // SQL con il punteggio precalcolato (vedi DEPLOY_CHECKLIST.md).
  const capienza = ordine === 'tendenza' ? 500 : perPagina
  const da = ordine === 'tendenza' ? 0 : (pagina - 1) * perPagina
  const { data, error, count } = await richiesta.range(da, da + capienza - 1)
  if (error) throw new Error(messaggioErrore(error))
  let righe = (data ?? []).map(elaboraProgetto)
  if (ordine === 'tendenza') {
    righe.sort((a, b) => punteggioTendenza(b) - punteggioTendenza(a))
    righe = righe.slice((pagina - 1) * perPagina, pagina * perPagina)
  }
  return { progetti: righe, totale: count ?? righe.length }
}

/** Progetti «In evidenza» per il banner della home. */
export async function progettiInEvidenza(limite = 3) {
  const tutti = await elencoProgetti({})
  return tutti
    .filter((p) => p.in_evidenza)
    .sort((a, b) => punteggioTendenza(b) - punteggioTendenza(a))
    .slice(0, limite)
}

/** Righe «Di tendenza» della home. */
export async function diTendenza(limite = 10) {
  const tutti = await elencoProgetti({})
  return tutti
    .sort((a, b) => punteggioTendenza(b) - punteggioTendenza(a))
    .slice(0, limite)
}

/** Righe «Novità» della home. */
export async function novita(limite = 10) {
  const tutti = await elencoProgetti({ ordine: 'novita' })
  return tutti.slice(0, limite)
}

/** Un singolo progetto col suo slug; null se non esiste o non è visibile. */
export async function progettoPerSlug(slug) {
  if (DEMO) return null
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
    .select('*, autore:profiles(*), files:project_files(*)')
    .eq('slug', slug)
    .maybeSingle()
  if (error) throw new Error(messaggioErrore(error))
  if (!p) return null
  const { data: righe, error: erroreCommenti } = await supabase
    .from('comments')
    .select('*, autore:profiles(*), files:project_files(*)')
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
  if (DEMO) return []
  const tutti = await elencoProgetti({})
  const insieme = new Set()
  for (const p of tutti) for (const t of p.tag ?? []) insieme.add(t)
  return [...insieme].sort((a, b) => a.localeCompare(b, 'it'))
}

/** Profilo pubblico + progetti approvati di un autore, dal suo username. */
export async function autorePerUsername(username) {
  if (DEMO) return null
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
    .select('*, autore:profiles(*), files:project_files(*)')
    .eq('autore_id', profilo.id)
    .eq('stato', 'approvato')
    .order('creato_il', { ascending: false })
  if (erroreProgetti) throw new Error(messaggioErrore(erroreProgetti))
  return { persona: personaDaProfilo(profilo), progetti: (progetti ?? []).map(elaboraProgetto) }
}

/** Aggiorna il proprio profilo (nome, username, bio). */
export async function aggiornaProfilo(id, campi) {
  if (DEMO) return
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
  // La conferma dei diritti è obbligatoria anche qui: è l'ultimo filtro lato client
  if (!dati.diritti_confermati) {
    throw new Error('Conferma di avere i diritti per pubblicare questo contenuto.')
  }
  if (MONGODB) return richiestaMongo('/projects', { method: 'POST', body: dati })

  // Slug unico: dal titolo; se occupato si aggiunge -2, -3, …
  const base = slugDaTitolo(dati.titolo)
  let slug = base
  for (let n = 2; n < 50; n += 1) {
    const { data: occupato } = await supabase.from('projects').select('id').eq('slug', slug).maybeSingle()
    if (!occupato) break
    slug = `${base}-${n}`
  }

  // Moderatore AI (Fase 5): solo un primo giudizio informativo per l'utente.
  // L'inserimento è SEMPRE «in_attesa» (decisione pre-lancio): le regole RLS
  // di schema.sql lo impongono e nessun client può auto-approvarsi. In
  // modalità API è il server, dopo il controllo AI, ad approvare i progetti
  // a rischio basso; con Supabase diretto approva un moderatore dall'area staff.
  const giudizio = valutaContenuto({ titolo: dati.titolo, descrizione: dati.descrizione, tag: dati.tag })

  const { data, error } = await supabase
    .from('projects')
    .insert({
      ...dati,
      autore_id: idUtente,
      slug,
      stato: 'in_attesa',
      punteggio_ai: giudizio.punteggio,
      motivo_ai: giudizio.motivi.join('; ') || null,
    })
    .select('id, slug, stato')
    .single()
  if (error) throw new Error(messaggioErrore(error))

  // Giochi e app: un file per sistema, nella tabella collegata project_files.
  // In file_path resta anche il primo file (non Web) per compatibilità.
  const files = Array.isArray(dati.files) ? dati.files.filter((f) => f && f.piattaforma) : []
  if (files.length > 0) {
    const righe = files.map((f) => ({
      project_id: data.id,
      piattaforma: f.piattaforma,
      file_path: f.file_path,
      file_nome: f.file_nome,
      file_dimensione: f.file_dimensione ?? 0,
    }))
    const { error: erroreFiles } = await supabase.from('project_files').insert(righe)
    if (erroreFiles) throw new Error(messaggioErrore(erroreFiles))
  }

  return { ...data, rischio: giudizio.rischio, motivo: giudizio.motivi.join('; ') || null }
}

/** Coda di moderazione: progetti «in_attesa» e «nascosto» (solo moderatori). */
export async function elencoModerazione() {
  if (DEMO) return []
  if (MONGODB) {
    const righe = await richiestaMongo('/moderation/projects')
    return righe.map(elaboraProgetto)
  }
  const { data, error } = await supabase
    .from('projects')
    .select('*, autore:profiles(*), files:project_files(*)')
    .in('stato', ['in_attesa', 'nascosto'])
    .order('creato_il', { ascending: true })
  if (error) throw new Error(messaggioErrore(error))
  return (data ?? []).map(elaboraProgetto)
}

/** Approva o nasconde un progetto (solo moderatori: lo protegge un trigger).
 * L'autore riceve una notifica leggibile della decisione (senza punteggi AI). */
export async function cambiaStatoProgetto(id, stato) {
  if (DEMO) return
  if (MONGODB) {
    await richiestaMongo(`/moderation/projects/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: { stato },
    })
    return
  }
  // Mi servono autore, titolo e slug per la notifica: prima leggo, poi cambio
  const { data: progetto } = await supabase
    .from('projects')
    .select('autore_id, titolo, slug, motivo_ai')
    .eq('id', id)
    .maybeSingle()
  const { error } = await supabase.from('projects').update({ stato }).eq('id', id)
  if (error) throw new Error(messaggioErrore(error))
  if (progetto) {
    await notificaModerazioneSupabase({
      destinatario: progetto.autore_id,
      testo:
        stato === 'approvato'
          ? `Il tuo progetto «${progetto.titolo}» è stato approvato ed è ora online.`
          : `Il tuo progetto «${progetto.titolo}» è stato nascosto dalla moderazione.${progetto.motivo_ai ? ` Motivo: ${progetto.motivo_ai}.` : ''} Se pensi che sia un errore, scrivi a ${EMAIL_CONTATTO}.`,
      progettoId: id,
      progettoSlug: progetto.slug,
    })
  }
}

/**
 * Cancella definitivamente l'account dell'utente collegato: progetti (con i
 * file), commenti, like, follow, letture, notifiche, segnalazioni e profilo.
 * La chiamata va al server, che agisce con i permessi giusti.
 */
export async function cancellaAccount() {
  if (DEMO) throw new Error('Account non disponibile senza backend configurato.')
  return richiestaMongo('/account', { method: 'DELETE' })
}

/* ── Chat interna dello staff (moderatori e admin) ── */

/** Ultimi messaggi della chat dello staff, dal più vecchio al più recente. */
export async function messaggiStaff() {
  if (DEMO) return []
  const lista = await richiestaMongo('/staff/chat')
  return lista.map((m) => ({
    id: m.id,
    user_id: m.user_id,
    nome: m.nome ?? 'Staff',
    testo: m.testo ?? '',
    creato_il: m.creato_il ? new Date(m.creato_il) : null,
  }))
}

/** Manda un messaggio nella chat dello staff. */
export async function inviaMessaggioStaff(testo) {
  if (DEMO) throw new Error('Chat non disponibile senza backend configurato.')
  return richiestaMongo('/staff/chat', { method: 'POST', body: { testo } })
}

/** Elimina un progetto e i suoi file dall'archivio. «idChiElimina» è
 * facoltativo: quando a cancellare non è l'autore (cioè lo staff), l'autore
 * riceve una notifica. In modalità API la notifica la scrive il server. */
export async function eliminaProgetto(progetto, idChiElimina = null) {
  if (DEMO) return
  if (MONGODB) {
    await richiestaMongo(`/projects/${encodeURIComponent(progetto.id)}`, { method: 'DELETE' })
  } else {
    const { error } = await supabase.from('projects').delete().eq('id', progetto.id)
    if (error) throw new Error(messaggioErrore(error))
    if (idChiElimina && progetto.autore_id && idChiElimina !== progetto.autore_id) {
      await notificaModerazioneSupabase({
        destinatario: progetto.autore_id,
        testo: `Il tuo progetto «${progetto.titolo}» è stato rimosso dalla moderazione. Se pensi che sia un errore, scrivi a ${EMAIL_CONTATTO}.`,
      })
    }
  }
  // Il database è già pulito: i file si possono rimuovere anche dopo.
  // Con i progetti nuovi c'è un file per sistema: si tolgono tutti.
  const percorsi = [
    progetto.cover_path,
    ...(progetto.immagini ?? []),
    ...(progetto.files ?? []).map((f) => f.file_path),
    progetto.file_path,
  ].filter(Boolean)
  for (const percorso of percorsi) {
    try {
      const { eliminaFile } = await import('@/lib/storage')
      await eliminaFile(percorso)
    } catch {
      // Se un file non si rimuove, il progetto è comunque eliminato
    }
  }
}

/** Pulsante «Segnala»: registra una segnalazione di un progetto, di un
 * commento o di un profilo. La gestione è nel pannello staff. */
export async function inviaSegnalazione({ target_tipo = 'progetto', target_id, motivo, idUtente }) {
  if (DEMO) return
  if (MONGODB) {
    await richiestaMongo('/reports', { method: 'POST', body: { target_tipo, target_id, motivo } })
    return
  }
  const { error } = await supabase
    .from('reports')
    .insert({ target_tipo, target_id, motivo, user_id: idUtente })
  if (error) throw new Error(messaggioErrore(error))
}

/** Elenco delle segnalazioni aperte (solo moderatori e admin). */
export async function elencoSegnalazioni() {
  if (DEMO) return []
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
  if (DEMO) return
  if (MONGODB) {
    await richiestaMongo(`/moderation/reports/${encodeURIComponent(id)}/resolve`, { method: 'PATCH' })
    return
  }
  const { error } = await supabase.from('reports').update({ stato: 'risolta' }).eq('id', id)
  if (error) throw new Error(messaggioErrore(error))
}

/* ── Moderazione AI (Fase 5): revisione dei commenti nascosti ── */

/** Elenco dei commenti nascosti (dall'AI o dai moderatori), per la revisione. */
export async function elencoCodaCommenti() {
  if (DEMO) return []
  if (MONGODB) {
    const righe = await richiestaMongo('/moderation/comments')
    return righe.map((r) => ({ ...r, autore: personaDaProfilo(r.autore) }))
  }
  const { data, error } = await supabase
    .from('comments')
    .select('*, progetto:projects(titolo, slug), autore:profiles(*)')
    .eq('nascosto', true)
    .order('creato_il', { ascending: false })
    .limit(100)
  if (error) throw new Error(messaggioErrore(error))
  return (data ?? []).map((r) => ({
    ...r,
    autore: personaDaProfilo(r.autore),
    progetto_titolo: r.progetto?.titolo ?? '(progetto eliminato)',
    progetto_slug: r.progetto?.slug ?? null,
  }))
}

/** Riapre un commento nascosto dopo la revisione (solo moderatori). */
export async function riapriCommento(id) {
  if (DEMO) return
  if (MONGODB) {
    await richiestaMongo(`/moderation/comments/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: { nascosto: false },
    })
    return
  }
  const { error } = await supabase.from('comments').update({ nascosto: false }).eq('id', id)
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

/* ════════════════════════════════════════════════════════════════════
   COMMUNITY (Fase 3) — like, commenti/recensioni, follow, preferiti.
   Il conteggio dei like e dei commenti si aggiorna da solo: su Supabase
   con i trigger di schema.sql, su MongoDB con $inc dentro l'API.
   ════════════════════════════════════════════════════════════════════ */

/** Mette o toglie il «mi piace». Restituisce il NUOVO stato (true = piace). */
export async function cambiaLike(idProgetto, idUtente) {
  if (DEMO) return false
  if (MONGODB) {
    const risposta = await richiestaMongo(`/projects/${encodeURIComponent(idProgetto)}/like`, {
      method: 'POST',
    })
    return Boolean(risposta.mi_piace)
  }
  // C'è già il like? Lo tolgo. Altrimenti lo metto.
  const { data: esistente } = await supabase
    .from('likes')
    .select('user_id')
    .eq('user_id', idUtente)
    .eq('project_id', idProgetto)
    .maybeSingle()
  if (esistente) {
    const { error } = await supabase
      .from('likes')
      .delete()
      .eq('user_id', idUtente)
      .eq('project_id', idProgetto)
    if (error) throw new Error(messaggioErrore(error))
    return false
  }
  const { error } = await supabase
    .from('likes')
    .insert({ user_id: idUtente, project_id: idProgetto })
  if (error) throw new Error(messaggioErrore(error))
  return true
}

/** Il progetto piace a questo utente? (per colorare il cuore all'apertura) */
export async function likeMio(idProgetto, idUtente) {
  if (DEMO || !idUtente) return false
  if (MONGODB) {
    const risposta = await richiestaMongo(`/projects/${encodeURIComponent(idProgetto)}/like`)
    return Boolean(risposta.mi_piace)
  }
  const { data } = await supabase
    .from('likes')
    .select('user_id')
    .eq('user_id', idUtente)
    .eq('project_id', idProgetto)
    .maybeSingle()
  return Boolean(data)
}

/** Mette o toglie il «mi piace» su un commento. Restituisce il nuovo stato. */
export async function cambiaLikeCommento(idCommento, idUtente) {
  if (DEMO) return false
  if (MONGODB) {
    const risposta = await richiestaMongo(`/comments/${encodeURIComponent(idCommento)}/like`, {
      method: 'POST',
    })
    return Boolean(risposta.mi_piace)
  }
  const { data: esistente } = await supabase
    .from('likes')
    .select('user_id')
    .eq('user_id', idUtente)
    .eq('comment_id', idCommento)
    .maybeSingle()
  if (esistente) {
    const { error } = await supabase
      .from('likes')
      .delete()
      .eq('user_id', idUtente)
      .eq('comment_id', idCommento)
    if (error) throw new Error(messaggioErrore(error))
    return false
  }
  const { error } = await supabase
    .from('likes')
    .insert({ user_id: idUtente, comment_id: idCommento })
  if (error) throw new Error(messaggioErrore(error))
  return true
}

/** Il commento piace a questo utente? (per colorare il cuore) */
export async function likeMioCommento(idCommento, idUtente) {
  if (DEMO || !idUtente) return false
  if (MONGODB) {
    const risposta = await richiestaMongo(`/comments/${encodeURIComponent(idCommento)}/like`)
    return Boolean(risposta.mi_piace)
  }
  const { data } = await supabase
    .from('likes')
    .select('user_id')
    .eq('user_id', idUtente)
    .eq('comment_id', idCommento)
    .maybeSingle()
  return Boolean(data)
}

/** Conta i like di un commento. */
export async function contaLikeCommento(idCommento) {
  if (DEMO) return 0
  if (MONGODB) {
    // Il server espone GET /api/comments/:id/like con { mi_piace, like_count }
    const risposta = await richiestaMongo(`/comments/${encodeURIComponent(idCommento)}/like`)
    return risposta?.like_count ?? 0
  }
  const { count } = await supabase
    .from('likes')
    .select('*', { count: 'exact', head: true })
    .eq('comment_id', idCommento)
  return count ?? 0
}

/** I progetti a cui l'utente ha messo «mi piace» (pagina Preferiti). */
export async function elencoPreferiti(idUtente) {
  if (DEMO) return []
  if (MONGODB) {
    const righe = await richiestaMongo('/likes/miei')
    return righe.map(elaboraProgetto)
  }
  // Su Supabase i like e i progetti si leggono insieme con un select annidato
  const { data, error } = await supabase
    .from('likes')
    .select('progetto:projects(*, autore:profiles(*))')
    .eq('user_id', idUtente)
    .order('creato_il', { ascending: false })
    .limit(100)
  if (error) throw new Error(messaggioErrore(error))
  return (data ?? []).map((r) => elaboraProgetto(r.progetto)).filter(Boolean)
}

/** Pubblica un commento (o una risposta, con parentId).
 *  Per i libri, con «voto» (1–5) il commento diventa una recensione. */
export async function pubblicaCommento({ progettoId, testo, parentId = null, voto = null, idUtente }) {
  if (DEMO) return { id: 'demo-commento', testo, creato_il: new Date().toISOString(), risposte: [] }
  if (MONGODB) {
    const riga = await richiestaMongo(`/projects/${encodeURIComponent(progettoId)}/comments`, {
      method: 'POST',
      body: { testo, parent_id: parentId, voto },
    })
    return { ...riga, autore: personaDaProfilo(riga.autore), risposte: [] }
  }
  // Il filtro AI decide la visibilità iniziale del commento (Fase 5):
  // rischio alto → nascosto subito, in attesa di revisione umana.
  const giudizio = valutaContenuto({ testo })
  const { data, error } = await supabase
    .from('comments')
    .insert({
      project_id: progettoId,
      testo,
      parent_id: parentId,
      voto,
      user_id: idUtente,
      nascosto: giudizio.rischio === 'alto',
    })
    .select('*, autore:profiles(*), files:project_files(*)')
    .single()
  if (error) throw new Error(messaggioErrore(error))

  // ── Menzioni @username (modalità Supabase) ──
  try {
    const menzioni = [...testo.matchAll(/@([a-z0-9_-]{3,24})/gi)].map(
      (m) => m[1],
    )
    if (menzioni.length > 0) {
      const { data: profili } = await supabase
        .from('profiles')
        .select('id, username, nome')
        .in('username', menzioni.map((m) => m.toLowerCase()))
      for (const profilo of profili ?? []) {
        if (profilo.id === idUtente) continue
        await supabase.from('notifiche').insert({
          user_id: profilo.id,
          tipo: 'menzione',
          testo: `${data.autore?.nome ?? 'Qualcuno'} ti ha menzionato in un commento`,
          progetto_id: progettoId,
          autore_id: idUtente,
          letto: false,
        })
      }
    }
  } catch {
    // Le menzioni non bloccano la pubblicazione del commento
  }

  return { ...data, autore: personaDaProfilo(data.autore), risposte: [] }
}

/** Elimina un commento (il proprio; i moderatori possono eliminare qualunque). */
/** Elimina un commento. «commento» e «idChiElimina» sono facoltativi: quando
 * a cancellare non è l'autore (cioè lo staff), l'autore riceve una notifica.
 * In modalità API la notifica la scrive il server da solo. */
export async function eliminaCommento(id, commento = null, idChiElimina = null) {
  if (DEMO) return
  if (MONGODB) {
    await richiestaMongo(`/comments/${encodeURIComponent(id)}`, { method: 'DELETE' })
    return
  }
  const { error } = await supabase.from('comments').delete().eq('id', id)
  if (error) throw new Error(messaggioErrore(error))
  if (commento?.user_id && idChiElimina && commento.user_id !== idChiElimina) {
    await notificaModerazioneSupabase({
      destinatario: commento.user_id,
      testo: `Il tuo commento è stato rimosso dalla moderazione. Se pensi che sia un errore, scrivi a ${EMAIL_CONTATTO}.`,
      progettoId: commento.project_id ?? null,
    })
  }
}

/** Segue o smette di seguire un creatore. Restituisce il NUOVO stato. */
export async function cambiaSegui(idPersona, idFollower) {
  if (DEMO) return false
  if (MONGODB) {
    const risposta = await richiestaMongo(`/users/${encodeURIComponent(idPersona)}/follow`, {
      method: 'POST',
    })
    return Boolean(risposta.seguito)
  }
  // Già seguito? Smetti. Altrimenti inizia a seguire.
  const { data: esistente } = await supabase
    .from('follows')
    .select('follower_id')
    .eq('follower_id', idFollower)
    .eq('seguito_id', idPersona)
    .maybeSingle()
  if (esistente) {
    const { error } = await supabase
      .from('follows')
      .delete()
      .eq('follower_id', idFollower)
      .eq('seguito_id', idPersona)
    if (error) throw new Error(messaggioErrore(error))
    return false
  }
  const { error } = await supabase
    .from('follows')
    .insert({ follower_id: idFollower, seguito_id: idPersona })
  if (error) throw new Error(messaggioErrore(error))
  return true
}

/** Contatori del profilo: quanti seguaci, quanti seguiti, e se lo segui già. */
export async function statisticheSeguito(idPersona, idUtenteCorrente = null) {
  if (DEMO) return { seguaci: 0, seguiti: 0, seguitoDaMe: false }
  if (MONGODB) {
    return richiestaMongo(`/users/${encodeURIComponent(idPersona)}/follow-stats`)
  }
  const { count: seguaci } = await supabase
    .from('follows')
    .select('*', { count: 'exact', head: true })
    .eq('seguito_id', idPersona)
  const { count: seguiti } = await supabase
    .from('follows')
    .select('*', { count: 'exact', head: true })
    .eq('follower_id', idPersona)
  let seguitoDaMe = false
  if (idUtenteCorrente) {
    const { data } = await supabase
      .from('follows')
      .select('follower_id')
      .eq('follower_id', idUtenteCorrente)
      .eq('seguito_id', idPersona)
      .maybeSingle()
    seguitoDaMe = Boolean(data)
  }
  return { seguaci: seguaci ?? 0, seguiti: seguiti ?? 0, seguitoDaMe }
}

/** Riga «Dai creatori che segui»: i nuovi progetti di chi segui, dal più recente.
 *  Senza utente (o in demo) resta una lista vuota: la home mostra una nota. */
export async function daiCreatoriSeguiti(idFollower = null) {
  if (DEMO || !idFollower) return []
  if (MONGODB) {
    const righe = await richiestaMongo('/feed/seguiti')
    return righe.map(elaboraProgetto)
  }
  // Gli id delle persone seguite, poi i loro progetti approvati più recenti
  const { data: follow, error: erroreFollow } = await supabase
    .from('follows')
    .select('seguito_id')
    .eq('follower_id', idFollower)
  if (erroreFollow) throw new Error(messaggioErrore(erroreFollow))
  const idSeguiti = (follow ?? []).map((f) => f.seguito_id)
  if (idSeguiti.length === 0) return []
  const { data, error } = await supabase
    .from('projects')
    .select('*, autore:profiles(*), files:project_files(*)')
    .in('autore_id', idSeguiti)
    .eq('stato', 'approvato')
    .order('creato_il', { ascending: false })
    .limit(10)
  if (error) throw new Error(messaggioErrore(error))
  return (data ?? []).map(elaboraProgetto)
}

/* ════════════════════════════════════════════════════════════════════
   LETTURA DEI LIBRI (Fase 4) — ripresa dall'ultima pagina e segnalibri,
   salvati nell'account (tabella «reading» / collezione «reading»).
   In demo, o senza account, si salta in silenzio: si può comunque leggere.
   ════════════════════════════════════════════════════════════════════ */

/** Riprende una lettura: { posizione, segnalibri, stato } oppure null se mai aperta. */
export async function leggiLettura(idProgetto, idUtente) {
  if (DEMO || !idUtente) return null
  if (MONGODB) {
    return richiestaMongo(`/reading/${encodeURIComponent(idProgetto)}`)
  }
  const { data, error } = await supabase
    .from('reading')
    .select('posizione, segnalibri, stato')
    .eq('user_id', idUtente)
    .eq('project_id', idProgetto)
    .maybeSingle()
  if (error) throw new Error(messaggioErrore(error))
  return data ?? null
}

/** Elenco di libri e progressi della libreria personale. */
export async function elencoLibreria(idUtente) {
  if (DEMO || !idUtente) return []
  if (MONGODB) {
    const righe = await richiestaMongo('/reading')
    return righe.map((riga) => ({ ...riga, progetto: riga.progetto ? elaboraProgetto(riga.progetto) : null }))
      .filter((riga) => riga.progetto)
  }
  const { data, error } = await supabase
    .from('reading')
    .select('project_id, posizione, segnalibri, stato, aggiornato_il, progetto:projects(*, autore:profiles(*))')
    .eq('user_id', idUtente)
    .order('aggiornato_il', { ascending: false })
  if (error) throw new Error(messaggioErrore(error))
  return (data ?? [])
    .filter((riga) => riga.progetto?.tipo === 'libro' && riga.progetto.stato === 'approvato')
    .map((riga) => ({ ...riga, progetto: elaboraProgetto(riga.progetto) }))
}

/** Aggiunge un libro alla libreria o ne cambia lo stato di lettura. */
export async function impostaStatoLettura(idProgetto, idUtente, stato) {
  const statiValidi = ['da_leggere', 'in_corso', 'terminato']
  if (!statiValidi.includes(stato)) throw new Error('Stato della libreria non valido.')
  if (DEMO || !idUtente) throw new Error(RICHIEDE_SUPABASE)
  if (MONGODB) {
    await richiestaMongo(`/reading/${encodeURIComponent(idProgetto)}/status`, {
      method: 'PATCH',
      body: { stato },
    })
    return
  }
  const { error } = await supabase.from('reading').upsert({
    user_id: idUtente,
    project_id: idProgetto,
    stato,
    aggiornato_il: new Date().toISOString(),
  })
  if (error) throw new Error(messaggioErrore(error))
}

/** Salva posizione e segnalibri della lettura corrente (crea o aggiorna). */
export async function salvaLettura(idProgetto, idUtente, posizione, segnalibri) {
  if (DEMO || !idUtente) return
  if (MONGODB) {
    await richiestaMongo(`/reading/${encodeURIComponent(idProgetto)}`, {
      method: 'PUT',
      body: { posizione, segnalibri },
    })
    return
  }
  const { data: letturaEsistente, error: erroreLettura } = await supabase
    .from('reading')
    .select('stato')
    .eq('user_id', idUtente)
    .eq('project_id', idProgetto)
    .maybeSingle()
  if (erroreLettura) throw new Error(messaggioErrore(erroreLettura))
  const { error } = await supabase
    .from('reading')
    .upsert({
      user_id: idUtente,
      project_id: idProgetto,
      posizione,
      segnalibri,
      stato: letturaEsistente?.stato ?? 'in_corso',
      aggiornato_il: new Date().toISOString(),
    })
  if (error) throw new Error(messaggioErrore(error))
}

/* ═══════════════════════════════════════════════════════════════════════
   FASE 6 — Extra: interazioni («Per te»), notifiche, statistiche, ClamAV
   ═══════════════════════════════════════════════════════════════════════ */

/** Registra un'interazione («vista» o «download»): nutre il feed «Per te». */
export async function registraInterazione(idProgetto, idUtente, azione, info = {}) {
  if (DEMO || !idUtente) return
  if (MONGODB) {
    await richiestaMongo('/interazioni', {
      method: 'POST',
      body: { project_id: idProgetto, azione },
    })
    return
  }
  // Supabase: qui l'RLS garantisce che la riga sia tua. Tipo e tag vengono
  // copiati dal progetto, così il feed non deve rileggerlo.
  const { error } = await supabase.from('interazioni').insert({
    user_id: idUtente,
    project_id: idProgetto,
    azione,
    tipo_progetto: info.tipo ?? null,
    tag: info.tag ?? [],
  })
  if (error) throw new Error(messaggioErrore(error))
}

/** Le interazioni grezze dell'utente: materiale del feed «Per te». */
export async function mieInterazioni(idUtente) {
  if (DEMO || !idUtente) return []
  if (MONGODB) {
    const righe = await richiestaMongo('/interazioni/mie')
    return Array.isArray(righe) ? righe : []
  }
  const { data, error } = await supabase
    .from('interazioni')
    .select('project_id, azione, tipo_progetto, tag, creato_il')
    .eq('user_id', idUtente)
    .order('creato_il', { ascending: false })
    .limit(200)
  if (error) throw new Error(messaggioErrore(error))
  return data ?? []
}

/**
 * Il feed «Per te»: progetti consigliati in base a quello che apri e scarichi.
 * Il punteggio lo calcola punteggioConsiglio() in src/lib/trending.js, così
 * l'algoritmo vive in un solo file leggibile.
 */
export async function feedPerTe(idUtente, limite = 10) {
  if (DEMO || !idUtente) return []
  const interazioni = await mieInterazioni(idUtente)
  // Senza interazioni il feed non ha niente da imparare: niente consigli a caso
  if (interazioni.length === 0) return []

  const tutti = await elencoProgetti({})
  const giaVisti = new Set(interazioni.map((i) => i.project_id))
  return tutti
    // I consigli devono scoprire cose nuove: niente tuoi progetti, niente
    // progetti con cui hai già interagito
    .filter((p) => p.autore_id !== idUtente && !giaVisti.has(p.id))
    .map((p) => ({ progetto: p, punteggio: punteggioConsiglio(interazioni, p) }))
    // Soglia: oltre il bonus «fresco» (max 2) serve una vera affinità
    .filter((x) => x.punteggio > 2)
    .sort((a, b) => b.punteggio - a.punteggio)
    .slice(0, limite)
    .map((x) => x.progetto)
}

/** Quante notifiche non lette (il numero sul badge della campanella). */
export async function quanteNotifiche(idUtente) {
  if (DEMO || !idUtente) return 0
  if (MONGODB) {
    const risposta = await richiestaMongo('/notifiche')
    return risposta?.non_lette ?? 0
  }
  const { count, error } = await supabase
    .from('notifiche')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', idUtente)
    .eq('letto', false)
  if (error) throw new Error(messaggioErrore(error))
  return count ?? 0
}

/** Le ultime notifiche dell'utente, dalle più recenti. */
export async function elencoNotifiche(idUtente, limite = 30) {
  if (DEMO || !idUtente) return []
  if (MONGODB) {
    const risposta = await richiestaMongo('/notifiche')
    return (risposta?.elenco ?? []).slice(0, limite)
  }
  const { data, error } = await supabase
    .from('notifiche')
    .select('*')
    .eq('user_id', idUtente)
    .order('creato_il', { ascending: false })
    .limit(limite)
  if (error) throw new Error(messaggioErrore(error))
  return data ?? []
}

/** Segna tutte le notifiche come lette. */
export async function segnaNotificheLette(idUtente) {
  if (DEMO || !idUtente) return
  if (MONGODB) {
    await richiestaMongo('/notifiche/leggi', { method: 'PATCH' })
    return
  }
  const { error } = await supabase
    .from('notifiche')
    .update({ letto: true })
    .eq('user_id', idUtente)
    .eq('letto', false)
  if (error) throw new Error(messaggioErrore(error))
}

/**
 * (Admin/moderatori) Fa scansionare il file di un progetto dal demone ClamAV.
 * Disponibile solo con l'API (modalità «mongodb»): è il server, non il
 * browser, a parlare con clamd.
 */
export async function scansionaProgetto(idProgetto) {
  if (DEMO) return { infetto: false, dettaglio: 'Demo: scansione non disponibile.' }
  if (MONGODB) {
    return richiestaMongo(`/moderation/projects/${encodeURIComponent(idProgetto)}/scan`, {
      method: 'POST',
    })
  }
  throw new Error(
    'La scansione ClamAV è attiva solo con la modalità API (VITE_DATA_BACKEND=mongodb).',
  )
}
