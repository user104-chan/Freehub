import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell, Heart, MessageCircle, ShieldAlert, UserRoundPlus, AtSign } from 'lucide-react'
import * as db from '@/lib/db'
import ErroreCaricamento from '@/components/ErroreCaricamento'
import { Bottone } from '@/components/ui/bottone'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/context/AuthContext'
import { useTitoloPagina } from '@/lib/hooks'
import { tempoTrascorso } from '@/lib/utils'

// Icona (e colore) per ogni tipo di notifica
const ICONE = {
  like: { Icona: Heart, classe: 'text-red-500' },
  commento: { Icona: MessageCircle, classe: 'text-primary' },
  risposta: { Icona: MessageCircle, classe: 'text-primary' },
  segui: { Icona: UserRoundPlus, classe: 'text-green-500' },
  menzione: { Icona: AtSign, classe: 'text-blue-500' },
  moderazione: { Icona: ShieldAlert, classe: 'text-amber-500' },
}

// Le tue notifiche: like, commenti, risposte e nuovi seguaci (/notifiche)
export default function Notifiche() {
  useTitoloPagina('Notifiche · FreeHub')
  const { utente, modalitaDati } = useAuth()
  const [lista, setLista] = useState(undefined) // undefined = carica, null = serve account
  const [errore, setErrore] = useState(null)
  const [tentativo, setTentativo] = useState(0)
  const [lettoInCorso, setLettoInCorso] = useState(false)

  useEffect(() => {
    if (modalitaDati === 'demo' || !utente) {
      setLista(null)
      return undefined
    }
    let attivo = true
    setLista(undefined)
    setErrore(null)
    db.elencoNotifiche(utente.id)
      .then((risultato) => {
        if (attivo) setLista(risultato)
      })
      .catch((e) => {
        if (attivo) setErrore(e.message)
      })
    return () => {
      attivo = false
    }
  }, [utente, modalitaDati, tentativo])

  // (Fase 6) Dopo aver aperto la lista, segna tutto come letto dopo un attimo:
  // il tempo di vederle un secondo, poi il badge della campanella si azzera.
  const giaSegnate = useRef(false)
  useEffect(() => {
    if (!utente || lista === undefined || lista === null) return undefined
    if (giaSegnate.current) return undefined
    giaSegnate.current = true
    const timer = setTimeout(() => {
      setLettoInCorso(true)
      db.segnaNotificheLette(utente.id)
        .catch(() => {}) // se fallisce l'utente può tornare più tardi
        .finally(() => setLettoInCorso(false))
    }, 1200)
    return () => clearTimeout(timer)
  }, [utente, lista])

  // Segnale manuale, per chi vuole la certezza senza aspettare il timer
  function segnaTutte() {
    if (!utente) return
    setLettoInCorso(true)
    db.segnaNotificheLette(utente.id)
      .catch(() => {})
      .finally(() => setLettoInCorso(false))
  }

  // Modalità demo: la spiegazione del perché
  if (modalitaDati === 'demo') {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <h1 className="text-xl font-bold">Le notifiche servono un account</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Il backend non è configurato. Like, commenti e «Segui» ricevuti compariranno qui.
        </p>
        <Bottone comeFiglio variante="contorno" className="mt-6">
          <Link to="/esplora">Vai a Esplora</Link>
        </Bottone>
      </div>
    )
  }

  if (!utente) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <h1 className="text-xl font-bold">Le tue notifiche</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Accedi per vedere i «mi piace», i commenti e i nuovi seguaci che ti riguardano.
        </p>
        <Bottone comeFiglio className="mt-6">
          <Link to="/accedi">
            <Bell /> Accedi
          </Link>
        </Bottone>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Notifiche</h1>
        <Bottone variante="contorno" dimensione="sm" onClick={segnaTutte} disabled={lettoInCorso}>
          {lettoInCorso ? 'Segno…' : 'Segna tutte come lette'}
        </Bottone>
      </div>

      {errore ? (
        <ErroreCaricamento onRiprova={() => setTentativo((t) => t + 1)} />
      ) : lista === undefined ? (
        <div className="space-y-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : lista.length === 0 ? (
        <div className="rounded-xl border border-dashed p-8 text-center">
          <Bell className="mx-auto size-8 text-muted-foreground" aria-hidden="true" />
          <p className="mt-3 text-sm text-muted-foreground">
            Nessuna notifica per ora. Quando qualcuno mette «mi piace» ai tuoi progetti, li
            commenta o inizia a seguirti, lo scopri qui.
          </p>
        </div>
      ) : (
        <ul className="divide-y rounded-xl border">
          {lista.map((n) => {
            const { Icona, classe } = ICONE[n.tipo] ?? ICONE.commento
            const contenuto = (
              <>
                <span className={`shrink-0 ${classe}`} aria-hidden="true">
                  <Icona className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{n.testo}</span>
                  <span className="text-xs text-muted-foreground">
                    {tempoTrascorso(n.creato_il)}
                    {!n.letto && ' · nuova'}
                  </span>
                </span>
              </>
            )
            return (
              <li key={n.id} className="flex items-center gap-3 px-4 py-3">
                {n.progetto_slug ? (
                  <Link to={`/p/${n.progetto_slug}`} className="flex flex-1 items-center gap-3">
                    {contenuto}
                  </Link>
                ) : (
                  contenuto
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
