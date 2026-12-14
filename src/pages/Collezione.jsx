import { useEffect, useState } from 'react'
import { Link, useParams, useNavigate } from 'react-router-dom'
import { Hash, UserRound } from 'lucide-react'
import * as db from '@/lib/db'
import CardProgetto from '@/components/CardProgetto'
import { GrigliaCaricamento } from '@/components/Caricamento'
import ErroreCaricamento from '@/components/ErroreCaricamento'
import { Bottone } from '@/components/ui/bottone'
import { useAuth } from '@/context/AuthContext'
import { usaTitoloPagina } from '@/lib/hooks'

export default function Collezione() {
  usaTitoloPagina('Collezione · FreeHub')
  const { slug } = useParams()
  const naviga = useNavigate()
  const { utente } = useAuth()
  const [collezione, setCollezione] = useState(null)
  const [errore, setErrore] = useState(null)
  const [seguita, setSeguita] = useState(false)
  const [caricamento, setCaricamento] = useState(true)

  useEffect(() => {
    let attivo = true
    setCaricamento(true)
    db.collezionePerSlug(slug)
      .then((c) => {
        if (!attivo) return
        setCollezione(c)
        setErrore(null)
        setCaricamento(false)
      })
      .catch(() => {
        if (!attivo) return
        setCollezione(null)
        setErrore(true)
        setCaricamento(false)
      })

    if (utente) {
      db.èSeguitaCollezione(slug, utente.id)
        .then((s) => {
          if (attivo) setSeguita(s)
        })
        .catch(() => {})
    }

    return () => { attivo = false }
  }, [slug, utente])

  async function toggleSegui() {
    if (!utente) {
      naviga('/accedi')
      return
    }
    try {
      const seguito = await db.seguiciCollezione(slug, utente.id)
      setSeguita(seguito)
    } catch {
      setErrore('Impossibile seguire la collezione.')
    }
  }

  if (caricamento) return <GrigliaCaricamento numero={4} />
  if (errore || !collezione) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <p className="text-lg font-semibold">Collezione non trovata</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Forse è stata rimossa o non è pubblica.
        </p>
        <Bottone comeFiglio variante="contorno" className="mt-4">
          <Link to="/collezioni">Torna alle collezioni</Link>
        </Bottone>
      </div>
    )
  }

  const èAutore = utente?.id === collezione.autore?.id
  const progetti = collezione.progetti ?? []

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <div className="flex items-center gap-2">
          <Hash className="size-5 text-[#01875F]" aria-hidden="true" />
          <h1 className="text-2xl font-bold">{collezione.titolo}</h1>
          {collezione.autore?.verificato && (
            <span className="inline-flex items-center gap-1 rounded-full bg-blue-500 px-2 py-0.5 text-xs text-white">
              <span className="text-[10px]">✓</span> Verificato
            </span>
          )}
        </div>
        <p className="text-sm text-muted-foreground">{collezione.descrizione}</p>
        <div className="flex flex-wrap items-center gap-2">
          <Link to={`/u/${collezione.autore?.username ?? ''}`} className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <UserRound className="size-4" /> di @{collezione.autore?.username}
          </Link>
          {utente && (
            <Bottone
              dimensione="sm"
              variante={seguita ? 'secondario' : 'predefinito'}
              onClick={toggleSegui}
              aria-pressed={seguita}
            >
              {seguita ? '✓ Seguita' : 'Segui collezione'}
            </Bottone>
          )}
          {èAutore && (
            <Bottone variante="contorno" dimensione="sm" comeFiglio>
              <Link to="/impostazioni">
                Modifica collezione
              </Link>
            </Bottone>
          )}
        </div>
      </header>

      {progetti.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center">
          <p className="font-medium">Nessun progetto in questa collezione.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {progetti.map((p) => (
            <CardProgetto key={p.id} progetto={p} />
          ))}
        </div>
      )}
    </div>
  )
}
