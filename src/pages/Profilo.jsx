import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CalendarDays, Settings, UserRoundPlus } from 'lucide-react'
import * as db from '@/lib/db'
import Avatar from '@/components/Avatar'
import CardProgetto from '@/components/CardProgetto'
import { GrigliaCaricamento } from '@/components/Caricamento'
import ErroreCaricamento from '@/components/ErroreCaricamento'
import { Bottone } from '@/components/ui/bottone'
import { useAuth } from '@/context/AuthContext'
import { usaTitoloPagina } from '@/lib/hooks'
import { tempoTrascorso } from '@/lib/utils'

// Profilo pubblico di un creatore: /u/:username
export default function Profilo() {
  const { username } = useParams()
  const { utente, profilo } = useAuth()
  const [dati, setDati] = useState(undefined) // undefined = carica, null = non trovato
  const [errore, setErrore] = useState(false)
  const [tentativo, setTentativo] = useState(0)

  useEffect(() => {
    let attivo = true
    setDati(undefined)
    setErrore(false)
    db.autorePerUsername(username)
      .then((risultato) => {
        if (attivo) setDati(risultato)
      })
      .catch(() => {
        if (attivo) setErrore(true)
      })
    return () => {
      attivo = false
    }
  }, [username, tentativo])

  usaTitoloPagina(dati?.persona ? `${dati.persona.nome} (@${dati.persona.username}) · FreeHub` : 'FreeHub')

  if (errore) return <ErroreCaricamento onRiprova={() => setTentativo((t) => t + 1)} />
  if (dati === undefined) return <GrigliaCaricamento numero={4} />
  if (dati === null) {
    return (
      <div className="py-20 text-center">
        <p className="text-lg font-semibold">Profilo non trovato</p>
        <p className="mt-1 text-sm text-muted-foreground">Nessun creatore con questo username.</p>
        <Bottone comeFiglio variante="contorno" className="mt-4">
          <Link to="/esplora">Vai a Esplora</Link>
        </Bottone>
      </div>
    )
  }

  const { persona, progetti } = dati
  const èIlTuoProfilo = utente?.id === persona.id || profilo?.username === persona.username

  return (
    <div className="space-y-8">
      {/* Testata del profilo */}
      <section className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
        <Avatar persona={persona} className="size-16 text-lg" />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold leading-tight">{persona.nome}</h1>
          <p className="text-sm text-muted-foreground">@{persona.username}</p>
          {persona.bio && <p className="mt-2 max-w-xl text-sm">{persona.bio}</p>}
          <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <CalendarDays className="size-3.5" aria-hidden="true" />
            Iscritto {tempoTrascorso(persona.creato_il)} · {progetti.length}{' '}
            {progetti.length === 1 ? 'progetto' : 'progetti'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {èIlTuoProfilo ? (
            <Bottone variante="contorno" dimensione="sm" comeFiglio>
              <Link to="/impostazioni">
                <Settings /> Modifica profilo
              </Link>
            </Bottone>
          ) : (
            <Bottone
              dimensione="sm"
              onClick={() => {}}
              title="I follow veri arrivano nella Fase 3"
            >
              <UserRoundPlus /> Segui
            </Bottone>
          )}
        </div>
      </section>

      {/* Seguaci: contatore vero dalla Fase 3 */}
      <p className="text-sm text-muted-foreground">
        0 seguaci — i follow arrivano nella <strong>Fase 3</strong>.
      </p>

      {/* Progetti pubblicati */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Progetti</h2>
        {progetti.length === 0 ? (
          <div className="rounded-xl border border-dashed p-10 text-center">
            <p className="font-medium">Ancora nessun progetto</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {èIlTuoProfilo
                ? 'Pubblica il tuo primo progetto dalla pagina Pubblica.'
                : 'Questo creatore non ha pubblicato nulla, per ora.'}
            </p>
            {èIlTuoProfilo && (
              <Bottone comeFiglio className="mt-4">
                <Link to="/pubblica">Pubblica un progetto</Link>
              </Bottone>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {progetti.map((p) => (
              <CardProgetto key={p.id} progetto={p} />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
