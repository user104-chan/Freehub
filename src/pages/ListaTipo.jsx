import { useEffect, useState } from 'react'
import { BookOpen, Gamepad2, Smartphone, Sparkles } from 'lucide-react'
import * as db from '@/lib/db'
import Chip from '@/components/Chip'
import CardProgetto from '@/components/CardProgetto'
import { GrigliaCaricamento } from '@/components/Caricamento'
import ErroreCaricamento from '@/components/ErroreCaricamento'
import { usaTitoloPagina } from '@/lib/hooks'

// Testata e descrizione di ogni sezione
const CONFIG_SEZIONE = {
  gioco: {
    titolo: 'Giochi',
    icona: Gamepad2,
    descrizione: 'Gioca nel browser o installa sul tuo sistema.',
  },
  app: {
    titolo: 'App',
    icona: Smartphone,
    descrizione: 'Piccoli strumenti open source, pronti da aprire o installare.',
  },
  libro: {
    titolo: 'Libri',
    icona: BookOpen,
    descrizione: 'Leggi online nel lettore del sito, o scarica EPUB, PDF e TXT.',
  },
}

const ORDINI = [
  ['tendenza', 'Tendenza'],
  ['novita', 'Novità'],
  ['like', 'Più like'],
]

// Sezione «tutto di un tipo»: /giochi · /app · /libri
export default function ListaTipo({ tipo }) {
  const config = CONFIG_SEZIONE[tipo]
  usaTitoloPagina(`${config.titolo} · FreeHub`)

  const [lista, setLista] = useState(null)
  const [ordine, setOrdine] = useState('tendenza')
  const [errore, setErrore] = useState(false)
  const [tentativo, setTentativo] = useState(0)

  useEffect(() => {
    let attivo = true
    setErrore(false)
    setLista(null)
    db.elencoProgetti({ tipo, ordine })
      .then((risultato) => {
        if (attivo) setLista(risultato)
      })
      .catch(() => {
        if (attivo) setErrore(true)
      })
    return () => {
      attivo = false
    }
  }, [tipo, ordine, tentativo])

  const IconaSezione = config.icona

  return (
    <div className="space-y-6">
      {/* Testata della sezione, con icona colorata del tipo */}
      <header className="flex items-start gap-4">
        <span className="mt-0.5 inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-muted">
          <IconaSezione className="size-6 text-primary" aria-hidden="true" />
        </span>
        <div>
          <h1 className="text-2xl font-bold">{config.titolo}</h1>
          <p className="text-sm text-muted-foreground">{config.descrizione}</p>
        </div>
      </header>

      {/* Ordinamento */}
      <div className="flex flex-wrap items-center gap-2">
        <Sparkles className="size-4 text-muted-foreground" aria-hidden="true" />
        {ORDINI.map(([val, etichetta]) => (
          <Chip key={val} attivo={ordine === val} onClick={() => setOrdine(val)}>
            {val === 'tendenza' ? 'Di tendenza' : etichetta}
          </Chip>
        ))}
      </div>

      {/* Griglia dei progetti */}
      {errore ? (
        <ErroreCaricamento onRiprova={() => setTentativo((t) => t + 1)} />
      ) : !lista ? (
        <GrigliaCaricamento />
      ) : lista.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center">
          <p className="font-medium">Ancora niente qui</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Nessun progetto in questa sezione, per ora.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {lista.map((p) => (
            <CardProgetto key={p.id} progetto={p} />
          ))}
        </div>
      )}
    </div>
  )
}
