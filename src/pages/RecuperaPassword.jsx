import { useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { BookOpenCheck, Hexagon } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { Bottone } from '@/components/ui/bottone'
import { Card, CardContenuto, CardIntestazione, CardTitolo } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { supabase } from '@/lib/supabase'
import { useTitoloPagina } from '@/lib/hooks'

/*
 * Richiesta del ripristino della password (C1): Supabase Auth invia un'email
 * con un link che riporta a /nuova-password. Il messaggio è neutrale e non
 * rivela se l'email esiste già nel sito.
 */
export default function RecuperaPassword() {
  useTitoloPagina('Ripristina la password · FreeHub')
  const { utente, pronto } = useAuth()
  const [email, setEmail] = useState('')
  const [inviato, setInviato] = useState(false)
  const [attendo, setAttendo] = useState(false)
  const [errore, setErrore] = useState(null)

  // Se sei già collegato, qui non c'è nulla da fare
  if (pronto && utente) return <Navigate to="/" replace />

  async function invia(evento) {
    evento.preventDefault()
    setErrore(null)
    setAttendo(true)
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/nuova-password`,
      })
      if (error) throw error
      setInviato(true)
    } catch (e) {
      // Messaggio neutrale: non diciamo se l'indirizzo è registrato o no
      setErrore(
        e?.message?.includes('rate limit')
          ? 'Troppe richieste: riprova tra un minuto.'
          : 'Invio non riuscito: controlla l\'indirizzo e riprova.',
      )
    } finally {
      setAttendo(false)
    }
  }

  if (!supabase) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <Hexagon className="mx-auto size-10 text-muted-foreground" aria-hidden="true" />
        <h1 className="mt-4 text-xl font-bold">Servizio non attivo</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Il ripristino della password non è attivo: manca la configurazione del backend.
        </p>
        <Bottone comeFiglio variante="contorno" className="mt-6">
          <Link to="/accedi">Torna all'accesso</Link>
        </Bottone>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-sm py-8 md:py-14">
      <div className="mb-6 text-center">
        <BookOpenCheck className="mx-auto size-8 text-primary" aria-hidden="true" />
        <h1 className="mt-2 text-2xl font-bold">Ripristina la password</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Scrivi l'email con cui ti sei registrato: ti mandiamo un link per sceglierne una nuova.
        </p>
      </div>

      <Card>
        <CardIntestazione>
          <CardTitolo className="text-base">Email di ripristino</CardTitolo>
        </CardIntestazione>
        <CardContenuto>
          {inviato ? (
            <p className="rounded-md bg-primary/10 px-3 py-2 text-sm" role="status">
              Se l'indirizzo è registrato, un'email con le istruzioni è in viaggio: controlla anche
              la cartella spam.
            </p>
          ) : (
            <form onSubmit={invia} className="space-y-3">
              <Input
                tipo="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email"
                autoComplete="email"
                required
                aria-label="Email di registrazione"
              />
              {errore && (
                <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
                  {errore}
                </p>
              )}
              <Bottone tipo="submit" className="w-full" disabled={attendo}>
                {attendo ? 'Invio…' : 'Invia il link'}
              </Bottone>
              <p className="text-center text-xs text-muted-foreground">
                <Link to="/accedi" className="hover:text-foreground hover:underline">
                  Torna all'accesso
                </Link>
              </p>
            </form>
          )}
        </CardContenuto>
      </Card>
    </div>
  )
}
