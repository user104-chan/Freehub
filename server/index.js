import 'dotenv/config'
import { randomUUID } from 'node:crypto'
import express from 'express'
import { MongoClient, ServerApiVersion } from 'mongodb'
import { createClient } from '@supabase/supabase-js'

const app = express()
const porta = Number(process.env.PORT ?? 3001)
const uriMongo = process.env.MONGODB_URI
const nomeDatabase = process.env.MONGODB_DB ?? 'freehub'
const urlSupabase = process.env.VITE_SUPABASE_URL
const chiaveAnonSupabase = process.env.VITE_SUPABASE_ANON_KEY

const mongo = uriMongo ? new MongoClient(uriMongo, {
  serverApi: { version: ServerApiVersion.v1, strict: true, deprecationErrors: true },
}) : null
const supabasePubblico = urlSupabase && chiaveAnonSupabase ? createClient(urlSupabase, chiaveAnonSupabase, {
  auth: { autoRefreshToken: false, persistSession: false },
}) : null

app.use(express.json({ limit: '1mb' }))

function database() {
  if (!mongo) throw erroreHttp(503, 'MongoDB non configurato: aggiungere MONGODB_URI al file .env.')
  return mongo.db(nomeDatabase)
}

function erroreHttp(status, message) {
  const errore = new Error(message)
  errore.status = status
  return errore
}

function endpoint(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res)).catch(next)
}

function routeProtetta(handler) {
  return endpoint(async (req, res) => {
    const token = req.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]
    if (!token) throw erroreHttp(401, 'Accedi per continuare.')
    if (!urlSupabase || !chiaveAnonSupabase) {
      throw erroreHttp(503, 'Supabase non configurato: impostare URL e chiave anon in .env.')
    }

    const clientUtente = createClient(urlSupabase, chiaveAnonSupabase, {
      auth: { autoRefreshToken: false, persistSession: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    })
    const { data: sessione, error: erroreAccesso } = await clientUtente.auth.getUser(token)
    if (erroreAccesso || !sessione.user) throw erroreHttp(401, 'Sessione non valida o scaduta.')

    const { data: profilo, error: erroreProfilo } = await clientUtente
      .from('profiles')
      .select('id, ruolo')
      .eq('id', sessione.user.id)
      .maybeSingle()
    if (erroreProfilo) throw erroreHttp(503, 'Non è stato possibile verificare il profilo Supabase.')

    req.account = { id: sessione.user.id, ruolo: profilo?.ruolo ?? 'utente' }
    await handler(req, res)
  })
}

function routeModeratore(handler) {
  return routeProtetta(async (req, res) => {
    if (!['moderatore', 'admin'].includes(req.account.ruolo)) {
      throw erroreHttp(403, 'Operazione riservata ai moderatori.')
    }
    await handler(req, res)
  })
}

function proiezione(doc) {
  if (!doc) return null
  const { _id, ...valori } = doc
  return valori
}

async function conAutori(righe) {
  const ids = [...new Set(righe.map((riga) => riga.autore_id ?? riga.user_id).filter(Boolean))]
  if (ids.length === 0) return righe.map((riga) => ({ ...riga, autore: null }))
  if (!supabasePubblico) {
    throw erroreHttp(503, 'Supabase non configurato: impostare URL e chiave anon in .env.')
  }

  const { data: profili, error } = await supabasePubblico
    .from('profiles')
    .select('id, username, nome, bio, avatar_url, creato_il')
    .in('id', ids)
  if (error) throw erroreHttp(503, 'Non è stato possibile caricare i profili Supabase.')

  const perId = new Map((profili ?? []).map((profilo) => [profilo.id, profilo]))
  return righe.map((riga) => ({
    ...riga,
    autore: perId.get(riga.autore_id ?? riga.user_id) ?? null,
  }))
}

function slugDaTitolo(titolo) {
  return String(titolo ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'progetto'
}

async function slugDisponibile(collezione, titolo) {
  const base = slugDaTitolo(titolo)
  for (let numero = 1; numero <= 50; numero += 1) {
    const slug = numero === 1 ? base : `${base}-${numero}`
    if (!(await collezione.findOne({ slug }, { projection: { _id: 1 } }))) return slug
  }
  throw erroreHttp(409, 'Impossibile creare uno slug univoco per questo titolo.')
}

function idValido(id) {
  return typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id)
}

