/**
 * Limiti di caricamento — tutti in UNICO file, come da specifica.
 * Usati dalla pagina «Pubblica» (controllo lato client) e dal server
 * (controllo lato server, prima di salvare i percorsi nel database).
 */

export const LIMITI = {
  dimensioneMassimaFile: 100 * 1024 * 1024, // 100 MB per singolo file
  dimensioneMassimaImmagine: 2 * 1024 * 1024, // 2 MB per copertina e screenshot (dopo compressione WebP lato client)
  quotaPerUtente: 500 * 1024 * 1024, // 500 MB totali per utente
  massimoFilePerProgetto: 6, // un file per piattaforma (giochi e app)
  massimoImmagini: 6, // copertina a parte: al massimo 6 screenshot
}

/**
 * Estensioni ammesse per il file di ogni piattaforma (in minuscolo).
 * Il file «libro» vale per la sua estensione (epub/pdf/txt), «web» è un
 * file HTML autonomo. La stessa lista la rispetta il server: chi pubblica
 * non può registrare percorsi con altri tipi di file.
 */
export const ESTENSIONI_PIATTAFORMA = {
  mac: ['zip', 'dmg', 'pkg', 'tar.gz', 'tgz'],
  windows: ['zip', 'exe', 'msi'],
  linux: ['zip', 'appimage', 'deb', 'rpm', 'tar.gz', 'tgz'],
  android: ['apk'],
  ios: ['ipa'],
  web: ['html'],
  libro: ['epub', 'pdf', 'txt'],
}

/**
 * Estensioni ammesse per copertina e screenshot. Nel browser vengono
 * compresse in WebP: restano ammesse anche le immagini già pronte.
 */
export const ESTENSIONI_IMMAGINI = ['webp', 'jpg', 'jpeg', 'png', 'gif']

/**
 * Tipi MIME ammessi nel bucket «freehub» (documento per la configurazione di
 * Supabase Storage; il browser dichiara il MIME, il bucket lo fa rispettare).
 * È volutamente generosa: i browser non sempre riconoscono i file di gioco.
 */
export const MIME_BUCKETS = [
  'application/zip', 'application/x-zip-compressed', 'application/octet-stream',
  'application/x-msdownload', 'application/x-msi', 'application/vnd.android.package-archive',
  'application/x-apple-diskimage', 'application/x-debian-package', 'application/x-rpm',
  'application/x-executable', 'application/x-html', 'text/html', 'text/plain',
  'application/epub+zip', 'application/pdf', 'image/webp', 'image/jpeg', 'image/png', 'image/gif',
]

// Ultima estensione di un nome file, in minuscolo («gioco.tar.gz» → «tar.gz»)
export function estensioneDi(nomeFile) {
  const nome = String(nomeFile ?? '').toLowerCase()
  const parti = nome.split('.')
  if (parti.length < 2) return ''
  // Doppia estensione per gli archivi compressi (es. «tar.gz»)
  const doppia = parti.slice(-2).join('.')
  if (doppia === 'tar.gz') return doppia
  return parti.pop()
}
