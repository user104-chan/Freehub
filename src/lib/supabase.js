import { createClient } from '@supabase/supabase-js'

// Chiavi lette da .env (vite le rende disponibili come import.meta.env).
// Se mancano, il sito resta in «modalità demo» con i dati di esempio.
// La chiave «anon» è pubblica per progetto: la sicurezza vera la fanno
// le regole RLS su Supabase, non il nascondere questa chiave.
const ambiente = import.meta.env ?? {}
const URL_SUPABASE = ambiente.VITE_SUPABASE_URL
const CHIAVE_ANON = ambiente.VITE_SUPABASE_ANON_KEY

export const supabase = URL_SUPABASE && CHIAVE_ANON ? createClient(URL_SUPABASE, CHIAVE_ANON) : null

// Supabase continua a gestire accesso e profili; i dati applicativi possono
// vivere su MongoDB tramite l'API server-side.
export const modalitaDati = ambiente.VITE_DATA_BACKEND === 'mongodb'
  ? 'mongodb'
  : supabase
    ? 'supabase'
    : 'demo'
