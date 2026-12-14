import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { BookOpenCheck, Hexagon } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { Bottone } from '@/components/ui/bottone'
import { Card, CardContenuto, CardIntestazione, CardTitolo } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Schede, SchedeContenuto, SchedeElenco, SchedeGrilletto } from '@/components/ui/schede'
import { supabase } from '@/lib/supabase'
import { usaTitoloPagina } from '@/lib/hooks'

// Traduce gli errori di Supabase in frasi leggibili
function erroreLeggibile(errore) {
  const testo = errore?.message ?? String(errore)
  if (testo.includes('Invalid login credentials')) return 'Email o password sbagliate.'
  if (testo.includes('Email not confirmed')) return "Conferma prima l'email: controlla la casella di posta."
  if (testo.includes('already registered')) return 'Questa email è già registrata: prova ad accedere.'
  if (testo.includes('rate limit') || testo.includes('Too many'))
    return 'Troppi tentativi: riprova tra un minuto.'
  return testo
}

export default function Accedi() {
  usaTitoloPagina('Accedi · FreeHub')
  const naviga = useNavigate()
  const { utente, pronto } = useAuth()

  const [scheda, setScheda] = useState('accedi')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [conferma, setConferma] = useState('')
  const [username, setUsername] = useState('')
  const [errore, setErrore] = useState(null)
  const [messaggio, setMessaggio] = useState(null)
  const [attendo, setAttendo] = useState(false)

  // Se sei già collegato, la pagina d'accesso non serve: torna alla home
  if (pronto && utente) return <Navigate to="/" replace />

  // Registrazione con email e password, direttamente sul sito (vincolo n. 2)
  async function registrati(evento) {
    evento.preventDefault()
    setErrore(null)
    setMessaggio(null)
    const usernamePulito = username.trim().toLowerCase()
    if (usernamePulito.length < 3) return setErrore("L'username deve avere almeno 3 caratteri.")
    if (!/^[a-z0-9_-]{3,24}$/.test(usernamePulito))
      return setErrore("L'username può contenere solo lettere, numeri, «-» e «_».")
    if (password.length < 8) return setErrore('La password deve avere almeno 8 caratteri.')
    if (password !== conferma) return setErrore('Le due password non coincidono.')

    setAttendo(true)
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { username: usernamePulito, nome: usernamePulito } },
    })
    setAttendo(false)
    if (error) return setErrore(erroreLeggibile(error))
    if (data.session) {
      naviga('/') // conferma email disattivata: sei già dentro
    } else {
      setMessaggio("Ti abbiamo inviato un'email di conferma: aprila e poi torna qui ad accedere.")
    }
  }

  async function accedi(evento) {
    evento.preventDefault()
    setErrore(null)
    setMessaggio(null)
    setAttendo(true)
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })
    setAttendo(false)
    if (error) return setErrore(erroreLeggibile(error))
    naviga('/')
  }

  if (!supabase) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <Hexagon className="mx-auto size-10 text-muted-foreground" aria-hidden="true" />
        <h1 className="mt-4 text-xl font-bold">Accesso non ancora attivo</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          L'accesso non è attivo: manca la configurazione del backend.
          Il catalogo mostra solo i progetti pubblicati dagli utenti.
        </p>
        <Bottone comeFiglio variante="contorno" className="mt-6">
          <Link to="/">Torna alla home</Link>
        </Bottone>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-sm py-8 md:py-14">
      <div className="mb-6 text-center">
        <BookOpenCheck className="mx-auto size-8 text-primary" aria-hidden="true" />
        <h1 className="mt-2 text-2xl font-bold">Benvenuto su FreeHub</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Un account per pubblicare, commentare e seguire i creatori.
        </p>
      </div>

      <Schede value={scheda} onValueChange={setScheda}>
        <SchedeElenco className="w-full">
          <SchedeGrilletto value="accedi" className="flex-1">
            Accedi
          </SchedeGrilletto>
          <SchedeGrilletto value="registrati" className="flex-1">
            Registrati
          </SchedeGrilletto>
        </SchedeElenco>

        <SchedeContenuto value="accedi" className="mt-4">
          <Card>
            <CardIntestazione>
              <CardTitolo className="text-base">Accedi</CardTitolo>
            </CardIntestazione>
            <CardContenuto>
              <form onSubmit={accedi} className="space-y-3">
                <Input
                  tipo="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email"
                  autoComplete="email"
                  required
                  aria-label="Email"
                />
                <Input
                  tipo="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  autoComplete="current-password"
                  required
                  aria-label="Password"
                />
                {errore && (
                  <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
                    {errore}
                  </p>
                )}
                <Bottone tipo="submit" className="w-full" disabled={attendo}>
                  {attendo ? 'Un attimo…' : 'Accedi'}
                </Bottone>
                <p className="text-center text-xs text-muted-foreground">
                  <Link to="/recupera-password" className="hover:text-foreground hover:underline">
                    Password dimenticata?
                  </Link>
                </p>
              </form>
            </CardContenuto>
          </Card>
        </SchedeContenuto>

        <SchedeContenuto value="registrati" className="mt-4">
          <Card>
            <CardIntestazione>
              <CardTitolo className="text-base">Crea un account</CardTitolo>
            </CardIntestazione>
            <CardContenuto>
              <form onSubmit={registrati} className="space-y-3">
                <Input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Username (es. mario-dev)"
                  autoComplete="username"
                  required
                  aria-label="Username"
                />
                <Input
                  tipo="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email"
                  autoComplete="email"
                  required
                  aria-label="Email"
                />
                <Input
                  tipo="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password (almeno 8 caratteri)"
                  autoComplete="new-password"
                  required
                  aria-label="Password"
                />
                <Input
                  tipo="password"
                  value={conferma}
                  onChange={(e) => setConferma(e.target.value)}
                  placeholder="Ripeti la password"
                  autoComplete="new-password"
                  required
                  aria-label="Ripeti la password"
                />
                {errore && (
                  <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
                    {errore}
                  </p>
                )}
                {messaggio && (
                  <p className="rounded-md bg-primary/10 px-3 py-2 text-sm text-foreground" role="status">
                    {messaggio}
                  </p>
                )}
                <Bottone tipo="submit" className="w-full" disabled={attendo}>
                  {attendo ? 'Un attimo…' : 'Crea account'}
                </Bottone>
                <p className="text-center text-xs text-muted-foreground">
                  Creando l'account accetti i{' '}
                  <Link to="/termini" className="text-primary hover:underline">Termini di servizio</Link> e
                  l'<Link to="/privacy" className="text-primary hover:underline">Informativa sulla privacy</Link>.
                </p>
              </form>
            </CardContenuto>
          </Card>
        </SchedeContenuto>
      </Schede>
    </div>
  )
}
