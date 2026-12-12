/**
 * Livello di archiviazione dei FILE (vincolo n. 5: un solo livello dati).
 *
 * In Fase 1 i file esistono solo come descrizioni nei dati di esempio.
 * In Fase 2 qui arriveranno le funzioni vere:
 *  - apriCaricamento(file): chiede a una funzione server (Supabase Edge
 *    Function) un URL firmato di caricamento verso Cloudflare R2, così le
 *    chiavi segrete non finiscono mai nel browser;
 *  - urlDownload(percorso): URL firmato di download per il pulsante «Installa».
 *
 * L'interfaccia è scritta per essere sostituibile con MinIO (S3 compatibile)
 * cambiando solo le impostazioni in .env, senza toccare il resto del sito.
 */

export async function apriCaricamento(file) {
  throw new Error('Caricamento file: disponibile dalla Fase 2 (Supabase + Cloudflare R2).')
}

export async function urlDownload(percorso) {
  throw new Error('Download file: disponibile dalla Fase 2 (URL firmati lato server).')
}
