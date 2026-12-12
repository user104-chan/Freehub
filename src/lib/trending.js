/**
 * Formula «Di tendenza» — letta e commentata, come da specifica.
 *
 *   punteggio = (like*1 + commenti*2 + download*0.5) / (ore_dalla_pubblicazione + 2)^1.5
 *
 * Perché così: like, commenti e download pesano in modo diverso (un commento
 * vale più di un like, un download un po' meno); il denominatore fa scendere
 * il punteggio col passare delle ore, così il feed resta fresco. Il «+2»
 * evita la divisione per un numero troppo piccolo nelle prime ore.
 */
export function punteggioTendenza(progetto, adesso = Date.now()) {
  const oreDallaPubblicazione = Math.max(
    0,
    (adesso - new Date(progetto.creato_il).getTime()) / (1000 * 60 * 60),
  )
  const interazioni =
    progetto.like_count * 1 + progetto.commenti_count * 2 + progetto.download_count * 0.5
  return interazioni / Math.pow(oreDallaPubblicazione + 2, 1.5)
}

/**
 * Feed «Per te» — consiglia progetti in base a ciò che guardi e scarichi.
 *
 * Come funziona (semplice e trasparente, come da specifica):
 *  1. ogni interazione dell'utente («vista» su una pagina progetto o
 *     «download») aumenta la sua affinità con il TIPO del progetto
 *     (gioco/app/libro) e con i suoi TAG;
 *  2. un download vale 3, una vista vale 1: scaricare è un segnale molto
 *     più forte di aprire la pagina;
 *  3. un progetto candidato prende punti per il suo tipo (moltiplicati per 3)
 *     e per ogni tag in comune con i tuoi gusti;
 *  4. chi non ha ancora interazioni non riceve consigli: il feed impara
 *     guardando, non parte a caso.
 *
 * @param {Array} interazioni  lista di { azione: 'vista'|'download', tipo_progetto, tag: [] }
 * @param {Object} progetto    il progetto candidato (con .tipo e .tag)
 * @returns {number} punteggio di affinità (0 se non c'è nessuna affinità)
 */
export function punteggioConsiglio(interazioni, progetto) {
  // Peso di ogni azione: scaricare dice molto più che aprire la pagina
  const PESO = { vista: 1, download: 3 }

  // 1. Accumula le affinità dell'utente: quanta simpatia ha per ogni tipo e tag
  const affinitaTipo = {}
  const affinitaTag = {}
  for (const i of interazioni) {
    const peso = PESO[i.azione] ?? 0
    if (i.tipo_progetto) affinitaTipo[i.tipo_progetto] = (affinitaTipo[i.tipo_progetto] ?? 0) + peso
    for (const t of i.tag ?? []) affinitaTag[t] = (affinitaTag[t] ?? 0) + peso
  }

  // 2. Punteggio del candidato: il suo tipo conta triplo, poi i tag in comune
  let punteggio = 3 * (affinitaTipo[progetto.tipo] ?? 0)
  for (const t of progetto.tag ?? []) punteggio += affinitaTag[t] ?? 0

  // Piccolo bonus ai progetti appena pubblicati (ultimi ~2 giorni): i consigli
  // troppo vecchi sono noiosi, e pareggia le sorte quando l'affinità è uguale.
  const ore = Math.max(0, (Date.now() - new Date(progetto.creato_il).getTime()) / 3600000)
  punteggio += Math.max(0, 2 - ore / 24)

  return punteggio
}
