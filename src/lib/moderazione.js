/**
 * MODERAZIONE AI — primo livello (Fase 5).
 *
 * Un classificatore a regole, semplice e gratuito, che funziona identico nel
 * browser e nell'API Node (modulo puro, senza import): guarda titolo,
 * descrizione, tag e commenti e stima un RISCHIO:
 *
 *   basso → il progetto viene approvato da solo;
 *   medio → resta «in attesa» e va in coda per una persona;
 *   alto  → nascosto subito, in attesa di revisione umana.
 *
 * L'AI NON cancella e NON banna: nasconde e propone, l'admin conferma.
 * Non valuta i file eseguibili (quello è il modulo ClamAV, fase successiva).
 *
 * Il modello linguistico «solo per i casi dubbi, in blocco» delle specifiche
 * resta un'aggiunta futura: qui le regole bastano per il primo filtro.
 */

// Peso di ogni problema trovato; le soglie decidono il rischio
const PESO_INSULTO = 5 // un solo insulto basta per nascondere
const PESO_MINACCIA = 5
const PESO_PIRATERIA = 4 // crack, keygen, torrent…
const PESO_ABBREVIATORE = 3 // bit.ly e soci
const PESO_LINK_TITOLO = 3
const PESO_TROPPI_LINK = 3
const PESO_MAIUSCOLO = 2
const PESO_TLD_SOSPETTO = 2
const PESO_PAROLA_SPAM = 2
const PESO_RIPETIZIONI = 1

const SOGLIA_ALTO = 5
const SOGLIA_MEDIO = 2

// Parole gravi (insulti e minacce): un elenco corto e chiaro, con i confini
// di parola per non beccare pezzi di parole per caso.
const PAROLE_GRAVI = [
  // italiano
  'stronzo', 'stronza', 'stronzi', 'puttana', 'puttane', 'troia', 'troie',
  'vaffanculo', 'bastardo', 'bastardi', 'ricchione', 'ricchioni', 'finocchio',
  'finocchi', 'negro', 'negri', 'zoccola', 'zoccole', 'cretino', 'cretina',
  'deficiente', 'mongoloide', 'ammazzo', 'ammazzare', 'ammazzarti',
  'ucciderti', 'bruciatevi', 'dati fuoco',
  // inglese
  'fuck you', 'fuckyou', 'bitch', 'asshole', 'cunt', 'retard', 'faggot',
  'nigger', 'nigga', 'kys', 'kill yourself', 'i will kill you',
]

// Parole tipiche di spam e pubblicità ingannevole
const PAROLE_SPAM = [
  'guadagna', 'guadagno facile', 'click here', 'clicca qui', 'offerta limitata',
  'ultimi posti', 'work from home', 'lottery', 'winner', 'casinò', 'casino bonus',
  'scommesse', 'pillole', 'dimagrire subito', 'free money', 'double your',
]

// Parole tipiche di pirateria: il file «gratis» che non dovrebbe esserci
const PAROLE_PIRATERIA = [
  'crack', 'cracked', 'keygen', 'nulled', 'torrent', 'repack pirata',
  'download gratis', 'free download', 'serial number', 'license key free',
]

// Abbreviatori di link: nascondono la destinazione, tipici dello spam
const ABBREVIATORI = ['bit.ly', 'tinyurl.com', 'goo.gl', 't.co', 'is.gd', 'cutt.ly', 'shorturl.at', 'rb.gy']

// Estensioni di dominio con pessima fama (falso positivo possibile: per questo
// il rischio resta «medio» e decide un moderatore)
const TLD_SOSPETTI = ['.xyz', '.top', '.tk', '.click', '.loan', '.work', '.gq', '.cf']

// Parole minuscole che non contano come «parole chiave» nei riassunti
const PAROLE_VUOTE = new Set([
  'il', 'lo', 'la', 'i', 'gli', 'le', 'un', 'uno', 'una', 'di', 'a', 'da', 'in',
  'con', 'su', 'per', 'tra', 'fra', 'e', 'o', 'ma', 'che', 'del', 'della', 'dei',
  'delle', 'al', 'allo', 'alla', 'ai', 'agli', 'alle', 'nel', 'nella', 'sul',
  'sulla', 'è', 'sono', 'non', 'questo', 'questa', 'questi', 'queste', 'the',
  'and', 'for', 'you', 'your', 'with', 'this', 'that', 'contenuto', 'progetto',
])

