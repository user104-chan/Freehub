/**
 * Validazione dei file in pubblicazione (B1) — funzione pura, usata dal
 * server in POST /api/projects e testata in Vitest. Il client già controlla
 * in Pubblica.jsx; qui si ricontrolla tutto, perché il client non conta.
 *
 * Regole (condivise con il client in src/lib/limiti.js):
 *  - il file di un libro è EPUB, PDF o TXT, nella cartella dell'autore;
 *  - i giochi e le app hanno un file per piattaforma, con l'estensione
 *    prevista, dentro il limite di 200 MB per file;
 *  - copertina e screenshot sono immagini nella cartella dell'autore;
 *  - la quota di spazio per utente (1 GB) non viene superata.
 */
import { LIMITI, ESTENSIONI_PIATTAFORMA, ESTENSIONI_IMMAGINI, estensioneDi } from '../src/lib/limiti.js'

const PIATTAFORME_VALIDE = ['mac', 'windows', 'linux', 'android', 'ios', 'web']

// Somma la dimensione dei file di un progetto già pubblicato
export function dimensioneProgetto(p) {
  if (Array.isArray(p.files) && p.files.length > 0) {
    return p.files.reduce((t, f) => t + (Number(f.file_dimensione) || 0), 0)
  }
  return Number(p.file_dimensione) || 0
}

/** Il percorso sta nella cartella dell'autore nell'archivio? */
export function percorsoValido(percorso, idUtente) {
  return (
    typeof percorso === 'string' &&
    percorso.length <= 500 &&
    percorso.startsWith(`utenti/${idUtente}/`)
  )
}

/**
 * Controlla titolo/tipo/diritti/file. Restituisce null se tutto è valido,
 * altrimenti { status, message } con l'errore da restituire al client.
 * `precedenti` è l'elenco dei progetti già pubblicati dall'utente (per la quota).
 */
export function validaPubblicazione(
  { titolo, tipo, diritti_confermati, file_path, file_nome, file_dimensione, files, cover_path, immagini },
  idUtente,
  precedenti = [],
) {
  if (!titolo || String(titolo).length > 120 || !['gioco', 'app', 'libro'].includes(tipo)) {
    return { status: 400, message: 'Titolo o tipo di progetto non valido.' }
  }
  // Diritti sul contenuto: la casella è obbligatoria, anche lato server
  if (diritti_confermati !== true) {
    return { status: 400, message: 'Conferma di avere i diritti per pubblicare questo contenuto.' }
  }

  if (tipo === 'libro') {
    const estensione = estensioneDi(file_nome)
    if (!percorsoValido(file_path, idUtente) || !ESTENSIONI_PIATTAFORMA.libro.includes(estensione)) {
      return { status: 400, message: 'Il file del libro non è valido: sono ammessi EPUB, PDF o TXT.' }
    }
    if ((Number(file_dimensione) || 0) > LIMITI.dimensioneMassimaFile) {
      return { status: 400, message: `Il file del libro supera il limite di ${LIMITI.dimensioneMassimaFile / (1024 * 1024)} MB.` }
    }
  } else {
    for (const f of Array.isArray(files) ? files : []) {
      if (!PIATTAFORME_VALIDE.includes(f.piattaforma)) continue // scartato altrove
      if (!ESTENSIONI_PIATTAFORMA[f.piattaforma]?.includes(estensioneDi(f.file_nome))) {
        return {
          status: 400,
          message: `Il file «${f.file_nome}» non è ammesso per ${f.piattaforma}: estensioni ammesse ${ESTENSIONI_PIATTAFORMA[f.piattaforma].join(', ')}.`,
        }
      }
      if ((f.file_dimensione ?? 0) > LIMITI.dimensioneMassimaFile) {
        return { status: 400, message: `Il file «${f.file_nome}» supera il limite di ${LIMITI.dimensioneMassimaFile / (1024 * 1024)} MB.` }
      }
      if (!percorsoValido(f.file_path, idUtente)) {
        return { status: 400, message: `Percorso del file «${f.file_nome}» non valido.` }
      }
    }
  }

  if (cover_path != null) {
    if (!percorsoValido(cover_path, idUtente) || !ESTENSIONI_IMMAGINI.includes(estensioneDi(cover_path))) {
      return { status: 400, message: 'La copertina deve essere un immagine (WebP, JPG, PNG o GIF).' }
    }
  }
  if (immagini != null) {
    if (!Array.isArray(immagini) || immagini.length > LIMITI.massimoImmagini) {
      return { status: 400, message: `Al massimo ${LIMITI.massimoImmagini} screenshot per progetto.` }
    }
    for (const immagine of immagini) {
      if (!percorsoValido(immagine, idUtente) || !ESTENSIONI_IMMAGINI.includes(estensioneDi(immagine))) {
        return { status: 400, message: 'Le immagini devono essere WebP, JPG, PNG o GIF.' }
      }
    }
  }

  const giàUsato = precedenti.reduce((t, p) => t + dimensioneProgetto(p), 0)
  const nuovoTotale =
    giàUsato +
    (tipo === 'libro'
      ? Number(file_dimensione) || 0
      : (Array.isArray(files) ? files : []).reduce((t, f) => t + (f.file_dimensione ?? 0), 0))
  if (nuovoTotale > LIMITI.quotaPerUtente) {
    return { status: 400, message: `Hai raggiunto la tua quota di spazio (${LIMITI.quotaPerUtente / (1024 * 1024 * 1024)} GB): elimina un progetto per liberare spazio.` }
  }

  return null
}
