/**
 * Limiti di caricamento — tutti in UNICO file, come da specifica.
 * Verranno usati dalla pagina «Pubblica» in Fase 2 (controllo lato client)
 * e dalla funzione server (controllo lato server, prima di tutto ciò che
 * tocca l'archivio file).
 */
export const LIMITI = {
  dimensioneMassimaFile: 100 * 1024 * 1024, // 100 MB per singolo file
  dimensioneMassimaImmagine: 2 * 1024 * 1024, // 2 MB per copertina e screenshot (dopo compressione WebP lato client)
  quotaPerUtente: 500 * 1024 * 1024, // 500 MB totali per utente
}
