import 'dotenv/config'
import { randomUUID } from 'node:crypto'
import { Readable } from 'node:stream'
import express from 'express'
import helmet from 'helmet'
import cors from 'cors'
import { rateLimit } from 'express-rate-limit'
import { apriPocketBase } from './pb-mongo.mjs'
import { createClient } from '@supabase/supabase-js'
import { valutaContenuto } from '../src/lib/moderazione.js'
import { punteggioTendenza } from '../src/lib/trending.js'
import { EMAIL_CONTATTO } from '../src/lib/contatto.js'
import { validaPubblicazione, percorsoValido } from './validazione.mjs'
import * as archivioS3 from './s3.mjs'
import { LIMITI } from '../src/lib/limiti.js'
import { scansionaBuffer } from './clamav.js'

const app = express()
const porta = Number(process.env.PORT ?? 3001)
// PocketBase (SQLite) è il motore dati dietro questa API: resta dietro le
// quinte, il browser parla solo con /api (vincolo «tutto avviene sul sito»).
const pb = apriPocketBase({
  url: process.env.PB_URL ?? 'http://127.0.0.1:8090',
  email: process.env.PB_SUPERUSER_EMAIL,
  password: process.env.PB_SUPERUSER_PASSWORD,
})
const urlSupabase = process.env.VITE_SUPABASE_URL
const chiaveAnonSupabase = process.env.VITE_SUPABASE_ANON_KEY

const supabasePubblico = urlSupabase && chiaveAnonSupabase ? createClient(urlSupabase, chiaveAnonSupabase, {
  auth: { autoRefreshToken: false, persistSession: false },
}) : null

const IN_PRODUZIONE = process.env.NODE_ENV === 'production'

/* ── Sicurezza di base (B3-B5) ─────────────────────────────────────────
   - CORS: solo gli origin in ALLOWED_ORIGINS (es. il dominio su Cloudflare
     Pages) possono chiamare l'API. In sviluppo si lascia passare tutto.
   - helmet: intestazioni di sicurezza (X-Content-Type-Options, HSTS…).
     «crossOriginResourcePolicy: 'cross-origin'» serve per le immagini:
     il bucket è su un altro dominio e le copertine devono potersi caricare.
   - HTTPS: in produzione chi arriva in HTTP viene portato su HTTPS
     (rispettando gli header del proxy: x-forwarded-proto). */
const ORIGINI_AMMESSE = (process.env.ALLOWED_ORIGINS ?? '')
  .split(',').map((o) => o.trim()).filter(Boolean)

app.set('trust proxy', 1)
app.use(
  cors({
    origin(origin, callback) {
      if (!IN_PRODUZIONE || !origin || ORIGINI_AMMESSE.includes(origin)) return callback(null, true)
      return callback(new Error('Origine non ammessa dalla configurazione CORS.'))
    },
  }),
)
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        // I giochi e le app web girano in iframe sandbox dal sito stesso
        frameSrc: ["'self'", 'https:'],
        connectSrc: ["'self'", 'https:', 'wss:'],
      },
    },
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    crossOriginEmbedderPolicy: false,
  }),
)

app.use((req, res, next) => {
  if (IN_PRODUZIONE && req.protocol === 'http' && req.hostname !== 'localhost') {
    return res.redirect(301, `https://${req.get('host')}${req.originalUrl}`)
  }
  return next()
})

/* ── Limiti di frequenza (B2): anti-spam e anti-abuso ────────────────────
   In memoria, vale per questo processo: con più istanze serve un archivio
   condiviso (Redis) — vedi DEPLOY_CHECKLIST.md. I valori si regolano in .env. */
const alMinuto = (massimo) => rateLimit({
  windowMs: 60_000,
  limit: Number(process.env.RATE_LIMIT_AL_MINUTO ?? massimo),
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Troppe richieste: riprova tra un minuto.' },
})

const limiteCommenti = alMinuto(10)
const limiteLike = alMinuto(60)
const limiteSegnalazioni = alMinuto(5)
const limiteDownload = alMinuto(60)
// Registrazione e login: qui non passano (le fa Supabase Auth da un altro
// dominio), ma proteggiamo gli endpoint applicativi sensati. Per limitare
// Supabase Auth si configura l'anti-abuso del progetto Supabase (checklist).
const limiteAzione = alMinuto(30)

app.use(express.json({ limit: '1mb' }))

function database() {
  if (!pb) {
    throw erroreHttp(
      503,
      'PocketBase non configurata: aggiungere PB_SUPERUSER_EMAIL e PB_SUPERUSER_PASSWORD al file .env.',
    )
  }
  return pb.db()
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
  // eslint-disable-next-line no-unused-vars -- _id è tolto di proposito
  const { _id, ...valori } = doc
  return valori
}

async function conAutori(righe) {
  const ids = [...new Set(righe.map((riga) => riga.autore_id ?? riga.user_id).filter(Boolean))]
  if (ids.length === 0) return righe.map((riga) => ({ ...riga, autore: null }))
  if (!supabasePubblico) {
    return righe.map((riga) => ({ ...riga, autore: null }))
  }

  let profili = []
  try {
    const { data, error } = await supabasePubblico
      .from('profiles')
      .select('id, username, nome, bio, avatar_url, creato_il')
      .in('id', ids)
    if (error) throw error
    profili = data ?? []
  } catch (e) {
    // Supabase non configurato o errore: proseguiamo con autore null
    console.warn('Impossibile caricare i profili Supabase:', e.message)
  }

  const perId = new Map(profili.map((profilo) => [profilo.id, profilo]))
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

function slugDaTag(tag) {
  return String(tag ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function testoXml(valore) {
  return String(valore ?? '').replace(/[&<>"']/g, (carattere) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
  })[carattere])
}

function testoFeed(valore) {
  return String(valore ?? '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!?\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/[#*_`>~]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 500)
}

function basePubblica(req) {
  return String(process.env.PUBLIC_SITE_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '')
}

function feedRss({ titolo, descrizione, baseUrl, urlFeed, progetti }) {
  const elementi = progetti.map((progetto) => {
    const url = `${baseUrl}/p/${encodeURIComponent(progetto.slug)}`
    const data = new Date(progetto.creato_il ?? Date.now())
    return `<item><title>${testoXml(progetto.titolo)}</title><link>${testoXml(url)}</link><guid isPermaLink="true">${testoXml(url)}</guid><pubDate>${testoXml(Number.isNaN(data.getTime()) ? new Date().toUTCString() : data.toUTCString())}</pubDate><description>${testoXml(testoFeed(progetto.descrizione))}</description>${(progetto.tag ?? []).map((tag) => `<category>${testoXml(tag)}</category>`).join('')}</item>`
  }).join('')
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${testoXml(titolo)}</title><link>${testoXml(baseUrl)}</link><description>${testoXml(descrizione)}</description><language>it-IT</language><lastBuildDate>${new Date().toUTCString()}</lastBuildDate><atom:link href="${testoXml(urlFeed)}" rel="self" type="application/rss+xml"/>${elementi}</channel></rss>`
}

function feedAtom({ titolo, descrizione, baseUrl, urlFeed, progetti }) {
  const voci = progetti.map((progetto) => {
    const url = `${baseUrl}/p/${encodeURIComponent(progetto.slug)}`
    const data = new Date(progetto.creato_il ?? Date.now())
    const iso = Number.isNaN(data.getTime()) ? new Date().toISOString() : data.toISOString()
    return `<entry><title>${testoXml(progetto.titolo)}</title><id>${testoXml(url)}</id><link href="${testoXml(url)}"/><updated>${iso}</updated><summary>${testoXml(testoFeed(progetto.descrizione))}</summary>${(progetto.tag ?? []).map((tag) => `<category term="${testoXml(tag)}"/>`).join('')}</entry>`
  }).join('')
  return `<?xml version="1.0" encoding="UTF-8"?><feed xmlns="http://www.w3.org/2005/Atom"><title>${testoXml(titolo)}</title><id>${testoXml(urlFeed)}</id><link href="${testoXml(baseUrl)}"/><link rel="self" href="${testoXml(urlFeed)}"/><updated>${new Date().toISOString()}</updated><subtitle>${testoXml(descrizione)}</subtitle>${voci}</feed>`
}

async function inviaFeed(req, res, { tipo = null, username = null, percorso, titolo }) {
  const db = database()
  const filtro = { stato: 'approvato' }
  if (tipo) filtro.tipo = tipo
  let descrizione = 'Le ultime creazioni pubblicate su FreeHub.'
  if (username) {
    if (!supabasePubblico) throw erroreHttp(503, 'Supabase non configurato: impossibile risolvere il profilo.')
    const { data: profilo, error } = await supabasePubblico
      .from('profiles').select('id, nome').eq('username', username).maybeSingle()
    if (error) throw erroreHttp(503, 'Non è stato possibile caricare il profilo Supabase.')
    if (!profilo) throw erroreHttp(404, 'Creatore non trovato.')
    filtro.autore_id = profilo.id
    descrizione = `Le ultime creazioni pubblicate da ${profilo.nome || username} su FreeHub.`
  }
  const progetti = await db.collection('projects').find(filtro).sort({ creato_il: -1 }).limit(50).toArray()
  const baseUrl = basePubblica(req)
  const urlFeed = `${baseUrl}${percorso}`
  const contenuto = req.query.format === 'atom'
    ? feedAtom({ titolo, descrizione, baseUrl, urlFeed, progetti })
    : feedRss({ titolo, descrizione, baseUrl, urlFeed, progetti })
  res.set('Cache-Control', 'public, max-age=300')
  res.type(req.query.format === 'atom' ? 'application/atom+xml' : 'application/rss+xml').send(contenuto)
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

app.get('/feed.xml', endpoint(async (req, res) => {
  await inviaFeed(req, res, { percorso: '/feed.xml', titolo: 'Nuovi progetti · FreeHub' })
}))

app.get('/feed/:tipo.xml', endpoint(async (req, res) => {
  const tipi = { gioco: 'Giochi · FreeHub', app: 'App · FreeHub', libro: 'Libri · FreeHub' }
  const tipo = req.params.tipo
  if (!Object.hasOwn(tipi, tipo)) throw erroreHttp(404, 'Tipo di feed non trovato.')
  await inviaFeed(req, res, { tipo, percorso: `/feed/${tipo}.xml`, titolo: tipi[tipo] })
}))

app.get('/u/:username/feed.xml', endpoint(async (req, res) => {
  const username = req.params.username
  await inviaFeed(req, res, {
    username,
    percorso: `/u/${encodeURIComponent(username)}/feed.xml`,
    titolo: `Progetti di @${username} · FreeHub`,
  })
}))

app.get('/sitemap.xml', endpoint(async (req, res) => {
  const baseUrl = basePubblica(req)
  const progetti = await database().collection('projects')
    .find({ stato: 'approvato' }, { projection: { slug: 1, tag: 1, autore_id: 1, aggiornato_il: 1, creato_il: 1 } })
    .sort({ creato_il: -1 })
    .limit(5000)
    .toArray()
  const percorsi = new Map([
    ['/', null], ['/esplora', null], ['/giochi', null], ['/app', null], ['/libri', null], ['/tag', null],
  ])
  for (const progetto of progetti) {
    percorsi.set(`/p/${encodeURIComponent(progetto.slug)}`, progetto.aggiornato_il ?? progetto.creato_il)
    for (const tag of progetto.tag ?? []) {
      const slugTag = slugDaTag(tag)
      if (slugTag) percorsi.set(`/tag/${encodeURIComponent(slugTag)}`, null)
    }
  }
  const autori = [...new Set(progetti.map((progetto) => progetto.autore_id).filter(Boolean))]
  if (supabasePubblico && autori.length) {
    const { data: profili } = await supabasePubblico.from('profiles').select('username').in('id', autori)
    for (const profilo of profili ?? []) {
      if (profilo.username) percorsi.set(`/u/${encodeURIComponent(profilo.username)}`, null)
    }
  }
  const voci = [...percorsi.entries()].map(([percorso, data]) => {
    const ultimaModifica = data ? new Date(data) : null
    const lastmod = ultimaModifica && !Number.isNaN(ultimaModifica.getTime())
      ? `<lastmod>${ultimaModifica.toISOString()}</lastmod>`
      : ''
    return `<url><loc>${testoXml(`${baseUrl}${percorso}`)}</loc>${lastmod}</url>`
  }).join('')
  res.set('Cache-Control', 'public, max-age=300')
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${voci}</urlset>`)
}))

