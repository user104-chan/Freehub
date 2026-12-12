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
