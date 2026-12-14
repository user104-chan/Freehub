import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  BookOpen,
  BookmarkPlus,
  Check,
  ChevronDown,
  Download,
  Flag,
  Heart,
  Image as IconaImmagine,
  Play,
  Reply,
  Share2,
  Star,
  Trash2,
  UserRoundPlus,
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
import Copertina from '@/components/Copertina'
import Avatar from '@/components/Avatar'
import CardProgetto from '@/components/CardProgetto'
import {
  cn,
  formattaDimensione,
  formattaNumero,
  filePerPiattaforma,
  rilevaPiattaforma,
  tempoTrascorso,
  ETICHETTA_PIATTAFORMA,
} from '@/lib/utils'
import { useTitoloPagina } from '@/lib/hooks'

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

// Le stelle cliccabili per dare un voto (1–5) alle recensioni dei libri
function SelettoreStelle({ valore, onChange }) {
  return (
    <div className="flex items-center gap-0.5" role="radiogroup" aria-label="Il tuo voto in stelle">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={valore === n}
          aria-label={`${n} ${n === 1 ? 'stella' : 'stelle'}`}
          onClick={() => onChange(valore === n ? 0 : n)}
          className="rounded p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Star
            aria-hidden="true"
            className={cn(
              'size-5 transition-colors',
              n <= valore ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/40',
            )}
          />
        </button>
      ))}
    </div>
  )
}