app.get('/api/health', endpoint(async (_req, res) => {
  if (!pb) {
    throw erroreHttp(503, 'PocketBase non configurata: aggiungere PB_SUPERUSER_EMAIL e PB_SUPERUSER_PASSWORD al file .env.')
  }
  if (!(await pb.salute())) throw erroreHttp(503, 'PocketBase non raggiungibile: avviala con «npm run pb».')
  res.json({ status: 'ok', database: 'PocketBase (SQLite)' })
}))

app.get('/api/projects', endpoint(async (req, res) => {
  const { page, limit, tipo, piattaforma, tag, ricerca, ordine } = req.query ?? {}

  // Senza parametri di paginazione: elenco completo (come prima), usato dal
  // client con la sua cache e i suoi filtri combinati.
  if (!page && !limit) {
    const righe = await database().collection('projects')
      .find({ stato: 'approvato' })
      .sort({ creato_il: -1 })
      .limit(500)
      .toArray()
    return res.json(await conAutori(righe.map(proiezione)))
  }

  // Con page/limit: paginazione vera. Il tipo si filtra direttamente sul
  // database (uguaglianza); piattaforme, tag e ricerca testuale sono campi
  // array/JSON o testo libero: il traduttore PocketBase non supporta
  // «contiene» né le espressioni regolari, quindi si filtrano in memoria qui.
  // Per catalogoni la prossima tappa è una vista SQL con punteggio precalcolato.
  const perPagina = Math.min(Math.max(Number.parseInt(limit, 10) || 60, 1), 100)
  const numeroPagina = Math.max(Number.parseInt(page, 10) || 1, 1)

  const query = { stato: 'approvato' }
  if (tipo && ['gioco', 'app', 'libro'].includes(tipo)) query.tipo = tipo

  let righe = await database().collection('projects').find(query).toArray()

  // Filtro piattaforma: il progetto dichiara l'array «piattaforme»
  if (piattaforma && ['mac', 'windows', 'linux', 'android', 'ios', 'web'].includes(piattaforma)) {
    righe = righe.filter((p) => (p.piattaforme ?? []).includes(piattaforma))
  }

  // Filtro tag: TUTTI i tag scelti devono essere presenti
  const listaTag = tag ? String(tag).split(',').map((t) => t.trim()).filter(Boolean) : []
  if (listaTag.length > 0) {
    righe = righe.filter((p) => listaTag.every((t) => (p.tag ?? []).includes(t)))
  }

  // Ricerca testuale: titolo o descrizione, senza distinzione maiuscole/minuscole
  const testo = ricerca ? String(ricerca).trim().toLowerCase() : ''
  if (testo) {
    righe = righe.filter(
      (p) =>
        String(p.titolo ?? '').toLowerCase().includes(testo) ||
        String(p.descrizione ?? '').toLowerCase().includes(testo),
    )
  }

  if (ordine === 'tendenza') {
    righe.sort((a, b) => punteggioTendenza(proiezione(b)) - punteggioTendenza(proiezione(a)))
  } else if (ordine === 'like') {
    righe.sort((a, b) => (b.like_count ?? 0) - (a.like_count ?? 0))
  } else if (ordine === 'download') {
    righe.sort((a, b) => (b.download_count ?? 0) - (a.download_count ?? 0))
  } else {
    righe.sort((a, b) => new Date(b.creato_il) - new Date(a.creato_il))
  }

  const totale = righe.length
  const pagine = righe.slice((numeroPagina - 1) * perPagina, numeroPagina * perPagina)
  res.json({
    progetti: await conAutori(pagine.map(proiezione)),
    totale,
    page: numeroPagina,
    limit: perPagina,
  })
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
    .select('id, username, nome, bio, avatar_url, cover_url, ruolo, creato_il')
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

app.post('/api/projects', limiteAzione, routeProtetta(async (req, res) => {
  const corpo = req.body ?? {}
  const titolo = typeof corpo.titolo === 'string' ? corpo.titolo.trim() : ''
  if (!titolo || titolo.length > 120 || !['gioco', 'app', 'libro'].includes(corpo.tipo)) {
    throw erroreHttp(400, 'Titolo o tipo di progetto non valido.')
  }
  // Diritti sul contenuto: la casella è obbligatoria, anche lato server
  if (corpo.diritti_confermati !== true) {
    throw erroreHttp(400, 'Conferma di avere i diritti per pubblicare questo contenuto.')
  }

  const db = database()
  const slug = await slugDisponibile(db.collection('projects'), titolo)

  // Moderatore AI (Fase 5): basso → approvato, medio → in attesa, alto → nascosto.
  // L'AI nasconde e propone: l'admin conferma o riapre con un click da /admin.
  const giudizio = valutaContenuto({
    titolo,
    descrizione: corpo.descrizione,
    tag: corpo.tag,
  })
  // Decisione pre-lancio (B9): il client inserisce sempre «in_attesa»; è il
  // server, qui, ad approvare i progetti a rischio basso dopo il controllo
  // AI. In questo modo nessun client può auto-approvarsi.
  const statoAi = { basso: 'approvato', medio: 'in_attesa', alto: 'nascosto' }[giudizio.rischio]

  // File per piattaforma (giochi e app): [{ piattaforma, file_path, file_nome, file_dimensione }].
  // Si accettano solo piattaforme note e percorsi validi: il resto si scarta.
  // «null» come piattaforma è riservato ai libri (file unico), che comunque non lo inviano.
  const PIATTAFORME_VALIDE = ['mac', 'windows', 'linux', 'android', 'ios', 'web']
  const files = (Array.isArray(corpo.files) ? corpo.files : [])
    .filter(
      (f) =>
        f && PIATTAFORME_VALIDE.includes(f.piattaforma) &&
        typeof f.file_path === 'string' && f.file_path.length <= 500 &&
        typeof f.file_nome === 'string' && f.file_nome.length <= 200,
    )
    .slice(0, LIMITI.massimoFilePerProgetto)
    .map((f) => ({
      piattaforma: f.piattaforma,
      file_path: f.file_path,
      file_nome: f.file_nome,
      file_dimensione: Number.isFinite(Number(f.file_dimensione)) ? Number(f.file_dimensione) : 0,
    }))

  // ── (B1) Validazione dei file lato server (funzione pura, testata in Vitest)
  // e controllo della quota per utente: la logica vive in server/validazione.mjs
  const precedenti = await db.collection('projects')
    .find({ autore_id: req.account.id })
    .toArray()
  const èLibro = corpo.tipo === 'libro'
  const erroreValidazione = validaPubblicazione(
    {
      titolo,
      tipo: corpo.tipo,
      diritti_confermati: corpo.diritti_confermati,
      file_path: corpo.file_path,
      file_nome: corpo.file_nome,
      file_dimensione: corpo.file_dimensione,
      files,
      cover_path: corpo.cover_path,
      immagini: corpo.immagini,
    },
    req.account.id,
    precedenti,
  )
  if (erroreValidazione) throw erroreHttp(erroreValidazione.status, erroreValidazione.message)

  const progetto = {
    id: randomUUID(),
    ...Object.fromEntries([
      'titolo', 'tipo', 'descrizione', 'autore_libro', 'lingua', 'licenza', 'versione',
      'tag', 'cover_path', 'immagini', 'file_path', 'file_nome', 'file_dimensione',
      'formati', 'piattaforme',
    ].filter((chiave) => corpo[chiave] !== undefined).map((chiave) => [chiave, corpo[chiave]])),
    // Un file per sistema: resta vuoto per i libri
    ...(files.length > 0 ? { files } : {}),
    slug,
    autore_id: req.account.id,
    stato: statoAi,
    in_evidenza: false,
    // La conferma dei diritti la timbra il server: il valore del client non conta
    diritti_confermati: true,
    diritti_confermati_at: new Date(),
    like_count: 0,
    download_count: 0,
    commenti_count: 0,
    punteggio_ai: giudizio.punteggio,
    motivo_ai: giudizio.motivi.join('; ') || null,
    creato_il: new Date(),
    aggiornato_il: new Date(),
  }
  // Per i giochi e le app, il file «principale» (per la scansione e per i
  // vecchi progetti con un file unico) è derivato dai file già validati:
  // il valore inviato dal client non viene usato.
  if (!èLibro && files.length > 0) {
    const principale = files.find((f) => f.piattaforma !== 'web') ?? files[0]
    progetto.file_path = principale.file_path
    progetto.file_nome = principale.file_nome
    progetto.file_dimensione = principale.file_dimensione
  }
  await db.collection('projects').insertOne(progetto)

  // I casi con dubbi finiscono in coda, pronti per una persona
  if (giudizio.rischio !== 'basso') {
    await db.collection('moderation_queue').insertOne({
      id: randomUUID(),
      target_tipo: 'progetto',
      target_id: progetto.id,
      punteggio_ai: giudizio.punteggio,
      motivo_ai: progetto.motivo_ai,
      stato: 'in_attesa',
      creato_il: new Date(),
    })
    // L'autore sa sempre cosa succede al suo progetto (senza punteggi interni)
    await creaNotifica({
      destinatario: req.account.id,
      attore: null,
      tipo: 'moderazione',
      progettoId: progetto.id,
      testo: testoModerazione(
        statoAi === 'nascosto' ? 'nascosto' : 'in_revisione',
        'progetto',
        progetto.titolo,
        giudizio.motivi.join(', '),
      ),
    })
  }

  // Prima pubblicazione: da «utente» a «creatore». La promozione passa da
  // una funzione SQL «security definer» (promuovi_a_creatore in schema.sql)
  // perché le regole RLS impediscono a ognuno di cambiare il proprio ruolo:
  // la funzione accetta solo il passaggio utente → creatore, di se stesso.
  if (req.account.ruolo === 'utente' && urlSupabase && chiaveAnonSupabase) {
    const token = req.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]
    if (token) {
      const clientUtente = createClient(urlSupabase, chiaveAnonSupabase, {
        auth: { autoRefreshToken: false, persistSession: false },
        global: { headers: { Authorization: `Bearer ${token}` } },
      })
      const { error: errorePromozione } = await clientUtente.rpc('promuovi_a_creatore', {
        id_utente: req.account.id,
      })
      if (errorePromozione) console.error('Promozione a creatore non riuscita:', errorePromozione.message)
    }
  }

  res.status(201).json({
    id: progetto.id,
    slug: progetto.slug,
    stato: statoAi,
    rischio: giudizio.rischio,
    motivo: progetto.motivo_ai,
  })
}))

app.get('/api/moderation/projects', routeModeratore(async (_req, res) => {
  const righe = await database().collection('projects')
    .find({ stato: { $in: ['in_attesa', 'nascosto'] } })
    .sort({ creato_il: 1 })
    .toArray()
  res.json(await conAutori(righe.map(proiezione)))
}))

app.patch('/api/moderation/projects/:id/status', routeModeratore(async (req, res) => {
  const { stato, motivo } = req.body ?? {}
  if (!idValido(req.params.id) || !['approvato', 'nascosto'].includes(stato)) {
    throw erroreHttp(400, 'Stato o progetto non valido.')
  }
  const db = database()
  // Mi servono autore e titolo per avvisare l'autore della decisione
  const progetto = await db.collection('projects').findOne(
    { id: req.params.id },
    { projection: { autore_id: 1, titolo: 1, motivo_ai: 1 } },
  )
  if (!progetto) throw erroreHttp(404, 'Progetto non trovato.')

  const risultato = await db.collection('projects').updateOne(
    { id: req.params.id },
    { $set: { stato, aggiornato_il: new Date() } },
  )
  if (!risultato.matchedCount) throw erroreHttp(404, 'Progetto non trovato.')

  // L'admin ha deciso: le proposte dell'AI su questo progetto sono chiuse
  await db.collection('moderation_queue').updateMany(
    { target_tipo: 'progetto', target_id: req.params.id, stato: 'in_attesa' },
    { $set: { stato: 'chiusa' } },
  )

  // L'autore riceve una notifica leggibile della decisione (mai punteggi AI).
  // Motivo: quello scritto dal moderatore, oppure i motivi già salvati dall'AI.
  await creaNotifica({
    destinatario: progetto.autore_id,
    attore: null,
    tipo: 'moderazione',
    progettoId: req.params.id,
    testo: testoModerazione(
      stato === 'approvato' ? 'approvato' : 'nascosto',
      'progetto',
      progetto.titolo,
      (typeof motivo === 'string' && motivo.trim()) || progetto.motivo_ai,
    ),
  })
  res.json({ ok: true })
}))

// Commenti nascosti (dall'AI o da un moderatore), in attesa di revisione
app.get('/api/moderation/comments', routeModeratore(async (_req, res) => {
  const db = database()
  const righe = await db.collection('comments')
    .find({ nascosto: true })
    .sort({ creato_il: -1 })
    .limit(100)
    .toArray()
  const pulite = righe.map(proiezione)

  // Aggiungo il titolo del progetto a ogni commento, per la tabella admin
  const idProgetti = [...new Set(pulite.map((c) => c.project_id))]
  const titoli = new Map()
  if (idProgetti.length > 0) {
    const progetti = await db.collection('projects')
      .find({ id: { $in: idProgetti } }, { projection: { id: 1, titolo: 1, slug: 1 } })
      .toArray()
    for (const p of progetti) titoli.set(p.id, p)
  }
  const conTitoli = pulite.map((c) => ({
    ...c,
    progetto_titolo: titoli.get(c.project_id)?.titolo ?? '(progetto eliminato)',
    progetto_slug: titoli.get(c.project_id)?.slug ?? null,
  }))
  res.json(await conAutori(conTitoli))
}))

// Riapre o nasconde un commento (revisione umana del lavoro dell'AI)
app.patch('/api/moderation/comments/:id', routeModeratore(async (req, res) => {
  if (!idValido(req.params.id)) throw erroreHttp(400, 'Commento non valido.')
  const { nascosto } = req.body ?? {}
  if (typeof nascosto !== 'boolean') throw erroreHttp(400, 'Valore «nascosto» non valido.')

  const db = database()
  const commento = await db.collection('comments').findOne({ id: req.params.id })
  if (!commento) throw erroreHttp(404, 'Commento non trovato.')
  if (commento.nascosto === nascosto) return res.json({ ok: true })

  await db.collection('comments')
    .updateOne({ id: commento.id }, { $set: { nascosto } })
  await db.collection('projects').updateOne(
    { id: commento.project_id },
    { $inc: { commenti_count: nascosto ? -1 : 1 } },
  )
  await db.collection('moderation_queue').updateMany(
    { target_tipo: 'commento', target_id: commento.id, stato: 'in_attesa' },
    { $set: { stato: 'chiusa' } },
  )

  // Quando il commento viene nascosto, l'autore scopre il perché
  if (nascosto) {
    const progetto = await db.collection('projects')
      .findOne({ id: commento.project_id }, { projection: { titolo: 1, slug: 1 } })
    await creaNotifica({
      destinatario: commento.user_id,
      attore: null,
      tipo: 'moderazione',
      progettoId: commento.project_id,
      testo: testoModerazione(
        'nascosto',
        'commento',
        progetto?.titolo ?? 'un progetto',
        commento.motivo_ai,
      ),
    })
  }
  res.json({ ok: true })
}))

// (Fase 6) Scansione antivirus OPZIONALE con ClamAV: un moderatore può far
// controllare il file di un progetto al demone clamd (se configurato in .env).
// Il file viene scaricato dall'archivio direttamente qui sul server: il
// browser non entra mai nell'archivio. L'esito resta scritto sul progetto.
app.post('/api/moderation/projects/:id/scan', routeModeratore(async (req, res) => {
  const db = database()
  const progetto = await db.collection('projects').findOne({ id: req.params.id })
  if (!progetto) throw erroreHttp(404, 'Progetto non trovato.')
  if (!progetto.file_path) throw erroreHttp(400, "Questo progetto non ha un file da scansionare.")
  if (!supabasePubblico) {
    throw erroreHttp(503, "Supabase non configurato: non riesco a leggere il file dall'archivio.")
  }
  if ((progetto.file_dimensione ?? 0) > 50 * 1024 * 1024) {
    throw erroreHttp(400, 'File troppo grande per la scansione (limite 50 MB).')
  }

  // Scarico il file dall'archivio Supabase (bucket «freehub») in memoria
  const { data: blob, error: erroreFile } = await supabasePubblico
    .storage.from('freehub')
    .download(progetto.file_path)
  if (erroreFile || !blob) {
    throw erroreHttp(502, "Non è stato possibile scaricare il file dall'archivio.")
  }
  const buffer = Buffer.from(await blob.arrayBuffer())

  const esito = await scansionaBuffer(buffer)
  const adesso = new Date()
  if (esito.infetto) {
    // File infetto: nascosto SUBITO, ma non cancellato (l'admin confermerà).
    // Una voce in coda spiega il motivo, così la revisione è un click solo.
    await db.collection('projects').updateOne(
      { id: progetto.id },
      { $set: { stato: 'nascosto', scan_clamav: 'infetto', scanato_il: adesso } },
    )
    await db.collection('moderation_queue').updateMany(
      { target_tipo: 'progetto', target_id: progetto.id, stato: 'in_attesa' },
      { $set: { stato: 'chiusa' } },
    )
    await db.collection('moderation_queue').insertOne({
      id: randomUUID(),
      target_tipo: 'progetto',
      target_id: progetto.id,
      punteggio_ai: null,
      motivo_ai: `Antivirus: ${esito.dettaglio}`,
      stato: 'in_attesa',
      creato_il: adesso,
    })
  } else {
    await db.collection('projects').updateOne(
      { id: progetto.id },
      { $set: { scan_clamav: 'pulito', scanato_il: adesso } },
    )
  }
  res.json(esito)
}))

// ─── Cancellazione definitiva dell'account ─────────────────────────────
// Toglie tutto ciò che l'utente ha creato: progetti (con i file in Storage),
// commenti, like, follow, letture, interazioni, notifiche, segnalazioni e
// profilo. L'utente di autenticazione Supabase si cancella solo se nel .env
// c'è SUPABASE_SERVICE_ROLE_KEY; senza, restano solo credenziali senza dati.
app.delete('/api/account', routeProtetta(async (req, res) => {
  const db = database()
  const idUtente = req.account.id

  // 1) Progetti dell'utente (i file per piattaforma sono dentro «files»)
  const progetti = await db.collection('projects').find({ autore_id: idUtente }).toArray()
  const idProgetti = progetti.map((p) => p.id)

  // 2) Commenti scritti dall'utente o sui suoi progetti (per like e coda AI)
  const idCommentiSuoi = await db.collection('comments').distinct('id', { user_id: idUtente })
  const idCommentiSuiSuoi = idProgetti.length
    ? await db.collection('comments').distinct('id', { project_id: { $in: idProgetti } })
    : []
  const idCommenti = [...new Set([...idCommentiSuoi, ...idCommentiSuiSuoi])]

  // 3) File in Supabase Storage: li rimuove il proprietario con il suo token
  const token = req.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]
  let profiloEliminato = false
  if (urlSupabase && chiaveAnonSupabase && token) {
    const clientUtente = createClient(urlSupabase, chiaveAnonSupabase, {
      auth: { autoRefreshToken: false, persistSession: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    })
    const percorsi = []
    for (const p of progetti) {
      if (p.file_path) percorsi.push(p.file_path)
      if (p.cover_path) percorsi.push(p.cover_path)
      for (const immagine of p.immagini ?? []) percorsi.push(immagine)
      for (const file of p.files ?? []) {
        const percorso = typeof file === 'string' ? file : (file?.file_path ?? file?.percorso)
        if (percorso) percorsi.push(percorso)
      }
    }
    if (percorsi.length) {
      const { error: erroreFile } = await clientUtente.storage.from('freehub').remove(percorsi)
      if (erroreFile) console.error('File non rimossi dallo storage:', erroreFile.message)
    }
    // Profilo: se le regole lo permettono si elimina del tutto, altrimenti
    // si svuota (niente nome, bio, avatar): i dati personali spariscono comunque.
    const { error: erroreProfilo } = await clientUtente.from('profiles').delete().eq('id', idUtente)
    if (!erroreProfilo) profiloEliminato = true
    else {
      await clientUtente.from('profiles').update({
        username: `utente-cancellato-${idUtente.slice(0, 8)}`,
        bio: null,
        avatar_url: null,
        cover_url: null,
      }).eq('id', idUtente)
    }
  }

  // 4) Contenuti in PocketBase (il server agisce come superuser)
  if (idCommenti.length) {
    await db.collection('likes').deleteMany({ comment_id: { $in: idCommenti } })
  }
  await db.collection('comments').deleteMany({
    $or: [{ user_id: idUtente }, ...(idProgetti.length ? [{ project_id: { $in: idProgetti } }] : [])],
  })
  await db.collection('likes').deleteMany({
    $or: [{ user_id: idUtente }, ...(idProgetti.length ? [{ project_id: { $in: idProgetti } }] : [])],
  })
  await db.collection('follows').deleteMany({
    $or: [{ follower_id: idUtente }, { seguito_id: idUtente }],
  })
  for (const nome of ['reading', 'interazioni', 'notifiche', 'reports']) {
    await db.collection(nome).deleteMany({ user_id: idUtente })
  }
  if (idProgetti.length) {
    await db.collection('projects').deleteMany({ autore_id: idUtente })
  }
  if (idProgetti.length || idCommenti.length) {
    await db.collection('moderation_queue').deleteMany({
      target_id: { $in: [...idProgetti, ...idCommenti] },
    })
  }

  // 5) Credenziali di accesso: solo con la chiave service role (opzionale).
  // In produzione, senza quella chiave l'account di accesso Supabase resterebbe
  // vivo (senza dati): lo segnaliamo bene in console, per non scoprirsene dopo.
  let utenteAuthEliminato = false
  const chiaveService = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (urlSupabase && chiaveService) {
    const admin = createClient(urlSupabase, chiaveService, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
    const { error } = await admin.auth.admin.deleteUser(idUtente)
    utenteAuthEliminato = !error
    if (error) console.error('Utente Supabase non rimosso:', error.message)
  } else if (IN_PRODUZIONE) {
    console.warn(
      '[ATTENZIONE] Cancellazione account: SUPABASE_SERVICE_ROLE_KEY non impostata. ' +
      "L'utente di accesso Supabase NON è stato rimosso dal progetto Auth.",
    )
  }

  res.json({ ok: true, profiloEliminato, utenteAuthEliminato })
}))

// ─── Chat interna dello staff (moderatori e admin) ─────────────────────
// Messaggi brevi tra i membri dello staff: si leggono gli ultimi, si scrive
// con un POST. Solo staff può accedere (routeModeratore).

app.get('/api/staff/chat', routeModeratore(async (_req, res) => {
  const messaggi = await database().collection('staff_chat')
    .find({})
    .sort({ creato_il: -1 })
    .limit(150)
    .toArray()
  res.json(messaggi.reverse().map(proiezione))
}))

app.post('/api/staff/chat', routeModeratore(async (req, res) => {
  const testo = typeof req.body?.testo === 'string' ? req.body.testo.trim() : ''
  if (!testo || testo.length > 1000) {
    throw erroreHttp(400, 'Messaggio non valido (massimo 1000 caratteri).')
  }
  // Il nome del mittente lo prendiamo dal profilo Supabase, col suo token
  const token = req.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]
  let nome = 'Staff'
  if (urlSupabase && chiaveAnonSupabase && token) {
    const clientUtente = createClient(urlSupabase, chiaveAnonSupabase, {
      auth: { autoRefreshToken: false, persistSession: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    })
    const { data } = await clientUtente
      .from('profiles')
      .select('nome, username')
      .eq('id', req.account.id)
      .maybeSingle()
    nome = data?.nome || data?.username || 'Staff'
  }
  const messaggio = {
    id: randomUUID(),
    user_id: req.account.id,
    nome,
    testo,
    creato_il: new Date(),
  }
  await database().collection('staff_chat').insertOne(messaggio)
  res.status(201).json(proiezione(messaggio))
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
  // Gli id dei commenti servono per pulire anche le loro voci nella coda AI
  const idCommenti = await db.collection('comments')
    .distinct('id', { project_id: progetto.id })
  await progetti.deleteOne({ id: progetto.id })
  await db.collection('comments').deleteMany({ project_id: progetto.id })
  await db.collection('likes').deleteMany({ project_id: progetto.id })
  await db.collection('reading').deleteMany({ project_id: progetto.id })
  await db.collection('moderation_queue').deleteMany({
    $or: [
      { target_id: progetto.id },
      { target_tipo: 'commento', target_id: { $in: idCommenti } },
    ],
  })

  // Se a cancellare è un admin (non l'autore stesso), l'autore lo scopre
  if (progetto.autore_id !== req.account.id) {
    await creaNotifica({
      destinatario: progetto.autore_id,
      attore: null,
      tipo: 'moderazione',
      testo: testoModerazione('rimosso', 'progetto', progetto.titolo, progetto.motivo_ai),
    })
  }
  res.json({ ok: true })
}))

// Si può segnalare un progetto, un commento o un profilo: nient'altro.
const TIPI_SEGNALABILI = ['progetto', 'commento', 'utente']

app.post('/api/reports', limiteSegnalazioni, routeProtetta(async (req, res) => {
  const { target_tipo = 'progetto', target_id, motivo } = req.body ?? {}
  if (
    !TIPI_SEGNALABILI.includes(target_tipo) ||
    !idValido(target_id) ||
    typeof motivo !== 'string' || !motivo.trim() || motivo.trim().length > 1000
  ) {
    throw erroreHttp(400, 'Segnalazione non valida.')
  }
  const db = database()

  // Il target deve esistere davvero, secondo il suo tipo
  if (target_tipo === 'progetto') {
    const progetto = await db.collection('projects').findOne({ id: target_id }, { projection: { _id: 1 } })
    if (!progetto) throw erroreHttp(404, 'Progetto non trovato.')
  } else if (target_tipo === 'commento') {
    const commento = await db.collection('comments').findOne({ id: target_id }, { projection: { _id: 1 } })
    if (!commento) throw erroreHttp(404, 'Commento non trovato.')
  } else {
    if (target_id === req.account.id) throw erroreHttp(400, 'Non puoi segnalare il tuo profilo.')
    if (supabasePubblico) {
      const { data: profilo } = await supabasePubblico
        .from('profiles')
        .select('id')
        .eq('id', target_id)
        .maybeSingle()
      if (!profilo) throw erroreHttp(404, 'Profilo non trovato.')
    }
  }

  // Una sola segnalazione per utente per contenuto: i tentativi ripetuti
  // gonfierebbero la coda senza aggiungere informazioni.
  const giàPresente = await db.collection('reports').findOne(
    { user_id: req.account.id, target_tipo, target_id },
    { projection: { id: 1 } },
  )
  if (giàPresente) {
    throw erroreHttp(409, 'Hai già segnalato questo contenuto: la moderazione lo valuterà.')
  }

  const segnalazione = {
    id: randomUUID(),
    target_tipo,
    target_id,
    motivo: motivo.trim(),
    user_id: req.account.id,
    stato: 'aperta',
    creato_il: new Date(),
  }
  await db.collection('reports').insertOne(segnalazione)
  res.status(201).json({ id: segnalazione.id })
}))

/* ── Firma URL per l'archivio S3 esterno (Backblaze B2, modalità «b2») ──
   Il browser chiede qui un URL firmato (valido 1 ora) e poi carica o
   cancella il file DIRETTAMENTE sull'archivio: le chiavi non arrivano mai
   nel browser. Ogni utente può firmare solo percorsi nella SUA cartella
   «utenti/<suo-id>/…»; admin e moderatori possono firmare qualunque
   percorso «utenti/…» (serve per la pulizia dei contenuti rimossi). */
app.post('/api/archivio/firma', limiteAzione, routeProtetta(async (req, res) => {
  if (!archivioS3.configurato()) {
    throw erroreHttp(503, "Archivio esterno non configurato: impostare B2_ENDPOINT e B2_DOWNLOAD_URL in .env.")
  }
  const { azione, percorso, tipoContenuto } = req.body ?? {}
  const isStaff = ['moderatore', 'admin'].includes(req.account.ruolo)

  if (!['put', 'delete'].includes(azione)) {
    throw erroreHttp(400, 'Operazione di archivio non valida.')
  }
  // L'utente firma solo nella propria cartella; lo staff, in qualunque «utenti/…»
  const autorizzato = percorsoValido(percorso, req.account.id) ||
    (isStaff && typeof percorso === 'string' && percorso.startsWith('utenti/'))
  if (!autorizzato) {
    throw erroreHttp(403, 'Percorso non consentito: ogni account usa solo la propria cartella.')
  }
  if (azione === 'put' && (typeof tipoContenuto !== 'string' || tipoContenuto.length > 100)) {
    throw erroreHttp(400, 'Tipo di file mancante o non valido.')
  }

  const url = azione === 'put'
    ? await archivioS3.firmaPut(percorso, tipoContenuto)
    : await archivioS3.firmaDelete(percorso)
  res.json({ url })
}))

/* Invia al browser un file letto dall'archivio, CON RIPRESA AUTOMATICA:
   se la connessione verso B2 cade a metà (capita su trasferimenti lunghi),
   riprende con «Range: bytes=N-» finché il file non è completo. I percorsi
   sono immutabili (contengono il timestamp del caricamento), quindi la
   ripresa è sempre sicura. Fallisce solo dopo «tentativi» interruzioni. */
async function inviaConRipresa(percorso, res, tentativi = 5) {
  let scritti = 0
  let totale = null

  for (let tentativo = 0; tentativo <= tentativi; tentativo++) {
    const opzioni = {}
    if (scritti > 0) opzioni.headers = { Range: `bytes=${scritti}-` }
    const risposta = await fetch(await archivioS3.firmaGet(percorso), opzioni)
    if (risposta.status === 404) throw erroreHttp(404, 'File non trovato.')
    if (!risposta.ok || !risposta.body) {
      throw erroreHttp(502, "Non è stato possibile leggere il file dall'archivio.")
    }
    if (tentativo === 0) {
      // La lunghezza e il tipo valgono per il file INTERO: li dichiariamo subito una volta sola.
      const lunghezza = risposta.headers.get('content-length')
      if (lunghezza) {
        totale = Number(lunghezza) + scritti
        res.setHeader('Content-Length', String(totale))
      }
      res.setHeader('Content-Type', risposta.headers.get('content-type') ?? 'application/octet-stream')
    }

    // Copia il flusso verso la risposta, contando i byte e gestendo le cadute.
    const esito = await new Promise((risolto) => {
      const flusso = Readable.fromWeb(risposta.body)
      let concluso = false
      const ferma = (fine) => {
        if (concluso) return
        concluso = true
        flusso.destroy()
        risolto(fine)
      }
      flusso.on('data', (blocco) => { scritti += blocco.length })
      flusso.on('error', () => ferma('caduto'))
      flusso.on('end', () => ferma('finito'))
      res.on('close', () => ferma('client-andato'))
      flusso.pipe(res, { end: false })
    })

    if (esito === 'client-andato') return
    // «finito» senza aver scritto tutto = interruzione silenziosa: si riprende uguale
    if (totale !== null && scritti >= totale) break
    if (esito === 'finito' && totale === null) break
    if (tentativo === tentativi) {
      throw erroreHttp(502, 'La lettura del file si è interrotta troppo spesso: riprova.')
    }
    // il ciclo riparte con Range: bytes=<scritti>-
  }

  res.end()
}

/* ── Distribuzione file dal bucket privato (modalità «b2») ──────────────
   Il bucket B2 resta PRIVATO: è questa rotta a leggere il file con un URL
   firmato (server-side) e a ridistribuirlo al browser. Copertine, avatar e
   download passano tutti da qui: il browser non parla mai con B2 e i file
   non sono accessibili da fuori (vincolo «tutto avviene sul sito»).
   Con ?scarica=1 il file arriva come allegato (pulsante Installa). */
app.get(/^\/api\/archivio\/file\/(.+)$/, endpoint(async (req, res) => {
  if (!archivioS3.configurato()) {
    throw erroreHttp(503, "Archivio esterno non configurato: impostare B2_ENDPOINT e B2_DOWNLOAD_URL in .env.")
  }
  const percorso = decodeURIComponent(req.params[0] ?? '')
  // Percorsi ammessi: solo la cartella utenti/…, niente risalite di directory
  if (
    !percorso.startsWith('utenti/') ||
    percorso.includes('..') ||
    percorso.length > 500
  ) {
    throw erroreHttp(400, 'Percorso non valido.')
  }

  const nomeFile = String(req.query.nome ?? percorso.split('/').pop() ?? 'file')

  // HEAD: solo intestazioni, senza scaricare il file (curl -I, alcuni client)
  if (req.method === 'HEAD') {
    // L'URL è firmato per HEAD: la fetch deve usare lo stesso metodo
    const risposta = await fetch(await archivioS3.firmaGet(percorso, 3600, 'HEAD'), { method: 'HEAD' })
    if (risposta.status === 404) throw erroreHttp(404, 'File non trovato.')
    if (!risposta.ok) throw erroreHttp(502, "Non è stato possibile leggere il file dall'archivio.")
    res.setHeader('Content-Type', risposta.headers.get('content-type') ?? 'application/octet-stream')
    if (risposta.headers.get('content-length')) {
      res.setHeader('Content-Length', risposta.headers.get('content-length'))
    }
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
    if (req.query.scarica !== undefined) {
      res.setHeader('Content-Disposition', `attachment; filename="${nomeFile.replace(/[^\w.\- ]/g, '_')}"`)
    }
    return res.end()
  }

  // I percorsi contengono il timestamp del caricamento: il contenuto non
  // cambia mai a parità di percorso, quindi la cache può restare a lungo.
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
  if (req.query.scarica !== undefined) {
    res.setHeader('Content-Disposition', `attachment; filename="${nomeFile.replace(/[^\w.\- ]/g, '_')}"`)
  }
  await inviaConRipresa(percorso, res)
}))

// Elenco segnalazioni (solo staff): arricchito con un'etichetta leggibile e,
// dove esiste, un link al contenuto (slug del progetto, username del profilo).
app.get('/api/moderation/reports', routeModeratore(async (_req, res) => {
  const db = database()
  const righe = await db.collection('reports')
    .find({})
    .sort({ creato_il: -1 })
    .limit(100)
    .toArray()

  // Raggruppo gli id per tipo: una sola domanda al database per ogni gruppo
  const idProgetti = righe.filter((r) => r.target_tipo === 'progetto').map((r) => r.target_id)
  const idCommenti = righe.filter((r) => r.target_tipo === 'commento').map((r) => r.target_id)
  const idProfili = righe.filter((r) => r.target_tipo === 'utente').map((r) => r.target_id)

  const progetti = new Map()
  if (idProgetti.length) {
    for (const p of await db.collection('projects')
      .find({ id: { $in: idProgetti } }, { projection: { id: 1, titolo: 1, slug: 1 } })
      .toArray()) {
      progetti.set(p.id, p)
    }
  }
  const commenti = new Map()
  if (idCommenti.length) {
    for (const c of await db.collection('comments')
      .find({ id: { $in: idCommenti } }, { projection: { id: 1, project_id: 1, testo: 1 } })
      .toArray()) {
      commenti.set(c.id, c)
    }
  }
  const profili = new Map()
  if (idProfili.length && supabasePubblico) {
    const { data } = await supabasePubblico
      .from('profiles')
      .select('id, username, nome')
      .in('id', idProfili)
    for (const p of data ?? []) profili.set(p.id, p)
  }

  // Slug dei progetti dei commenti (per il link «vai al commento»)
  const idProgettiDeiCommenti = [...commenti.values()].map((c) => c.project_id)
  if (idProgettiDeiCommenti.length) {
    for (const p of await db.collection('projects')
      .find({ id: { $in: idProgettiDeiCommenti } }, { projection: { id: 1, titolo: 1, slug: 1 } })
      .toArray()) {
      progetti.set(p.id, p)
    }
  }

  const arricchite = righe.map((r) => {
    const base = {
      ...proiezione(r),
      target_etichetta: `contenuto ${r.target_id.slice(0, 8)}…`,
      target_slug: null,
      target_username: null,
    }
    if (r.target_tipo === 'progetto') {
      const p = progetti.get(r.target_id)
      if (p) {
        base.target_etichetta = p.titolo
        base.target_slug = p.slug
      }
    } else if (r.target_tipo === 'commento') {
      const c = commenti.get(r.target_id)
      const p = c ? progetti.get(c.project_id) : null
      base.target_etichetta = c
        ? `commento su «${p?.titolo ?? '?'}»: ${String(c.testo).slice(0, 60)}…`
        : '(commento eliminato)'
      base.target_slug = p?.slug ?? null
    } else {
      const profilo = profili.get(r.target_id)
      if (profilo) {
        base.target_etichetta = `profilo di ${profilo.nome || profilo.username}`
        base.target_username = profilo.username
      }
    }
    return base
  })
  res.json(arricchite)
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

// ── Collezioni pubbliche ──
// Contatore dei download (POST /api/projects/:id/download): il client lo
// chiama quando scarica un file. Con il limite di frequenza anti-abuso.
app.post('/api/projects/:id/download', limiteDownload, endpoint(async (req, res) => {
  if (!idValido(req.params.id)) throw erroreHttp(400, 'Progetto non valido.')
  const risultato = await database().collection('projects').updateOne(
    { id: req.params.id, stato: 'approvato' },
    { $inc: { download_count: 1 } },
  )
  if (!risultato.matchedCount) throw erroreHttp(404, 'Progetto non trovato.')
  res.json({ ok: true })
}))

/* ── Notifiche (Fase 6): un like, un commento o un follow generano un avviso
   per l'autore. Su Supabase lo fanno i trigger dello schema.sql; qui (PocketBase
   via API) lo facciamo a mano. L'AI non c'entra: si notifica solo un'azione reale. ── */

// Nome leggibile dell'utente che ha causato la notifica (dal profilo Supabase)
async function nomeDi(id) {
  if (!supabasePubblico) return 'Qualcuno'
  const { data } = await supabasePubblico
    .from('profiles')
    .select('nome, username')
    .eq('id', id)
    .maybeSingle()
  return data?.nome || data?.username || 'Qualcuno'
}

// Crea la notifica. Non viene mai notificato chi ha causato l'evento; se la
// creazione fallisce l'azione prosegue comunque (loggiamo e basta).
// Per le notifiche di moderazione (tipo «moderazione») si passa «testo» già
// pronto e «attore» resta null: a scrivere è lo staff, non un altro utente.
async function creaNotifica({ destinatario, attore, tipo, progettoId, testo }) {
  if (!destinatario || destinatario === attore) return
  try {
    const [nome, trovato] = await Promise.all([
      attore ? nomeDi(attore) : Promise.resolve(null),
      progettoId
        ? database().collection('projects').findOne({ id: progettoId }, { projection: { titolo: 1, slug: 1 } })
        : Promise.resolve(null),
    ])
    const titolo = trovato?.titolo ?? 'un progetto'
    const frasi = {
      like: `${nome} ha messo «mi piace» a «${titolo}»`,
      commento: `${nome} ha commentato «${titolo}»`,
      risposta: `${nome} ha risposto al tuo commento su «${titolo}»`,
      segui: `${nome} ha iniziato a seguirti`,
    }
    await database().collection('notifiche').insertOne({
      id: randomUUID(),
      user_id: destinatario,   // destinatario
      tipo,
      testo: testo ?? frasi[tipo] ?? `Nuova azione di ${nome}`,
      progetto_id: progettoId ?? null,
      progetto_slug: trovato?.slug ?? null,   // per il link dalla lista notifiche
      autore_id: attore ?? null,   // chi l'ha causata (null = lo staff/sistema)
      letto: false,
      creato_il: new Date(),
    })
  } catch (errore) {
    console.error('Notifica non creata:', errore.message)
  }
}

// Testo leggibile per l'autore quando la moderazione tocca il suo contenuto.
// I motivi dell'AI (frasi brevi in italiano) si possono mostrare: contengono
// la motivazione, mai il punteggio numerico interno.
function testoModerazione(azione, cosa, titoloProgetto, motivo) {
  const causa = motivo ? ` Motivo: ${motivo}.` : ''
  if (azione === 'in_revisione') {
    return `Il tuo ${cosa} «${titoloProgetto}» è in revisione: un moderatore lo controllerà a breve.`
  }
  if (azione === 'nascosto') {
    return `Il tuo ${cosa} «${titoloProgetto}» è stato nascosto dalla moderazione.${causa} Se pensi che sia un errore, scrivi a ${EMAIL_CONTATTO}.`
  }
  if (azione === 'rimosso') {
    return `Il tuo ${cosa} «${titoloProgetto}» è stato rimosso dalla moderazione.${causa} Se pensi che sia un errore, scrivi a ${EMAIL_CONTATTO}.`
  }
  if (azione === 'approvato') {
    return `Il tuo ${cosa} «${titoloProgetto}» è stato approvato ed è ora online.`
  }
  return `Aggiornamento di moderazione sul tuo ${cosa} «${titoloProgetto}».`
}

/* ── Community (Fase 3): like, commenti/recensioni, follow, preferiti ──
   I contatori like_count e commenti_count vengono aggiornati qui a mano:
   PocketBase non ha i trigger che in Supabase fanno il lavoro da soli. */

// Limite anti-spam semplice: un commento al minuto per utente (in memoria,
// vale per questo processo: sufficiente per un'istanza singola dell'API).
const ultimoCommentoPerUtente = new Map()

// Mette o toglie il «mi piace». Restituisce il nuovo stato e il contatore.
app.post('/api/projects/:id/like', limiteLike, routeProtetta(async (req, res) => {
  if (!idValido(req.params.id)) throw erroreHttp(400, 'Progetto non valido.')
  const db = database()
  const chiave = { user_id: req.account.id, project_id: req.params.id }
  const presente = await db.collection('likes').findOne(chiave, { projection: { _id: 1 } })

  if (presente) {
    await db.collection('likes').deleteOne(chiave)
  } else {
    await db.collection('likes').insertOne({ ...chiave, creato_il: new Date() })
  }
  const progetto = await db.collection('projects').findOneAndUpdate(
    { id: req.params.id },
    { $inc: { like_count: presente ? -1 : 1 } },
    { returnDocument: 'after', projection: { id: 1, like_count: 1, autore_id: 1, titolo: 1 } },
  )
  if (!progetto) throw erroreHttp(404, 'Progetto non trovato.')
  // (Fase 6) un «mi piace» nuovo avvisa l'autore del progetto
  if (!presente) {
    await creaNotifica({
      destinatario: progetto.autore_id,
      attore: req.account.id,
      tipo: 'like',
      progettoId: progetto.id,
    })
  }
  res.json({ mi_piace: !presente, like_count: progetto.like_count ?? 0 })
}))

// Il progetto piace all'utente corrente? (per colorare il cuore)
app.get('/api/projects/:id/like', routeProtetta(async (req, res) => {
  if (!idValido(req.params.id)) throw erroreHttp(400, 'Progetto non valido.')
  const presente = await database().collection('likes').findOne(
    { user_id: req.account.id, project_id: req.params.id },
    { projection: { _id: 1 } },
  )
  res.json({ mi_piace: Boolean(presente) })
}))

// Like su un commento
app.post('/api/comments/:id/like', limiteLike, routeProtetta(async (req, res) => {
  if (!idValido(req.params.id)) throw erroreHttp(400, 'Commento non valido.')
  const db = database()
  const commento = await db.collection('comments').findOne({ id: req.params.id })
  if (!commento) throw erroreHttp(404, 'Commento non trovato.')
  const chiave = { user_id: req.account.id, comment_id: req.params.id }
  const presente = await db.collection('likes').findOne(chiave, { projection: { _id: 1 } })

  if (presente) {
    await db.collection('likes').deleteOne(chiave)
  } else {
    await db.collection('likes').insertOne({ ...chiave, creato_il: new Date() })
    // Notifica all'autore del commento
    const { data: profiloAttore } = await supabasePubblico
      .from('profiles')
      .select('nome, username')
      .eq('id', req.account.id)
      .maybeSingle()
    const nomeAttore = profiloAttore?.nome || profiloAttore?.username || 'Qualcuno'
    if (commento.user_id !== req.account.id) {
      await database().collection('notifiche').insertOne({
        id: randomUUID(),
        user_id: commento.user_id,
        tipo: 'like',
        testo: `${nomeAttore} ha messo «mi piace» al tuo commento`,
        progetto_id: commento.project_id,
        progetto_slug: commento.progetto_slug ?? null,
        autore_id: req.account.id,
        letto: false,
        creato_il: new Date(),
      })
    }
  }
  const likeCount = await db.collection('likes').countDocuments({ comment_id: req.params.id })
  res.json({ mi_piace: !presente, like_count: likeCount })
}))

// Il commento piace all'utente corrente? (per colorare il cuore)
app.get('/api/comments/:id/like', routeProtetta(async (req, res) => {
  if (!idValido(req.params.id)) throw erroreHttp(400, 'Commento non valido.')
  const presente = await database().collection('likes').findOne(
    { user_id: req.account.id, comment_id: req.params.id },
    { projection: { _id: 1 } },
  )
  res.json({ mi_piace: Boolean(presente) })
}))

// I progetti a cui l'utente ha messo «mi piace» (pagina Preferiti),
// nell'ordine in cui li ha messi (dal più recente).
app.get('/api/likes/miei', routeProtetta(async (req, res) => {
  const preferiti = await database().collection('likes')
    .find({ user_id: req.account.id })
    .sort({ creato_il: -1 })
    .limit(200)
    .toArray()
  const ids = preferiti.map((l) => l.project_id)
  if (ids.length === 0) return res.json([])

  const trovati = await database().collection('projects')
    .find({ id: { $in: ids }, stato: 'approvato' })
    .toArray()
  const perId = new Map(trovati.map((p) => [p.id, p]))
  const inOrdine = ids.map((id) => perId.get(id)).filter(Boolean).map(proiezione)
  res.json(await conAutori(inOrdine))
}))

// Pubblica un commento (o una risposta, se c'è parent_id).
// Per i libri «voto» (1–5) trasforma il commento in una recensione.
app.post('/api/projects/:id/comments', limiteCommenti, routeProtetta(async (req, res) => {
  if (!idValido(req.params.id)) throw erroreHttp(400, 'Progetto non valido.')
  const testo = typeof req.body?.testo === 'string' ? req.body.testo.trim() : ''
  const parent_id = req.body?.parent_id ?? null
  const voto = req.body?.voto ?? null

  if (!testo || testo.length > 2000) {
    throw erroreHttp(400, 'Il commento deve avere da 1 a 2000 caratteri.')
  }
  if (voto != null && !(Number.isInteger(voto) && voto >= 1 && voto <= 5)) {
    throw erroreHttp(400, 'Il voto deve essere da 1 a 5 stelle.')
  }
  const ultimo = ultimoCommentoPerUtente.get(req.account.id) ?? 0
  if (Date.now() - ultimo < 60_000) {
    throw erroreHttp(429, 'Rallenta: puoi scrivere un commento al minuto.')
  }

  const db = database()
  const progetto = await db.collection('projects')
    .findOne({ id: req.params.id }, { projection: { id: 1, autore_id: 1, titolo: 1 } })
  if (!progetto) throw erroreHttp(404, 'Progetto non trovato.')

  // Le risposte valgono solo se il commento padre esiste sullo stesso progetto
  let padreValido = null
  if (parent_id && idValido(parent_id)) {
    padreValido = await db.collection('comments')
      .findOne({ id: parent_id, project_id: progetto.id }, { projection: { _id: 1, user_id: 1 } })
  }
  if (parent_id && !padreValido) throw erroreHttp(400, 'Il commento a cui rispondere non esiste.')

  const commento = {
    id: randomUUID(),
    project_id: progetto.id,
    user_id: req.account.id,
    testo,
    parent_id: padreValido ? parent_id : null,
    voto,
    // Moderatore AI (Fase 5): il commento grave viene nascosto subito e
    // proposto in coda; non viene mai cancellato dall'AI.
    nascosto: false,
    creato_il: new Date(),
  }
  const giudizio = valutaContenuto({ testo })
  if (giudizio.rischio === 'alto') commento.nascosto = true

  ultimoCommentoPerUtente.set(req.account.id, Date.now())
  await db.collection('comments').insertOne(commento)

  // Il contatore segue la visibilità: nascosto non si conta (come su Supabase)
  if (!commento.nascosto) {
    await db.collection('projects')
      .updateOne({ id: progetto.id }, { $inc: { commenti_count: 1 } })
    // (Fase 6) un commento visibile avvisa l'autore del progetto, oppure chi
    // aveva scritto il commento a cui si sta rispondendo
    await creaNotifica({
      destinatario: padreValido?.user_id ?? progetto.autore_id,
      attore: req.account.id,
      tipo: padreValido ? 'risposta' : 'commento',
      progettoId: progetto.id,
    })
  }

  // I casi con dubbi (medio e alto) finiscono in coda per una persona
  if (giudizio.rischio !== 'basso') {
    await db.collection('moderation_queue').insertOne({
      id: randomUUID(),
      target_tipo: 'commento',
      target_id: commento.id,
      punteggio_ai: giudizio.punteggio,
      motivo_ai: giudizio.motivi.join('; ') || null,
      stato: 'in_attesa',
      creato_il: new Date(),
    })
    // Commento nascosto dall'AI: l'autore scopre subito il motivo, leggibile
    if (giudizio.rischio === 'alto') {
      await creaNotifica({
        destinatario: req.account.id,
        attore: null,
        tipo: 'moderazione',
        progettoId: progetto.id,
        testo: testoModerazione('nascosto', 'commento', progetto.titolo, giudizio.motivi.join(', ')),
      })
    }
  }

  const [conAutore] = await conAutori([proiezione(commento)])

  // ── Menzioni @username nel testo del commento ──
  try {
    const menzioni = [...testo.matchAll(/@([a-z0-9_-]{3,24})/gi)].map(
      (m) => m[1],
    )
    if (menzioni.length > 0 && supabasePubblico) {
      const profili = await supabasePubblico
        .from('profiles')
        .select('id, username, nome')
        .in('username', menzioni.map((m) => m.toLowerCase()))
      for (const profilo of profili.data ?? []) {
        if (profilo.id === req.account.id) continue // non notificare te stesso
        await database().collection('notifiche').insertOne({
          id: randomUUID(),
          user_id: profilo.id,
          tipo: 'menzione',
          testo: `${conAutore.autore?.nome ?? 'Qualcuno'} ti ha menzionato in un commento su «${progetto.titolo}»`,
          progetto_id: progetto.id,
          progetto_slug: progetto.slug,
          autore_id: req.account.id,
          letto: false,
          creato_il: new Date(),
        })
      }
    }
  } catch (e) {
    console.error('Menzioni non create:', e.message)
  }

  res.status(201).json(conAutore)
}))

// Elimina un commento: il suo autore, oppure un moderatore/admin.
// Le risposte dirette vengono eliminate insieme (cascade manuale).
app.delete('/api/comments/:id', routeProtetta(async (req, res) => {
  if (!idValido(req.params.id)) throw erroreHttp(400, 'Commento non valido.')
  const commenti = database().collection('comments')
  const commento = await commenti.findOne({ id: req.params.id })
  if (!commento) throw erroreHttp(404, 'Commento non trovato.')
  if (commento.user_id !== req.account.id && !['moderatore', 'admin'].includes(req.account.ruolo)) {
    throw erroreHttp(403, 'Puoi eliminare solo i tuoi commenti.')
  }

  const figli = await commenti.countDocuments({ parent_id: commento.id })
  const eliminati = await commenti.find({ $or: [{ id: commento.id }, { parent_id: commento.id }] })
    .toArray()
  await commenti.deleteMany({ $or: [{ id: commento.id }, { parent_id: commento.id }] })
  await database().collection('projects')
    .updateOne({ id: commento.project_id }, { $inc: { commenti_count: -(1 + figli) } })

  // Se a cancellare è lo staff (non l'autore), chi ha scritto lo scopre.
  // Vale per ogni commento toccato, comprese le risposte eliminate insieme.
  if (commento.user_id !== req.account.id) {
    const progetto = await database().collection('projects')
      .findOne({ id: commento.project_id }, { projection: { titolo: 1 } })
    const autoriAvvisare = [...new Set(eliminati.map((c) => c.user_id))]
    for (const autore of autoriAvvisare) {
      await creaNotifica({
        destinatario: autore,
        attore: null,
        tipo: 'moderazione',
        testo: testoModerazione('rimosso', 'commento', progetto?.titolo ?? 'un progetto'),
      })
    }
  }
  res.json({ ok: true })
}))

// Segue o smette di seguire un creatore. Restituisce il nuovo stato e i seguaci.
app.post('/api/users/:id/follow', routeProtetta(async (req, res) => {
  if (!idValido(req.params.id)) throw erroreHttp(400, 'Profilo non valido.')
  if (req.params.id === req.account.id) throw erroreHttp(400, 'Non puoi seguire te stesso.')
  const follows = database().collection('follows')
  const chiave = { follower_id: req.account.id, seguito_id: req.params.id }

  const presente = await follows.findOne(chiave, { projection: { _id: 1 } })
  if (presente) {
    await follows.deleteOne(chiave)
  } else {
    await follows.insertOne({ ...chiave, creato_il: new Date() })
    // (Fase 6) un follow nuovo avvisa chi è stato seguito
    await creaNotifica({ destinatario: req.params.id, attore: req.account.id, tipo: 'segui' })
  }
  const seguaci = await follows.countDocuments({ seguito_id: req.params.id })
  res.json({ seguito: !presente, seguaci })
}))

// Contatori del profilo: seguaci, seguiti e se lo segue già chi chiede.
app.get('/api/users/:id/follow-stats', endpoint(async (req, res) => {
  if (!idValido(req.params.id)) throw erroreHttp(400, 'Profilo non valido.')
  const follows = database().collection('follows')
  const [seguaci, seguiti] = await Promise.all([
    follows.countDocuments({ seguito_id: req.params.id }),
    follows.countDocuments({ follower_id: req.params.id }),
  ])

  // Se c'è un token valido, diciamo anche se l'utente segue già questa persona
  let seguitoDaMe = false
  const token = req.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]
  if (token && supabasePubblico) {
    const { data } = await supabasePubblico.auth.getUser(token)
    if (data?.user) {
      seguitoDaMe = Boolean(await follows.findOne(
        { follower_id: data.user.id, seguito_id: req.params.id },
        { projection: { _id: 1 } },
      ))
    }
  }
  res.json({ seguaci, seguiti, seguitoDaMe })
}))

// Feed «Dai creatori che segui»: i nuovi progetti di chi segui, dal più recente.
app.get('/api/feed/seguiti', routeProtetta(async (req, res) => {
  const seguiti = await database().collection('follows')
    .find({ follower_id: req.account.id }, { projection: { seguito_id: 1 } })
    .toArray()
  const ids = seguiti.map((f) => f.seguito_id)
  if (ids.length === 0) return res.json([])

  const righe = await database().collection('projects')
    .find({ autore_id: { $in: ids }, stato: 'approvato' })
    .sort({ creato_il: -1 })
    .limit(10)
    .toArray()
  res.json(await conAutori(righe.map(proiezione)))
}))

/* ── Fase 6: interazioni (materiale del feed «Per te») e notifiche ── */

// Registra un'interazione («vista» sulla pagina o «download» del file):
// il feed «Per te» impara da queste i tipi e i tag preferiti dell'utente.
app.post('/api/interazioni', routeProtetta(async (req, res) => {
  const azione = req.body?.azione
  if (!['vista', 'download'].includes(azione)) throw erroreHttp(400, 'Azione non valida.')
  const projectId = req.body?.project_id
  if (!idValido(projectId)) throw erroreHttp(400, 'Progetto non valido.')

  const db = database()
  const progetto = await db.collection('projects')
    .findOne({ id: projectId, stato: 'approvato' }, { projection: { tipo: 1, tag: 1 } })
  if (!progetto) throw erroreHttp(404, 'Progetto non trovato.')

  // Copiamo qui tipo e tag del progetto: così il feed non deve ricaricarlo
  await db.collection('interazioni').insertOne({
    id: randomUUID(),
    user_id: req.account.id,
    project_id: projectId,
    azione,
    tipo_progetto: progetto.tipo ?? null,
    tag: progetto.tag ?? [],
    creato_il: new Date(),
  })
  res.status(201).json({ ok: true })
}))

// Le interazioni dell'utente: materiale grezzo. Il punteggio lo calcola il
// browser con la funzione in src/lib/trending.js (algoritmo in un solo posto).
app.get('/api/interazioni/mie', routeProtetta(async (req, res) => {
  const righe = await database().collection('interazioni')
    .find({ user_id: req.account.id })
    .sort({ creato_il: -1 })
    .limit(200)
    .toArray()
  res.json(righe.map(({ _id, ...riga }) => riga))
}))

// Le notifiche dell'utente (dalle più recenti) + quante non ha ancora letto.
app.get('/api/notifiche', routeProtetta(async (req, res) => {
  const notifiche = database().collection('notifiche')
  const [elenco, non_lette] = await Promise.all([
    notifiche.find({ user_id: req.account.id }).sort({ creato_il: -1 }).limit(30).toArray(),
    notifiche.countDocuments({ user_id: req.account.id, letto: false }),
  ])
  res.json({ elenco: elenco.map(({ _id, ...n }) => n), non_lette })
}))

// Segna tutte le notifiche come lette.
app.patch('/api/notifiche/leggi', routeProtetta(async (req, res) => {
  await database().collection('notifiche')
    .updateMany({ user_id: req.account.id, letto: false }, { $set: { letto: true } })
  res.json({ ok: true })
}))

/* ── Libreria: stato, ripresa e segnalibri per i libri salvati ── */

// Elenco dei libri nella libreria corrente, con il loro progresso.
app.get('/api/reading', routeProtetta(async (req, res) => {
  const db = database()
  const letture = await db.collection('reading')
    .find({ user_id: req.account.id })
    .sort({ aggiornato_il: -1 })
    .limit(200)
    .toArray()
  const ids = [...new Set(letture.map((lettura) => lettura.project_id))]
  if (ids.length === 0) return res.json([])
  const progetti = await db.collection('projects')
    .find({ id: { $in: ids }, tipo: 'libro', stato: 'approvato' })
    .toArray()
  const conAutore = await conAutori(progetti.map(proiezione))
  const perId = new Map(conAutore.map((progetto) => [progetto.id, progetto]))
  res.json(letture.map((lettura) => ({
    project_id: lettura.project_id,
    posizione: lettura.posizione ?? null,
    segnalibri: lettura.segnalibri ?? [],
    stato: lettura.stato ?? 'in_corso',
    aggiornato_il: lettura.aggiornato_il,
    progetto: perId.get(lettura.project_id) ?? null,
  })).filter((lettura) => lettura.progetto))
}))

// Riprende la lettura: posizione (CFI, pagina o percento) e segnalibri salvati.
app.get('/api/reading/:projectId', routeProtetta(async (req, res) => {
  if (!idValido(req.params.projectId)) throw erroreHttp(400, 'Progetto non valido.')
  const lettura = await database().collection('reading').findOne(
    { user_id: req.account.id, project_id: req.params.projectId },
    { projection: { _id: 0, posizione: 1, segnalibri: 1, stato: 1 } },
  )
  res.json(lettura ?? null)
}))

// Salva (o aggiorna) posizione e segnalibri del libro corrente.
app.put('/api/reading/:projectId', routeProtetta(async (req, res) => {
  if (!idValido(req.params.projectId)) throw erroreHttp(400, 'Progetto non valido.')
  const { posizione = null, segnalibri = [] } = req.body ?? {}
  if (!Array.isArray(segnalibri)) throw erroreHttp(400, 'Segnalibri non validi.')

  await database().collection('reading').updateOne(
    { user_id: req.account.id, project_id: req.params.projectId },
    {
      $set: {
        posizione: typeof posizione === 'string' ? posizione.slice(0, 2000) : posizione,
        segnalibri,
        aggiornato_il: new Date(),
      },
      $setOnInsert: { stato: 'in_corso' },
    },
    { upsert: true },
  )
  res.json({ ok: true })
}))

// Aggiorna lo stato di un libro: da leggere, in corso o terminato.
app.patch('/api/reading/:projectId/status', routeProtetta(async (req, res) => {
  if (!idValido(req.params.projectId)) throw erroreHttp(400, 'Progetto non valido.')
  const { stato } = req.body ?? {}
  if (!['da_leggere', 'in_corso', 'terminato'].includes(stato)) {
    throw erroreHttp(400, 'Stato della libreria non valido.')
  }
  const db = database()
  const progetto = await db.collection('projects').findOne({
    id: req.params.projectId,
    tipo: 'libro',
    stato: 'approvato',
  }, { projection: { _id: 1 } })
  if (!progetto) throw erroreHttp(404, 'Libro non trovato.')
  await db.collection('reading').updateOne(
    { user_id: req.account.id, project_id: req.params.projectId },
    { $set: { stato, aggiornato_il: new Date() } },
    { upsert: true },
  )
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
  if (pb) {
    // Attende PocketBase e fa il login superuser (le collezioni le crea
    // «npm run pb:setup», con gli indici unici al posto dei createIndex Mongo).
    await pb.pronta()
    console.log('PocketBase collegata (SQLite): pannello di amministrazione su http://127.0.0.1:8090/_/.')
  } else {
    console.warn('PocketBase non configurata; aggiungere PB_SUPERUSER_EMAIL e PB_SUPERUSER_PASSWORD al file .env.')
  }
  app.listen(porta, '0.0.0.0', () => {
    console.log(`FreeHub API in ascolto su http://127.0.0.1:${porta}`)
  })
}

avvia().catch((errore) => {
  console.error('Avvio FreeHub API non riuscito:', errore.message)
  process.exitCode = 1
})

for (const segnale of ['SIGINT', 'SIGTERM']) {
  process.on(segnale, () => {
    // PocketBase si usa via HTTP: niente connessioni da chiudere.
    process.exit(0)
  })
}
