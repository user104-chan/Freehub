import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Search } from 'lucide-react'
import * as db from '@/lib/db'
import { TAG_SITO } from '@/data/tagSito'
import { Input } from '@/components/ui/input'
import Chip from '@/components/Chip'
import CardProgetto from '@/components/CardProgetto'
import { Bottone } from '@/components/ui/bottone'
import { GrigliaCaricamento } from '@/components/Caricamento'
import ErroreCaricamento from '@/components/ErroreCaricamento'
import { usaTitoloPagina } from '@/lib/hooks'

// Opzioni dei filtri: [valore, etichetta]
const TIPI = [
  ['tutti', 'Tutti'],
  ['gioco', 'Giochi'],
  ['app', 'App'],
  ['libro', 'Libri'],
]
const PIATTAFORME = [
  ['tutti', 'Tutte'],
  ['mac', 'macOS'],
  ['windows', 'Windows'],
  ['linux', 'Linux'],
  ['web', 'Web'],
]
const ORDINI = [
  ['tendenza', 'Tendenza'],
  ['novita', 'Novità'],
  ['like', 'Più like'],
  ['download', 'Più download'],
]

// Gruppo di chips per un filtro
function Filtro({ label, opzioni, valore, onChange }) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <div className="flex flex-wrap gap-2">
        {opzioni.map(([val, etichetta]) => (
          <Chip key={val} attivo={valore === val} onClick={() => onChange(val)}>
            {etichetta}
          </Chip>
        ))}
      </div>
    </div>
  )
}

// ESPLORA: ricerca libera + filtri combinati (tipo, piattaforma, tag, ordine)
export default function Esplora() {
  usaTitoloPagina('Esplora · FreeHub')
  const [parametri] = useSearchParams()
  const ricercaDaUrl = parametri.get('q') ?? ''

  const [ricerca, setRicerca] = useState(ricercaDaUrl)
  const [tipo, setTipo] = useState('tutti')
  const [piattaforma, setPiattaforma] = useState('tutti')
  const [tag, setTag] = useState([])
  const [ordine, setOrdine] = useState('tendenza')
  // I filtri tag partono dai 100 generi del sito; a quelli si aggiungono i tag
  // realmente usati nei progetti pubblicati.
  const [tagDisponibili, setTagDisponibili] = useState(TAG_SITO)
  const [risultati, setRisultati] = useState(null)
  const [caricamento, setCaricamento] = useState(true)
  const [errore, setErrore] = useState(false)
  const [tentativo, setTentativo] = useState(0)
  // Paginazione reale (C5): pagina corrente e totale dal database, con
  // il pulsante «Carica altri» sotto la griglia.
  const PER_PAGINA = 60
  const [pagina, setPagina] = useState(1)
  const [totale, setTotale] = useState(0)
  const [caricoAltri, setCaricoAltri] = useState(false)

  // Se la ricerca arriva dall'header (?q=…), sincronizza il campo
  useEffect(() => {
    setRicerca(ricercaDaUrl)
  }, [ricercaDaUrl])

  useEffect(() => {
    db.elencoTag()
      .then((daDb) =>
        setTagDisponibili(
          [...new Set([...TAG_SITO, ...daDb])].sort((a, b) => a.localeCompare(b, 'it')),
        ),
      )
      .catch(() => {})
  }, [])

  // Ricerca con piccola attesa, per non rifiltrare a ogni tasto premuto.
  // Ogni cambio di filtro ricarica la prima pagina (paginazione lato dati).
  useEffect(() => {
    let attivo = true
    setCaricamento(true)
    setErrore(false)
    const ritardo = setTimeout(() => {
      db.elencoProgettiPagine({ pagina: 1, perPagina: PER_PAGINA, tipo: tipo === 'tutti' ? undefined : tipo, piattaforma: piattaforma === 'tutte' ? undefined : piattaforma, tag, ricerca, ordine })
        .then((risposta) => {
          if (attivo) {
            setRisultati(risposta.progetti)
            setTotale(risposta.totale)
            setPagina(1)
            setCaricamento(false)
          }
        })
        .catch(() => {
          if (attivo) {
            setErrore(true)
            setCaricamento(false)
          }
        })
    }, 150)
    return () => {
      attivo = false
      clearTimeout(ritardo)
    }
  }, [tipo, piattaforma, tag, ricerca, ordine, tentativo])

  // «Carica altri»: aggiunge la pagina successiva alla griglia
  function caricaAltri() {
    if (caricoAltri) return
    setCaricoAltri(true)
    db.elencoProgettiPagine({ pagina: pagina + 1, perPagina: PER_PAGINA, tipo: tipo === 'tutti' ? undefined : tipo, piattaforma: piattaforma === 'tutte' ? undefined : piattaforma, tag, ricerca, ordine })
      .then((risposta) => {
        setRisultati((vecchi) => [...(vecchi ?? []), ...risposta.progetti])
        setTotale(risposta.totale)
        setPagina((p) => p + 1)
      })
      .catch(() => setErrore(true))
      .finally(() => setCaricoAltri(false))
  }

  // Attiva/disattiva un tag tra i filtri
  function alternaTag(t) {
    setTag((vecchi) =>
      vecchi.includes(t) ? vecchi.filter((x) => x !== t) : [...vecchi, t],
    )
  }

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold">Esplora</h1>
        <p className="text-sm text-muted-foreground">Cerca nel catalogo e combina i filtri.</p>
      </header>

      {/* Campo di ricerca */}
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          value={ricerca}
          onChange={(e) => setRicerca(e.target.value)}
          placeholder="Cerca per titolo, descrizione, tag o autore…"
          className="h-10 pl-9"
          aria-label="Cerca progetti"
        />
      </div>

      {/* Filtri */}
      <div className="space-y-4 rounded-xl border bg-card p-4">
        <Filtro label="Tipo" opzioni={TIPI} valore={tipo} onChange={setTipo} />
        <Filtro label="Piattaforma" opzioni={PIATTAFORME} valore={piattaforma} onChange={setPiattaforma} />
        <Filtro label="Ordina per" opzioni={ORDINI} valore={ordine} onChange={setOrdine} />
        {tagDisponibili.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Tag</p>
            <div className="flex flex-wrap gap-2">
              {tagDisponibili.map((t) => (
                <Chip key={t} attivo={tag.includes(t)} onClick={() => alternaTag(t)}>
                  {t}
                </Chip>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Conteggio risultati */}
      <p className="text-sm text-muted-foreground" role="status">
        {caricamento
          ? 'Ricerca in corso…'
          : `${totale || risultati.length} ${totale === 1 && risultati.length === 1 ? 'progetto' : 'progetti'}`}
      </p>

      {/* Risultati */}
      {errore ? (
        <ErroreCaricamento onRiprova={() => setTentativo((t) => t + 1)} />
      ) : caricamento ? (
        <GrigliaCaricamento />
      ) : risultati.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center">
          <p className="font-medium">Nessun risultato</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Prova a togliere qualche filtro o a cambiare parola chiave.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {risultati.map((p) => (
              <CardProgetto key={p.id} progetto={p} />
            ))}
          </div>
          {risultati.length < totale && (
            <div className="text-center">
              <Bottone variante="contorno" onClick={caricaAltri} disabled={caricoAltri}>
                {caricoAltri ? 'Carico…' : `Carica altri (${totale - risultati.length} rimanenti)`}
              </Bottone>
            </div>
          )}
        </>
      )}
    </div>
  )
}
