/*
 * Livello compatibile con MongoDB sopra PocketBase (SQLite).
 *
 * server/index.js è scritto con l'API di MongoDB (find, updateOne, $inc…).
 * Questo modulo implementa ESATTAMENTE il sottoinsieme usato dal sito, ma
 * parlando con PocketBase via REST: così il motore dati cambia (niente più
 * MongoDB Atlas e i suoi disservizi) e le rotte restano identiche.
 *
 * Mappatura chiave: i documenti del sito hanno un campo «id» (un UUID), ma
 * PocketBase si riserva «id» per la sua chiave interna. Il campo logico vive
 * quindi nella colonna «doc_id» (univoca): il livello lo nasconde, le rotte
 * continuano a vedere e cercare «id» come prima.
 *
 * Supportato (tutto ciò che serve a server/index.js):
 *   insertOne, findOne, find (con sort/limit/skip/toArray), updateOne
 *   ($set, $inc, upsert + $setOnInsert), updateMany, deleteOne, deleteMany,
 *   countDocuments, distinct, createIndex (gli indici veri stanno nello
 *   schema PocketBase creato da server/pb-setup.mjs).
 * Filtri: uguaglianza semplice, $in, $ne, $eq, $or, $and.
 */

import { randomUUID } from 'node:crypto'

/** Segnaposto per «filtro che non può dare risultati» ($in con lista vuota). */
const NESSUNO = Symbol('nessuno')

/**
 * Crea il client. Restituisce null se la configurazione manca: il server
 * risponderà 503 con un messaggio chiaro, come faceva con MongoDB.
 */
export function apriPocketBase({ url, email, password } = {}) {
  const base = (url ?? '').replace(/\/+$/, '')
  if (!base || !email || !password) return null
  return new PocketBase(base, email, password)
}

/** Converte un valore per la scrittura: le Date diventano stringhe ISO. */
function valoreScritto(v) {
  return v instanceof Date ? v.toISOString() : v
}

/** Rappresenta un valore dentro un'espressione di filtro PocketBase. */
function letterale(v) {
  const valore = valoreScritto(v)
  if (valore === null || valore === undefined) return 'null'
  if (typeof valore === 'string') {
    return `'${valore.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
  }
  if (typeof valore === 'number' || typeof valore === 'boolean') return String(valore)
  throw new Error(`Filtro non supportato dal livello PocketBase: tipo ${typeof valore}`)
}

/** Campo logico → colonna PocketBase («id» vive in «doc_id»). */
function colonna(k) {
  return k === 'id' ? 'doc_id' : k
}

/** Traduce una condizione singola { campo: valore | {operatore} }. */
function condizione(k, v) {
  const campo = colonna(k)
  if (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date)) {
    if ('$in' in v) {
      if (!Array.isArray(v.$in) || v.$in.length === 0) return NESSUNO
      return `(${campo} in (${v.$in.map(letterale).join(',')}))`
    }
    if ('$ne' in v) return `(${campo}!=${letterale(v.$ne)})`
    if ('$eq' in v) return `(${campo}=${letterale(v.$eq)})`
    throw new Error(`Operatore di filtro non supportato dal livello PocketBase: ${k}`)
  }
  return `(${campo}=${letterale(v)})`
}

/** Traduce un filtro Mongo nell'espressione di PocketBase. */
function filtroPB(f) {
  if (!f || typeof f !== 'object' || Object.keys(f).length === 0) return ''
  const parti = []
  for (const [k, v] of Object.entries(f)) {
    if (k === '$or' || k === '$and') {
      if (!Array.isArray(v) || v.length === 0) continue
      const interno = v.map((sub) => filtroPB(sub)).join(k === '$or' ? ' || ' : ' && ')
      parti.push(`(${interno})`)
    } else {
      parti.push(condizione(k, v))
    }
  }
  if (parti.includes(NESSUNO)) return NESSUNO
  if (parti.length === 0) return ''
  return parti.length === 1 ? parti[0] : `(${parti.join(' && ')})`
}

/** Traduce { campo: 1 | -1 } nel «sort» di PocketBase (- davanti = decrescente). */
function ordinaPB(s) {
  if (!s || typeof s !== 'object') return ''
  return Object.entries(s)
    .map(([k, verso]) => `${verso === -1 || verso === 'desc' ? '-' : ''}${colonna(k)}`)
    .join(',')
}

class PocketBase {
  constructor(base, email, password) {
    this.base = base
    this.email = email
    this.password = password
    this.token = null
  }

  /** Login superuser: le regole delle collezioni sono chiuse, il server è il custode. */
  async autentica() {
    const ris = await fetch(`${this.base}/api/collections/_superusers/auth-with-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identity: this.email, password: this.password }),
    })
    if (!ris.ok) {
      throw new Error(
        `Accesso superuser PocketBase rifiutato (${ris.status}): controlla PB_SUPERUSER_EMAIL ` +
          'e PB_SUPERUSER_PASSWORD nel file .env (crea l\'account con ./pocketbase/pocketbase superuser upsert).',
      )
    }
    const dati = await ris.json()
    this.token = dati.token
  }

  /** Un controllo veloce di salute (per l'endpoint /api/health). */
  async salute() {
    try {
      const ris = await fetch(`${this.base}/api/health`)
      return ris.ok
    } catch {
      return false
    }
  }

  /** Attende che PocketBase risponda e poi si autentica (uso all'avvio del server). */
  async pronta({ attesa = 15000 } = {}) {
    const inizio = Date.now()
    for (;;) {
      if (await this.salute()) break
      if (Date.now() - inizio > attesa) {
        throw new Error(
          `PocketBase non raggiungibile su ${this.base}: avviala con «npm run pb» ` +
            '(o ./pocketbase/pocketbase serve) e riprova.',
        )
      }
      await new Promise((r) => setTimeout(r, 400))
    }
    await this.autentica()
  }

  /** Una richiesta REST con rinnovo del token se scaduto (401). */
  async richiesta(metodo, percorso, corpo, tentativo = 0) {
    if (!this.token) await this.autentica()
    const init = { method: metodo, headers: { Authorization: this.token } }
    if (corpo !== undefined) {
      init.headers['Content-Type'] = 'application/json'
      init.body = JSON.stringify(corpo)
    }
    const ris = await fetch(this.base + percorso, init)
    if (ris.status === 401 && tentativo === 0) {
      this.token = null
      return this.richiesta(metodo, percorso, corpo, 1)
    }
    if (!ris.ok) {
      const dettaglio = await ris.text().catch(() => '')
      throw new Error(`PocketBase ${metodo} ${percorso} → ${ris.status}: ${dettaglio.slice(0, 300)}`)
    }
    if (ris.status === 204) return null
    return ris.json()
  }

  /** L'oggetto restituito da database(): espone .collection(nome) come Mongo. */
  db() {
    return { collection: (nome) => new Collezione(this, nome) }
  }
}