app.get('/api/health', endpoint(async (_req, res) => {
  if (!mongo) throw erroreHttp(503, 'MongoDB non configurato: aggiungere MONGODB_URI al file .env.')
  await database().command({ ping: 1 })
  res.json({ status: 'ok', database: nomeDatabase })
}))

app.get('/api/projects', endpoint(async (_req, res) => {
  const righe = await database().collection('projects')
    .find({ stato: 'approvato' })
    .sort({ creato_il: -1 })
    .limit(500)
    .toArray()
  res.json(await conAutori(righe.map(proiezione)))
}))

app.get('/api/projects/slug/:slug', endpoint(async (req, res) => {
  const collezione = database().collection('projects')
  const progetto = await collezione.findOne({ slug: req.params.slug })
  if (!progetto) return res.json(null)

  const token = req.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]
  let account = null
  if (token && supabasePubblico) {
    const { data } = await supabasePubblico.auth.getUser(token)
    account = data.user ? { id: data.user.id } : null
  }
  if (progetto.stato !== 'approvato' && account?.id !== progetto.autore_id) {
    return res.json(null)
  }

  const commenti = await database().collection('comments')
    .find({ project_id: progetto.id, nascosto: false })
    .sort({ creato_il: 1 })
    .toArray()
  const [progettoConAutore] = await conAutori([proiezione(progetto)])
  res.json({
    ...progettoConAutore,
    commenti: await conAutori(commenti.map(proiezione)),
  })
}))

app.get('/api/authors/:username', endpoint(async (req, res) => {
  if (!supabasePubblico) {
    throw erroreHttp(503, 'Supabase non configurato: impostare URL e chiave anon in .env.')
  }
  const { data: profilo, error } = await supabasePubblico
    .from('profiles')
    .select('id, username, nome, bio, avatar_url, creato_il')
    .eq('username', req.params.username)
    .maybeSingle()
  if (error) throw erroreHttp(503, 'Non è stato possibile caricare il profilo Supabase.')
  if (!profilo) return res.json(null)

  const progetti = await database().collection('projects')
    .find({ autore_id: profilo.id, stato: 'approvato' })
    .sort({ creato_il: -1 })
    .toArray()
  res.json({ persona: profilo, progetti: (await conAutori(progetti.map(proiezione))) })
}))

app.post('/api/projects', routeProtetta(async (req, res) => {
  const corpo = req.body ?? {}
  const titolo = typeof corpo.titolo === 'string' ? corpo.titolo.trim() : ''
  if (!titolo || titolo.length > 120 || !['gioco', 'app', 'libro'].includes(corpo.tipo)) {
    throw erroreHttp(400, 'Titolo o tipo di progetto non valido.')
  }

  const db = database()
  const slug = await slugDisponibile(db.collection('projects'), titolo)
  const progetto = {
    id: randomUUID(),
    ...Object.fromEntries([
      'titolo', 'tipo', 'descrizione', 'autore_libro', 'lingua', 'licenza', 'versione',
      'tag', 'cover_path', 'immagini', 'file_path', 'file_nome', 'file_dimensione',
      'formati', 'piattaforme',
    ].filter((chiave) => corpo[chiave] !== undefined).map((chiave) => [chiave, corpo[chiave]])),
    slug,
    autore_id: req.account.id,
    stato: 'in_attesa',
    in_evidenza: false,
    like_count: 0,
    download_count: 0,
    commenti_count: 0,
    creato_il: new Date(),
    aggiornato_il: new Date(),
  }
  await db.collection('projects').insertOne(progetto)
  res.status(201).json({ id: progetto.id, slug: progetto.slug })
}))

app.get('/api/moderation/projects', routeModeratore(async (_req, res) => {
  const righe = await database().collection('projects')
    .find({ stato: { $in: ['in_attesa', 'nascosto'] } })
    .sort({ creato_il: 1 })
    .toArray()
  res.json(await conAutori(righe.map(proiezione)))
}))

app.patch('/api/moderation/projects/:id/status', routeModeratore(async (req, res) => {
  const { stato } = req.body ?? {}
  if (!idValido(req.params.id) || !['approvato', 'nascosto'].includes(stato)) {
    throw erroreHttp(400, 'Stato o progetto non valido.')
  }
  const risultato = await database().collection('projects').updateOne(
    { id: req.params.id },
    { $set: { stato, aggiornato_il: new Date() } },
  )
  if (!risultato.matchedCount) throw erroreHttp(404, 'Progetto non trovato.')
  res.json({ ok: true })
}))

