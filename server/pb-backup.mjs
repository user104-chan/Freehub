/**
 * BACKUP DI POCKETBASE SU BACKBLAZE B2 (persistenza su Render gratuito).
 *
 * Perché esiste: su Render gratuito il disco è «effimero» — a ogni riavvio
 * o ridistribuzione il file system torna vuoto. I file caricati dagli utenti
 * stanno già su B2 (livello storage), ma il database SQLite di PocketBase
 * (pb_data/data.db) vivrebbe solo nel servizio: qui lo salviamo regolarmente
 * su B2 come archivio ZIP e lo ripristiniamo all'avvio se manca.
 *
 * Come funziona:
 *  - CREAZIONE: PocketBase ha un'API ufficiale di backup (POST /api/backups)
 *    che produce uno ZIP COERENTE del database anche mentre è in uso; noi lo
 *    scarichiamo e lo carichiamo su B2, in `backup-pocketbase/`.
 *  - RIPRISTINO: all'avvio, se pb_data/data.db non c'è, prendiamo il backup
 *    più recente da B2 e lo estraiamo in pb_data — PRIMA di avviare PocketBase.
 *  - PULIZIA: su B2 teniamo solo le ultime PB_BACKUP_COPIE copie.
 *
 * Variabili d'ambiente (vedi .env.example): PB_URL, PB_SUPERUSER_EMAIL,
 * PB_SUPERUSER_PASSWORD, PB_BACKUP_MINUTI (0 = disattivo), PB_BACKUP_COPIE,
 * PB_VERSION; per B2: B2_ENDPOINT, R2_BUCKET, R2_ACCESS_KEY_ID,
 * R2_SECRET_ACCESS_KEY.
 */

import { readFile, writeFile, mkdir, rm, access } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import AdmZip from 'adm-zip'
import { AwsClient } from 'aws4fetch'

const PREFISSO = 'backup-pocketbase/'

function ambienti() {
  return {
    urlPB: process.env.PB_URL ?? 'http://127.0.0.1:8090',
    email: process.env.PB_SUPERUSER_EMAIL,
    password: process.env.PB_SUPERUSER_PASSWORD,
    endpoint: process.env.B2_ENDPOINT,
    bucket: process.env.R2_BUCKET,
    chiavi: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    },
    minuti: Number(process.env.PB_BACKUP_MINUTI ?? 10),
    copie: Number(process.env.PB_BACKUP_COPIE ?? 7),
  }
}

function b2Pronto(a) {
  return Boolean(a.endpoint && a.bucket && a.chiavi.accessKeyId && a.chiavi.secretAccessKey)
}

function clientB2(a) {
  return new AwsClient(a.chiavi)
}

/* ── Livello B2: elenco, caricamento, download ─────────────────────────── */

// Nomi dei backup su B2, dal più recente al più vecchio.
export async function elencoBackupB2(a = ambienti()) {
  if (!b2Pronto(a)) return []
  const url = new URL(`${a.endpoint}/${a.bucket}`)
  url.searchParams.set('list-type', '2')
  url.searchParams.set('prefix', PREFISSO)
  const firmata = await clientB2(a).sign(new Request(url, { method: 'GET' }))
  const risposta = await fetch(firmata)
  if (!risposta.ok) throw new Error(`Elenco backup su B2 non riuscito (codice ${risposta.status}).`)
  const xml = await risposta.text()
  // Il ListObjectsV2 risponde in XML: estraiamo i nomi delle chiavi.
  const nomi = [...xml.matchAll(/<Key>([^<]+)<\/Key>/g)].map(m => m[1])
  return nomi.sort().reverse() // i nomi contengono il timestamp ISO: ordine alfabetico = cronologico
}

// Carica uno ZIP locale su B2.
export async function caricaBackupB2(percorsoLocale, a = ambienti()) {
  if (!b2Pronto(a)) throw new Error('B2 non configurato: mancano B2_ENDPOINT/R2_BUCKET/chiavi.')
  const contenuto = await readFile(percorsoLocale)
  const nome = PREFISSO + percorsoLocale.split('/').pop()
  const url = new URL(`${a.endpoint}/${a.bucket}/${nome}?X-Amz-Expires=3600`)
  const richiesta = new Request(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/zip' },
    body: contenuto,
  })
  const firmata = await clientB2(a).sign(richiesta, { aws: { signQuery: true } })
  const risposta = await fetch(firmata)
  if (!risposta.ok) throw new Error(`Caricamento backup su B2 non riuscito (codice ${risposta.status}).`)
  return nome
}

// Scarica un backup da B2 su un file locale.
export async function scaricaBackupB2(nome, destinazione, a = ambienti()) {
  const url = new URL(`${a.endpoint}/${a.bucket}/${nome}?X-Amz-Expires=3600`)
  const firmata = await clientB2(a).sign(new Request(url, { method: 'GET' }), { aws: { signQuery: true } })
  const risposta = await fetch(firmata)
  if (!risposta.ok) throw new Error(`Download del backup da B2 non riuscito (codice ${risposta.status}).`)
  await writeFile(destinazione, Buffer.from(await risposta.arrayBuffer()))
  return destinazione
}

/* ── Ripristino all'avvio (prima che PocketBase parta) ─────────────────── */