class Collezione {
  constructor(pb, nome) {
    this.pb = pb
    this.nome = nome
  }

  percorso(coda = '') {
    return `/api/collections/${this.nome}/records${coda}`
  }

  /** Riga PocketBase → documento per le rotte: via i campi interni, «id» dal doc_id. */
  pulisci(riga) {
    if (!riga) return null
    // eslint-disable-next-line no-unused-vars -- campi interni di PocketBase, tolti di proposito
    const { collectionId, collectionName, doc_id, ...valori } = riga
    return { ...valori, id: doc_id }
  }

  /** Una pagina di risultati (PocketBase ne dà al massimo 500 per richiesta). */
  async pagina(filtro, { sort, page = 1, perPage = 500 } = {}) {
    const espressione = filtroPB(filtro)
    if (espressione === NESSUNO) return { items: [], totalItems: 0, totalPages: 1 }
    const parametri = new URLSearchParams()
    if (espressione) parametri.set('filter', espressione)
    const ordine = ordinaPB(sort)
    if (ordine) parametri.set('sort', ordine)
    parametri.set('page', String(page))
    parametri.set('perPage', String(perPage))
    return this.pb.richiesta('GET', `${this.percorso()}?${parametri.toString()}`)
  }

  /** Tutte le righe che corrispondono al filtro (segue le pagine). */
  async tutti(filtro, sort) {
    const righe = []
    let pagina = 1
    for (;;) {
      const ris = await this.pagina(filtro, { sort, page: pagina })
      righe.push(...ris.items)
      if (pagina >= (ris.totalPages ?? 1)) break
      pagina += 1
    }
    return righe
  }

  /** Documento → corpo per PocketBase (Date in ISO, «id» rinominato «doc_id»). */
  corpo(doc) {
    const body = {}
    for (const [k, v] of Object.entries(doc)) {
      if (k === 'id') body.doc_id = valoreScritto(v)
      else body[k] = valoreScritto(v)
    }
    return body
  }

  async insertOne(doc) {
    const body = this.corpo(doc)
    if (!body.doc_id) body.doc_id = randomUUID()
    const riga = await this.pb.richiesta('POST', this.percorso(), body)
    return { acknowledged: true, insertedId: riga.doc_id }
  }

  async findOne(filtra = {}, _opzioni = null) {
    const ris = await this.pagina(filtra, { perPage: 1 })
    return this.pulisci(ris.items[0] ?? null)
  }

