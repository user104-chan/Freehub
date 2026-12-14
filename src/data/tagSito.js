/*
 * Catalogo dei tag del sito: 100 generi pronti (in minuscolo), usati da
 * • la barra dei chip sotto l'intestazione (link a /esplora?q=…),
 * • la pagina /tag (elenco completo),
 * • i filtri di /esplora,
 * • i suggerimenti nella pagina Pubblica.
 * I tag scritti dagli utenti si aggiungono a questi, non li sostituiscono.
 */

// Giochi
const GIOCHI = [
  'azione', 'avventura', 'arcade', 'puzzle', 'strategia', 'ruolo', 'simulazione',
  'sport', 'corse', 'platform', 'sparatutto', 'horror', 'survival', 'sandbox',
  'tower defense', 'musica', 'party', 'picchiaduro', 'stealth', 'gestione',
  'carte', 'quiz', 'scacchi', 'minigiochi', 'retro', 'pixel-art', 'spazio',
  'cooperativo', 'logica', 'fantasy', 'costruzioni',
]

// App e strumenti
const APP = [
  'produttività', 'strumenti', 'foto', 'video', 'audio', 'fitness', 'salute',
  'finanza', 'educazione', 'viaggi', 'meteo', 'social', 'calendario', 'note',
  'sicurezza', 'shopping', 'cucina', 'notizie', 'lavoro', 'design', 'sviluppo',
  'utilità', 'backup', 'automazione', 'mappe', 'cronometro',
]

// Libri
const LIBRI = [
  'narrativa', 'giallo', 'fantascienza', 'romanzo', 'poesia', 'saggio',
  'storia', 'biografia', 'thriller', 'umorismo', 'classici', 'ragazzi',
  'fumetti', 'racconti', 'teatro', 'filosofia', 'scienza', 'arte',
  'mitologia', 'western', 'romantico', 'distopico', 'autobiografia',
  'economia', 'psicologia', 'tecnologia', 'manuali', 'poliziesco', 'natura',
]

// Rilassanti e benessere
const RILASSANTI = [
  'rilassanti', 'meditazione', 'benessere', 'sonno', 'yoga', 'asmr', 'zen',
  'lofi', 'animali', 'giardinaggio',
]

// Famiglia e creatività
const FAMIGLIA = ['famiglia', 'bambini', 'creativo', 'fai da te']

/** Tutti i tag del catalogo, senza doppioni e in ordine alfabetico italiano. */
export const TAG_SITO = [...new Set([...GIOCHI, ...APP, ...LIBRI, ...RILASSANTI, ...FAMIGLIA])].sort((a, b) =>
  a.localeCompare(b, 'it'),
)

/** Prima lettera maiuscola, per le etichette dei chip («azione» → «Azione»). */
export function etichettaTag(t) {
  return t.charAt(0).toUpperCase() + t.slice(1)
}

/** I generi più usati, proposti come suggerimento rapido in Pubblica. */
export const TAG_POPOLARI = [
  'azione', 'avventura', 'puzzle', 'narrativa', 'rilassanti', 'arcade',
  'produttività', 'strumenti', 'fantasy', 'giallo', 'survival', 'musica',
]