// Un commento (o una recensione, per i libri) con eventuali risposte.
// Le azioni (rispondi / elimina) arrivano dalla pagina, che ha i dati dell'account.
function Commento({ commento, utente, èModeratore, suRispondi, rispostaAperta, moduloRisposta, suElimina, suSegnala, likeMio, contaLike, suToggleLike }) {
  const puòEliminare = Boolean(
    utente && (commento.autore?.id === utente.id || èModeratore),
  )

  // I pulsanti piccoli «Rispondi / Elimina / Mi piace / Segnala», mostrati solo se servono
  const Azioni = () => {
    if (!suRispondi && !puòEliminare && !suToggleLike && !suSegnala) return null
    const possoSegnalare = Boolean(suSegnala && commento.autore?.id !== utente?.id)
    return (
      <span className="ml-auto flex items-center gap-1">
        {possoSegnalare && (
          <button
            type="button"
            onClick={() => suSegnala('commento', commento.id)}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
            aria-label="Segnala questo commento"
          >
            <Flag className="size-3.5" aria-hidden="true" /> Segnala
          </button>
        )}
        {suToggleLike && (
          <button
            type="button"
            onClick={suToggleLike}
            className={cn(
              'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs transition',
              likeMio ? 'text-rose-500 hover:bg-rose-50/50' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
            )}
          >
            <Heart className="size-3.5" aria-hidden="true" />
            {likeMio ? 'Ti piace' : 'Mi piace'}
          </button>
        )}
        {suRispondi && (
          <button
            type="button"
            onClick={suRispondi}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <Reply className="size-3.5" aria-hidden="true" /> Rispondi
          </button>
        )}
        {puòEliminare && (
          <button
            type="button"
            onClick={() => suElimina(commento.id)}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            aria-label="Elimina questo commento"
          >
            <Trash2 className="size-3.5" aria-hidden="true" /> Elimina
          </button>
        )}
      </span>
    )
  }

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
            <Azioni />
          </div>
          {commento.voto != null && (
            <div className="mt-1">
              <Stelle voto={commento.voto} />
            </div>
          )}
          <p className="mt-1 text-sm text-foreground/90">
            {testoConMenzioni(commento.testo)}
          </p>
          {contaLike > 0 && (
            <div className="mt-1 flex items-center gap-1 text-[10px] text-muted-foreground">
              <Heart className="size-3.5 fill-rose-500 text-rose-500" aria-hidden="true" />
              <span>{contaLike}</span>
            </div>
          )}
        </div>
      </div>

      {/* Il form per rispondere, aperto solo su questo commento */}
      {rispostaAperta && moduloRisposta}

      {commento.risposte?.length > 0 && (
        <ul className="ml-11 space-y-2 border-l pl-4">
          {commento.risposte.map((risposta) => {
            const siEliminaRisposta = Boolean(
              utente && (risposta.autore?.id === utente.id || èModeratore),
            )
            return (
              <li key={risposta.id} className="flex items-start gap-2">
                <Avatar persona={risposta.autore} className="size-6 text-[9px]" />
                <div className="min-w-0 flex-1 rounded-lg border bg-muted/40 p-2.5">
                  <div className="flex flex-wrap items-center gap-x-1.5">
                    <span className="text-xs font-medium">
                      {risposta.autore?.nome ?? 'Sconosciuto'}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      · {tempoTrascorso(risposta.creato_il)}
                    </span>
                    {siEliminaRisposta && (
                      <button
                        type="button"
                        onClick={() => suElimina(risposta.id)}
                        className="ml-auto inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        aria-label="Elimina questa risposta"
                      >
                        <Trash2 className="size-3" aria-hidden="true" /> Elimina
                      </button>
                    )}
                    {suSegnala && risposta.autore?.id !== utente?.id && !siEliminaRisposta && (
                      <button
                        type="button"
                        onClick={() => suSegnala('commento', risposta.id)}
                        className="ml-auto inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
                        aria-label="Segnala questa risposta"
                      >
                        <Flag className="size-3" aria-hidden="true" /> Segnala
                      </button>
                    )}
                  </div>
                  <p className="mt-0.5 text-sm text-foreground/90">
                    {testoConMenzioni(risposta.testo)}
                  </p>
                </div>
              </li>
            )
          })}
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

// Converte @username in link cliccabili verso il profilo
function testoConMenzioni(testo) {
  const parti = String(testo ?? '').split(/(@[a-z0-9_-]{3,24})/gi)
  return parti.map((parte, indice) => {
    const match = parte.match(/^@([a-z0-9_-]{3,24})$/i)
    if (match) {
      return (
        <Link
          key={indice}
          to={`/u/${match[1]}`}
          className="text-link underline underline-offset-2 hover:italic"
        >
          {parte}
        </Link>
      )
    }
    return <span key={indice}>{parte}</span>
  })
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

  const descrizioneSeo = progetto?.descrizione
    ?.replace(/[#*_`>[\]()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300)
  const tipoSchema = progetto?.tipo === 'libro' ? 'Book' : progetto?.tipo === 'app' ? 'SoftwareApplication' : 'VideoGame'
  const schemaProgetto = progetto?.stato === 'approvato' ? {
    '@context': 'https://schema.org',
    '@type': tipoSchema,
    name: progetto.titolo,
    description: descrizioneSeo || `Scopri ${progetto.titolo} su FreeHub.`,
    url: `${window.location.origin}/p/${encodeURIComponent(progetto.slug)}`,
    image: storage.urlPubblico(progetto.cover_path) || undefined,
    creator: progetto.autore?.nome ? { '@type': 'Person', name: progetto.autore.nome } : undefined,
    datePublished: progetto.creato_il ? new Date(progetto.creato_il).toISOString() : undefined,
    ...(progetto.tipo === 'libro' && progetto.autore_libro ? { author: { '@type': 'Person', name: progetto.autore_libro } } : {}),
    ...(progetto.tipo === 'app' ? { applicationCategory: 'Application', operatingSystem: (progetto.piattaforme ?? []).join(', ') || 'Web' } : {}),
    ...(progetto.tipo !== 'libro' ? { offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' } } : {}),
  } : undefined
  useTitoloPagina(progetto ? `${progetto.titolo} · FreeHub` : 'FreeHub', {
    descrizione: progetto ? (descrizioneSeo || `Scopri ${progetto.titolo}, un progetto indipendente su FreeHub.`) : undefined,
    immagine: progetto ? storage.urlPubblico(progetto.cover_path) : undefined,
    tipoSocial: progetto ? 'article' : undefined,
    schema: schemaProgetto,
  })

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
        <div className="mt-4 flex items-center justify-center gap-2">
          <Bottone variante="contorno" onClick={() => setTentativo((t) => t + 1)}>
            Riprova
          </Bottone>
          <Bottone comeFiglio variante="contorno">
            <Link to="/esplora">
              Torna a Esplora
            </Link>
          </Bottone>
        </div>
      </div>
    )
  }

  return <PaginaProgetto key={progetto.id} progetto={progetto} />
}

// Parte interattiva: like e Segui veri, commenti con risposte e recensioni
function PaginaProgetto({ progetto }) {
  const [miPiaceDb, setMiPiaceDb] = useState(false) // il like vero, dal database
  const [seguitoDb, setSeguitoDb] = useState(false) // seguo già l'autore?
  const [statoLettura, setStatoLettura] = useState(null)
  const [stoSalvandoLibreria, setStoSalvandoLibreria] = useState(false)
  const [commenti, setCommenti] = useState(progetto.commenti ?? []) // albero dei commenti
  const [ordineCommenti, setOrdineCommenti] = useState('utili')
  const [deltaCommenti, setDeltaCommenti] = useState(0) // scritti/eliminati in questa visita
  const [testoCommento, setTestoCommento] = useState('')
  const [voto, setVoto] = useState(0) // recensione: 0 = nessun voto dato
  const [rispostaA, setRispostaA] = useState(null) // id del commento a cui stai rispondendo
  const [testoRisposta, setTestoRisposta] = useState('')
  const [attendoCommento, setAttendoCommento] = useState(false)
  const [pausaCommenti, setPausaCommenti] = useState(0) // secondi rimasti (1 commento al minuto)
  const [avviso, setAvviso] = useState(null)
  const [stoScaricando, setStoScaricando] = useState(false)
  const [segnalaAperto, setSegnalaAperto] = useState(false)
  const [targetSegnalazione, setTargetSegnalazione] = useState({ tipo: 'progetto', id: null }) // progetto | commento
  const [motivoSegnalazione, setMotivoSegnalazione] = useState('')
  const [stoSegnalando, setStoSegnalando] = useState(false)
  const [progettiCorrelati, setProgettiCorrelati] = useState([])
  const [linkCopiato, setLinkCopiato] = useState(false)
  const [likeCommenti, setLikeCommenti] = useState({}) // comment_id -> {miPiace, conteggio}
  const { utente, èModeratore, modalitaDati } = useAuth()
  const piattaformaUtente = rilevaPiattaforma()

  // L'avviso si chiude da solo dopo qualche secondo
  useEffect(() => {
    if (!avviso) return undefined
    const t = setTimeout(() => setAvviso(null), 4500)
    return () => clearTimeout(t)
  }, [avviso])

  // Carica lo stato dei like sui commenti per l'utente corrente
  useEffect(() => {
    if (!utente || !commenti.length) return
    let attivo = true
    const commentIds = commenti.filter((c) => !c.parent_id).map((c) => c.id)
    Promise.all(
      commentIds.map((id) =>
        db.likeMioCommento(id, utente.id).then((miPiace) => ({ id, miPiace })),
      ),
    )
      .then((risultati) => {
        if (!attivo) return
        const map = {}
        for (const r of risultati) map[r.id] = r.miPiace
        setLikeCommenti(map)
      })
      .catch(() => {})
    return () => {
      attivo = false
    }
  }, [commenti, utente])

  const èAutore = utente?.id === progetto.autore_id
  const valutazioni = commenti.filter((commento) => Number.isFinite(commento.voto))
  const mediaVoti = valutazioni.length
    ? valutazioni.reduce((somma, commento) => somma + commento.voto, 0) / valutazioni.length
    : null
  const conteggiVoti = [5, 4, 3, 2, 1].map((stelle) => ({
    stelle,
    conteggio: valutazioni.filter((commento) => commento.voto === stelle).length,
  }))

  useEffect(() => {
    let attivo = true
    db.elencoProgetti()
      .then((lista) => {
        if (!attivo) return
        const delloStessoAutore = lista.filter((voce) => voce.id !== progetto.id && voce.autore_id === progetto.autore_id)
        const tagProgetto = new Set(progetto.tag ?? [])
        const simili = lista.filter((voce) => voce.id !== progetto.id && voce.autore_id !== progetto.autore_id && (voce.tag ?? []).some((tag) => tagProgetto.has(tag)))
        setProgettiCorrelati([...delloStessoAutore.slice(0, 5), ...simili.slice(0, 6)])
      })
      .catch(() => {})
    return () => { attivo = false }
  }, [progetto.id, progetto.autore_id, progetto.tag])

  // All'apertura: il progetto piace già? E seguo già l'autore?
  useEffect(() => {
    if (!utente) return undefined
    let attivo = true
    db.likeMio(progetto.id, utente.id)
      .then((v) => {
        if (attivo) {
          setMiPiaceDb(v)
        }
      })
      .catch(() => {})
    if (progetto.autore_id && !èAutore) {
      db.statisticheSeguito(progetto.autore_id, utente.id)
        .then((s) => {
          if (attivo) setSeguitoDb(s.seguitoDaMe)
        })
        .catch(() => {})
    }
    if (progetto.tipo === 'libro') {
      db.leggiLettura(progetto.id, utente.id)
        .then((lettura) => { if (attivo) setStatoLettura(lettura?.stato ?? null) })
        .catch(() => {})
    }
    return () => {
      attivo = false
    }
  }, [progetto.id, progetto.autore_id, progetto.tipo, èAutore, utente])

  // (Fase 6) Registra la «vista» per il feed «Per te»: il feed impara da ciò
  // che apri. Il ref evita di contarla due volte col doppio montaggio in sviluppo.
  const vistaRegistrata = useRef('')
  useEffect(() => {
    if (!utente || !progetto.id) return
    const chiave = `${utente.id}:${progetto.id}`
    if (vistaRegistrata.current === chiave) return
    vistaRegistrata.current = chiave
    db.registraInterazione(progetto.id, utente.id, 'vista', {
      tipo: progetto.tipo,
      tag: progetto.tag ?? [],
    }).catch(() => {}) // se fallisce, la pagina prosegue senza problemi
  }, [utente, progetto.id, progetto.tipo, progetto.tag])

  // Il conto alla rovescia del limite «un commento al minuto»
  useEffect(() => {
    if (pausaCommenti <= 0) return undefined
    const t = setInterval(() => setPausaCommenti((s) => Math.max(0, s - 1)), 1000)
    return () => clearInterval(t)
  }, [pausaCommenti])

  // Contatore commenti mostrato: quello del database ± i commenti scritti in questa pagina
  const conteggioCommenti = (progetto.commenti_count ?? 0) + deltaCommenti

  // Like vero: alterna e tiene aggiornato il cuore
  async function togglLike() {
    if (modalitaDati === 'demo') {
      setMiPiaceDb((valore) => !valore)
      return
    }
    if (!utente) {
      setAvviso('Per mettere «mi piace» serve un account: accedi dal menu in alto.')
      return
    }
    try {
      const nuovo = await db.cambiaLike(progetto.id, utente.id)
      setMiPiaceDb(nuovo)
    } catch (e) {
      setAvviso(e.message)
    }
  }

  // Like su un commento
  async function togglLikeCommento(idCommento) {
    if (modalitaDati === 'demo') {
      setLikeCommenti((vecchi) => {
        const attuale = vecchi[idCommento] ?? { miPiace: false, conteggio: 0 }
        return { ...vecchi, [idCommento]: { miPiace: !attuale.miPiace, conteggio: attuale.miPiace ? attuale.conteggio - 1 : attuale.conteggio + 1 } }
      })
      return
    }
    if (!utente) {
      setAvviso('Per mettere «mi piace» serve un account: accedi dal menu in alto.')
      return
    }
    try {
      const nuovo = await db.cambiaLikeCommento(idCommento, utente.id)
      // Ricarica il conteggio like per questo commento
      const conteggio = await db.contaLikeCommento(idCommento)
      setLikeCommenti((vecchi) => ({
        ...vecchi,
        [idCommento]: { miPiace: nuovo, conteggio },
      }))
    } catch (e) {
      setAvviso(e.message)
    }
  }

  // Segui vero: alterna il follow dell'autore di questo progetto
  async function togglSegui() {
    if (modalitaDati === 'demo') {
      setSeguitoDb((valore) => !valore)
      return
    }
    if (!utente) {
      setAvviso('Per seguire un creatore serve un account: accedi dal menu in alto.')
      return
    }
    if (èAutore) return
    try {
      const nuovo = await db.cambiaSegui(progetto.autore_id, utente.id)
      setSeguitoDb(nuovo)
      setAvviso(
        nuovo
          ? `Ora segui @${progetto.autore?.username}: i suoi nuovi progetti compariranno nella home.`
          : `Non segui più @${progetto.autore?.username}.`,
      )
    } catch (e) {
      setAvviso(e.message)
    }
  }

  async function salvaPerDopo() {
    if (!utente) {
      setAvviso('Accedi per salvare questo libro nella tua libreria.')
      return
    }
    try {
      setStoSalvandoLibreria(true)
      await db.impostaStatoLettura(progetto.id, utente.id, 'da_leggere')
      setStatoLettura('da_leggere')
      setAvviso('Libro aggiunto alla tua libreria: lo trovi in «Da leggere».')
    } catch (e) {
      setAvviso(`Salvataggio non riuscito: ${e.message}`)
    } finally {
      setStoSalvandoLibreria(false)
    }
  }

  // Pubblica un commento o una risposta; per i libri, in cima, anche il voto a stelle
  async function inviaCommento(evento, parentId = null) {
    evento.preventDefault()
    const testo = (parentId ? testoRisposta : testoCommento).trim()
    if (!testo || !utente) return
    try {
      setAttendoCommento(true)
      const nuovo = await db.pubblicaCommento({
        progettoId: progetto.id,
        testo,
        parentId,
        voto: èLibro && !parentId ? voto || null : null,
        idUtente: utente.id,
      })

      // Il filtro AI può nascondere subito il commento (rischio alto): non
      // compare nella lista, sarà un moderatore a decidere da /admin.
      if (nuovo.nascosto) {
        setAvviso(
          'Il filtro AI ha nascosto il tuo commento per un controllo: un moderatore lo esaminerà a breve.',
        )
        if (parentId) {
          setRispostaA(null)
          setTestoRisposta('')
        } else {
          setTestoCommento('')
          setVoto(0)
        }
        return
      }

      setCommenti((lista) =>
        parentId
          ? lista.map((c) =>
              c.id === parentId ? { ...c, risposte: [...(c.risposte ?? []), nuovo] } : c,
            )
          : [...lista, nuovo],
      )
      setDeltaCommenti((d) => d + 1)
      if (parentId) {
        setRispostaA(null)
        setTestoRisposta('')
      } else {
        setTestoCommento('')
        setVoto(0)
        setPausaCommenti(60) // limite: un commento al minuto
      }
    } catch (e) {
      setAvviso(`Commento non inviato: ${e.message}`)
    } finally {
      setAttendoCommento(false)
    }
  }

  // Elimina un commento (o una risposta) e lo toglie dall'albero locale
  async function cancellaCommento(id) {
    if (!window.confirm('Eliminare definitivamente questo commento?')) return
    const bersaglio = commenti.find((c) => c.id === id)
    const tolti = 1 + (bersaglio?.risposte?.length ?? 0) // le risposte spariscono insieme
    try {
      await db.eliminaCommento(id)
      setCommenti((lista) =>
        lista
          .filter((c) => c.id !== id)
          .map((c) => {
            const rimaste = (c.risposte ?? []).filter((r) => r.id !== id)
            return rimaste.length === (c.risposte ?? []).length ? c : { ...c, risposte: rimaste }
          }),
      )
      setDeltaCommenti((d) => d - tolti)
    } catch (e) {
      setAvviso(`Eliminazione non riuscita: ${e.message}`)
    }
  }

  // Scarica il file dal bucket (con Supabase) o mostra il messaggio demo
  async function scaricaFile(piattaforma = null) {
    if (modalitaDati === 'demo') {
      setAvviso('Il download non è disponibile: il backend non è configurato.')
      return
    }
    // Il file della piattaforma scelta. Per i libri e per i progetti vecchi
    // (un file unico) si usa il file_path principale.
    const riga = piattaforma ? filePerPiattaforma(progetto, piattaforma) : null
    const percorso = riga?.file_path ?? progetto.file_path
    const nomeFile = riga?.file_nome ?? progetto.file_nome
    // I progetti d'esempio del catalogo non hanno un file: lo diciamo chiaramente
    if (!percorso) {
      setAvviso('Questo progetto non ha un file da scaricare.')
      return
    }
    try {
      setStoScaricando(true)
      await db.incrementaDownload(progetto.id)
      // (Fase 6) il download è il segnale più forte per il feed «Per te»
      db.registraInterazione(progetto.id, utente?.id, 'download', {
        tipo: progetto.tipo,
        tag: progetto.tag ?? [],
      }).catch(() => {})
      const url = await storage.urlDownload(percorso)
      if (!url) throw new Error('file non trovato')
      const link = document.createElement('a')
      link.href = url
      link.download = nomeFile ?? 'file'
      document.body.appendChild(link)
      link.click()
      link.remove()
      // iOS: Apple non permette di installare direttamente dal browser
      if (piattaforma === 'ios') {
        setAvviso(
          'Il file .ipa non si installa dal browser: apri il file scaricato con Xcode o con TestFlight.',
        )
      }
    } catch (e) {
      setAvviso(`Download non riuscito: ${e.message}`)
    } finally {
      setStoScaricando(false)
    }
  }

  // Apre il modulo di segnalazione per un progetto o per un commento.
  // Richiede l'account, come per il progetto (il bottone resta visibile anche
  // senza: al click si spiega che serve accedere).
  function apriSegnalazione(tipo, id) {
    if (modalitaDati === 'demo') {
      setAvviso(
        'Grazie per la segnalazione (demo): con Supabase configurato viene registrata nel database.',
      )
      return
    }
    if (!utente) {
      setAvviso('Per segnalare serve un account: accedi dal menu in alto.')
      return
    }
    setTargetSegnalazione({ tipo, id })
    setMotivoSegnalazione('')
    setSegnalaAperto(true)
  }

  // Invia la segnalazione al database (la gestione con l'AI: Fase 5)
  async function inviaSegnalazione(evento) {
    evento.preventDefault()
    try {
      setStoSegnalando(true)
      await db.inviaSegnalazione({
        target_tipo: targetSegnalazione.tipo,
        target_id: targetSegnalazione.id,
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
  // Piattaforme che hanno davvero un file scaricabile. I progetti vecchi
  // hanno un file unico (file_path), valevole per tutte le piattaforme
  // dichiarate: filePerPiattaforma fa il ripiego per noi.
  const piattaformeConFile = piattaforme.filter(
    (p) => p === 'web' || filePerPiattaforma(progetto, p) !== null,
  )
  // Il pulsante principale: il file per il sistema dell'utente; se non c'è,
  // il primo file disponibile (Web solo se è l'unico)
  const piattaformaPreferita = piattaformeConFile.includes(piattaformaUtente)
    ? piattaformaUtente
    : (piattaformeConFile.find((p) => p !== 'web') ?? piattaformeConFile[0])
  const altrePiattaforme = piattaformeConFile.filter(
    (p) => p !== piattaformaPreferita && p !== 'web',
  )
  const haVersioneWeb = piattaformeConFile.includes('web')
  const sistemaSenzaFile =
    piattaformaUtente !== 'web' && !piattaformeConFile.includes(piattaformaUtente)
  const èLibro = progetto.tipo === 'libro'
  const èGioco = progetto.tipo === 'gioco'

  async function condividi() {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setLinkCopiato(true)
      setAvviso('Link copiato. Condividilo con chi vuoi!')
      window.setTimeout(() => setLinkCopiato(false), 1800)
    } catch {
      setAvviso('Copia il link dalla barra degli indirizzi per condividere questo progetto.')
    }
  }

  // Pulsanti principali, che cambiano in base al tipo (tabella delle specifiche)
  function PulsantiPrincipali() {
    if (èLibro) {
      return (
        <div className="flex flex-wrap items-center gap-2">
          <Bottone dimensione="lg" comeFiglio className="h-12 rounded-full bg-[#01875F] px-7 text-white hover:bg-[#006b49]">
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
              onClick={() => scaricaFile()}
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
          piattaformaPreferita === 'web' ? (
            <Bottone dimensione="lg" comeFiglio className="h-12 rounded-full bg-[#01875F] px-7 text-white hover:bg-[#006b49]">
              <Link to={`/gioca/${progetto.slug}`}><Play /> Gioca</Link>
            </Bottone>
          ) : (
            <Bottone dimensione="lg" disabled={stoScaricando} onClick={() => scaricaFile(piattaformaPreferita)} className="h-12 rounded-full bg-[#01875F] px-7 text-white hover:bg-[#006b49]">
              <Download />
              {stoScaricando ? 'Preparo…' : `Installa per ${ETICHETTA_PIATTAFORMA[piattaformaPreferita]}`}
            </Bottone>
          )
        )}
        {altrePiattaforme.map((p) => (
          <Bottone
            key={p}
            variante="contorno"
            dimensione="lg"
            disabled={stoScaricando}
            onClick={() => scaricaFile(p)}
          >
            <Download /> {stoScaricando ? 'Preparo…' : ETICHETTA_PIATTAFORMA[p]}
          </Bottone>
        ))}
        {haVersioneWeb && (
          <Bottone variante="secondario" dimensione="lg" comeFiglio>
            <Link to={`/gioca/${progetto.slug}`}>
              <Play /> Gioca nel browser
            </Link>
          </Bottone>
        )}
        {sistemaSenzaFile && (
          <p className="w-full text-xs text-muted-foreground">
            Non c'è ancora un file per {ETICHETTA_PIATTAFORMA[piattaformaUtente]}: qui sopra trovi
            quelli disponibili.
          </p>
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
          className="aspect-square w-full rounded-3xl shadow-lg"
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
                {progetto.autore?.verificato && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-500 px-2 py-0.5 text-xs text-white ml-1">
                    <span className="text-[10px]">✓</span> Verificato
                  </span>
                )}
              </span>
            </Link>
            {!èAutore && (
              <Bottone
                dimensione="sm"
                variante={seguitoDb ? 'secondario' : 'predefinito'}
                className={cn('rounded-full px-5', seguitoDb ? 'bg-muted text-foreground' : 'bg-foreground text-background hover:bg-foreground/85')}
                aria-pressed={seguitoDb}
                onClick={togglSegui}
              >
                <UserRoundPlus /> {seguitoDb ? 'Seguito' : 'Segui'}
              </Bottone>
            )}
          </div>

          {/* Statistiche */}
          <div className="flex flex-wrap items-stretch divide-x divide-border border-y py-3 text-center">
            {mediaVoti !== null && <div className="min-w-[76px] px-3 first:pl-0">
              <span className="flex items-center justify-center gap-1 text-sm font-semibold"><Star className="size-4 fill-amber-400 text-amber-400" />{mediaVoti.toFixed(1)}</span>
              <span className="mt-1 block text-[11px] text-muted-foreground">{formattaNumero(valutazioni.length)} recensioni</span>
            </div>}
            <div className="min-w-[76px] px-3">
              <span className="block text-sm font-semibold">{formattaNumero(progetto.download_count)}</span>
              <span className="mt-1 block text-[11px] text-muted-foreground">download</span>
            </div>
            <div className="min-w-[76px] px-3">
              <span className="block text-sm font-semibold">{formattaDimensione(progetto.file_dimensione ?? 0)}</span>
              <span className="mt-1 block text-[11px] text-muted-foreground">dimensione</span>
            </div>
            <div className="min-w-[76px] px-3">
              <span className="block text-sm font-semibold">{formattaNumero(conteggioCommenti)}</span>
              <span className="mt-1 block text-[11px] text-muted-foreground">commenti</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <PulsantiPrincipali />
            {èLibro && <Bottone variante="contorno" dimensione="lg" aria-pressed={Boolean(statoLettura)} disabled={stoSalvandoLibreria} onClick={salvaPerDopo} className="rounded-full" aria-label={statoLettura ? `Nel tuo elenco: ${statoLettura.replace('_', ' ')}` : 'Salva il libro per dopo'}>
              <BookmarkPlus /> {stoSalvandoLibreria ? 'Salvo…' : statoLettura ? `In libreria · ${{ da_leggere: 'Da leggere', in_corso: 'In lettura', terminato: 'Completato' }[statoLettura] ?? ''}` : 'Salva per dopo'}
            </Bottone>}
            <Bottone variante="contorno" dimensione="lg" aria-pressed={miPiaceDb} onClick={togglLike} className="rounded-full" aria-label={miPiaceDb ? 'Rimuovi dai preferiti' : 'Aggiungi ai preferiti'}>
              <Heart className={cn(miPiaceDb && 'fill-rose-500 text-rose-500')} /> Preferiti
            </Bottone>
            <div className="flex flex-wrap items-center gap-2">
              <Bottone
                variante="contorno"
                dimensione="lg"
                onClick={condividi}
                className="rounded-full"
                aria-label="Copia link progetto"
              >
                {linkCopiato ? <Check /> : <Share2 />}
                {linkCopiato ? 'Copiato' : 'Link'}
              </Bottone>
              <Bottone
                variante="contorno"
                dimensione="lg"
                onClick={() => {
                  const url = `https://wa.me/?text=${encodeURIComponent(`Scopri «${progetto.titolo}» su FreeHub ${window.location.href}`)}`
                  window.open(url, '_blank')
                }}
                className="rounded-full"
                aria-label="Condividi su WhatsApp"
              >
                <span className="text-xl">📱</span> WhatsApp
              </Bottone>
              <Bottone
                variante="contorno"
                dimensione="lg"
                onClick={() => {
                  const url = `https://t.me/share/url?url=${encodeURIComponent(window.location.href)}&text=${encodeURIComponent(`Scopri «${progetto.titolo}» su FreeHub`)}`
                  window.open(url, '_blank')
                }}
                className="rounded-full"
                aria-label="Condividi su Telegram"
              >
                <span className="text-xl">✈️</span> Telegram
              </Bottone>
              <Bottone
                variante="contorno"
                dimensione="lg"
                onClick={() => {
                  const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(`Scopri «${progetto.titolo}» su FreeHub`)}&url=${encodeURIComponent(window.location.href)}`
                  window.open(url, '_blank')
                }}
                className="rounded-full"
                aria-label="Condividi su X"
              >
                <span className="text-xl">𝕏</span> X
              </Bottone>
            </div>
          </div>
        </div>
      </section>

      {/* ── Corpo: galleria, descrizione, commenti + colonna dettagli ── */}
      <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_260px]">
        <div className="min-w-0 space-y-8">
          {/* Galleria: mostra solo immagini caricate dall'autore. */}
          {(progetto.immagini ?? []).length > 0 && (
            <section>
              <h2 className="mb-3 text-lg font-semibold">Immagini</h2>
              <div className="no-scrollbar flex snap-x gap-3 overflow-x-auto pb-2">
                {progetto.immagini.map((percorso, indice) => {
                  const url = storage.urlPubblico(percorso)
                  return (
                    <figure
                      key={`${percorso}-${indice}`}
                      className="flex aspect-video w-[78%] shrink-0 snap-start items-center justify-center overflow-hidden rounded-xl bg-muted text-muted-foreground sm:w-[48%] lg:w-[32%]"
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
          <section className="rounded-2xl border bg-card p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">Informazioni su {èLibro ? 'questo libro' : èGioco ? 'questo gioco' : 'questa app'}</h2>
                <p className="mt-1 text-sm text-muted-foreground">Versione {progetto.versione ?? '1.0'} · aggiornato {tempoTrascorso(progetto.aggiornato_il ?? progetto.creato_il)}</p>
              </div>
              <ChevronDown className="mt-1 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            </div>
            <article
              className="prose prose-sm dark:prose-invert mt-4 max-w-none"
              dangerouslySetInnerHTML={{ __html: markdownSicuro(progetto.descrizione) }}
            />
            {(progetto.tag ?? []).length > 0 && <div className="mt-5 flex flex-wrap gap-2">{progetto.tag.map((tag) => <span key={tag} className="rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">{tag}</span>)}</div>}
          </section>

          {progettiCorrelati.filter((voce) => voce.autore_id === progetto.autore_id).length > 0 && <section className="space-y-4">
            <h2 className="text-xl font-bold">Altri progetti di {progetto.autore?.nome}</h2>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">{progettiCorrelati.filter((voce) => voce.autore_id === progetto.autore_id).slice(0, 3).map((voce) => <CardProgetto key={voce.id} progetto={voce} />)}</div>
          </section>}

          {progettiCorrelati.filter((voce) => voce.autore_id !== progetto.autore_id).length > 0 && <section className="space-y-4">
            <h2 className="text-xl font-bold">Progetti simili</h2>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">{progettiCorrelati.filter((voce) => voce.autore_id !== progetto.autore_id).slice(0, 3).map((voce) => <CardProgetto key={voce.id} progetto={voce} />)}</div>
          </section>}

          {/* Valutazioni e commenti della community */}
          <section>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">Valutazioni e commenti ({formattaNumero(conteggioCommenti)})</h2>
              <div className="flex items-center rounded-full bg-muted p-1" aria-label="Ordina i commenti">
                <button type="button" onClick={() => setOrdineCommenti('utili')} className={cn('rounded-full px-3 py-1.5 text-xs font-semibold', ordineCommenti === 'utili' && 'bg-background shadow')}>Più utili</button>
                <button type="button" onClick={() => setOrdineCommenti('recenti')} className={cn('rounded-full px-3 py-1.5 text-xs font-semibold', ordineCommenti === 'recenti' && 'bg-background shadow')}>Recenti</button>
              </div>
            </div>
            {valutazioni.length > 0 && <div className="mb-6 flex items-center gap-5 rounded-2xl bg-muted/60 p-4 sm:p-5">
              <div className="text-center"><div className="text-4xl font-bold">{mediaVoti.toFixed(1)}</div><div className="mt-1 flex justify-center"><Stelle voto={Math.round(mediaVoti)} /></div><p className="mt-1 text-[11px] text-muted-foreground">{formattaNumero(valutazioni.length)} valutazioni</p></div>
              <div className="flex-1 space-y-1.5">{conteggiVoti.map(({ stelle, conteggio }) => { const valore = conteggio / valutazioni.length * 100; return <div key={stelle} className="flex items-center gap-2 text-xs text-muted-foreground"><span className="w-3 text-right">{stelle}</span><Star className="size-3 fill-amber-400 text-amber-400" /><div className="h-2 flex-1 overflow-hidden rounded-full bg-background"><div className="h-full rounded-full bg-[#01875F]" style={{ width: `${valore}%` }} /></div></div> })}</div>
            </div>}

            {utente ? (
              <form
                onSubmit={(e) => inviaCommento(e, null)}
                className="mb-6 space-y-3 rounded-xl border bg-card p-4"
              >
                {èLibro && (
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-muted-foreground">Il tuo voto:</span>
                    <SelettoreStelle valore={voto} onChange={setVoto} />
                  </div>
                )}
                <textarea
                  value={testoCommento}
                  onChange={(e) => setTestoCommento(e.target.value)}
                  rows={3}
                  maxLength={2000}
                  placeholder={èLibro ? 'Scrivi una recensione: cosa ti è piaciuto?' : 'Scrivi un commento…'}
                  className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  required
                  aria-label={èLibro ? 'La tua recensione' : 'Il tuo commento'}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">
                    {pausaCommenti > 0
                      ? `Potrai commentare di nuovo tra ${pausaCommenti} s.`
                      : 'Un commento al minuto: anche il moderatore AI ringrazia.'}
                  </p>
                  <Bottone tipo="submit" dimensione="sm" disabled={attendoCommento || pausaCommenti > 0}>
                    {attendoCommento ? 'Invio…' : 'Pubblica'}
                  </Bottone>
                </div>
              </form>
            ) : (
              <div className="mb-6 rounded-xl border border-dashed bg-muted/30 p-3 text-sm text-muted-foreground">
                <Link to="/accedi" className="font-medium text-foreground underline underline-offset-2">
                  Accedi
                </Link>{' '}
                per {èLibro ? 'lasciare una recensione' : 'commentare'} e mettere «mi piace».
              </div>
            )}

            {commenti.length > 0 && (
              <ul className="space-y-4">
                {[...commenti].sort((a, b) => ordineCommenti === 'recenti' ? new Date(b.creato_il) - new Date(a.creato_il) : ((b.voto ?? 0) * 10 + (b.risposte?.length ?? 0)) - ((a.voto ?? 0) * 10 + (a.risposte?.length ?? 0))).map((commento) => (
                  <Commento
                    key={commento.id}
                    commento={commento}
                    utente={utente}
                    èModeratore={èModeratore}
                    suRispondi={
                      utente
                        ? () => {
                            setRispostaA(commento.id)
                            setTestoRisposta('')
                          }
                        : null
                    }
                    rispostaAperta={rispostaA === commento.id}
                    suElimina={cancellaCommento}
                    suSegnala={apriSegnalazione}
                    moduloRisposta={
                      <form
                        onSubmit={(e) => inviaCommento(e, commento.id)}
                        className="space-y-2 rounded-lg border bg-muted/40 p-3"
                      >
                        <textarea
                          value={testoRisposta}
                          onChange={(e) => setTestoRisposta(e.target.value)}
                          rows={2}
                          maxLength={2000}
                          placeholder={`Rispondi a ${commento.autore?.nome ?? '…'}…`}
                          className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          required
                          aria-label="La tua risposta"
                        />
                        <div className="flex justify-end gap-2">
                          <Bottone
                            tipo="button"
                            variante="fantasma"
                            dimensione="sm"
                            onClick={() => {
                              setRispostaA(null)
                              setTestoRisposta('')
                            }}
                          >
                            Annulla
                          </Bottone>
                          <Bottone tipo="submit" dimensione="sm" disabled={attendoCommento}>
                            {attendoCommento ? 'Invio…' : 'Rispondi'}
                          </Bottone>
                        </div>
                      </form>
                    }
                  // Stato del cuore: dalla mappa likeCommenti (caricata all'avvio e aggiornata al click)
                  likeMio={likeCommenti[commento.id]?.miPiace ?? false}
                  contaLike={likeCommenti[commento.id]?.conteggio ?? commento.like_count ?? 0}
                  suToggleLike={() => togglLikeCommento(commento.id)}
                />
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
            onClick={() => apriSegnalazione('progetto', progetto.id)}
          >
            <Flag /> Segnala
          </Bottone>
        </aside>
      </div>

      {/* Modulo di segnalazione (richiede l'account): vale per il progetto
          o per un singolo commento, secondo da dove è stato aperto */}
      {segnalaAperto && targetSegnalazione.id && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={targetSegnalazione.tipo === 'commento' ? 'Segnala il commento' : 'Segnala il progetto'}
          onClick={() => setSegnalaAperto(false)}
        >
          <Card className="w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <CardIntestazione>
              <CardTitolo className="text-base">
                {targetSegnalazione.tipo === 'commento'
                  ? 'Segnala questo commento'
                  : `Segnala «${progetto.titolo}»`}
              </CardTitolo>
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