export async function datiPresenti(cartellaDati) {
  try {
    await access(`${cartellaDati}/data.db`)
    return true
  } catch {
    return false
  }
}

/**
 * Se pb_data è vuoto e su B2 c'è un backup, lo scarica ed estrae.
 * Ritorna 'ripristinato' | 'presente' | 'vuoto' (niente backup disponibile).
 */
export async function ripristinaSeNecessario(cartellaDati = 'pocketbase/pb_data', a = ambienti()) {
  if (await datiPresenti(cartellaDati)) return 'presente'
  const disponibli = await elencoBackupB2(a)
  if (disponibli.length === 0) return 'vuoto'

  const zipLocale = `${cartellaDati}/../ripristino.zip`
  await mkdir(cartellaDati, { recursive: true })
  console.log(`[backup] pb_data vuoto: ripristino «${disponibli[0]}» da B2 …`)
  await scaricaBackupB2(disponibli[0], zipLocale, a)

  // Il contenuto dello ZIP è pb_data alla radice (data.db, storage/…):
  // prima puliamo residui di WAL, poi estraiamo tutto.
  for (const residuo of ['data.db-shm', 'data.db-wal', 'auxiliary.db-shm', 'auxiliary.db-wal']) {
    await rm(`${cartellaDati}/${residuo}`, { force: true })
  }
  new AdmZip(zipLocale).extractAllTo(cartellaDati, true)
  await rm(zipLocale, { force: true })

  if (!(await datiPresenti(cartellaDati))) {
    throw new Error('Il backup estratto non contiene data.db: file corrotto?')
  }
  console.log('[backup] ripristino completato.')
  return 'ripristinato'
}

/* ── Creazione del backup (PocketBase attivo) ──────────────────────────── */

async function tokenSuperutente(a) {
  const risposta = await fetch(`${a.urlPB}/api/collections/_superusers/auth-with-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identity: a.email, password: a.password }),
  })
  if (!risposta.ok) throw new Error(`Accesso superuser a PocketBase non riuscito (codice ${risposta.status}).`)
  return (await risposta.json()).token
}

/**
 * Crea uno ZIP coerente con l'API di PocketBase, lo carica su B2 e
 * cancella le copie in eccesso. Ritorna il nome su B2.
 */
export async function creaBackupSuB2(a = ambienti()) {
  if (!b2Pronto(a)) throw new Error('B2 non configurato: il backup non può essere salvato.')
  const token = await tokenSuperutente(a)

  // PocketBase accetta solo nomi in minuscolo (lettere, cifre, «.», «-», «_»):
  // usiamo la data UTC in cifre, così l'ordine alfabetico è anche cronologico.
  const nome = `freehub-pb-${new Date().toISOString().replace(/[^0-9]/g, '')}.zip`
  const crea = await fetch(`${a.urlPB}/api/backups`, {
    method: 'POST',
    headers: { Authorization: token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: nome }),
  })
  if (!crea.ok && crea.status !== 204) {
    throw new Error(`Creazione del backup PocketBase non riuscita (codice ${crea.status}).`)
  }

  // PocketBase copia lo ZIP nella cartella pb_data/backups: lo leggiamo da
  // disco (niente passaggi di rete in più) e lo carichiamo su B2.
  const zipLocale = `pocketbase/pb_data/backups/${nome}`
  const nomeB2 = await caricaBackupB2(zipLocale, a)

  // Pulizia: su B2 teniamo solo le ultime «copie» backup.
  const vecchi = (await elencoBackupB2(a)).slice(a.copie)
  for (const vecchio of vecchi) {
    const url = new URL(`${a.endpoint}/${a.bucket}/${vecchio}?X-Amz-Expires=3600`)
    const firmata = await clientB2(a).sign(new Request(url, { method: 'DELETE' }), { aws: { signQuery: true } })
    await fetch(firmata).catch(() => {})
  }

  // Il nome corrente è appena stato caricato: non va cancellato per sbaglio.
  if (!vecchi.includes(nomeB2)) return nomeB2
  return nomeB2
}

/* ── Ciclo periodico ───────────────────────────────────────────────────── */

/** Avvia il backup periodico. Ritorna una funzione per fermarlo. */
export function avviaBackupPeriodico(opzioni = {}) {
  const a = ambienti()
  if (!b2Pronto(a) || a.minuti <= 0) {
    console.log('[backup] periodico disattivato (B2 assente o PB_BACKUP_MINUTI=0).')
    return () => {}
  }
  let inCorso = false
  const esegui = async (etichetta) => {
    if (inCorso) return
    inCorso = true
    try {
      const nome = await creaBackupSuB2(a)
      console.log(`[backup] ${etichetta} salvato su B2: ${nome}`)
    } catch (problema) {
      console.error(`[backup] ${etichetta} fallito:`, problema.message)
    } finally {
      inCorso = false
    }
  }
  const timer = setInterval(() => esegui('Backup periodico'), a.minuti * 60_000)
  timer.unref?.()
  return async () => {
    clearInterval(timer)
    await esegui('Backup finale')
  }
}

// Impronta per riconoscere i backup (uso diagnostico).
export function impronta(buffer) {
  return createHash('sha256').update(buffer).digest('hex').slice(0, 16)
}
