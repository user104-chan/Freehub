// ═══════════════════════════════════════════════════════════════════
// FreeHub — Edge Function «r2-sign» (Supabase, runtime Deno)
//
// Che cosa fa: genera URL FIRMATI per Cloudflare R2 (compatibile S3),
// così il browser può caricare/scaricare file SENZA mai vedere le chiavi.
//
// Attivazione (opzionale, quando vuoi passare da Supabase Storage a R2):
//   1) brew install supabase/tap/supabase
//   2) supabase login
//   3) supabase link --project-ref <il-tuo-project-ref>
//   4) supabase secrets set R2_ACCOUNT_ID=... R2_ACCESS_KEY_ID=...
//      R2_SECRET_ACCESS_KEY=... R2_BUCKET=freehub
//   5) supabase functions deploy r2-sign
//   6) nel .env del sito: VITE_ARCHIVIO=r2
// ═══════════════════════════════════════════════════════════════════

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { AwsClient } from 'https://esm.sh/aws4fetch@1.0.20'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function risposta(dati, stato = 200) {
  return new Response(JSON.stringify(dati), {
    status: stato,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })

  try {
    // 1) Verifica il token Supabase del chiamante: solo utenti reali
    const token = req.headers.get('Authorization')?.replace('Bearer ', '')
    if (!token) return risposta({ errore: 'Token mancante' }, 401)
    const supa = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )
    const { data, error } = await supa.auth.getUser(token)
    const utente = data?.user
    if (error || !utente) return risposta({ errore: 'Utente non valido' }, 401)

    // 2) Ogni utente può toccare SOLO la propria cartella: utenti/<suo-id>/…
    const { azione, percorso, tipoContenuto } = await req.json()
    if (typeof percorso !== 'string' || !percorso.startsWith(`utenti/${utente.id}/`)) {
      return risposta({ errore: 'Percorso non consentito' }, 403)
    }
    if (!['put', 'get', 'delete'].includes(azione)) {
      return risposta({ errore: 'Azione non valida' }, 400)
    }

    // 3) Firma l'URL verso R2 (le chiavi restano qui, nei secrets)
    const account = Deno.env.get('R2_ACCOUNT_ID')
    const accessKey = Deno.env.get('R2_ACCESS_KEY_ID')
    const secret = Deno.env.get('R2_SECRET_ACCESS_KEY')
    const bucket = Deno.env.get('R2_BUCKET')
    if (!account || !accessKey || !secret || !bucket) {
      return risposta({ errore: 'Secrets R2 non configurati (supabase secrets set …)' }, 500)
    }
    const client = new AwsClient(accessKey, secret, { service: 's3', region: 'auto' })
    const metodo = azione === 'put' ? 'PUT' : azione === 'get' ? 'GET' : 'DELETE'
    const richiesta = new Request(
      `https://${account}.r2.cloudflarestorage.com/${bucket}/${percorso}`,
      {
        method: metodo,
        headers: tipoContenuto ? { 'Content-Type': tipoContenuto } : undefined,
      },
    )
    const firmata = await client.sign(richiesta, { aws: { signQuery: true } })

    return risposta({ url: firmata.url, metodo })
  } catch (e) {
    return risposta({ errore: String(e?.message ?? e) }, 500)
  }
})
