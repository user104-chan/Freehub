import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { BookOpenCheck, Hexagon } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { Bottone } from '@/components/ui/bottone'
import { Card, CardContenuto, CardIntestazione, CardTitolo } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { supabase } from '@/lib/supabase'
import { usaTitoloPagina } from '@/lib/hooks'

/*
 * Nuova password (C1, secondo passaggio): l'utente arriva qui dal link
 * nell'email di ripristino. Supabase ha già collegato la sessione dal link;
 * qui basta scegliere la password nuova con supabase.auth.updateUser.
 */
export default function NuovaPassword() {
  usaTitoloPagina('Nuova password · FreeHub')
  const naviga = useNavigate()
  const { utente, pronto } = useAuth()
  const [password, setPassword] = useState('')
  const [conferma, setConferma] = useState('')
  const [attendo, setAttendo] = useState(false)
  const [errore, setErrore] = useState(null)

  async function salva(evento) {
    evento.preventDefault()
    setErrore(null)
    if (password.length < 8) return setErrore('La password deve avere almeno 8 caratteri.')
    if (password !== conferma) return setErrore('Le due password non coincidono.')
    setAttendo(true)
    try {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) throw error
      naviga('/') // fatti: torna alla home già collegato
    } catch (e) {
      setErrore(
        e?.message?.includes('different from the old')
          ? 'La nuova password deve essere diversa da quella vecchia.'
          : e?.message?.includes('rate limit')
            ? 'Troppi tentativi: riprova tra un minuto.'
            : 'Non è stato possibile salvare: il link potrebbe essere scaduto, richiedine uno nuovo.',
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

  // Arrivati senza il link di ripristino (nessuna sessione): l'email va richiesta prima
  if (pronto && !utente) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <h1 className="text-xl font-bold">Il link non è valido</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Il link di ripristino manca o è scaduto: richiedine uno nuovo.
        </p>
        <Bottone comeFiglio variante="contorno" className="mt-6">
          <Link to="/recupera-password">Richiedi un nuovo link</Link>
        </Bottone>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-sm py-8 md:py-14">
      <div className="mb-6 text-center">
        <BookOpenCheck className="mx-auto size-8 text-primary" aria-hidden="true" />
        <h1 className="mt-2 text-2xl font-bold">Scegli una nuova password</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Almeno 8 caratteri. La userai per accedere da ora in poi.
        </p>
      </div>

      <Card>
        <CardIntestazione>
          <CardTitolo className="text-base">Nuova password</CardTitolo>
        </CardIntestazione>
        <CardContenuto>
          <form onSubmit={salva} className="space-y-3">
            <Input
              tipo="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Nuova password"
              autoComplete="new-password"
              required
              aria-label="Nuova password"
            />
            <Input
              tipo="password"
              value={conferma}
              onChange={(e) => setConferma(e.target.value)}
              placeholder="Ripeti la nuova password"
              autoComplete="new-password"
              required
              aria-label="Ripeti la nuova password"
            />
            {errore && (
              <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
                {errore}
              </p>
            )}
            <Bottone tipo="submit" className="w-full" disabled={attendo}>
              {attendo ? 'Salvo…' : 'Salva la nuova password'}
            </Bottone>
          </form>
        </CardContenuto>
      </Card>
    </div>
  )
}
