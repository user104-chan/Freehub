/**
 * FIRMA URL S3 per l'archivio esterno (Backblaze B2 oggi, R2/MinIO domani).
 *
 * Che cosa fa: genera URL firmati (AWS Signature V4 con «signQuery», cioè
 * le credenziali vano nella stringa di richiesta) per CARICARE e CANCELLARE
 * file, senza che le chiavi arrivino mai al browser. I download restano
 * pubblici come su Supabase (il bucket è pubblico in lettura).
 *
 * Uso: server/index.js — rotta POST /api/archivio/firma (routeProtetta).
 * Configurazione in .env (vedi .env.example): B2_ENDPOINT, B2_DOWNLOAD_URL,
 * R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY.
 */

import { AwsClient } from 'aws4fetch'

const ENDPOINT = process.env.B2_ENDPOINT // es. https://s3.eu-central-003.backblazeb2.com
const DOWNLOAD = process.env.B2_DOWNLOAD_URL // es. https://f003.backblazeb2.com
const BUCKET = process.env.R2_BUCKET
const CHIAVI = {
  accessKeyId: process.env.R2_ACCESS_KEY_ID,
  secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
}

/** L'archivio S3 esterno è configurato? */
export function configurato() {
  return Boolean(ENDPOINT && DOWNLOAD && BUCKET && CHIAVI.accessKeyId && CHIAVI.secretAccessKey)
}

/** Region AWS dal endpoint (es. «eu-central-003»); R2 usa «auto». */
function regione() {
  const m = String(ENDPOINT ?? '').match(/s3\.([a-z0-9-]+)\./)
  return m ? m[1] : 'auto'
}

function client() {
  return new AwsClient(CHIAVI)
}

/** URL pubblico e stabile (copertine, avatar, download). Sincrono. */
export function urlPubblico(percorso) {
  if (!configurato() || !percorso) return null
  return `${DOWNLOAD}/file/${BUCKET}/${percorso}`
}

/**
 * URL firmato per CARICARE (PUT). `tipoContenuto` deve coincidere con quello
 * che il browser userà, perché entra nella firma.
 */
export async function firmaPut(percorso, tipoContenuto, secondi = 3600) {
  const url = new URL(`${ENDPOINT}/${BUCKET}/${percorso}`)
  url.searchParams.set('X-Amz-Expires', String(secondi))
  const richiesta = new Request(url, {
    method: 'PUT',
    headers: { 'Content-Type': tipoContenuto },
  })
  const firmata = await client().sign(richiesta, { aws: { signQuery: true } })
  return firmata.url
}

/**
 * URL firmato per LEGGERE (GET) o per interrogare le intestazioni (HEAD).
 * Serve all'API per scaricare i file dal bucket privato e ridistribuirli
 * al browser (rotta /api/archivio/file).
 */
export async function firmaGet(percorso, secondi = 3600, metodo = 'GET') {
  const url = new URL(`${ENDPOINT}/${BUCKET}/${percorso}`)
  url.searchParams.set('X-Amz-Expires', String(secondi))
  const firmata = await client().sign(new Request(url, { method: metodo }), {
    aws: { signQuery: true },
  })
  return firmata.url
}

/** URL firmato per CANCELLARE (DELETE). */
export async function firmaDelete(percorso, secondi = 3600) {
  const url = new URL(`${ENDPOINT}/${BUCKET}/${percorso}`)
  url.searchParams.set('X-Amz-Expires', String(secondi))
  const firmata = await client().sign(new Request(url, { method: 'DELETE' }), {
    aws: { signQuery: true },
  })
  return firmata.url
}
