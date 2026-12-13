import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, Heart, LibraryBig } from 'lucide-react'
import * as db from '@/lib/db'
import CardProgetto from '@/components/CardProgetto'
import { GrigliaCaricamento } from '@/components/Caricamento'
import ErroreCaricamento from '@/components/ErroreCaricamento'
import { Bottone } from '@/components/ui/bottone'
import { useAuth } from '@/context/AuthContext'
import { usaTitoloPagina } from '@/lib/hooks'
import { cn } from '@/lib/utils'

const TABS = [
  ['tutti', 'La mia libreria'],
  ['da_leggere', 'Da leggere'],
  ['in_corso', 'In lettura'],
  ['terminato', 'Completati'],
  ['preferiti', 'Preferiti'],
]
const ETICHETTE_STATO = {
  da_leggere: 'Da leggere',
  in_corso: 'In lettura',
  terminato: 'Completato',
}

export default function Libreria() {
  usaTitoloPagina('La tua libreria · FreeHub', {
    descrizione: 'Riprendi la lettura, organizza i libri da leggere e ritrova i tuoi preferiti su FreeHub.',
  })
  const { utente, modalitaDati } = useAuth()
  const [contenuti, setContenuti] = useState(null)
  const [tab, setTab] = useState('tutti')
  const [errore, setErrore] = useState('')
  const [tentativo, setTentativo] = useState(0)
  const [salvataggio, setSalvataggio] = useState(null)

  useEffect(() => {
    if (!utente || modalitaDati === 'demo') {
      setContenuti({ letture: [], preferiti: [] })
      return undefined
    }
    let attivo = true
    setContenuti(null)
    setErrore('')
    Promise.all([db.elencoLibreria(utente.id), db.elencoPreferiti(utente.id)])
      .then(([letture, preferiti]) => {
        if (attivo) setContenuti({ letture, preferiti })
      })
      .catch((problema) => { if (attivo) setErrore(problema.message || 'La libreria non è disponibile.') })
    return () => { attivo = false }
  }, [utente?.id, modalitaDati, tentativo])

  const tutti = contenuti?.letture ?? []
  const preferiti = contenuti?.preferiti ?? []
  const visibili = useMemo(() => {
    if (tab === 'preferiti') return []
    if (tab === 'tutti') return tutti
    return tutti.filter((riga) => (riga.stato ?? 'in_corso') === tab)
  }, [tab, tutti])
  const conteggi = useMemo(() => ({
    tutti: tutti.length,
    da_leggere: tutti.filter((riga) => riga.stato === 'da_leggere').length,
    in_corso: tutti.filter((riga) => (riga.stato ?? 'in_corso') === 'in_corso').length,
    terminato: tutti.filter((riga) => riga.stato === 'terminato').length,
    preferiti: preferiti.length,
  }), [tutti, preferiti])

  async function cambiaStato(riga, nuovoStato) {
    const statoPrecedente = riga.stato ?? 'in_corso'
    setSalvataggio(riga.project_id)
    setContenuti((corrente) => ({
      ...corrente,
      letture: corrente.letture.map((voce) => voce.project_id === riga.project_id ? { ...voce, stato: nuovoStato } : voce),
    }))
    try {
      await db.impostaStatoLettura(riga.project_id, utente.id, nuovoStato)
    } catch (problema) {
      setContenuti((corrente) => ({
        ...corrente,
        letture: corrente.letture.map((voce) => voce.project_id === riga.project_id ? { ...voce, stato: statoPrecedente } : voce),
      }))
      setErrore(problema.message || 'Non sono riuscito ad aggiornare lo stato del libro.')
    } finally {
      setSalvataggio(null)
    }
  }

  if (modalitaDati === 'demo') {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <LibraryBig className="mx-auto size-10 text-[#01875F]" aria-hidden="true" />
        <h1 className="mt-4 text-2xl font-bold">La tua libreria</h1>
        <p className="mt-2 text-sm text-muted-foreground">La libreria personale si attiva con un account. Configura l’accesso dal file <code>.env</code> per salvare libri, progressi e preferiti.</p>
        <Bottone comeFiglio className="mt-6"><Link to="/accedi">Accedi o registrati</Link></Bottone>
      </div>
    )
  }

  if (!utente) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <LibraryBig className="mx-auto size-10 text-[#01875F]" aria-hidden="true" />
        <h1 className="mt-4 text-2xl font-bold">La tua libreria</h1>
        <p className="mt-2 text-sm text-muted-foreground">Accedi per riprendere la lettura, tenere una lista di libri da leggere e ritrovare i tuoi preferiti.</p>
        <Bottone comeFiglio className="mt-6"><Link to="/accedi">Accedi</Link></Bottone>
      </div>
    )
  }

  if (errore) return <ErroreCaricamento onRiprova={() => setTentativo((valore) => valore + 1)} />
  if (!contenuti) return <GrigliaCaricamento numero={4} />

  const mostraPreferiti = tab === 'preferiti'
  const vuota = mostraPreferiti ? preferiti.length === 0 : visibili.length === 0

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <p className="inline-flex items-center gap-2 text-sm font-semibold text-[#01875F]"><BookOpen className="size-4" aria-hidden="true" /> I tuoi libri e contenuti salvati</p>
        <h1 className="text-2xl font-bold">La tua libreria</h1>
        <p className="text-sm text-muted-foreground">Tieni da parte i libri, riprendi da dove eri rimasto e segna quelli che hai finito.</p>
      </header>

      <div role="tablist" aria-label="Filtra la libreria" className="no-scrollbar flex gap-2 overflow-x-auto">
        {TABS.map(([valore, etichetta]) => (
          <button key={valore} type="button" role="tab" aria-selected={tab === valore} onClick={() => setTab(valore)} className={cn('shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition', tab === valore ? 'bg-foreground text-background' : 'bg-muted hover:bg-accent')}>
            {etichetta} <span className="ml-1 opacity-70">{conteggi[valore]}</span>
          </button>
        ))}
      </div>

      {errore && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{errore}</p>}

      {vuota ? (
        <div className="rounded-xl border border-dashed p-10 text-center">
          {mostraPreferiti ? <Heart className="mx-auto size-7 text-muted-foreground" aria-hidden="true" /> : <BookOpen className="mx-auto size-7 text-muted-foreground" aria-hidden="true" />}
          <p className="mt-3 font-medium">{mostraPreferiti ? 'Non hai ancora messo preferiti' : 'Questa sezione è vuota'}</p>
          <p className="mt-1 text-sm text-muted-foreground">Apri un libro per salvarlo nella tua libreria o continua a esplorare il catalogo.</p>
          <Bottone comeFiglio variante="contorno" className="mt-4"><Link to="/libri">Esplora i libri</Link></Bottone>
        </div>
      ) : mostraPreferiti ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {preferiti.map((progetto) => <CardProgetto key={progetto.id} progetto={progetto} />)}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-4">
          {visibili.map((riga) => (
            <div key={riga.project_id} className="min-w-0 space-y-3">
              <CardProgetto progetto={riga.progetto} />
              <div className="flex items-center gap-2 px-1">
                <label htmlFor={`stato-${riga.project_id}`} className="sr-only">Stato di lettura per {riga.progetto.titolo}</label>
                <select id={`stato-${riga.project_id}`} value={riga.stato ?? 'in_corso'} disabled={salvataggio === riga.project_id} onChange={(evento) => cambiaStato(riga, evento.target.value)} className="h-9 min-w-0 flex-1 rounded-lg border bg-background px-2 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  {Object.entries(ETICHETTE_STATO).map(([valore, etichetta]) => <option key={valore} value={valore}>{etichetta}</option>)}
                </select>
                <Link to={`/leggi/${riga.progetto.slug}`} className="shrink-0 rounded-lg bg-[#01875F] px-3 py-2 text-xs font-semibold text-white hover:bg-[#006b49]">{riga.stato === 'in_corso' ? 'Riprendi' : 'Apri'}</Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
