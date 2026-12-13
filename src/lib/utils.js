import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

// Unisce le classi CSS gestendo i conflitti (usato da tutti i componenti)
export function cn(...classi) {
  return twMerge(clsx(classi))
}

// Slug stabile per tag, usato negli URL pubblici e nella sitemap.
export function slugPerTag(tag) {
  return String(tag ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

// 1520 → «1.5k», 2340000 → «2.3M», 87 → «87»
export function formattaNumero(numero) {
  if (numero >= 1_000_000) return `${(numero / 1_000_000).toFixed(1).replace('.0', '')}M`
  if (numero >= 1000) return `${(numero / 1000).toFixed(1).replace('.0', '')}k`
  return String(numero ?? 0)
}

// 18_000_000 → «18 MB», 640_000 → «625 KB»
export function formattaDimensione(byte) {
  if (byte == null) return '—'
  if (byte < 1024) return `${byte} B`
  const mb = byte / (1024 * 1024)
  if (mb >= 1) return `${mb.toFixed(mb >= 10 ? 0 : 1)} MB`
  return `${(byte / 1024).toFixed(0)} KB`
}

// «adesso», «5 minuti fa», «3 ore fa», «12 giorni fa»…
export function tempoTrascorso(dataIso) {
  const secondi = Math.floor((Date.now() - new Date(dataIso).getTime()) / 1000)
  if (secondi < 60) return 'adesso'
  const minuti = Math.floor(secondi / 60)
  if (minuti < 60) return `${minuti} ${minuti === 1 ? 'minuto' : 'minuti'} fa`
  const ore = Math.floor(minuti / 60)
  if (ore < 24) return `${ore} ${ore === 1 ? 'ora' : 'ore'} fa`
  const giorni = Math.floor(ore / 24)
  if (giorni < 30) return `${giorni} ${giorni === 1 ? 'giorno' : 'giorni'} fa`
  const mesi = Math.floor(giorni / 30)
  if (mesi < 12) return `${mesi} ${mesi === 1 ? 'mese' : 'mesi'} fa`
  return new Date(dataIso).toLocaleDateString('it-IT')
}

// Tutte le piattaforme dichiarabili per un progetto (giochi e app)
export const PIATTAFORME = ['mac', 'windows', 'linux', 'android', 'ios', 'web']

// Individua il sistema dell'utente per il pulsante «Installa».
// Attenzione all'ordine: iPad e iPhone si presentano come «Mac»,
// quindi controlliamo prima i dispositivi mobili, poi i computer.
export function rilevaPiattaforma() {
  if (typeof navigator === 'undefined') return 'web'
  const agente = navigator.userAgent.toLowerCase()
  if (agente.includes('android')) return 'android'
  if (agente.includes('iphone') || agente.includes('ipad') || agente.includes('ipod')) return 'ios'
  if (agente.includes('mac')) return 'mac'
  if (agente.includes('win')) return 'windows'
  if (agente.includes('linux')) return 'linux'
  return 'web'
}

export const ETICHETTA_PIATTAFORMA = {
  mac: 'macOS',
  windows: 'Windows',
  linux: 'Linux',
  android: 'Android',
  ios: 'iOS',
  web: 'Web',
}

// Restituisce il file del progetto per una piattaforma (o null se non c'è).
// I progetti nuovi hanno un array «files» con un file per sistema; i
// progetti vecchi hanno un unico file (file_path) valido per tutte le
// piattaforme dichiarate: lo usiamo come ripiego.
export function filePerPiattaforma(progetto, piattaforma) {
  if (!progetto) return null
  const riga = (progetto.files ?? []).find((f) => f.piattaforma === piattaforma)
  if (riga) return riga
  if (
    progetto.file_path &&
    piattaforma !== 'web' &&
    (progetto.piattaforme ?? []).includes(piattaforma)
  ) {
    return {
      piattaforma,
      file_path: progetto.file_path,
      file_nome: progetto.file_nome,
      file_dimensione: progetto.file_dimensione,
    }
  }
  return null
}

export const ETICHETTA_TIPO = {
  gioco: 'Gioco',
  app: 'App',
  libro: 'Libro',
}
