/**
 * AVVIO DI PRODUZIONE (Render e altri host Node).
 *
 * Un solo processo «sorvegliante» che mette in piedi tutto:
 *   1. scarica PocketBase per il sistema corrente (su Render è Linux x64);
 *   2. ripristina pb_data dall'ultimo backup su B2 se il disco è vuoto;
 *   3. avvia PocketBase su 127.0.0.1:8090 e crea/aggiorna il superuser;
 *   4. crea/aggiorna le collezioni (server/pb-setup.mjs, idempotente);
 *   5. avvia l'API (server/index.js) sulla PORTA di Render;
 *   6. ogni PB_BACKUP_MINUTI salva un backup coerente su B2;
 *   7. allo spegnimento (SIGTERM di Render) fa un ultimo backup.
 *
 * Configurazione in .env / variabili Render: PB_URL, PB_SUPERUSER_EMAIL,
 * PB_SUPERUSER_PASSWORD, PB_VERSION, PB_BACKUP_MINUTI, PORT + le variabili
 * già usate dall'API (Supabase, B2, ALLOWED_ORIGINS…).
 */

import 'dotenv/config'
import { spawn } from 'node:child_process'
import { chmod, mkdir, access, writeFile } from 'node:fs/promises'
import AdmZip from 'adm-zip'
import { ripristinaSeNecessario, avviaBackupPeriodico } from './pb-backup.mjs'

const VERSIONE = process.env.PB_VERSION ?? '0.40.6'
const PORTA_PB = new URL(process.env.PB_URL ?? 'http://127.0.0.1:8090').port ?? '8090'
const BINARIO = 'pocketbase/pocketbase'

function figlio(comando, argomenti, opzioni = {}) {
  const p = spawn(comando, argomenti, { stdio: 'inherit', ...opzioni })
  p.on('exit', (codice) => {
    if (!opzioni.tollerato && codice !== 0 && codice !== null) {
      console.error(`[avvio] «${comando} ${argomenti.join(' ')}» è uscito con codice ${codice}.`)
    }
  })
  return p
}

async function esiste(percorso) {
  try { await access(percorso); return true } catch { return false }
}

async function versioneBinario() {
  try {
    const out = figlio(BINARIO, ['--version'], { stdio: 'pipe', tollerato: true })
    const testo = await new Promise((risolto) => {
      let buffer = ''
      out.stdout.on('data', (b) => { buffer += b })
      out.on('exit', () => risolto(buffer))
      out.on('error', () => risolto(''))
    })
    const m = testo.match(/version (\d+\.\d+\.\d+)/)
    return m ? m[1] : null
  } catch {
    return null
  }
}

/** Scarica l'eseguibile PocketBase giusto per questo sistema, se manca. */
async function preparaPocketBase() {
  const architettura = process.arch === 'arm64' ? 'arm64' : 'amd64'
  const sistema = process.platform === 'darwin' ? 'darwin' : process.platform === 'win32' ? 'windows' : 'linux'
  const attuale = await versioneBinario()
  if (attuale === VERSIONE && (await esiste(BINARIO))) {
    console.log(`[avvio] PocketBase ${VERSIONE} già presente.`)
    return
  }
  const nomeFile = `pocketbase_${VERSIONE}_${sistema}_${architettura}.zip`
  const url = `https://github.com/pocketbase/pocketbase/releases/download/v${VERSIONE}/${nomeFile}`
  console.log(`[avvio] scarico PocketBase ${VERSIONE} (${sistema}/${architettura}) …`)
  const risposta = await fetch(url)
  if (!risposta.ok) throw new Error(`Download di PocketBase non riuscito (${risposta.status}) da ${url}`)
  const zip = new AdmZip(Buffer.from(await risposta.arrayBuffer()))
  await mkdir('pocketbase', { recursive: true })
  zip.extractEntryTo('pocketbase', 'pocketbase', false, true)
  if (sistema !== 'windows') await chmod(BINARIO, 0o755)
  console.log('[avvio] PocketBase pronto.')
}

/** Attende che http://127.0.0.1:PORTA_PB/api/health risponda. */
async function attendiPocketBase(tentativi = 60) {
  for (let i = 0; i < tentativi; i++) {
    try {
      const risposta = await fetch(`http://127.0.0.1:${PORTA_PB}/api/health`)
      if (risposta.ok) return
    } catch { /* non ancora su */ }
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error('PocketBase non risponde sull\'endpoint di salute (/api/health).')
}

async function principale() {
  console.log('[avvio] FreeHub: preparazione del servizio di produzione…')
  await preparaPocketBase()

  const esito = await ripristinaSeNecessario('pocketbase/pb_data')
  console.log(`[avvio] stato pb_data: ${esito}.`)

  const pb = figlio(BINARIO, ['serve', '--http', `127.0.0.1:${PORTA_PB}`])
  await attendiPocketBase()

  // Il superuser deve coincidere con le variabili d'ambiente (idempotente).
  if (process.env.PB_SUPERUSER_EMAIL && process.env.PB_SUPERUSER_PASSWORD) {
    figlio(BINARIO, ['superuser', 'upsert', process.env.PB_SUPERUSER_EMAIL, process.env.PB_SUPERUSER_PASSWORD], { stdio: 'pipe' })
  }

  // Schema delle collezioni: idempotente, non tocca i dati.
  await new Promise((risolto, rifiutato) => {
    const setup = figlio('node', ['server/pb-setup.mjs'])
    setup.on('exit', (codice) => (codice === 0 ? risolto() : rifiutato(new Error('pb-setup fallito'))))
    setup.on('error', rifiutato)
  })

  // L'API in primo piano: è lei il processo principale di Render.
  const api = figlio('node', ['server/index.js'])
  const ferma = avviaBackupPeriodico()

  const spegnimento = async (segnale) => {
    console.log(`[avvio] ricevuto ${segnale}: backup finale e spegnimento…`)
    await ferma()
    api.kill('SIGTERM')
    pb.kill('SIGTERM')
    process.exit(0)
  }
  process.on('SIGTERM', () => spegnimento('SIGTERM'))
  process.on('SIGINT', () => spegnimento('SIGINT'))

  api.on('exit', async (codice) => {
    console.error(`[avvio] API terminata (codice ${codice}): chiudo anche PocketBase.`)
    pb.kill('SIGTERM')
    process.exit(codice ?? 1)
  })
}

principale().catch((problema) => {
  console.error('[avvio] AVVIO NON RIUSCITO:', problema.message)
  process.exit(1)
})
