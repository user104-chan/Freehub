import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { FileUp, ImagePlus, Send, X } from 'lucide-react'
import * as db from '@/lib/db'
import * as storage from '@/lib/storage'
import { slugDaTitolo } from '@/lib/db'
import { LIMITI } from '@/lib/limiti'
import { TAG_POPOLARI } from '@/data/tagSito'
import { useAuth } from '@/context/AuthContext'
import { Bottone } from '@/components/ui/bottone'
import { Card, CardContenuto, CardIntestazione, CardTitolo } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { BadgeTipo } from '@/components/ui/badge'
import Copertina from '@/components/Copertina'
import { useTitoloPagina } from '@/lib/hooks'
import { cn, formattaDimensione, ETICHETTA_PIATTAFORMA, PIATTAFORME } from '@/lib/utils'

// Riduce un'immagine a massimo 1600 px e la converte in WebP (≤ 2 MB, da limiti.js)
async function comprimiImmagine(file) {
  if (!file.type.startsWith('image/')) return file
  const bitmap = await createImageBitmap(file)
  const scala = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height))
  const tela = document.createElement('canvas')
  tela.width = Math.round(bitmap.width * scala)
  tela.height = Math.round(bitmap.height * scala)
  tela.getContext('2d').drawImage(bitmap, 0, 0, tela.width, tela.height)
  let qualita = 0.85
  let blob = await new Promise((r) => tela.toBlob(r, 'image/webp', qualita))
  while (blob && blob.size > LIMITI.dimensioneMassimaImmagine && qualita > 0.4) {
    qualita -= 0.15
    blob = await new Promise((r) => tela.toBlob(r, 'image/webp', qualita))
  }
  if (!blob) return file
  const nome = (file.name.replace(/\.[^.]+$/, '') || 'immagine') + '.webp'
  return new File([blob], nome, { type: 'image/webp' })
}

// Messaggio «serve configurazione» per chi apre /pubblica senza Supabase
function AvvisoConfigurazione() {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h1 className="text-xl font-bold">Pubblicazione non attiva</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        La pubblicazione dei progetti è attiva quando il backend è configurato.
      </p>
      <Bottone comeFiglio variante="contorno" className="mt-6">
        <Link to="/">Torna alla home</Link>
      </Bottone>
    </div>
  )
}

// Una casella «file per questo sistema»: clicca o trascina per scegliere il file
function SlotFile({ piattaforma, file, nota, onScegli, onTogli }) {
  const [staTrascinando, setStaTrascinando] = useState(false)
  const input = useRef(null)
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault()
        setStaTrascinando(true)
      }}
      onDragLeave={() => setStaTrascinando(false)}
      onDrop={(e) => {
        e.preventDefault()
        setStaTrascinando(false)
        const ricevuto = e.dataTransfer?.files?.[0]
        if (ricevuto) onScegli(ricevuto)
      }}
      onClick={() => input.current?.click()}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') input.current?.click()
      }}
      aria-label={
        file
          ? `File per ${ETICHETTA_PIATTAFORMA[piattaforma]}: ${file.name}`
          : `Aggiungi il file per ${ETICHETTA_PIATTAFORMA[piattaforma]}`
      }
      className={cn(
        'relative flex cursor-pointer flex-col gap-0.5 rounded-xl border-2 border-dashed p-3 text-center transition-colors',
        staTrascinando
          ? 'border-primary bg-primary/5'
          : file
            ? 'border-primary/40 bg-primary/5'
            : 'border-input hover:border-primary/40',
      )}
    >
      <p className="text-sm font-semibold">{ETICHETTA_PIATTAFORMA[piattaforma]}</p>
      {file ? (
        <>
          <p className="line-clamp-1 text-xs text-muted-foreground" title={file.name}>
            {file.name}
          </p>
          <p className="text-xs text-muted-foreground">{formattaDimensione(file.size)}</p>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onTogli()
            }}
            aria-label={`Togli il file per ${ETICHETTA_PIATTAFORMA[piattaforma]}`}
            className="absolute right-1.5 top-1.5 rounded-full p-0.5 text-muted-foreground hover:text-foreground"
          >
            <X className="size-3.5" />
          </button>
        </>
      ) : (
        <>
          <FileUp className="mx-auto size-5 text-muted-foreground" aria-hidden="true" />
          <p className="text-xs text-muted-foreground">
            {nota ? `Scegli o trascina (${nota})` : 'Scegli o trascina il file'}
          </p>
        </>
      )}
      <input
        ref={input}
        type="file"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) onScegli(f)
          e.target.value = ''
        }}
        aria-label={`Scegli il file per ${ETICHETTA_PIATTAFORMA[piattaforma]}`}
      />
    </div>
  )
}

