import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Hash } from 'lucide-react'
import * as db from '@/lib/db'
import { TAG_SITO } from '@/data/tagSito'
import CardProgetto from '@/components/CardProgetto'
import { GrigliaCaricamento } from '@/components/Caricamento'
import ErroreCaricamento from '@/components/ErroreCaricamento'
import { useTitoloPagina } from '@/lib/hooks'

export default function Tag() {
  useTitoloPagina('Tag · FreeHub')
  const [parametri] = useSearchParams()
  const tagDaUrl = parametri.get('tag') ?? ''

  // Il tag scelto arriva dall'URL (?tag=...): niente stato separato da tenere sincronizzato
  const tag = tagDaUrl
  // Partiamo dai 100 generi del sito; quelli usati nei progetti si aggiungono dopo.
  const [tagDisponibili, setTagDisponibili] = useState(TAG_SITO)

  const [progetti, setProgetti] = useState(null)
  const [errore, setErrore] = useState(null)

  useEffect(() => {
    db.elencoTag()
      .then((daDb) =>
        setTagDisponibili(
          [...new Set([...TAG_SITO, ...daDb])].sort((a, b) => a.localeCompare(b, 'it')),
        ),
      )
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (!tag) {
      setProgetti(null)
      setErrore(null)
      return
    }
    let attivo = true
    db.elencoProgetti({ tag: [tag] })
      .then((lista) => {
        if (attivo) {
          setProgetti(lista)
          setErrore(null)
        }
      })
      .catch(() => {
        if (attivo) {
          setProgetti(null)
          setErrore(true)
        }
      })
    return () => { attivo = false }
  }, [tag])

  if (!tag) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <Hash className="mx-auto size-10 text-muted-foreground" aria-hidden="true" />
        <h1 className="mt-4 text-xl font-bold">Tag</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Scegli un tag per vedere i progetti correlati.
        </p>
        {tagDisponibili.length > 0 && (
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            {tagDisponibili.map((t) => (
              <a
                key={t}
                href={`/tag?tag=${encodeURIComponent(t)}`}
                className="rounded-full border px-3 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground transition"
              >
                {t}
              </a>
            ))}
          </div>
        )}
      </div>
    )
  }

  if (progetti === null && !errore) return <GrigliaCaricamento numero={4} />
  if (errore) return <ErroreCaricamento onRiprova={() => window.location.reload()} />

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold">#{tag}</h1>
        <p className="text-sm text-muted-foreground">
          {progetti.length === 1 ? '1 progetto' : `${progetti.length} progetti`} con questo tag.
        </p>
      </header>

      {progetti.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center">
          <p className="font-medium">Nessun progetto con questo tag.</p>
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
