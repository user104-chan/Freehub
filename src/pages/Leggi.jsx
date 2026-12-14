import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Bookmark,
  BookmarkPlus,
  ChevronLeft,
  ChevronRight,
  Highlighter,
  Loader2,
  Minus,
  Moon,
  Plus,
  Sun,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react'
import * as db from '@/lib/db'
import * as storage from '@/lib/storage'
import { useAuth } from '@/context/AuthContext'
import { Bottone } from '@/components/ui/bottone'
import { useTitoloPagina } from '@/lib/hooks'
import { cn } from '@/lib/utils'

// Estensione di un percorso file: «utenti/…/libro.EPUB» → «epub»
function estensioneDa(nome) {
  return (String(nome ?? '').split('.').pop() ?? '').toLowerCase()
}

// ── Lettore EPUB (epub.js) ────────────────────────────────────────────────
// Carica il libro da un URL, mostra la posizione e gestisce selezione e
// evidenziazioni. La posizione è un «CFI»: l'indirizzo esatto di un punto
// del libro, salvato per riprendere da dove eri rimasto.
function LettoreEpub({ url, posizioneIniziale, tema, dimensione, destinazione, segnalibri, selezionePulita, suPosizione, suSelezione, suErrore }) {
  const rifArea = useRef(null)
  const renditionRef = useRef(null)
  const libroRef = useRef(null)
  const selezioneAttiva = useRef(null) // la «finestra» dell'iframe del libro
  const annotazioni = useRef(new Map()) // id segnalibro → CFI evidenziato
  const [pronto, setPronto] = useState(false)

  // Carica il libro una sola volta per ogni file
  useEffect(() => {
    let attivo = true
    let renditionLocale = null
    ;(async () => {
      try {
        const [modulo, risposta] = await Promise.all([import('epubjs'), fetch(url)])
        if (!risposta.ok) throw new Error('File EPUB non raggiungibile.')
        const buffer = await risposta.arrayBuffer()
        if (!attivo || !rifArea.current) return
        const libro = modulo.default(buffer)
        const rendition = libro.renderTo(rifArea.current, {
          width: '100%',
          height: '100%',
          flow: 'paginated',
          spread: 'none',
        })
        renditionLocale = rendition
        renditionRef.current = rendition
        libroRef.current = libro

        // Ogni volta che cambi pagina, diciamo al genitore dove siamo
        rendition.on('relocated', (posizione) => {
          let percentuale = null
          try {
            if (libloLocationsPronte(libro)) {
              percentuale = Math.round(libro.locations.percentageFrom(posizione.start.cfi) * 100)
            }
          } catch {
            // Operazione «best effort»: se fallisce si prosegue
          }
          suPosizione(posizione.start.cfi, percentuale)
        })

        // Testo selezionato nel libro: il genitore mostra la barra «Evidenzia»
        rendition.on('selected', (cfiRange, contenuto) => {
          const testo = contenuto.window.getSelection()?.toString()?.trim() ?? ''
          selezioneAttiva.current = contenuto
          if (testo) suSelezione({ cfi: cfiRange, testo: testo.slice(0, 120) })
        })

        // Le percentuali si calcolano dopo una passata sul testo: in sottofondo
        libro.ready
          .then(() => libro.locations.generate(1200))
          .catch(() => {})

        await rendition.display(posizioneIniziale || undefined)
        if (attivo) setPronto(true)
      } catch (e) {
        if (attivo) suErrore?.(e.message ?? 'Apertura dell EPUB non riuscita.')
      }
    })()
    return () => {
      attivo = false
      try {
        renditionLocale?.destroy()
      } catch {
            // Operazione «best effort»: se fallisce si prosegue
          }
      try {
        libroRef.current?.destroy()
      } catch {
            // Operazione «best effort»: se fallisce si prosegue
          }
      renditionRef.current = null
      libroRef.current = null
      setPronto(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url])

  // Tema e grandezza del testo, applicati al libro quando cambia qualcosa
  useEffect(() => {
    const rendition = renditionRef.current
    if (!rendition || !pronto) return
    rendition.themes.register('chiaro', { body: { color: '#1c1917', background: '#fafaf9' } })
    rendition.themes.register('scuro', { body: { color: '#e7e5e4', background: '#141417' } })
    rendition.themes.select(tema)
    rendition.themes.fontSize(`${dimensione}%`)
  }, [tema, dimensione, pronto])

  // Evidenziazioni da tenere sincronizzate con l'elenco dei segnalibri
  useEffect(() => {
    const rendition = renditionRef.current
    if (!rendition || !pronto) return
    for (const voce of segnalibri) {
      if (voce.tipo !== 'evidenzia' || annotazioni.current.has(voce.id)) continue
      try {
        rendition.annotations.add(
          'highlight',
          voce.valore,
          {},
          () => {},
          'fh-evidenzia',
          { fill: '#fbbf24', 'fill-opacity': '0.35', 'mix-blend-mode': 'multiply' },
        )
        annotazioni.current.set(voce.id, voce.valore)
      } catch {
            // Operazione «best effort»: se fallisce si prosegue
          }
    }
    for (const [id, cfi] of annotazioni.current) {
      if (!segnalibri.some((v) => v.id === id)) {
        try {
          rendition.annotations.remove(cfi, 'highlight')
        } catch {
            // Operazione «best effort»: se fallisce si prosegue
          }
        annotazioni.current.delete(id)
      }
    }
  }, [segnalibri, pronto])

  // Salta a un segnalibro richiesto dal genitore
  useEffect(() => {
    if (!destinazione || !renditionRef.current) return
    try {
      renditionRef.current.display(destinazione.valore)
    } catch {
            // Operazione «best effort»: se fallisce si prosegue
          }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [destinazione?.nonce, pronto])

  // Il genitore chiede di pulire la selezione (dopo «Evidenzia» o «Annulla»)
  useEffect(() => {
    try {
      selezioneAttiva.current?.window.getSelection()?.removeAllRanges()
    } catch {
            // Operazione «best effort»: se fallisce si prosegue
          }
  }, [selezionePulita])

  function vaiAvanti() {
    renditionRef.current?.next()
  }
  function vaiIndietro() {
    renditionRef.current?.prev()
  }

  // Frecce della tastiera, come in un vero lettore
  useEffect(() => {
    function suTasto(e) {
      if (e.key === 'ArrowRight') vaiAvanti()
      if (e.key === 'ArrowLeft') vaiIndietro()
    }
    window.addEventListener('keydown', suTasto)
    return () => window.removeEventListener('keydown', suTasto)
  }, [])

  return (
    <div className="relative h-full">
      <div ref={rifArea} className={cn('h-full w-full', tema === 'scuro' ? 'bg-[#141417]' : 'bg-stone-50')} />
      {/* Pulsanti di sfoglia, agli angoli */}
      <button
        type="button"
        onClick={vaiIndietro}
        aria-label="Pagina precedente"
        className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full border bg-background/80 p-2 shadow hover:bg-accent"
      >
        <ChevronLeft className="size-5" />
      </button>
      <button
        type="button"
        onClick={vaiAvanti}
        aria-label="Pagina successiva"
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full border bg-background/80 p-2 shadow hover:bg-accent"
      >
        <ChevronRight className="size-5" />
      </button>
    </div>
  )
}

// Le posizioni percentuali dell'EPUB sono pronte? (piccolo aiuto per relocated)
function libloLocationsPronte(libro) {
  return libro.locations && libro.locations.length && libro.locations.length() > 0
}

// ── Lettore PDF (PDF.js) ──────────────────────────────────────────────────
// Una pagina alla volta su un canvas. La posizione è il numero di pagina.
// Il font standard (Helvetica e soci) viene servito da /pdfjs/standard_fonts,
// copiato in public: nessun collegamento esterno.
function LettorePdf({ url, paginaIniziale, tema, scala, destinazione, suPosizione, suErrore }) {
  const rifTela = useRef(null)
  const documentoRef = useRef(null)
  const [totale, setTotale] = useState(0)
  const [pagina, setPagina] = useState(1)
  const [pronta, setPronta] = useState(false)

  // Carica il documento una sola volta per ogni file
  useEffect(() => {
    let attivo = true
    ;(async () => {
      try {
        const pdfjs = await import('pdfjs-dist')
        const lavoratore = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
        pdfjs.GlobalWorkerOptions.workerSrc = lavoratore
        const documento = await pdfjs.getDocument({
          url,
          standardFontDataUrl: '/pdfjs/standard_fonts/',
        }).promise
        if (!attivo) {
          documento.destroy()
          return
        }
        documentoRef.current = documento
        const iniziale = Math.min(Math.max(1, Number(paginaIniziale) || 1), documento.numPages)
        setTotale(documento.numPages)
        setPagina(iniziale)
        setPronta(true)
      } catch (e) {
        if (attivo) suErrore?.(e.message ?? 'Apertura del PDF non riuscita.')
      }
    })()
    return () => {
      attivo = false
      try {
        documentoRef.current?.destroy()
      } catch {
            // Operazione «best effort»: se fallisce si prosegue
          }
      documentoRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url])

  // Disegna la pagina corrente con lo zoom scelto (nitido su schermi HiDPI)
  useEffect(() => {
    if (!pronta) return
    ;(async () => {
      const documento = documentoRef.current
      if (!documento || !rifTela.current) return
      const pag = await documento.getPage(pagina)
      const rapporto = window.devicePixelRatio || 1
      const vista = pag.getViewport({ scale: scala * rapporto })
      const tela = rifTela.current
      tela.width = Math.floor(vista.width)
      tela.height = Math.floor(vista.height)
      tela.style.width = `${Math.floor(vista.width / rapporto)}px`
      tela.style.height = `${Math.floor(vista.height / rapporto)}px`
      await pag.render({ canvasContext: tela.getContext('2d'), viewport: vista }).promise
      suPosizione(String(pagina), totale ? Math.round((pagina / totale) * 100) : null)
    })().catch(() => {})
  }, [pagina, scala, totale, pronta, suPosizione])

  // Salta a un segnalibro richiesto dal genitore
  useEffect(() => {
    if (!destinazione) return
    const n = Number(destinazione.valore)
    if (Number.isFinite(n)) setPagina(Math.min(Math.max(1, n), totale || n))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [destinazione?.nonce])

  function cambia(delta) {
    setPagina((p) => Math.min(Math.max(1, p + delta), totale || p))
  }

  useEffect(() => {
    function suTasto(e) {
      if (e.key === 'ArrowRight') cambia(1)
      if (e.key === 'ArrowLeft') cambia(-1)
    }
    window.addEventListener('keydown', suTasto)
    return () => window.removeEventListener('keydown', suTasto)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [totale])

  return (
    <div className={cn('h-full overflow-auto p-4', tema === 'scuro' ? 'bg-[#0d0d10]' : 'bg-stone-200')}>
      <div className="flex justify-center">
        {/* In tema scuro il PDF si «rovescia»: i colori si invertono e le tinte tornano naturali */}
        <canvas
          ref={rifTela}
          className={cn('max-w-full rounded shadow-lg', tema === 'scuro' && 'invert hue-rotate-180')}
          aria-label={`Pagina ${pagina} di ${totale || '…'}`}
          role="img"
        />
      </div>
      {totale > 0 && (
        <div className="pointer-events-none sticky bottom-2 mt-4 flex justify-center">
          <div className="pointer-events-auto flex items-center gap-2 rounded-full border bg-background/90 px-2 py-1 shadow">
            <button type="button" onClick={() => cambia(-1)} aria-label="Pagina precedente" className="rounded p-1 hover:bg-accent">
              <ChevronLeft className="size-4" />
            </button>
            <span className="text-xs text-muted-foreground">
              {pagina} / {totale}
            </span>
            <button type="button" onClick={() => cambia(1)} aria-label="Pagina successiva" className="rounded p-1 hover:bg-accent">
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Lettore TXT ───────────────────────────────────────────────────────────
// Testo semplice in un contenitore scorrevole: la posizione è la percentuale
// di scorrimento, salvata e ripristinata come per gli altri formati.
function LettoreTxt({ url, tema, dimensione, posizioneIniziale, destinazione, suPosizione, suErrore }) {
  const rifScorrimento = useRef(null)
  const [paragrafi, setParagrafi] = useState(null)

  useEffect(() => {
    let attivo = true
    fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error('File di testo non raggiungibile.')
        return r.text()
      })
      .then((testo) => {
        if (attivo) setParagrafi(testo.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean))
      })
      .catch((e) => {
        if (attivo) suErrore?.(e.message ?? 'Lettura del file non riuscita.')
      })
    return () => {
      attivo = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url])

  // Riprende dalla percentuale salvata, quando il testo è pronto
  useEffect(() => {
    const el = rifScorrimento.current
    if (!el || paragrafi === null) return
    const iniziale = Number(posizioneIniziale)
    if (iniziale > 0) {
      requestAnimationFrame(() => {
        el.scrollTop = (el.scrollHeight - el.clientHeight) * (Math.min(100, iniziale) / 100)
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paragrafi])

  // Salta a un segnalibro richiesto dal genitore
  useEffect(() => {
    const el = rifScorrimento.current
    if (!el || !destinazione) return
    const percento = Math.min(100, Number(destinazione.valore) || 0)
    el.scrollTop = (el.scrollHeight - el.clientHeight) * (percento / 100)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [destinazione?.nonce, paragrafi])

  // Riporta la posizione al genitore (con un piccolo freno per non esagerare)
  function suScorrimento() {
    const el = rifScorrimento.current
    if (!el) return
    const frazione = el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight)
    const percento = Math.round(frazione * 100)
    suPosizione(String(percento), percento)
  }

  return (
    <div
      ref={rifScorrimento}
      onScroll={suScorrimento}
      className={cn(
        'h-full overflow-auto px-4 py-8',
        tema === 'scuro' ? 'bg-[#141417] text-stone-200' : 'bg-stone-50 text-stone-800',
      )}
    >
      <article
        className="mx-auto max-w-prose space-y-4 leading-relaxed"
        style={{ fontSize: `${dimensione / 100}rem` }}
      >
        {paragrafi === null && <p className="text-center opacity-60">Carico il testo…</p>}
        {paragrafi?.map((paragrafo, i) => (
          <p key={i}>{paragrafo}</p>
        ))}
      </article>
    </div>
  )
}

// ── La pagina del lettore: barra sottile, segnalibri, salvataggio ─────────
export default function Leggi() {
  const { slug } = useParams()
  const { utente, modalitaDati } = useAuth()
  const [progetto, setProgetto] = useState(undefined) // undefined = carica, null = non trovato
  const [urlFile, setUrlFile] = useState(null)
  const [formato, setFormato] = useState(null)
  const [posizioneIniziale, setPosizioneIniziale] = useState(null)
  const [posizione, setPosizione] = useState(null)
  const [percentuale, setPercentuale] = useState(null)
  const [segnalibri, setSegnalibri] = useState([])
  const [tema, setTema] = useState('scuro')
  const [dimensione, setDimensione] = useState(110) // % testo (epub/txt) e zoom (pdf)
  const [destinazione, setDestinazione] = useState(null)
  const [pannelloAperto, setPannelloAperto] = useState(false)
  const [selezione, setSelezione] = useState(null) // testo EPUB selezionato
  const [selezionePulita, setSelezionePulita] = useState(0)
  const [erroreLettore, setErroreLettore] = useState(null)

  useTitoloPagina(progetto ? `Leggi «${progetto.titolo}» · FreeHub` : 'FreeHub')

  // Salvataggio attivo solo con account reale (niente demo, niente ospiti)
  const salvataggioAttivo = Boolean(utente && modalitaDati !== 'demo' && progetto?.id)

  // Carica il progetto e l'indirizzo del file da leggere
  useEffect(() => {
    let attivo = true
    setProgetto(undefined)
    setUrlFile(null)
    setFormato(null)
    db.progettoPerSlug(slug)
      .then(async (p) => {
        if (!attivo) return
        setProgetto(p)
        if (!p || p.tipo !== 'libro') return
        if (!p.file_path) {
          if (attivo) setErroreLettore('Questo libro non ha un file caricato.')
          return
        }
        setFormato(estensioneDa(p.file_path || p.file_nome) || (p.formati?.[0] ?? null))
        try {
          const url = await storage.urlDownload(p.file_path)
          if (attivo) setUrlFile(url)
        } catch (e) {
          if (attivo) setErroreLettore(e.message)
        }
      })
      .catch(() => {
        if (attivo) setProgetto(null)
      })
    return () => {
      attivo = false
    }
  }, [slug, modalitaDati])

  // Recupera ripresa e segnalibri dall'account
  useEffect(() => {
    if (!progetto?.id) return
    let attivo = true
    if (salvataggioAttivo && progetto.tipo === 'libro') {
      db.impostaStatoLettura(progetto.id, utente.id, 'in_corso').catch(() => {})
    }
    db.leggiLettura(progetto.id, utente?.id)
      .then((lettura) => {
        if (attivo && lettura) {
          setPosizioneIniziale(lettura.posizione)
          setSegnalibri(lettura.segnalibri ?? [])
        }
      })
      .catch(() => {})
    return () => {
      attivo = false
    }
  }, [progetto?.id, progetto?.tipo, utente?.id, salvataggioAttivo])

  // Salva posizione e segnalibri (con un breve ritardo, ogni volta che cambiano)
  useEffect(() => {
    if (!salvataggioAttivo) return undefined
    const t = setTimeout(() => {
      db.salvaLettura(progetto.id, utente.id, posizione, segnalibri).catch(() => {})
    }, 700)
    return () => clearTimeout(t)
  }, [posizione, segnalibri, salvataggioAttivo, progetto?.id, utente?.id])

  // I bambini (lettori) ci dicono dove sono arrivati — funzioni stabili
  const suPosizione = useCallback((nuovaPosizione, nuovaPercentuale) => {
    setPosizione(nuovaPosizione)
    if (nuovaPercentuale != null) setPercentuale(nuovaPercentuale)
  }, [])
  const suSelezione = useCallback((dati) => setSelezione(dati), [])
  const suErrore = useCallback((messaggio) => setErroreLettore(messaggio), [])

  // Grandezza del testo / zoom, con limiti diversi per formato
  const minimo = formato === 'pdf' ? 60 : 70
  const massimo = formato === 'pdf' ? 220 : 200
  function cambiaDimensione(delta) {
    setDimensione((d) => Math.min(massimo, Math.max(minimo, d + delta * (formato === 'pdf' ? 10 : 10))))
  }

  // Etichetta umana per il segnalibro che sto per aggiungere
  function etichettaPosizione() {
    if (formato === 'pdf') return `Pagina ${posizione}`
    if (formato === 'txt') return `${percentuale ?? 0}% del testo`
    return percentuale != null ? `${percentuale}% del libro` : 'Segnalibro'
  }

  function aggiungiSegnalibro(dati = null) {
    const voce = dati ?? {
      id: crypto.randomUUID(),
      tipo: 'segnalibro',
      valore: posizione ?? '1',
      etichetta: etichettaPosizione(),
      creato_il: new Date().toISOString(),
    }
    setSegnalibri((lista) => [...lista, voce])
  }

  // Dalla barra «testo selezionato» dell'EPUB
  function evidenziaSelezione() {
    if (!selezione) return
    aggiungiSegnalibro({
      id: crypto.randomUUID(),
      tipo: 'evidenzia',
      valore: selezione.cfi,
      etichetta: selezione.testo,
      creato_il: new Date().toISOString(),
    })
    setSelezione(null)
    setSelezionePulita((n) => n + 1)
  }

  function vaiA(voce) {
    setDestinazione({ valore: voce.valore, nonce: Date.now() })
    setPannelloAperto(false)
  }

  function rimuoviSegnalibro(id) {
    setSegnalibri((lista) => lista.filter((v) => v.id !== id))
  }

  // ── Stati speciali: caricamento, non trovato, non è un libro ──
  if (progetto === undefined) {
    return <CaricamentoLettore testo="Preparo il lettore…" />
  }
  if (progetto === null) {
    return <MessaggioLettore titolo="Libro non trovato" testo="Forse il link è sbagliato o il libro è stato rimosso." slug={slug} />
  }
  if (progetto.tipo !== 'libro') {
    return (
      <MessaggioLettore
        titolo="Qui si leggono solo i libri"
        testo={`«${progetto.titolo}» non è un libro: dalla sua pagina puoi installarlo o aprirlo.`}
        slug={slug}
      />
    )
  }
  if (!urlFile && !erroreLettore) return <CaricamentoLettore testo="Apro il libro…" />
  if (formato && !['epub', 'pdf', 'txt'].includes(formato)) {
    return (
      <MessaggioLettore
        titolo={`Formato .${formato} non leggibile nel browser`}
        testo="Per ora si leggono EPUB, PDF e TXT. Puoi comunque scaricare il file dalla pagina del libro."
        slug={slug}
      />
    )
  }

  const èEpub = formato === 'epub'
  const èPdf = formato === 'pdf'

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background">
      {/* Barra sottile in alto: uscita, titolo, strumenti */}
      <header className="flex h-12 shrink-0 items-center gap-1.5 border-b px-2 sm:px-3">
        <Bottone variante="fantasma" dimensione="sm" comeFiglio>
          <Link to={`/p/${slug}`} aria-label="Torna alla pagina del libro">
            <ArrowLeft /> <span className="hidden sm:inline">Esci</span>
          </Link>
        </Bottone>
        <p className="min-w-0 flex-1 truncate px-1 text-sm font-medium">{progetto.titolo}</p>
        <span className="hidden w-12 text-right text-xs text-muted-foreground sm:inline">
          {percentuale != null ? `${percentuale}%` : ''}
        </span>
        <Bottone variante="fantasma" dimensione="sm" onClick={() => cambiaDimensione(-1)} aria-label="Testo più piccolo">
          <Minus />
        </Bottone>
        <span className="w-10 text-center text-xs text-muted-foreground" aria-hidden="true">
          {dimensione}%
        </span>
        <Bottone variante="fantasma" dimensione="sm" onClick={() => cambiaDimensione(1)} aria-label="Testo più grande">
          <Plus />
        </Bottone>
        <Bottone
          variante="fantasma"
          dimensione="sm"
          onClick={() => setTema((t) => (t === 'scuro' ? 'chiaro' : 'scuro'))}
          aria-label={tema === 'scuro' ? 'Passa alla lettura chiara' : 'Passa alla lettura scura'}
        >
          {tema === 'scuro' ? <Sun /> : <Moon />}
        </Bottone>
        <Bottone
          variante="fantasma"
          dimensione="sm"
          onClick={() => aggiungiSegnalibro()}
          aria-label="Aggiungi un segnalibro qui"
        >
          <BookmarkPlus />
        </Bottone>
        <Bottone
          variante="fantasma"
          dimensione="sm"
          onClick={() => setPannelloAperto((v) => !v)}
          aria-pressed={pannelloAperto}
          aria-label="Elenco dei segnalibri"
        >
          <Bookmark />
          {segnalibri.length > 0 && <span className="ml-1 text-xs">{segnalibri.length}</span>}
        </Bottone>
      </header>

      {!salvataggioAttivo && (
        <p role="note" className="shrink-0 bg-amber-500/10 px-3 py-1 text-center text-xs text-amber-700 dark:text-amber-400">
          Stai leggendo senza account: posizione e segnalibri non vengono salvati.
        </p>
      )}

      <div className="relative min-h-0 flex-1">
        {èEpub && (
          <LettoreEpub
            url={urlFile}
            posizioneIniziale={posizioneIniziale}
            tema={tema}
            dimensione={dimensione}
            destinazione={destinazione}
            segnalibri={segnalibri}
            selezionePulita={selezionePulita}
            suPosizione={suPosizione}
            suSelezione={suSelezione}
            suErrore={suErrore}
          />
        )}
        {èPdf && (
          <LettorePdf
            url={urlFile}
            paginaIniziale={posizioneIniziale}
            tema={tema}
            scala={dimensione / 100}
            destinazione={destinazione}
            suPosizione={suPosizione}
            suErrore={suErrore}
          />
        )}
        {formato === 'txt' && (
          <LettoreTxt
            url={urlFile}
            tema={tema}
            dimensione={dimensione}
            posizioneIniziale={posizioneIniziale}
            destinazione={destinazione}
            suPosizione={suPosizione}
            suErrore={suErrore}
          />
        )}

        {/* Pannello dei segnalibri */}
        {pannelloAperto && (
          <aside
            aria-label="Segnalibri ed evidenziazioni"
            className="absolute right-2 top-2 z-20 max-h-[85%] w-72 overflow-auto rounded-xl border bg-card p-3 shadow-lg"
          >
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-semibold">Segnalibri ({segnalibri.length})</p>
              <button
                type="button"
                onClick={() => setPannelloAperto(false)}
                aria-label="Chiudi elenco"
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            </div>
            {segnalibri.length === 0 && (
              <p className="text-sm text-muted-foreground">
                Nessun segnalibro. Premi il 🔖 nella barra per segnarne uno qui, oppure seleziona
                del testo (EPUB) per evidenziarlo.
              </p>
            )}
            <ul className="space-y-1.5">
              {segnalibri.map((voce) => (
                <li key={voce.id} className="flex items-start gap-2 rounded-lg border p-2">
                  <button type="button" onClick={() => vaiA(voce)} className="min-w-0 flex-1 text-left">
                    <span className={cn('mb-0.5 inline-block text-xs', voce.tipo === 'evidenzia' ? 'text-amber-600 dark:text-amber-400' : 'text-muted-foreground')}>
                      {voce.tipo === 'evidenzia' ? 'Evidenzia' : 'Segnalibro'}
                    </span>
                    <p className="truncate text-sm" title={voce.etichetta}>
                      {voce.etichetta}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => rimuoviSegnalibro(voce.id)}
                    aria-label={`Rimuovi: ${voce.etichetta}`}
                    className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          </aside>
        )}

        {/* Barra del testo selezionato (solo EPUB) */}
        {selezione && (
          <div
            role="toolbar"
            aria-label="Azioni sul testo selezionato"
            className="absolute left-1/2 top-3 z-30 flex -translate-x-1/2 items-center gap-1 rounded-full border bg-card p-1 shadow-lg"
          >
            <Bottone dimensione="sm" variante="secondario" onClick={evidenziaSelezione}>
              <Highlighter /> Evidenzia
            </Bottone>
            <Bottone
              dimensione="sm"
              variante="secondario"
              onClick={() => {
                aggiungiSegnalibro({
                  id: crypto.randomUUID(),
                  tipo: 'segnalibro',
                  valore: selezione.cfi,
                  etichetta: selezione.testo,
                  creato_il: new Date().toISOString(),
                })
                setSelezione(null)
                setSelezionePulita((n) => n + 1)
              }}
            >
              <BookmarkPlus /> Segnalibro
            </Bottone>
            <button
              type="button"
              onClick={() => {
                setSelezione(null)
                setSelezionePulita((n) => n + 1)
              }}
              aria-label="Annulla la selezione"
              className="rounded-full p-2 text-muted-foreground hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          </div>
        )}

        {erroreLettore && (
          <div role="alert" className="absolute inset-x-6 bottom-6 z-30 mx-auto flex max-w-md items-start gap-2 rounded-xl border border-destructive/40 bg-card p-3 text-sm shadow-lg">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
            <p className="flex-1">Il lettore: {erroreLettore}</p>
            <button type="button" onClick={() => setErroreLettore(null)} aria-label="Chiudi errore" className="text-muted-foreground hover:text-foreground">
              <X className="size-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

// Piccoli pezzi di interfaccia condivisi dalla pagina
function CaricamentoLettore({ testo }) {
  return (
    <div className="flex h-svh flex-col items-center justify-center gap-3 text-muted-foreground">
      <Loader2 className="size-6 animate-spin" aria-hidden="true" />
      <p className="text-sm">{testo}</p>
    </div>
  )
}

function MessaggioLettore({ titolo, testo, slug }) {
  return (
    <div className="flex h-svh flex-col items-center justify-center gap-2 px-4 text-center">
      <p className="text-lg font-semibold">{titolo}</p>
      <p className="max-w-md text-sm text-muted-foreground">{testo}</p>
      <Bottone comeFiglio variante="contorno" className="mt-3">
        <Link to={`/p/${slug ?? ''}`}>
          <ArrowLeft /> Torna alla pagina del progetto
        </Link>
      </Bottone>
    </div>
  )
}