  /**
   * Cursore come Mongo: .sort().limit().toArray(). È anche direttamente
   * «await»abile (thenable), nel caso qualcuno lo faccia.
   */
  find(filtra = {}, _opzioni = null) {
    const stato = { filtro: filtra, sort: null, limite: 0, salto: 0 }
    const questo = this
    const costruttore = {
      sort(s) {
        stato.sort = s
        return costruttore
      },
      limit(n) {
        stato.limite = n
        return costruttore
      },
      skip(n) {
        stato.salto = n
        return costruttore
      },
      async toArray() {
        let righe = await questo.tutti(stato.filtro, stato.sort)
        if (stato.salto) righe = righe.slice(stato.salto)
        if (stato.limite) righe = righe.slice(0, stato.limite)
        return righe.map((r) => questo.pulisci(r))
      },
    }
    costruttore.then = (risolta, rifiutata) => costruttore.toArray().then(risolta, rifiutata)
    costruttore.catch = (rifiutata) => costruttore.toArray().catch(rifiutata)
    return costruttore
  }

  /** Operatori di aggiornamento → campi da scrivere (con controlli espliciti). */
  aggiornamentoACorpo(riga, aggiornamento) {
    for (const k of Object.keys(aggiornamento)) {
      if (!['$set', '$inc', '$setOnInsert'].includes(k)) {
        throw new Error(`Operatore di aggiornamento non supportato dal livello PocketBase: ${k}`)
      }
    }
    const corpo = {}
    for (const [k, v] of Object.entries(aggiornamento.$set ?? {})) corpo[k] = valoreScritto(v)
    for (const [k, delta] of Object.entries(aggiornamento.$inc ?? {})) {
      const attuale = Number(riga[k] ?? 0)
      if (!Number.isFinite(attuale)) throw new Error(`$inc su un campo non numerico: ${k}`)
      corpo[k] = attuale + delta
    }
    return corpo
  }

  async updateOne(filtra = {}, aggiornamento = {}, opzioni = {}) {
    const ris = await this.pagina(filtra, { perPage: 1 })
    const riga = ris.items[0]
    if (!riga) {
      if (!opzioni?.upsert) return { matchedCount: 0, modifiedCount: 0 }
      // Inserimento da filtro: i valori di uguaglianza diventano campi.
      const nuovo = {}
      for (const [k, v] of Object.entries(filtra)) {
        if (v && typeof v === 'object' && !(v instanceof Date)) {
          throw new Error('Upsert con filtri complessi non supportato dal livello PocketBase.')
        }
        nuovo[k] = valoreScritto(v)
      }
      Object.assign(nuovo, aggiornamento.$setOnInsert ?? {}, aggiornamento.$set ?? {})
      await this.insertOne(nuovo)
      return { matchedCount: 0, modifiedCount: 0, upsertedId: nuovo.id ?? null }
    }
    const corpo = this.aggiornamentoACorpo(riga, aggiornamento)
    if (Object.keys(corpo).length === 0) return { matchedCount: 1, modifiedCount: 0 }
    await this.pb.richiesta('PATCH', `${this.percorso()}/${riga.id}`, corpo)
    return { matchedCount: 1, modifiedCount: 1 }
  }

  async updateMany(filtra = {}, aggiornamento = {}) {
    const righe = await this.tutti(filtra)
    let modificate = 0
    for (const riga of righe) {
      const corpo = this.aggiornamentoACorpo(riga, aggiornamento)
      if (Object.keys(corpo).length > 0) {
        await this.pb.richiesta('PATCH', `${this.percorso()}/${riga.id}`, corpo)
      }
      modificate += 1
    }
    return { matchedCount: righe.length, modifiedCount: modificate }
  }

  async deleteOne(filtra = {}) {
    const ris = await this.pagina(filtra, { perPage: 1 })
    const riga = ris.items[0]
    if (!riga) return { deletedCount: 0 }
    await this.pb.richiesta('DELETE', `${this.percorso()}/${riga.id}`)
    return { deletedCount: 1 }
  }

  async deleteMany(filtra = {}) {
    const righe = await this.tutti(filtra)
    for (const riga of righe) {
      await this.pb.richiesta('DELETE', `${this.percorso()}/${riga.id}`)
    }
    return { deletedCount: righe.length }
  }

  async countDocuments(filtra = {}) {
    const ris = await this.pagina(filtra, { perPage: 1 })
    return ris.totalItems ?? 0
  }

  async distinct(campo, filtra = {}) {
    const righe = await this.tutti(filtra)
    const chiave = campo === 'id' ? 'doc_id' : campo
    const valori = new Set(righe.map((r) => r[chiave]).filter((v) => v !== null && v !== undefined))
    return [...valori]
  }

  /** Gli indici veri sono nello schema PocketBase (server/pb-setup.mjs). */
  async createIndex() {}
}
