import { createClient } from '@supabase/supabase-js'

// Senza configurazione il catalogo resta vuoto: FreeHub non carica contenuti fittizi.
const ambiente = import.meta.env ?? {}
const URL_SUPABASE = ambiente.VITE_SUPABASE_URL
const CHIAVE_ANON = ambiente.VITE_SUPABASE_ANON_KEY
const BACKEND_ABILITATO = ambiente.VITE_USE_REMOTE_DATA === 'true'

// Il backend si attiva esplicitamente con VITE_USE_REMOTE_DATA=true.
export const supabase = BACKEND_ABILITATO && URL_SUPABASE && CHIAVE_ANON
  ? createClient(URL_SUPABASE, CHIAVE_ANON)
  : null

export const modalitaDati = !BACKEND_ABILITATO
  ? 'demo'
  : ambiente.VITE_DATA_BACKEND === 'mongodb'
    ? 'mongodb' // API del sito, con PocketBase (SQLite) dietro
    : supabase
      ? 'supabase'
      : 'demo'