export default function Pubblica() {
  useTitoloPagina('Pubblica · FreeHub')
  const naviga = useNavigate()
  const { utente, profilo, pronto, modalitaDati } = useAuth()

  // ── Campi del form (5 principali + opzionali) ──
  const [titolo, setTitolo] = useState('')
  const [tipo, setTipo] = useState('gioco')
  const [descrizione, setDescrizione] = useState('')
  const [tag, setTag] = useState('')

  // Aggiunge un tag suggerito al campo, mantenendo la virgola finale per
  // continuare a scrivere. Ignora doppioni e il massimo di 6 tag.
  function aggiungiTagSuggerito(nuovo) {
    const lista = tag.split(',').map((t) => t.trim()).filter(Boolean)
    if (lista.some((t) => t.toLowerCase() === nuovo) || lista.length >= 6) return
    setTag(`${[...lista, nuovo].join(', ')}, `)
  }

  // Libri: un unico file. Giochi e app: un file per ogni sistema.
  const [file, setFile] = useState(null)
  const [fileDiPiattaforma, setFileDiPiattaforma] = useState({})
  // Solo per i libri
  const [autoreLibro, setAutoreLibro] = useState('')
  const [lingua, setLingua] = useState('Italiano')
  // Opzionali
  const [versione, setVersione] = useState('')
  const [licenza, setLicenza] = useState('')
  // Immagini
  const [copertina, setCopertina] = useState(null)
  const [anteprimaCopertina, setAnteprimaCopertina] = useState(null)
  const [schermate, setSchermate] = useState([])
  // Stato d'invio
  const [errore, setErrore] = useState(null)
  const [stato, setStato] = useState(null) // passaggio in corso, es. «Carico il file…»
  const [staInviando, setStaInviando] = useState(false)
  const [dirittiConfermati, setDirittiConfermati] = useState(false) // casella obbligatoria
  const [staTrascinando, setStaTrascinando] = useState(false)
  const inputFile = useRef(null)
  const inputCopertina = useRef(null)
  const inputSchermate = useRef(null)

  function aggiungiSchermate(evento) {
    const nuove = Array.from(evento.target.files ?? []).slice(0, 6)
    setSchermate((vecchie) => [...vecchie, ...nuove].slice(0, 6))
    evento.target.value = ''
  }

  // Solo per i libri: file unico
  function scegliFile(evento) {
    setFile(evento.target.files?.[0] ?? null)
  }

  function rilasciaFile(evento) {
    evento.preventDefault()
    setStaTrascinando(false)
    const ricevuto = evento.dataTransfer?.files?.[0]
    if (ricevuto) setFile(ricevuto)
  }

  // Giochi e app: imposta (o togli) il file di un sistema
  function impostaFilePiattaforma(piattaforma, nuovoFile) {
    setFileDiPiattaforma((attuali) => {
      const aggiornati = { ...attuali }
      if (nuovoFile) aggiornati[piattaforma] = nuovoFile
      else delete aggiornati[piattaforma]
      return aggiornati
    })
  }

  // ── Invio: controlli, caricamenti, inserimento con stato «in attesa» ──
  async function invia(evento) {
    evento.preventDefault()
    setErrore(null)

    try {
      // 1) Controlli lato client (lato server ci pensano RLS e limiti del database)
      if (!dirittiConfermati) {
        throw new Error('Conferma di avere i diritti per pubblicare questo contenuto.')
      }
      if (titolo.trim().length < 3) throw new Error('Il titolo deve avere almeno 3 caratteri.')
      if (descrizione.trim().length < 30) throw new Error('La descrizione è troppo corta: almeno 30 caratteri.')
      const tagLista = tag
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean)
      if (tagLista.length > 6) throw new Error('Massimo 6 tag.')
      for (const t of tagLista) {
        if (t.length > 20) throw new Error('I tag possono avere al massimo 20 caratteri.')
      }
      // Giochi e app: un file per ogni sistema. Libri: un unico file.
      // «elencoFile» raccoglie ciò che va caricato, nell'ordine di PIATTAFORME.
      let estensioneLibro = null
      const elencoFile = []
      if (tipo === 'libro') {
        if (!file) throw new Error('Trascina o scegli il file del libro.')
        if (file.size > LIMITI.dimensioneMassimaFile) {
          throw new Error(`Il file supera il limite di ${LIMITI.dimensioneMassimaFile / (1024 * 1024)} MB.`)
        }
        estensioneLibro = (file.name.split('.').pop() ?? '').toLowerCase()
        if (!['epub', 'pdf', 'txt'].includes(estensioneLibro)) {
          throw new Error('Per i libri il file deve essere EPUB, PDF o TXT.')
        }
        elencoFile.push({ piattaforma: null, file })
      } else {
        for (const p of PIATTAFORME) {
          if (fileDiPiattaforma[p]) elencoFile.push({ piattaforma: p, file: fileDiPiattaforma[p] })
        }
        if (elencoFile.length === 0) {
          throw new Error('Carica il file per almeno un sistema (o un file .html per il Web).')
        }
        for (const { piattaforma, file: f } of elencoFile) {
          if (f.size > LIMITI.dimensioneMassimaFile) {
            throw new Error(`Il file per ${ETICHETTA_PIATTAFORMA[piattaforma]} supera il limite di ${LIMITI.dimensioneMassimaFile / (1024 * 1024)} MB.`)
          }
          if (piattaforma === 'web' && !f.name.toLowerCase().endsWith('.html')) {
            throw new Error("Per la piattaforma «Web» serve un file .html autonomo (l'archivio zip con più file arriverà più avanti).")
          }
        }
      }

      setStaInviando(true)

      // 2) Carica copertina e screenshot (compressi in WebP)
      let percorsoCopertina = null
      if (copertina) {
        setStato('Carico la copertina…')
        percorsoCopertina = await storage.caricaFile(await comprimiImmagine(copertina), {
          prefisso: 'coperture/',
        })
      }
      const percorsiImmagini = []
      for (let i = 0; i < schermate.length; i += 1) {
        setStato(`Carico l'immagine ${i + 1} di ${schermate.length}…`)
        percorsiImmagini.push(
          await storage.caricaFile(await comprimiImmagine(schermate[i]), { prefisso: 'immagini/' }),
        )
      }

      // 3) Carica i file: uno per sistema per giochi/app, uno solo per i libri.
      //    Il primo file (non Web, se c'è) resta anche in file_path: serve alla
      //    scansione admin e ai progetti già salvati con un file unico.
      const files = []
      let principale = null
      for (const { piattaforma, file: f } of elencoFile) {
        setStato(
          piattaforma
            ? `Carico il file per ${ETICHETTA_PIATTAFORMA[piattaforma]}…`
            : 'Carico il file del progetto…',
        )
        const percorso = await storage.caricaFile(f)
        const riga = { piattaforma, file_path: percorso, file_nome: f.name, file_dimensione: f.size }
        files.push(riga)
        if (!principale && piattaforma !== 'web') principale = riga
      }
      if (!principale) principale = files[0]

      // 4) Crea il progetto: il filtro AI decide il primo stato (Fase 5)
      setStato('Creo il progetto…')
      const creato = await db.pubblicaProgetto(
        {
          titolo: titolo.trim(),
          tipo,
          descrizione,
          autore_libro: tipo === 'libro' ? autoreLibro.trim() || null : null,
          lingua: tipo === 'libro' ? lingua || null : null,
          licenza: licenza.trim() || null,
          versione: versione.trim() || null,
          tag: tagLista,
          cover_path: percorsoCopertina,
          immagini: percorsiImmagini,
          file_path: principale.file_path,
          file_nome: principale.file_nome,
          file_dimensione: principale.file_dimensione,
          formati: tipo === 'libro' ? [estensioneLibro] : [],
          piattaforme: tipo === 'libro' ? [] : files.map((r) => r.piattaforma),
          files: tipo === 'libro' ? [] : files,
          diritti_confermati: true,
          in_evidenza: false,
        },
        utente.id,
      )

      naviga(`/p/${creato.slug}`)
    } catch (e) {
      setErrore(e.message)
      setStato(null)
      setStaInviando(false)
    }
  }

  if (modalitaDati === 'demo') return <AvvisoConfigurazione />

  if (pronto && !utente) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <h1 className="text-xl font-bold">Pubblicare richiede un account</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Crea l'account (o accedi) e torna qui: bastano email e password, tutto sul sito.
        </p>
        <Bottone comeFiglio className="mt-6">
          <Link to="/accedi">Accedi o registrati</Link>
        </Bottone>
      </div>
    )
  }

  const bozza = {
    slug: slugDaTitolo(titolo || 'bozza-anteprima'),
    titolo: titolo || 'Il tuo progetto',
    tipo,
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold">Pubblica un progetto</h1>
        <p className="text-sm text-muted-foreground">
          Una pagina sola: file, titolo, tipo, descrizione e tag. Il filtro AI dà un primo
          giudizio: se non trova nulla il progetto è subito online, altrimenti lo revisiona un
          moderatore.
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        {/* ── Il form ── */}
        <form onSubmit={invia} className="space-y-6">
          {/* File: slot per sistema (giochi/app) o file unico (libri) */}
          <Card>
            <CardIntestazione>
              <CardTitolo className="text-base">1 · Il file</CardTitolo>
            </CardIntestazione>
            <CardContenuto className="space-y-3">
              {tipo === 'libro' ? (
                <>
                  <div
                    onDragOver={(e) => {
                      e.preventDefault()
                      setStaTrascinando(true)
                    }}
                    onDragLeave={() => setStaTrascinando(false)}
                    onDrop={rilasciaFile}
                    className={cn(
                      'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-8 text-center transition-colors',
                      staTrascinando ? 'border-primary bg-primary/5' : 'border-input',
                    )}
                    onClick={() => inputFile.current?.click()}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') inputFile.current?.click()
                    }}
                    aria-label="Trascina qui il file o premi per sceglierlo"
                  >
                    <FileUp className="size-8 text-muted-foreground" aria-hidden="true" />
                    {file ? (
                      <>
                        <p className="font-medium">{file.name}</p>
                        <p className="text-xs text-muted-foreground">{formattaDimensione(file.size)}</p>
                      </>
                    ) : (
                      <>
                        <p className="font-medium">Trascina qui il file, o premi per sceglierlo</p>
                        <p className="text-xs text-muted-foreground">
                          Massimo {LIMITI.dimensioneMassimaFile / (1024 * 1024)} MB · EPUB, PDF o TXT
                        </p>
                      </>
                    )}
                  </div>
                  <input
                    ref={inputFile}
                    type="file"
                    className="hidden"
                    onChange={scegliFile}
                    aria-label="Scegli il file del libro"
                  />
                  {file && (
                    <Bottone
                      type="button"
                      variante="fantasma"
                      dimensione="sm"
                      onClick={() => setFile(null)}
                    >
                      <X /> Rimuovi il file
                    </Bottone>
                  )}
                </>
              ) : (
                <>
                  <p className="text-xs text-muted-foreground">
                    Un file per ogni sistema: chi visita da Android scarica il file Android, da
                    Mac quello per macOS. Lascia vuoti i sistemi che non supporti; il Web deve
                    essere un file .html autonomo.
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {PIATTAFORME.map((p) => (
                      <SlotFile
                        key={p}
                        piattaforma={p}
                        file={fileDiPiattaforma[p] ?? null}
                        nota={p === 'web' ? '.html' : null}
                        onScegli={(f) => impostaFilePiattaforma(p, f)}
                        onTogli={() => impostaFilePiattaforma(p, null)}
                      />
                    ))}
                  </div>
                </>
              )}
            </CardContenuto>
          </Card>

          {/* Titolo, tipo, descrizione, tag */}
          <Card>
            <CardIntestazione>
              <CardTitolo className="text-base">2 · Presentazione</CardTitolo>
            </CardIntestazione>
            <CardContenuto className="space-y-4">
              <label className="block space-y-1">
                <span className="text-sm font-medium">Titolo</span>
                <Input
                  value={titolo}
                  onChange={(e) => setTitolo(e.target.value)}
                  placeholder="Es. Orbita"
                  required
                />
              </label>

              <div className="space-y-1.5">
                <span className="text-sm font-medium">Tipo</span>
                <div className="flex flex-wrap gap-2">
                  {[
                    ['gioco', '🎮 Gioco'],
                    ['app', '📱 App'],
                    ['libro', '📖 Libro'],
                  ].map(([valore, etichetta]) => (
                    <button
                      key={valore}
                      type="button"
                      onClick={() => setTipo(valore)}
                      aria-pressed={tipo === valore}
                      className={cn(
                        'rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors',
                        tipo === valore
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-input text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {etichetta}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block space-y-1">
                <span className="text-sm font-medium">Descrizione (Markdown)</span>
                <textarea
                  value={descrizione}
                  onChange={(e) => setDescrizione(e.target.value)}
                  rows={7}
                  placeholder={"Cosa fa il tuo progetto?\n\n- una caratteristica\n- un'altra"}
                  className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  required
                />
              </label>

              <label className="block space-y-1">
                <span className="text-sm font-medium">Tag (separati da virgola, max 6)</span>
                <Input
                  value={tag}
                  onChange={(e) => setTag(e.target.value)}
                  placeholder="es. arcade, spazio, pixel-art"
                />
              </label>

              {/* Suggerimenti rapidi: i generi più usati del sito. Un click
                  aggiunge il tag al campo (rispettando il massimo di 6). */}
              <div className="flex flex-wrap gap-1.5">
                {TAG_POPOLARI.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => aggiungiTagSuggerito(t)}
                    className="rounded-full border px-2.5 py-0.5 text-xs text-muted-foreground transition hover:bg-muted hover:text-foreground"
                  >
                    {t}
                  </button>
                ))}
              </div>

              {tipo === 'libro' && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block space-y-1">
                    <span className="text-sm font-medium">Autore del libro</span>
                    <Input
                      value={autoreLibro}
                      onChange={(e) => setAutoreLibro(e.target.value)}
                      placeholder="Es. Giulia Ferri"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-sm font-medium">Lingua</span>
                    <Input value={lingua} onChange={(e) => setLingua(e.target.value)} />
                  </label>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-sm font-medium">Versione (opzionale)</span>
                  <Input
                    value={versione}
                    onChange={(e) => setVersione(e.target.value)}
                    placeholder="es. 1.0.0"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-sm font-medium">Licenza (opzionale)</span>
                  <Input
                    value={licenza}
                    onChange={(e) => setLicenza(e.target.value)}
                    placeholder="es. MIT"
                  />
                </label>
              </div>
            </CardContenuto>
          </Card>

          {/* Immagini */}
          <Card>
            <CardIntestazione>
              <CardTitolo className="text-base">3 · Copertina e immagini (opzionali)</CardTitolo>
            </CardIntestazione>
            <CardContenuto className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <Bottone type="button" variante="contorno" dimensione="sm" onClick={() => inputCopertina.current?.click()}>
                  <ImagePlus /> Scegli la copertina
                </Bottone>
                {copertina && (
                  <span className="inline-flex items-center gap-2 text-sm">
                    {copertina.name}
                    <button
                      type="button"
                      onClick={() => {
                        if (anteprimaCopertina) URL.revokeObjectURL(anteprimaCopertina)
                        setCopertina(null)
                        setAnteprimaCopertina(null)
                      }}
                      aria-label="Togli la copertina"
                      className="text-muted-foreground hover:text-foreground"
                    >
                      <X className="size-4" />
                    </button>
                  </span>
                )}
                <input
                  ref={inputCopertina}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null
                    e.target.value = '' // permette di riscegliere lo stesso file
                    // Anteprima immediata: URL locale del file scelto (niente caricamento ora)
                    if (anteprimaCopertina) URL.revokeObjectURL(anteprimaCopertina)
                    setCopertina(f)
                    setAnteprimaCopertina(f ? URL.createObjectURL(f) : null)
                  }}
                  aria-label="Scegli la copertina"
                />
              </div>

              <div className="space-y-2">
                <Bottone type="button" variante="contorno" dimensione="sm" onClick={() => inputSchermate.current?.click()}>
                  <ImagePlus /> Aggiungi screenshot (fino a 6)
                </Bottone>
                <input
                  ref={inputSchermate}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={aggiungiSchermate}
                  aria-label="Aggiungi screenshot"
                />
                {schermate.length > 0 && (
                  <ul className="flex flex-wrap gap-2">
                    {schermate.map((f, i) => (
                      <li
                        key={`${f.name}-${i}`}
                        className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs"
                      >
                        {f.name}
                        <button
                          type="button"
                          onClick={() => setSchermate((vecchie) => vecchie.filter((_, j) => j !== i))}
                          aria-label={`Togli ${f.name}`}
                          className="text-muted-foreground hover:text-foreground"
                        >
                          <X className="size-3" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="text-xs text-muted-foreground">
                  Le immagini vengono compresse in WebP direttamente nel browser (massimo {LIMITI.dimensioneMassimaImmagine / (1024 * 1024)} MB ciascuna).
                </p>
              </div>
            </CardContenuto>
          </Card>

          {/* Conferma dei diritti: obbligatoria per inviare (collegata ai Termini) */}
          <Card>
            <CardContenuto className="p-4">
              <label className="flex items-start gap-2.5 text-sm">
                <input
                  type="checkbox"
                  checked={dirittiConfermati}
                  onChange={(e) => setDirittiConfermati(e.target.checked)}
                  className="mt-0.5 size-4 accent-primary"
                  required
                />
                <span>
                  Confermo di avere i diritti per pubblicare questo contenuto, come previsto
                  dai <Link to="/termini" className="text-link underline underline-offset-2">Termini di servizio</Link>.
                </span>
              </label>
            </CardContenuto>
          </Card>

          {/* Errore, stato, invio */}
          {errore && (
            <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
              {errore}
            </p>
          )}
          {stato && (
            <p className="rounded-md bg-primary/10 px-3 py-2 text-sm text-foreground" role="status">
              {stato}
            </p>
          )}
          <div className="flex items-center gap-3">
            <Bottone tipo="submit" dimensione="lg" disabled={staInviando || !dirittiConfermati}>
              <Send /> {staInviando ? 'Pubblico…' : 'Pubblica'}
            </Bottone>
            <p className="text-xs text-muted-foreground">
              Il filtro AI dà un primo giudizio: se non trova nulla il progetto è subito online, altrimenti lo revisiona un moderatore.
            </p>
          </div>
        </form>

        {/* ── Anteprima in tempo reale della card ── */}
        <aside className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Anteprima della card
          </p>
          <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
            <div className="relative">
              <Copertina progetto={bozza} url={anteprimaCopertina} mostraTitolo={false} className="aspect-[4/3] w-full" />
              <BadgeTipo tipo={tipo} className="absolute left-2 top-2 shadow" />
            </div>
            <div className="space-y-1 p-3">
              <p className="line-clamp-1 text-sm font-semibold">{bozza.titolo}</p>
              <p className="text-xs text-muted-foreground">@{profilo?.username ?? 'tu'}</p>
              <div className="flex items-center gap-3 pt-1 text-xs text-muted-foreground">
                <span>❤ 0</span>
                <span>⬇ 0</span>
              </div>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            L'anteprima segue titolo, tipo e copertina che scegli qui a fianco.
          </p>
        </aside>
      </div>
    </div>
  )
}
