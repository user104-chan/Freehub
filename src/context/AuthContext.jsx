import { createContext, useContext, useEffect, useState } from 'react'
import { modalitaDati, supabase } from '@/lib/supabase'

// Contesto di autenticazione: dice a tutta l'app chi è l'utente corrente.
// («children» è la prop standard di React per il contenuto JSX.)
const ContestoAuth = createContext(null)

export function FornitoreAuth({ children }) {
  const [sessione, setSessione] = useState(null)
  const [profilo, setProfilo] = useState(null)
  const [pronto, setPronto] = useState(!supabase) // in demo non c'è nulla da aspettare

  // Segue la sessione: login, logout, refresh del token
  useEffect(() => {
    if (!supabase) return undefined
    supabase.auth.getSession().then(({ data }) => {
      setSessione(data.session)
      if (!data.session) setPronto(true)
    })
    const { data: iscrizione } = supabase.auth.onAuthStateChange((_evento, nuovaSessione) => {
      setSessione(nuovaSessione)
    })
    return () => iscrizione.subscription.unsubscribe()
  }, [])

  // Con una sessione valida, carica il profilo (username, ruolo…)
  useEffect(() => {
    const idUtente = sessione?.user?.id
    if (!supabase || !idUtente) {
      setProfilo(null)
      return undefined
    }
    let attivo = true
    supabase
      .from('profiles')
      .select('*')
      .eq('id', idUtente)
      .single()
      .then(({ data }) => {
        if (attivo) {
          setProfilo(data ?? null)
          setPronto(true)
        }
      })
    return () => {
      attivo = false
    }
  }, [sessione?.user?.id])

  // Uscita dall'account: chiude la sessione Supabase e svuota i dati locali
  async function esci() {
    if (supabase) await supabase.auth.signOut()
    setSessione(null)
    setProfilo(null)
  }

  const valore = {
    pronto,
    utente: sessione?.user ?? null,
    profilo,
    ruolo: profilo?.ruolo ?? 'utente',
    èCreatore: ['creatore', 'moderatore', 'admin'].includes(profilo?.ruolo),
    èModeratore: ['moderatore', 'admin'].includes(profilo?.ruolo),
    èAdmin: profilo?.ruolo === 'admin',
    modalitaDati,
    esci,
    aggiornaProfiloLocale(campi) {
      setProfilo((p) => (p ? { ...p, ...campi } : p))
    },
  }

  return <ContestoAuth.Provider value={valore}>{children}</ContestoAuth.Provider>
}

export function useAuth() {
  const contesto = useContext(ContestoAuth)
  if (!contesto) throw new Error('useAuth va usato dentro <FornitoreAuth>')
  return contesto
}