app.delete('/api/projects/:id', routeProtetta(async (req, res) => {
  if (!idValido(req.params.id)) throw erroreHttp(400, 'Progetto non valido.')
  const progetti = database().collection('projects')
  const progetto = await progetti.findOne({ id: req.params.id })
  if (!progetto) throw erroreHttp(404, 'Progetto non trovato.')
  if (progetto.autore_id !== req.account.id && req.account.ruolo !== 'admin') {
    throw erroreHttp(403, 'Può eliminare il progetto solo il suo autore o un admin.')
  }

  const db = database()
  await progetti.deleteOne({ id: progetto.id })
  await db.collection('comments').deleteMany({ project_id: progetto.id })
  res.json({ ok: true })
}))

app.post('/api/reports', routeProtetta(async (req, res) => {
  const { target_id, motivo } = req.body ?? {}
  if (!idValido(target_id) || typeof motivo !== 'string' || !motivo.trim()) {
    throw erroreHttp(400, 'Segnalazione non valida.')
  }
  const segnalazione = {
    id: randomUUID(),
    target_tipo: 'progetto',
    target_id,
    motivo: motivo.trim(),
    user_id: req.account.id,
    stato: 'aperta',
    creato_il: new Date(),
  }
  await database().collection('reports').insertOne(segnalazione)
  res.status(201).json({ id: segnalazione.id })
}))

app.get('/api/moderation/reports', routeModeratore(async (_req, res) => {
  const righe = await database().collection('reports')
    .find({})
    .sort({ creato_il: -1 })
    .limit(100)
    .toArray()
  res.json(righe.map(proiezione))
}))

app.patch('/api/moderation/reports/:id/resolve', routeModeratore(async (req, res) => {
  if (!idValido(req.params.id)) throw erroreHttp(400, 'Segnalazione non valida.')
  const risultato = await database().collection('reports').updateOne(
    { id: req.params.id },
    { $set: { stato: 'risolta' } },
  )
  if (!risultato.matchedCount) throw erroreHttp(404, 'Segnalazione non trovata.')
  res.json({ ok: true })
}))

app.post('/api/projects/:id/download', endpoint(async (req, res) => {
  if (!idValido(req.params.id)) throw erroreHttp(400, 'Progetto non valido.')
  const risultato = await database().collection('projects').updateOne(
    { id: req.params.id, stato: 'approvato' },
    { $inc: { download_count: 1 } },
  )
  if (!risultato.matchedCount) throw erroreHttp(404, 'Progetto non trovato.')
  res.json({ ok: true })
}))

app.use((errore, _req, res, _next) => {
  const status = Number.isInteger(errore.status) ? errore.status : 500
  if (status >= 500) console.error(errore)
  res.status(status).json({
    error: status === 500 ? 'Errore del server. Controllare i log per i dettagli.' : errore.message,
  })
})

async function avvia() {
  if (mongo) {
    await mongo.connect()
    const db = database()
    await Promise.all([
      db.collection('projects').createIndex({ id: 1 }, { unique: true }),
      db.collection('projects').createIndex({ slug: 1 }, { unique: true }),
      db.collection('projects').createIndex({ stato: 1, creato_il: -1 }),
      db.collection('projects').createIndex({ autore_id: 1, stato: 1 }),
      db.collection('comments').createIndex({ project_id: 1, creato_il: 1 }),
      db.collection('reports').createIndex({ id: 1 }, { unique: true }),
    ])
    console.log(`MongoDB collegato al database "${nomeDatabase}".`)
  } else {
    console.warn('MongoDB non configurato; aggiungere MONGODB_URI per abilitare i dati reali.')
  }
  app.listen(porta, '0.0.0.0', () => {
    console.log(`FreeHub API in ascolto su http://127.0.0.1:${porta}`)
  })
}

avvia().catch(async (errore) => {
  console.error('Avvio FreeHub API non riuscito:', errore.message)
  await mongo?.close()
  process.exitCode = 1
})

for (const segnale of ['SIGINT', 'SIGTERM']) {
  process.on(segnale, async () => {
    await mongo?.close()
    process.exit(0)
  })
}
