import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  BookOpen,
  Clock,
  Download,
  Flag,
  Heart,
  Image as IconaImmagine,
  MessageCircle,
  Play,
  Star,
  X,
} from 'lucide-react'
import * as db from '@/lib/db'
import * as storage from '@/lib/storage'
import { markdownSicuro } from '@/lib/markdown'
import { useAuth } from '@/context/AuthContext'
import { Bottone } from '@/components/ui/bottone'
import { Card, CardContenuto, CardIntestazione, CardTitolo } from '@/components/ui/card'
import { BadgeTipo } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import Copertina, { gradientePerSlug } from '@/components/Copertina'
import Avatar from '@/components/Avatar'
import {
  cn,
  formattaDimensione,
  formattaNumero,
  rilevaPiattaforma,
  tempoTrascorso,
  ETICHETTA_PIATTAFORMA,
} from '@/lib/utils'
import { usaTitoloPagina } from '@/lib/hooks'

// ── Pezzetti di interfaccia riutilizzati in questa pagina ───────────────

function Stelle({ voto }) {
  return (
    <div className="flex items-center gap-0.5" role="img" aria-label={`Voto: ${voto} su 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          aria-hidden="true"
          className={cn(
            'size-3.5',
            n <= voto ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/40',
          )}
        />
      ))}
    </div>
  )
}

// Un commento (o una recensione, per i libri) con eventuali risposte
function Commento({ commento }) {
  return (
    <li className="space-y-2">
      <div className="flex items-start gap-3">
        <Avatar persona={commento.autore} />
        <div className="min-w-0 flex-1 rounded-xl border bg-card p-3">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-sm font-medium">{commento.autore?.nome ?? 'Sconosciuto'}</span>
            <span className="text-xs text-muted-foreground">
              · {tempoTrascorso(commento.creato_il)}
            </span>
          </div>
          {commento.voto != null && (
            <div className="mt-1">
              <Stelle voto={commento.voto} />
            </div>
          )}
          <p className="mt-1 text-sm text-foreground/90">{commento.testo}</p>
        </div>
      </div>
      {commento.risposte?.length > 0 && (
        <ul className="ml-11 space-y-2 border-l pl-4">
          {commento.risposte.map((risposta) => (
            <li key={risposta.id} className="flex items-start gap-2">
              <Avatar persona={risposta.autore} className="size-6 text-[9px]" />
              <div className="min-w-0 flex-1 rounded-lg border bg-muted/40 p-2.5">
                <span className="text-xs font-medium">
                  {risposta.autore?.nome ?? 'Sconosciuto'}
                </span>
                <span className="ml-1.5 text-xs text-muted-foreground">
                  · {tempoTrascorso(risposta.creato_il)}
                </span>
                <p className="mt-0.5 text-sm text-foreground/90">{risposta.testo}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}

// Riga «etichetta: valore» della card Dettagli
function RigaDettaglio({ etichetta, valore }) {
  return (
    <div className="flex justify-between gap-2">
      <span className="text-muted-foreground">{etichetta}</span>
      <span className="text-right font-medium">{valore}</span>
    </div>
  )
}

// ── La pagina vera e propria ─────────────────────────────────────────────

export default function Progetto() {
  const { slug } = useParams()
  const [progetto, setProgetto] = useState(undefined) // undefined = sta caricando, null = non trovato
  const [tentativo, setTentativo] = useState(0)

  useEffect(() => {
    let attivo = true
    setProgetto(undefined)
    db.progettoPerSlug(slug)
      .then((p) => {
        if (attivo) setProgetto(p)
      })
      .catch(() => {
        if (attivo) setProgetto(null)
      })
    return () => {
      attivo = false
    }
  }, [slug, tentativo])

  usaTitoloPagina(progetto ? `${progetto.titolo} · FreeHub` : 'FreeHub')

  if (progetto === undefined) {
    // Stato di caricamento: stesse forme della pagina vera
    return (
      <div className="space-y-6">
        <Skeleton className="h-44 w-full rounded-2xl" />
        <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_260px]">
          <div className="space-y-4">
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="h-40 w-full" />
          </div>
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    )
  }

  if (progetto === null) {
    return (
      <div className="py-20 text-center">
        <p className="text-lg font-semibold">Progetto non trovato</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Forse il link è sbagliato o il progetto è stato rimosso.
        </p>
        <Bottone comeFiglio variante="contorno" className="mt-4">
          <Link to="/esplora">
            <ArrowLeft /> Torna a Esplora
          </Link>
        </Bottone>
      </div>
    )
  }

  return <PaginaProgetto key={progetto.id} progetto={progetto} />
}

// Parte interattiva: qui vivono gli stati «demo» (like, Segui) e le azioni vere
function PaginaProgetto({ progetto }) {
  const [seguito, setSeguito] = useState(false)
  const [miPiace, setMiPiace] = useState(false)
  const [avviso, setAvviso] = useState(null)
  const [stoScaricando, setStoScaricando] = useState(false)
  const [segnalaAperto, setSegnalaAperto] = useState(false)
  const [motivoSegnalazione, setMotivoSegnalazione] = useState('')
  const [stoSegnalando, setStoSegnalando] = useState(false)
  const { utente, èModeratore, modalitaDati } = useAuth()
  const piattaformaUtente = rilevaPiattaforma()

  // L'avviso si chiude da solo dopo qualche secondo
  useEffect(() => {
    if (!avviso) return undefined
    const t = setTimeout(() => setAvviso(null), 4500)
    return () => clearTimeout(t)
  }, [avviso])

  const èAutore = utente?.id === progetto.autore_id

  // Scarica il file dal bucket (con Supabase) o mostra il messaggio demo
  async function scaricaFile() {
    if (modalitaDati === 'demo') {
      setAvviso(
        'Demo della Fase 1: il download reale si attiva configurando Supabase (Fase 2, vedi README).',
      )
      return
    }
    try {
      setStoScaricando(true)
      await db.incrementaDownload(progetto.id)
      const url = await storage.urlDownload(progetto.file_path)
      if (!url) throw new Error('file non trovato')
      const link = document.createElement('a')
      link.href = url
      link.download = progetto.file_nome ?? 'file'
      document.body.appendChild(link)
      link.click()
      link.remove()
    } catch (e) {
      setAvviso(`Download non riuscito: ${e.message}`)
    } finally {
      setStoScaricando(false)
    }
  }

  // Invia la segnalazione al database (la gestione con l'AI: Fase 5)
  async function inviaSegnalazione(evento) {
    evento.preventDefault()
    try {
      setStoSegnalando(true)
      await db.inviaSegnalazione({
        target_id: progetto.id,
        motivo: motivoSegnalazione.trim() || 'Segnalazione senza motivo indicato',
        idUtente: utente.id,
      })
      setSegnalaAperto(false)
      setMotivoSegnalazione('')
      setAvviso('Segnalazione inviata: grazie. La moderazione la valuterà.')
    } catch (e) {
      setAvviso(`Segnalazione non inviata: ${e.message}`)
    } finally {
      setStoSegnalando(false)
    }
  }

  const piattaforme = progetto.piattaforme ?? []
  const piattaformaPreferita = piattaforme.includes(piattaformaUtente)
    ? piattaformaUtente
    : piattaforme[0]
  const altrePiattaforme = piattaforme.filter(
    (p) => p !== piattaformaPreferita && p !== 'web',
  )
  const haVersioneWeb = piattaforme.includes('web')
  const èLibro = progetto.tipo === 'libro'

  // Pulsanti principali, che cambiano in base al tipo (tabella delle specifiche)
  function PulsantiPrincipali() {
    if (èLibro) {
      return (
        <div className="flex flex-wrap items-center gap-2">
          <Bottone dimensione="lg" comeFiglio>
            <Link to={`/leggi/${progetto.slug}`}>
              <BookOpen /> Leggi online
            </Link>
          </Bottone>
          {(progetto.formati ?? []).map((formato) => (
            <Bottone
              key={formato}
              variante="contorno"
              dimensione="lg"
              disabled={stoScaricando}
              onClick={scaricaFile}
            >
              <Download /> {stoScaricando ? 'Preparo…' : `Scarica ${formato.toUpperCase()}`}
            </Bottone>
          ))}
        </div>
      )
    }
    return (
      <div className="flex flex-wrap items-center gap-2">
        {piattaformaPreferita && (
          <Bottone dimensione="lg" disabled={stoScaricando} onClick={scaricaFile}>
            <Download />
            {stoScaricando
              ? 'Preparo…'
              : piattaformaPreferita === 'web'
                ? 'Installa'
                : `Installa per ${ETICHETTA_PIATTAFORMA[piattaformaPreferita]}`}
          </Bottone>
        )}
        {altrePiattaforme.map((p) => (
          <Bottone
            key={p}
            variante="contorno"
            dimensione="lg"
            disabled={stoScaricando}
            onClick={scaricaFile}
          >
            <Download /> {ETICHETTA_PIATTAFORMA[p]}
          </Bottone>
        ))}
        {haVersioneWeb && (
          <Bottone variante="secondario" dimensione="lg" comeFiglio>
            <Link to={`/gioca/${progetto.slug}`}>
              <Play /> Gioca nel browser
            </Link>
          </Bottone>
        )}
      </div>
    )
  }

  // Banner di stato, visibile all'autore e ai moderatori per i progetti non approvati
  const mostraBannerStato =
    progetto.stato && progetto.stato !== 'approvato' && (èAutore || èModeratore)

  return (
    <div className="space-y-8">
      {mostraBannerStato && (
        <div
          role="status"
          className={cn(
            'rounded-xl border px-4 py-3 text-sm',
            progetto.stato === 'in_attesa'
              ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
              : 'border-destructive/40 bg-destructive/10 text-destructive',
          )}
        >
          {progetto.stato === 'in_attesa'
            ? '⏳ In attesa di approvazione: visibile solo a te e ai moderatori, finché un moderatore non lo approva da /admin.'
            : '👁 Questo progetto è nascosto dalla moderazione: visibile solo a te e ai moderatori.'}
        </div>
      )}

      {/* ── Testata: copertina, titolo, autore, statistiche, azioni ── */}
      <section className="grid gap-5 sm:grid-cols-[200px_minmax(0,1fr)] sm:items-start">
        <Copertina
          progetto={progetto}
          url={storage.urlPubblico(progetto.cover_path)}
          className="aspect-[4/3] w-full rounded-2xl shadow-lg sm:aspect-square"
        />
        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <BadgeTipo tipo={progetto.tipo} />
            {progetto.versione && (
              <span className="rounded-full border px-2.5 py-0.5 text-xs text-muted-foreground">
                v{progetto.versione}
              </span>
            )}
          </div>
          <h1 className="text-2xl font-bold leading-tight sm:text-3xl">{progetto.titolo}</h1>
          <div className="flex flex-wrap items-center gap-3">
            <Link to={`/u/${progetto.autore?.username ?? ''}`} className="flex items-center gap-2">
              <Avatar persona={progetto.autore} />
              <span className="text-sm text-muted-foreground hover:text-foreground">
                di <strong className="font-medium text-foreground">@{progetto.autore?.username}</strong>
              </span>
            </Link>
            <Bottone
              dimensione="sm"
              variante={seguito ? 'secondario' : 'predefinito'}
              aria-pressed={seguito}
              onClick={() => {
                const diventaSeguito = !seguito
                setSeguito(diventaSeguito)
                if (diventaSeguito) {
                  setAvviso(
                    `Ora segui @${progetto.autore?.username} (demo): i follow veri arrivano nella Fase 3.`,
                  )
                }
              }}
            >
              {seguito ? '✓ Segui già' : '+ Segui'}
            </Bottone>
          </div>

          {/* Statistiche */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Heart className="size-4" aria-hidden="true" /> {formattaNumero(progetto.like_count)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Download className="size-4" aria-hidden="true" />{' '}
              {formattaNumero(progetto.download_count)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MessageCircle className="size-4" aria-hidden="true" />{' '}
              {formattaNumero(progetto.commenti_count)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="size-4" aria-hidden="true" /> aggiornato{' '}
              {tempoTrascorso(progetto.aggiornato_il ?? progetto.creato_il)}
            </span>
          </div>

          <PulsantiPrincipali />
        </div>
      </section>

      {/* ── Corpo: galleria, descrizione, commenti + colonna dettagli ── */}
      <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_260px]">
        <div className="min-w-0 space-y-8">
          {/* Galleria: se i percorsi sono file caricati li mostra, altrimenti
              disegna i segnaposto a gradiente (modalità demo) */}
          {(progetto.immagini ?? []).length > 0 && (
            <section>
              <h2 className="mb-3 text-lg font-semibold">Immagini</h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {progetto.immagini.map((percorso, indice) => {
                  const url = storage.urlPubblico(percorso)
                  return (
                    <figure
                      key={`${percorso}-${indice}`}
                      className={cn(
                        'flex aspect-video items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br text-white',
                        gradientePerSlug(progetto.slug + indice),
                      )}
                    >
                      {url ? (
                        <img src={url} alt="" className="size-full object-cover" />
                      ) : (
                        <IconaImmagine className="size-6 opacity-80" aria-hidden="true" />
                      )}
                      <figcaption className="sr-only">{percorso}</figcaption>
                    </figure>
                  )
                })}
              </div>
            </section>
          )}

          {/* Descrizione: Markdown ripulito con DOMPurify */}
          <section>
            <h2 className="mb-3 text-lg font-semibold">Descrizione</h2>
            <article
              className="prose prose-sm dark:prose-invert max-w-none"
              dangerouslySetInnerHTML={{ __html: markdownSicuro(progetto.descrizione) }}
            />
          </section>

          {/* Commenti (in Fase 1 solo in lettura) */}
          <section>
            <h2 className="mb-3 text-lg font-semibold">
              {èLibro ? 'Recensioni' : 'Commenti'} ({progetto.commenti_count})
            </h2>
            <div className="rounded-xl border border-dashed bg-muted/30 p-3 text-sm text-muted-foreground">
              Scrivere {èLibro ? 'recensioni' : 'commenti'} richiede l'account: arriva nella{' '}
              <strong>Fase 2</strong>, i commenti attivi nella <strong>Fase 3</strong>.
            </div>
            {progetto.commenti?.length > 0 && (
              <ul className="mt-4 space-y-4">
                {progetto.commenti.map((commento) => (
                  <Commento key={commento.id} commento={commento} />
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Colonna laterale: dettagli, piattaforme, tag, segnalazione */}
        <aside className="space-y-4">
          <Card>
            <CardIntestazione className="p-4 pb-2">
              <CardTitolo className="text-base">Dettagli</CardTitolo>
            </CardIntestazione>
            <CardContenuto className="space-y-2 p-4 pt-0 text-sm">
              {progetto.versione && <RigaDettaglio etichetta="Versione" valore={progetto.versione} />}
              {progetto.licenza && <RigaDettaglio etichetta="Licenza" valore={progetto.licenza} />}
              {èLibro && progetto.autore_libro && (
                <RigaDettaglio etichetta="Autore del libro" valore={progetto.autore_libro} />
              )}
              {èLibro && progetto.lingua && <RigaDettaglio etichetta="Lingua" valore={progetto.lingua} />}
              {progetto.file_dimensione && (
                <RigaDettaglio
                  etichetta="Dimensione"
                  valore={formattaDimensione(progetto.file_dimensione)}
                />
              )}
              <RigaDettaglio etichetta="Pubblicato" valore={tempoTrascorso(progetto.creato_il)} />
            </CardContenuto>
          </Card>

          {piattaforme.length > 0 && (
            <Card>
              <CardIntestazione className="p-4 pb-2">
                <CardTitolo className="text-base">Piattaforme</CardTitolo>
              </CardIntestazione>
              <CardContenuto className="flex flex-wrap gap-2 p-4 pt-0">
                {piattaforme.map((p) => (
                  <span
                    key={p}
                    className="rounded-md border px-2 py-1 text-xs text-muted-foreground"
                  >
                    {ETICHETTA_PIATTAFORMA[p] ?? p}
                  </span>
                ))}
              </CardContenuto>
            </Card>
          )}

          {(progetto.tag ?? []).length > 0 && (
            <Card>
              <CardIntestazione className="p-4 pb-2">
                <CardTitolo className="text-base">Tag</CardTitolo>
              </CardIntestazione>
              <CardContenuto className="flex flex-wrap gap-2 p-4 pt-0">
                {progetto.tag.map((t) => (
                  <span
                    key={t}
                    className="rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground"
                  >
                    {t}
                  </span>
                ))}
              </CardContenuto>
            </Card>
          )}

          <Bottone
            variante="fantasma"
            dimensione="sm"
            className="text-muted-foreground"
            onClick={() => {
              if (modalitaDati === 'demo') {
                setAvviso(
                  'Grazie per la segnalazione (demo): con Supabase configurato viene registrata nel database.',
                )
              } else if (!utente) {
                setAvviso('Per segnalare serve un account: accedi dal menu in alto.')
              } else {
                setSegnalaAperto(true)
              }
            }}
          >
            <Flag /> Segnala
          </Bottone>
        </aside>
      </div>

      {/* Pulsante «mi piace» flottante accanto all'header (demo, senza persistenza) */}
      <div className="fixed right-4 top-16 z-30 hidden md:block">
        <Bottone
          variante="contorno"
          dimensione="sm"
          aria-pressed={miPiace}
          aria-label="Metti mi piace"
          onClick={() => setMiPiace((v) => !v)}
        >
          <Heart className={cn('size-4', miPiace && 'fill-rose-500 text-rose-500')} />
          {formattaNumero(progetto.like_count + (miPiace ? 1 : 0))}
        </Bottone>
      </div>

      {/* Modulo di segnalazione (richiede l'account) */}
      {segnalaAperto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Segnala il progetto"
          onClick={() => setSegnalaAperto(false)}
        >
          <Card className="w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <CardIntestazione>
              <CardTitolo className="text-base">Segnala «{progetto.titolo}»</CardTitolo>
            </CardIntestazione>
            <CardContenuto>
              <form onSubmit={inviaSegnalazione} className="space-y-3">
                <textarea
                  value={motivoSegnalazione}
                  onChange={(e) => setMotivoSegnalazione(e.target.value)}
                  rows={3}
                  placeholder="Che problema hai trovato? (spam, contenuti inappropriati, file pericoloso…)"
                  className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  required
                  aria-label="Motivo della segnalazione"
                />
                <div className="flex justify-end gap-2">
                  <Bottone
                    tipo="button"
                    variante="fantasma"
                    dimensione="sm"
                    onClick={() => setSegnalaAperto(false)}
                  >
                    Annulla
                  </Bottone>
                  <Bottone tipo="submit" dimensione="sm" disabled={stoSegnalando}>
                    <Flag /> {stoSegnalando ? 'Invio…' : 'Invia segnalazione'}
                  </Bottone>
                </div>
              </form>
            </CardContenuto>
          </Card>
        </div>
      )}

      {/* Avviso «demo»: appare in basso e si chiude da solo */}
      {avviso && (
        <div
          role="status"
          className="fixed inset-x-4 bottom-20 z-50 mx-auto max-w-md rounded-lg border bg-card p-3 text-sm shadow-lg md:bottom-6"
        >
          <div className="flex items-start gap-2">
            <p className="flex-1">{avviso}</p>
            <button
              type="button"
              onClick={() => setAvviso(null)}
              aria-label="Chiudi avviso"
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