const REGEX_LINK = /(https?:\/\/|www\.)[^\s<]+/gi
const REGEX_EMOJI = /\p{Extended_Pictographic}/gu

function contaOccorrenze(testo, elenco) {
  let numero = 0
  const trovate = []
  for (const parola of elenco) {
    const regex = new RegExp(`(^|[^a-zà-öù])${parola.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-zà-öù]|$)`, 'gi')
    const trovata = testo.match(regex)
    if (trovata) {
      numero += trovata.length
      trovate.push(parola)
    }
  }
  return { numero, trovate }
}

/**
 * Valuta un contenuto (progetto o commento) e restituisce:
 *   { rischio: 'basso'|'medio'|'alto', punteggio, motivi: [stringhe brevi] }
 */
export function valutaContenuto({ titolo = '', descrizione = '', tag = [], testo = '' } = {}) {
  const corpo = String(descrizione || testo || '')
  const insieme = [String(titolo), corpo, (tag ?? []).join(' ')].join('\n')
  const minuscolo = insieme.toLowerCase()
  const soloTitolo = String(titolo).toLowerCase()

  const motivi = []
  let punteggio = 0
  function aggiungi(peso, motivo) {
    punteggio += peso
    if (!motivi.includes(motivo)) motivi.push(motivo)
  }

  // 1) Link: contati nel corpo, proibiti nel titolo
  const link = insieme.match(REGEX_LINK) ?? []
  if (link.length > 2) aggiungi(PESO_TROPPI_LINK, `troppi link (${link.length})`)
  if (REGEX_LINK.test(soloTitolo)) aggiungi(PESO_LINK_TITOLO, 'link nel titolo')
  REGEX_LINK.lastIndex = 0

  // 2) Link sospetti: abbreviatori e domini poco raccomandabili
  for (const abbreviatore of ABBREVIATORI) {
    if (minuscolo.includes(abbreviatore)) {
      aggiungi(PESO_ABBREVIATORE, `abbreviatore di link (${abbreviatore})`)
      break
    }
  }
  let tldTrovati = 0
  for (const tld of TLD_SOSPETTI) {
    if (minuscolo.includes(tld)) tldTrovati += 1
  }
  if (tldTrovati > 0) aggiungi(PESO_TLD_SOSPETTO * Math.min(tldTrovati, 2), 'dominio sospetto nel link')

  // 3) Insulti e minacce: la cosa più grave, subito sopra la soglia alta
  const gravi = contaOccorrenze(minuscolo, PAROLE_GRAVI)
  if (gravi.numero > 0) aggiungi(PESO_INSULTO * Math.min(gravi.numero, 2), `linguaggio offensivo (${gravi.trovate.slice(0, 2).join(', ')})`)

  // 4) Pirateria
  const pirateria = contaOccorrenze(minuscolo, PAROLE_PIRATERIA)
  if (pirateria.numero > 0) aggiungi(PESO_PIRATERIA, `parole da pirateria (${pirateria.trovate.slice(0, 2).join(', ')})`)

  // 5) Spam pubblicitario (con un tetto, per non sommare all'infinito)
  const spam = contaOccorrenze(minuscolo, PAROLE_SPAM)
  if (spam.numero > 0) aggiungi(PESO_PAROLA_SPAM * Math.min(spam.numero, 3), `parole da spam (${spam.trovate.slice(0, 2).join(', ')})`)

  // 6) MAIUSCOLO urlante (solo se c'è abbastanza testo da giudicare)
  const lettere = insieme.replace(/[^a-zA-ZÀ-ÿ]/g, '')
  if (lettere.length >= 15) {
    const maiuscole = lettere.replace(/[^A-ZÀ-Ý]/g, '').length
    if (maiuscole / lettere.length > 0.65) aggiungi(PESO_MAIUSCOLO, 'testo quasi tutto in maiuscolo')
  }

  // 7) Ripetizioni: «aaaaaaaa» o la stessa parola incalzata
  if (/(.)\1{5,}/.test(insieme)) aggiungi(PESO_RIPETIZIONI, 'caratteri ripetuti')
  const parole = minuscolo.split(/[^a-zà-öù0-9']+/).filter((p) => p.length > 3)
  const frequenze = new Map()
  for (const parola of parole) frequenze.set(parola, (frequenze.get(parola) ?? 0) + 1)
  const ripetuta = [...frequenze.entries()].find(([, n]) => n >= 8)
  if (ripetuta) aggiungi(PESO_RIPETIZIONI + 1, `parola ripetuta troppe volte («${ripetuta[0]}»)`)

  // 8) Emoji a valanga e descrizione lunghissima: rumore, non reato
  const emoji = insieme.match(REGEX_EMOJI)?.length ?? 0
  if (emoji > 12) aggiungi(PESO_RIPETIZIONI, `troppe emoji (${emoji})`)
  if (corpo.length > 5000) aggiungi(PESO_RIPETIZIONI, 'descrizione lunghissima')

  const rischio = punteggio >= SOGLIA_ALTO ? 'alto' : punteggio >= SOGLIA_MEDIO ? 'medio' : 'basso'
  return { rischio, punteggio, motivi }
}

/**
 * Raggruppa le segnalazioni per contenuto, le ordina per gravità e scrive un
 * riassunto di una riga per gruppo. Usata dal pannello admin (in blocco,
 * non in tempo reale): le segnalazioni arrivano come elenco piatto.
 */
export function riassuntoSegnalazioni(segnalazioni = []) {
  const gruppi = new Map()
  for (const s of segnalazioni) {
    // Il tipo fa parte della chiave: un profilo e un progetto possono avere
    // lo stesso id numerico nei dati demo, e all'admin serve il tipo a vista.
    const chiave = `${s.target_tipo ?? 'progetto'}:${s.target_id}`
    if (!gruppi.has(chiave)) gruppi.set(chiave, [])
    gruppi.get(chiave).push(s)
  }

  const gruppiConRiassunto = [...gruppi.entries()].map(([chiaveGruppo, righe]) => {
    const [targetTipo = 'progetto', targetId] = chiaveGruppo.split(/:(.*)/s)
    // Parole chiave più frequenti nei motivi, tolte le parole vuote
    const frequenze = new Map()
    for (const riga of righe) {
      for (const parola of String(riga.motivo ?? '').toLowerCase().split(/[^a-zà-ÿ0-9']+/)) {
        if (parola.length < 4 || PAROLE_VUOTE.has(parola)) continue
        frequenze.set(parola, (frequenze.get(parola) ?? 0) + 1)
      }
    }
    const chiave = [...frequenze.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([p]) => p)
    const aperte = righe.filter((r) => r.stato === 'aperta').length
    const numero = righe.length

    // Gravità: prima il numero di segnalazioni, poi la presenza di parole gravi
    const paroleGravi = chiave.some((p) => PAROLE_GRAVI.some((g) => g.includes(p) || p.includes(g)))
    const gravita = numero + (paroleGravi ? 5 : 0) + (aperte > 0 ? 1 : 0)

    const riassunto =
      numero === 1
        ? `1 segnalazione${righe[0].motivo ? `: «${String(rigaBreve(righe[0].motivo))}»` : ''}`
        : `${numero} segnalazioni sullo stesso contenuto${chiave.length ? ` — parole chiave: ${chiave.join(', ')}` : ''}`

    return {
      target_tipo: targetTipo,
      target_id: targetId,
      // Campi extra che il server può allegare (etichetta leggibile e link)
      target_etichetta: righe[0]?.target_etichetta ?? null,
      target_slug: righe[0]?.target_slug ?? null,
      target_username: righe[0]?.target_username ?? null,
      numero,
      aperte,
      gravita,
      riassunto,
      idSegnalazioni: righe.map((r) => r.id),
      idAperte: righe.filter((r) => r.stato === 'aperta').map((r) => r.id),
      dettagli: righe.slice(0, 3).map((r) => r.motivo),
      stato: aperte === 0 ? 'risolta' : 'aperta',
    }
  })

  // Le più gravi in cima per l'admin
  return gruppiConRiassunto.sort((a, b) => b.gravita - a.gravita)
}

// Righe da 90 caratteri per il riassunto
function rigaBreve(testo) {
  const t = String(testo)
  return t.length > 90 ? `${t.slice(0, 87)}…` : t
}
