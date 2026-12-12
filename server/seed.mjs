/**
 * Popola il database reale con il catalogo di esempio di FreeHub.
 *
 * Due modi di usarlo:
 *   node server/seed.mjs                  → collega i creatori GIÀ esistenti su
 *                                           Supabase e popola il resto (idempotente);
 *   node server/seed.mjs --crea-autori    → oltre a ciò, registra i creatori
 *                                           mancanti su Supabase (serve «Confirm
 *                                           email» disattivata: altrimenti il piano
 *                                           gratuito blocca le email di conferma).
 *
 * Come funzionano gli autori: i progetti e i commenti di esempio portano un
 * marcatore «autore_demo» (es. 'a-2'). Finché il creatore non esiste su
 * Supabase, autore_id resta vuoto (l'interfaccia mostra «Creatore
 * indipendente»); appena esiste (creato a mano dalla dashboard o con
 * --crea-autori), un nuovo lancio collega in automatico progetti e commenti.
 *
 * Email segnaposto @freehub.test e password comune «FreeHubDemo-2025».
 */
import 'dotenv/config'
import { execSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { MongoClient, ServerApiVersion } from 'mongodb'

const CREA_AUTORI = process.argv.includes('--crea-autori')
const SVUOTA = process.argv.includes('--svuota')
const PASSWORD_DEMO = 'FreeHubDemo-2025'

// ── 1. I dati di esempio vivono in src (moduli ES con alias «@»): li
//       impacchettiamo con esbuild in un file temporaneo e li importiamo.
const percorsoDati = '/tmp/freehub-sample.mjs'
execSync(
  `./node_modules/.bin/esbuild src/data/sample.js --bundle --format=esm --platform=node` +
    ` --alias:@=${process.cwd()}/src --outfile=${percorsoDati}`,
  { stdio: 'inherit' },
)
const { autoriEsempio, progettiEsempio, commentiEsempio } = await import(percorsoDati)

// ── 2. Piccolo client per le API Supabase (chiave anon: solo operazioni
//       pubbliche — signup e lettura dei profili).
const urlSupabase = process.env.VITE_SUPABASE_URL
const chiaveAnon = process.env.VITE_SUPABASE_ANON_KEY

async function supa(percorso, opzioni = {}) {
  // Il body va passato solo se c'è: undici rifiuta «body: undefined» sulle GET
  const chiamata = {
    method: opzioni.method ?? 'GET',
    headers: {
      apikey: chiaveAnon,
      Authorization: `Bearer ${chiaveAnon}`,
      'Content-Type': 'application/json',
      ...(opzioni.headers ?? {}),
    },
  }
  if (opzioni.body !== undefined) chiamata.body = JSON.stringify(opzioni.body)
  const risposta = await fetch(`${urlSupabase}${percorso}`, chiamata)
  const dati = await risposta.json().catch(() => null)
  return { stato: risposta.status, dati }
}

// ── 3. Profili Supabase: usa quelli esistenti; con --crea-autori registra
//       i mancanti (username e nome arrivano al trigger dei profili).
async function profiliEsistenti() {
  const { dati } = await supa('/rest/v1/profiles?select=id,username')
  return new Map((dati ?? []).map((p) => [p.username, p.id]))
}

const profili = await profiliEsistenti()

async function collegaAutore(autore) {
  if (profili.has(autore.username)) return profili.get(autore.username)
  if (!CREA_AUTORI) {
    console.log(`  · @${autore.username}: non esiste ancora su Supabase (autore vuoto per ora)`)
    return null
  }
  const email = `${autore.username}@freehub.test`
  const { stato, dati } = await supa('/auth/v1/signup', {
    method: 'POST',
    body: {
      email,
      password: PASSWORD_DEMO,
      data: { username: autore.username, nome: autore.nome },
    },
  })
  if (stato === 429) {
    throw new Error(
      'Supabase ha raggiunto il limite di email di conferma (piano gratuito). ' +
        'Dashboard → Authentication → Sign In / Providers → Email → disattiva «Confirm email» → Save, poi rilancia. ' +
        'Oppure crea gli utenti a mano: Authentication → Users → Add user (Auto Confirm User).',
    )
  }
  if (!dati?.user?.id) {
    throw new Error(`Registrazione di @${autore.username} non riuscita: ${JSON.stringify(dati)}`)
  }
  profili.set(autore.username, dati.user.id)
  console.log(`  + creato @${autore.username} (${email})`)
  return dati.user.id
}

// ── 4. MongoDB: progetti e commenti.
const uriMongo = process.env.MONGODB_URI
if (!uriMongo || !urlSupabase || !chiaveAnon) {
  console.error('Serve il file .env completo (MONGODB_URI, VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY).')
  process.exit(1)
}

const mongo = new MongoClient(uriMongo, {
  serverApi: { version: ServerApiVersion.v1, strict: true, deprecationErrors: true },
})
await mongo.connect()
const db = mongo.db(process.env.MONGODB_DB ?? 'freehub')
const progetti = db.collection('projects')
const commenti = db.collection('comments')

// ── Modalità «svuota»: rimuove SOLO i progetti di esempio (per slug) e ogni
// commento, like, lettura, segnalazione o notifica legata a quelli. I tuoi
// progetti pubblicati dal sito restano al loro posto.
if (SVUOTA) {
  const slugEsempio = progettiEsempio.map((p) => p.slug)
  const seminati = await progetti.find({ slug: { $in: slugEsempio } }, { projection: { id: 1, titolo: 1 } }).toArray()
  const id = seminati.map((p) => p.id)
  for (const collezione of ['comments', 'likes', 'reading', 'reports', 'moderation_queue', 'notifiche', 'interazioni']) {
    const esito = await db.collection(collezione).deleteMany({ project_id: { $in: id } })
    if (esito.deletedCount > 0) console.log(`  - ${collezione}: ${esito.deletedCount} righe tolte`)
  }
  const tolto = await progetti.deleteMany({ id: { $in: id } })
  console.log(`Catalogo svuotato: ${tolto.deletedCount} progetti di esempio rimossi.`)
  await mongo.close()
  process.exit(0)
}

console.log('— Creatori su Supabase:')
const idPerAutore = new Map()
for (const autore of autoriEsempio) {
  idPerAutore.set(autore.id, await collegaAutore(autore))
}

console.log('— Progetti su MongoDB:')
let nuoviProgetti = 0
for (const p of progettiEsempio) {
  const esiste = await progetti.findOne({ slug: p.slug }, { projection: { id: 1 } })
  if (esiste) continue
  const documento = {
    id: randomUUID(),
    slug: p.slug,
    titolo: p.titolo,
    tipo: p.tipo,
    descrizione: p.descrizione,
    autore_libro: p.autore_libro ?? null,
    lingua: p.lingua ?? null,
    licenza: p.licenza ?? null,
    versione: p.versione ?? null,
    tag: p.tag ?? [],
    cover_path: null,                      // niente copertina: si usa il gradiente
    immagini: [],                          // niente screenshot: nessuna immagine rotta
    file_path: null,                       // progetti di esempio: nessun file reale
    file_nome: p.file_nome ?? null,
    file_dimensione: p.file_dimensione ?? 0,
    piattaforme: p.piattaforme ?? [],
    autore_id: idPerAutore.get(p.autore_id) ?? null,   // vuoto finché il creatore non esiste
    autore_demo: p.autore_id,              // marcatore per il collegamento futuro
    stato: 'approvato',
    download_count: p.download_count ?? 0,
    like_count: p.like_count ?? 0,
    commenti_count: 0,                     // ricalcolato sotto, coi commenti veri
    in_evidenza: Boolean(p.in_evidenza),
    punteggio_ai: 0,
    motivo_ai: null,
    creato_il: new Date(p.creato_il),
    aggiornato_il: new Date(p.aggiornato_il ?? p.creato_il),
  }
  await progetti.insertOne(documento)
  nuoviProgetti += 1
  console.log(`  + ${p.slug} (${p.tipo})`)
}

console.log('— Commenti e recensioni:')
let nuoviCommenti = 0
for (const [slug, elenco] of Object.entries(commentiEsempio)) {
  const progetto = await progetti.findOne({ slug }, { projection: { id: 1 } })
  if (!progetto) continue
  for (const radice of elenco) {
    const idRadice = randomUUID()
    await commenti.insertOne({
      id: idRadice,
      project_id: progetto.id,
      user_id: idPerAutore.get(radice.autore_id) ?? null,
      autore_demo: radice.autore_id,       // marcatore per il collegamento futuro
      testo: radice.testo,
      parent_id: null,
      voto: radice.voto ?? null,
      nascosto: false,
      creato_il: new Date(radice.creato_il),
    })
    nuoviCommenti += 1
    for (const risposta of radice.risposte ?? []) {
      await commenti.insertOne({
        id: randomUUID(),
        project_id: progetto.id,
        user_id: idPerAutore.get(risposta.autore_id) ?? null,
        autore_demo: risposta.autore_id,
        testo: risposta.testo,
        parent_id: idRadice,
        voto: null,
        nascosto: false,
        creato_il: new Date(risposta.creato_il),
      })
      nuoviCommenti += 1
    }
  }
  // Il contatore del progetto deve corrispondere ai commenti davvero presenti
  const quanti = await commenti.countDocuments({ project_id: progetto.id, nascosto: { $ne: true } })
  await progetti.updateOne({ id: progetto.id }, { $set: { commenti_count: quanti } })
}

// ── 5. Collegamento futuro: se un creatore di esempio ora esiste su Supabase,
//       tutti i suoi progetti e commenti puntano al profilo vero.
console.log('— Collegamento autori:')
for (const autore of autoriEsempio) {
  const idVero = idPerAutore.get(autore.id)
  if (!idVero) continue
  const pMod = await progetti.updateMany({ autore_demo: autore.id }, { $set: { autore_id: idVero } })
  const cMod = await commenti.updateMany({ autore_demo: autore.id }, { $set: { user_id: idVero } })
  if (pMod.modifiedCount + cMod.modifiedCount > 0) {
    console.log(`  + collegati a @${autore.username}: ${pMod.modifiedCount} progetti, ${cMod.modifiedCount} commenti`)
  }
}

const totProgetti = await progetti.countDocuments({})
const totCommenti = await commenti.countDocuments({})
console.log(`\nFatto: +${nuoviProgetti} progetti e +${nuoviCommenti} commenti ora; totale ${totProgetti} progetti, ${totCommenti} commenti.`)
console.log('Ricarica il sito: il catalogo è popolato. Per collegare i creatori dopo averli')
console.log('creati su Supabase (stesso username), rilancia:  node server/seed.mjs')
await mongo.close()
