import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CalendarDays, Settings, UserRoundPlus } from 'lucide-react'
import * as db from '@/lib/db'
import * as storage from '@/lib/storage'
import Avatar from '@/components/Avatar'
import CardProgetto from '@/components/CardProgetto'
import { GrigliaCaricamento } from '@/components/Caricamento'
import ErroreCaricamento from '@/components/ErroreCaricamento'
import { Bottone } from '@/components/ui/bottone'
import { useAuth } from '@/context/AuthContext'
import { usaTitoloPagina } from '@/lib/hooks'
import { tempoTrascorso } from '@/lib/utils'

// Somma un contatore (like_count, download_count, …) su tutti i progetti
function somma(progetti, campo) {
  return progetti.reduce((totale, p) => totale + (p[campo] ?? 0), 0)
}

// Profilo pubblico di un creatore: /u/:username
export default function Profilo() {
  const { username } = useParams()
  const { utente, profilo } = useAuth()
  const [dati, setDati] = useState(undefined) // undefined = carica, null = non trovato
  const [errore, setErrore] = useState(false)
  const [tentativo, setTentativo] = useState(0)
  const [statistiche, setStatistiche] = useState({ seguaci: 0, seguiti: 0, seguitoDaMe: false })
  const [messaggio, setMessaggio] = useState(null)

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

  // Contatori dei follow del profilo (seguaci, seguiti, se lo segui già)
  const idPersona = dati?.persona?.id
  useEffect(() => {
    if (!idPersona) return undefined
    let attivo = true
    db.statisticheSeguito(idPersona, utente?.id ?? null)
      .then((s) => {
        if (attivo) setStatistiche(s)
      })
      .catch(() => {
        if (attivo) setStatistiche({ seguaci: 0, seguiti: 0, seguitoDaMe: false })
      })
    return () => {
      attivo = false
    }
  }, [idPersona, utente?.id])

  // Segue o smette di seguire questa persona
  async function togglSegui() {
    if (!utente) {
      setMessaggio('Per seguire un creatore serve un account: accedi dal menu in alto.')
      return
    }
    try {
      const nuovo = await db.cambiaSegui(idPersona, utente.id)
      setStatistiche((s) => ({
        ...s,
        seguitoDaMe: nuovo,
        seguaci: Math.max(0, s.seguaci + (nuovo ? 1 : -1)),
      }))
      setMessaggio(null)
    } catch (e) {
      setMessaggio(e.message)
    }
  }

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
  const coverUrl = persona.cover_url ? storage.urlPubblico(persona.cover_url) : null

  return (
    <div className="space-y-8">
      {/* Testata del profilo con immagine di copertina e avatar */}
      <section className="relative w-full">
        {coverUrl ? (
          <div className="relative aspect-[16/6] rounded-3xl overflow-hidden bg-muted">
            <img src={coverUrl} alt="" className="size-full object-cover" />
            <div className="absolute inset-0 bg-black/30" />
          </div>
        ) : (
          <div className="aspect-[16/6] rounded-3xl bg-gradient-to-br from-emerald-900/30 to-violet-900/30 flex items-center justify-center text-center">
            <div>
              <h2 className="text-xl font-semibold text-white">@{persona.username}</h2>
              <p className="text-sm text-white/70 mt-1">Nessuna immagine di copertina</p>
            </div>
          </div>
        )}
        <div className="mt-6 sm:mt-0 sm:absolute sm:-bottom-10 sm:left-6 sm:z-10">
          <Avatar persona={persona} className="size-20 ring-4 ring-background sm:size-24" />
        </div>
        <div className="mt-10 sm:mt-24 sm:ml-28 sm:z-10">
          <h1 className="text-2xl font-bold leading-tight">{persona.nome}</h1>
          {/* Distintivo del ruolo, quando non è il semplice «utente» */}
          {persona.ruolo && persona.ruolo !== 'utente' && (
            <span
              className={
                'ml-2 inline-flex items-center rounded-full px-2 py-0.5 text-xs text-white align-middle ' +
                (persona.ruolo === 'admin'
                  ? 'bg-red-500'
                  : persona.ruolo === 'moderatore'
                    ? 'bg-blue-500'
                    : 'bg-[#01875F]')
              }
            >
              {persona.ruolo === 'admin'
                ? 'Admin'
                : persona.ruolo === 'moderatore'
                  ? 'Moderatore'
                  : 'Creatore'}
            </span>
          )}
          {persona.verificato && (
            <span className="inline-flex items-center gap-1 rounded-full bg-blue-500 px-2 py-0.5 text-xs text-white">
              <span className="text-[10px]">✓</span> Verificato
            </span>
          )}
          <p className="text-sm text-muted-foreground">@{persona.username}</p>
          {persona.bio && <p className="mt-2 max-w-xl text-sm">{persona.bio}</p>}
          <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <CalendarDays className="size-3.5" aria-hidden="true" />
            Iscritto {tempoTrascorso(persona.creato_il)} · {progetti.length}{' '}
            {progetti.length === 1 ? 'progetto' : 'progetti'}
          </p>
        </div>
        <div className="sm:absolute sm:top-6 sm:right-6 sm:z-10 flex items-center gap-2">
          {èIlTuoProfilo ? (
            <Bottone variante="contorno" dimensione="sm" comeFiglio>
              <Link to="/impostazioni">
                <Settings /> Modifica profilo
              </Link>
            </Bottone>
          ) : (
            <Bottone
              dimensione="sm"
              variante={statistiche.seguitoDaMe ? 'secondario' : 'predefinito'}
              aria-pressed={statistiche.seguitoDaMe}
              onClick={togglSegui}
            >
              <UserRoundPlus /> {statistiche.seguitoDaMe ? '✓ Segui già' : '+ Segui'}
            </Bottone>
          )}
        </div>
      </section>

      {/* Seguaci e seguiti, contati dal database */}
      <p className="text-sm text-muted-foreground">
        <strong className="font-medium text-foreground">{statistiche.seguaci}</strong>{' '}
        {statistiche.seguaci === 1 ? 'seguace' : 'seguaci'} ·{' '}
        <strong className="font-medium text-foreground">{statistiche.seguiti}</strong>{' '}
        {statistiche.seguiti === 1 ? 'seguito' : 'seguiti'}
      </p>

      {/* (Fase 6) Statistiche dello sviluppatore: visibili solo a te, sul tuo
          profilo. Sono la somma dei contatori dei tuoi progetti già caricati,
          senza nessuna chiamata nuova al database. */}
      {èIlTuoProfilo && progetti.length > 0 && (
        <section aria-label="Le tue statistiche" className="grid grid-cols-3 gap-3 sm:max-w-md">
          {[
            { etichetta: 'Mi piace', valore: somma(progetti, 'like_count'), icona: '❤' },
            { etichetta: 'Download', valore: somma(progetti, 'download_count'), icona: '⬇' },
            { etichetta: 'Commenti', valore: somma(progetti, 'commenti_count'), icona: '💬' },
          ].map((s) => (
            <div key={s.etichetta} className="rounded-xl border bg-muted/30 p-3 text-center">
              <p className="text-xl font-bold leading-none">{s.icona} {s.valore}</p>
              <p className="mt-1 text-xs text-muted-foreground">{s.etichetta}</p>
            </div>
          ))}
        </section>
      )}
      {messaggio && (
        <p role="status" className="rounded-lg border bg-muted/40 px-3 py-2 text-sm">
          {messaggio}
        </p>
      )}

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
