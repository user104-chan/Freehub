import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Gamepad2,
  Loader2,
  Maximize,
  RotateCcw,
  TriangleAlert,
} from 'lucide-react'
import * as db from '@/lib/db'
import * as storage from '@/lib/storage'
import { filePerPiattaforma } from '@/lib/utils'
import { Bottone } from '@/components/ui/bottone'
import { usaTitoloPagina } from '@/lib/hooks'

// «Gioca nel browser»: il file HTML autonomo del progetto gira dentro un
// iframe con l'attributo sandbox (specifica Fase 4). Nella sandbox mancano
// apposta «allow-same-origin» e «allow-popups»: il gioco non può leggere i
// dati del sito né aprire finestre. Un solo file HTML: gli zip multi-file
// sono un extra futuro.
export default function Gioca() {
  const { slug } = useParams()
  const [progetto, setProgetto] = useState(undefined) // undefined = carica, null = non trovato
  const [urlFile, setUrlFile] = useState(null)
  const [errore, setErrore] = useState(null)
  const [chiaveFrame, setChiaveFrame] = useState(0) // per ricaricare il gioco
  const rifFrame = useRef(null)

  usaTitoloPagina(progetto ? `Gioca a «${progetto.titolo}» · FreeHub` : 'FreeHub')

  // Carica il progetto e l'indirizzo del suo file HTML
  useEffect(() => {
    let attivo = true
    setProgetto(undefined)
    setUrlFile(null)
    db.progettoPerSlug(slug)
      .then(async (p) => {
        if (!attivo) return
        setProgetto(p)
        if (!p || !p.piattaforme?.includes('web')) return
        try {
          // Il file Web è quello dello slot «Web»; per i progetti vecchi
          // (un file unico) si usa il file_path principale.
          const rigaWeb = filePerPiattaforma(p, 'web')
          const percorsoWeb = rigaWeb?.file_path ?? p.file_path
          if (!percorsoWeb) {
            if (attivo) setErrore('Questo progetto non ha un file web collegato.')
          } else {
            const url = await storage.urlDownload(percorsoWeb)
            if (attivo) setUrlFile(url)
          }
        } catch (e) {
          if (attivo) setErrore(e.message)
        }
      })
      .catch(() => {
        if (attivo) setProgetto(null)
      })
    return () => {
      attivo = false
    }
  }, [slug])

  // Schermo intero per l'iframe (il giocatore può uscire con Esc)
  function aSchermoIntero() {
    rifFrame.current?.requestFullscreen?.().catch(() => {})
  }

  if (progetto === undefined) {
    return (
      <div className="flex h-svh flex-col items-center justify-center gap-3 text-muted-foreground">
        <Loader2 className="size-6 animate-spin" aria-hidden="true" />
        <p className="text-sm">Preparo il gioco…</p>
      </div>
    )
  }
  if (progetto === null) {
    return (
      <div className="flex h-svh flex-col items-center justify-center gap-2 px-4 text-center">
        <p className="text-lg font-semibold">Gioco non trovato</p>
        <p className="text-sm text-muted-foreground">Forse il link è sbagliato o il progetto è stato rimosso.</p>
        <Bottone comeFiglio variante="contorno" className="mt-3">
          <Link to="/esplora">Vai a Esplora</Link>
        </Bottone>
      </div>
    )
  }
  if (!progetto.piattaforme?.includes('web')) {
    return (
      <div className="flex h-svh flex-col items-center justify-center gap-2 px-4 text-center">
        <Gamepad2 className="size-8 text-muted-foreground" aria-hidden="true" />
        <p className="text-lg font-semibold">Questo progetto non ha la versione web</p>
        <p className="max-w-md text-sm text-muted-foreground">
          «{progetto.titolo}» esiste solo per installazione. Dalla sua pagina scarichi il file
          giusto per il tuo sistema.
        </p>
        <Bottone comeFiglio variante="contorno" className="mt-3">
          <Link to={`/p/${slug}`}>
            <ArrowLeft /> Vai alla pagina del progetto
          </Link>
        </Bottone>
      </div>
    )
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background">
      {/* Barra sottile in alto: uscita, titolo, ricarica, schermo intero */}
      <header className="flex h-12 shrink-0 items-center gap-1.5 border-b px-2 sm:px-3">
        <Bottone variante="fantasma" dimensione="sm" comeFiglio>
          <Link to={`/p/${slug}`} aria-label="Torna alla pagina del progetto">
            <ArrowLeft /> <span className="hidden sm:inline">Esci</span>
          </Link>
        </Bottone>
        <p className="min-w-0 flex-1 truncate px-1 text-sm font-medium">{progetto.titolo}</p>
        <Bottone
          variante="fantasma"
          dimensione="sm"
          onClick={() => setChiaveFrame((k) => k + 1)}
          aria-label="Riavvia il gioco"
          title="Riavvia il gioco"
        >
          <RotateCcw />
        </Bottone>
        <Bottone variante="fantasma" dimensione="sm" onClick={aSchermoIntero} aria-label="Schermo intero">
          <Maximize />
        </Bottone>
      </header>

      {errore && (
        <div role="alert" className="flex items-start gap-2 border-b border-destructive/40 bg-destructive/10 px-3 py-2 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
          <p className="flex-1">Non è stato possibile aprire il file: {errore}</p>
        </div>
      )}

      <div className="min-h-0 flex-1">
        {urlFile ? (
          <iframe
            key={chiaveFrame}
            ref={rifFrame}
            src={urlFile}
            title={`Gioco: ${progetto.titolo}`}
            // Sandbox severa: solo script, puntatore bloccabile e schermo intero.
            // Niente «allow-same-origin»: il gioco ha un'origine propria e non
            // può toccare cookie, storage o API del sito.
            sandbox="allow-scripts allow-pointer-lock allow-fullscreen"
            allow="fullscreen; gamepad"
            className="h-full w-full border-0 bg-black"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" /> Preparo il file…
          </div>
        )}
      </div>
    </div>
  )
}
