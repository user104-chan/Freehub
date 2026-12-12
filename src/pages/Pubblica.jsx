import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { FileUp, ImagePlus, Send, Upload, X } from 'lucide-react'
import * as db from '@/lib/db'
import * as storage from '@/lib/storage'
import { slugDaTitolo } from '@/lib/db'
import { LIMITI } from '@/lib/limiti'
import { useAuth } from '@/context/AuthContext'
import { Bottone } from '@/components/ui/bottone'
import { Card, CardContenuto, CardIntestazione, CardTitolo } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { BadgeTipo } from '@/components/ui/badge'
import Copertina from '@/components/Copertina'
import { usaTitoloPagina } from '@/lib/hooks'
import { cn, formattaDimensione, ETICHETTA_PIATTAFORMA } from '@/lib/utils'

const PIATTAFORME = ['mac', 'windows', 'linux', 'web']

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
      <h1 className="text-xl font-bold">La pubblicazione serve Supabase</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Aggiungi <code>VITE_SUPABASE_URL</code> e <code>VITE_SUPABASE_ANON_KEY</code> nel file{' '}
        <code>.env</code>, poi esegui <code>schema.sql</code> nell'editor SQL di Supabase:
        tutte le istruzioni sono nel README.
      </p>
      <Bottone comeFiglio variante="contorno" className="mt-6">
        <Link to="/">Torna alla home</Link>
      </Bottone>
    </div>
  )
}

export default function Pubblica() {
  usaTitoloPagina('Pubblica · FreeHub')
  const naviga = useNavigate()
  const { utente, profilo, pronto, modalitaDati } = useAuth()

  // ── Campi del form (5 principali + opzionali) ──
  const [titolo, setTitolo] = useState('')
  const [tipo, setTipo] = useState('gioco')
  const [descrizione, setDescrizione] = useState('')
  const [tag, setTag] = useState('')
  const [file, setFile] = useState(null)
  const [piattaforme, setPiattaforme] = useState(['mac', 'windows', 'linux'])
  // Solo per i libri
  const [autoreLibro, setAutoreLibro] = useState('')
  const [lingua, setLingua] = useState('Italiano')
  // Opzionali
  const [versione, setVersione] = useState('')
  const [licenza, setLicenza] = useState('')
  // Immagini
  const [copertina, setCopertina] = useState(null)
  const [schermate, setSchermate] = useState([])
  // Stato d'invio
  const [errore, setErrore] = useState(null)
  const [stato, setStato] = useState(null) // passaggio in corso, es. «Carico il file…»
  const [staInviando, setStaInviando] = useState(false)
  const [staTrascinando, setStaTrascinando] = useState(false)
  const inputFile = useRef(null)
  const inputCopertina = useRef(null)
  const inputSchermate = useRef(null)

  function alternaPiattaforma(p) {
    setPiattaforme((attuali) =>
      attuali.includes(p) ? attuali.filter((x) => x !== p) : [...attuali, p],
    )
  }

  function aggiungiSchermate(evento) {
    const nuove = Array.from(evento.target.files ?? []).slice(0, 6)
    setSchermate((vecchie) => [...vecchie, ...nuove].slice(0, 6))
    evento.target.value = ''
  }

  function scegliFile(evento) {
    setFile(evento.target.files?.[0] ?? null)
  }

  function rilasciaFile(evento) {
    evento.preventDefault()
    setStaTrascinando(false)
    const ricevuto = evento.dataTransfer?.files?.[0]
    if (ricevuto) setFile(ricevuto)
  }

  // ── Invio: controlli, caricamenti, inserimento con stato «in attesa» ──
  async function invia(evento) {
    evento.preventDefault()
    setErrore(null)

    try {
      // 1) Controlli lato client (lato server ci pensano RLS e limiti del database)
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
      if (!file) throw new Error('Trascina o scegli il file del progetto.')
      if (file.size > LIMITI.dimensioneMassimaFile) {
        throw new Error('Il file supera il limite di 100 MB.')
      }
      const estensione = (file.name.split('.').pop() ?? '').toLowerCase()
      if (tipo === 'libro' && !['epub', 'pdf', 'txt'].includes(estensione)) {
        throw new Error('Per i libri il file deve essere EPUB, PDF o TXT.')
      }
      if (piattaforme.includes('web') && !file.name.toLowerCase().endsWith('.html')) {
        throw new Error("Per la piattaforma «Web» serve un file .html autonomo (l'archivio zip con più file arriverà più avanti).")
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

      // 3) Carica il file principale
      setStato('Carico il file del progetto…')
      const percorsoFile = await storage.caricaFile(file)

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
          file_path: percorsoFile,
          file_nome: file.name,
          file_dimensione: file.size,
          formati: tipo === 'libro' ? [estensione] : [],
          piattaforme: tipo === 'libro' ? [] : piattaforme,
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
          {/* File principale */}
          <Card>
            <CardIntestazione>
              <CardTitolo className="text-base">1 · Il file</CardTitolo>
            </CardIntestazione>
            <CardContenuto className="space-y-3">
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
                      Massimo 100 MB · gioco/app: qualunque file (o un .html per il Web) ·
                      libro: EPUB, PDF o TXT
                    </p>
                  </>
                )}
              </div>
              <input
                ref={inputFile}
                type="file"
                className="hidden"
                onChange={scegliFile}
                aria-label="Scegli il file del progetto"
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

              {tipo !== 'libro' && (
                <div className="space-y-1.5">
                  <span className="text-sm font-medium">Piattaforme</span>
                  <div className="flex flex-wrap gap-2">
                    {PIATTAFORME.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => alternaPiattaforma(p)}
                        aria-pressed={piattaforme.includes(p)}
                        className={cn(
                          'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                          piattaforme.includes(p)
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-input text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {ETICHETTA_PIATTAFORMA[p]}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    «Web» richiede un file .html autonomo: girerà in un iframe con sandbox.
                  </p>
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
                      onClick={() => setCopertina(null)}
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
                  onChange={(e) => setCopertina(e.target.files?.[0] ?? null)}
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
                  Le immagini vengono compresse in WebP direttamente nel browser (max 2 MB ciascuna).
                </p>
              </div>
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
            <Bottone tipo="submit" dimensione="lg" disabled={staInviando}>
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
              <Copertina progetto={bozza} mostraTitolo={false} className="aspect-[4/3] w-full" />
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
            La copertina generata ha i colori dello slug «{bozza.slug}»: con un'immagine caricata
            usaremo quella.
          </p>
        </aside>
      </div>
    </div>
  )
}
