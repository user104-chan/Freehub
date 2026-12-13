import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowRight, BookOpen, Flame, Gamepad2, Sparkles, Smartphone, Users } from 'lucide-react'
import * as db from '@/lib/db'
import CardProgetto from '@/components/CardProgetto'
import Copertina from '@/components/Copertina'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/context/AuthContext'
import { usaTitoloPagina } from '@/lib/hooks'
import { cn, formattaNumero } from '@/lib/utils'
import { urlPubblico } from '@/lib/storage'

const FILTRI = [['tutti', 'Tutti'], ['gioco', 'Giochi'], ['app', 'App'], ['libro', 'Libri']]

function ScheletroHome() {
  return <div className="space-y-9" aria-label="Caricamento dei progetti" aria-busy="true">
    <Skeleton className="h-[260px] w-full rounded-3xl sm:h-[340px]" />
    {[0, 1].map((riga) => <section key={riga} className="space-y-4"><Skeleton className="h-6 w-40" /><div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">{[0, 1, 2, 3, 4].map((carta) => <Skeleton key={carta} className="aspect-[4/3] rounded-2xl" />)}</div></section>)}
  </div>
}

function BannerEvidenza({ progetti }) {
  const [indice, setIndice] = useState(0)
  useEffect(() => {
    if (progetti.length < 2) return undefined
    const intervallo = window.setInterval(() => setIndice((attuale) => (attuale + 1) % progetti.length), 6500)
    return () => window.clearInterval(intervallo)
  }, [progetti.length])
  if (!progetti.length) return null
  const progetto = progetti[indice % progetti.length]
  const tipo = progetto.tipo === 'libro' ? 'Libro' : progetto.tipo === 'app' ? 'App' : 'Gioco'
  return <section aria-label="In evidenza" className="relative overflow-hidden rounded-3xl bg-muted">
    <Link to={`/p/${progetto.slug}`} className="group relative grid min-h-[260px] items-end overflow-hidden sm:min-h-[340px]">
      <div className="absolute inset-0 scale-105 transition-transform duration-700 group-hover:scale-100"><Copertina progetto={progetto} url={urlPubblico(progetto.cover_path)} mostraTitolo={false} className="size-full" /></div>
      <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/40 to-black/5" />
      <div className="relative z-10 max-w-2xl px-6 py-9 text-white sm:px-10 sm:py-12">
        <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-semibold backdrop-blur"><Sparkles className="size-3.5" /> In evidenza · {tipo}</span>
        <h1 className="mt-4 max-w-xl text-3xl font-bold leading-tight sm:text-5xl">{progetto.titolo}</h1>
        <p className="mt-2 text-sm text-white/80 sm:text-base">Una creazione indipendente di {progetto.autore?.nome}</p>
        <p className="mt-4 line-clamp-2 max-w-xl text-sm leading-6 text-white/85">{progetto.descrizione?.replace(/[#*`>-]/g, '').slice(0, 170)}</p>
        <span className="mt-6 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black transition group-hover:bg-white/90">Scopri il progetto <ArrowRight className="size-4" /></span>
      </div>
    </Link>
    <div className="absolute bottom-4 right-4 z-20 flex items-center gap-2 sm:bottom-6 sm:right-6">
      <button type="button" onClick={() => setIndice((attuale) => (attuale - 1 + progetti.length) % progetti.length)} className="grid size-9 place-items-center rounded-full border border-white/30 bg-black/30 text-white backdrop-blur hover:bg-black/60" aria-label="Progetto in evidenza precedente"><ArrowLeft className="size-4" /></button>
      <span className="rounded-full bg-black/35 px-3 py-2 text-xs text-white backdrop-blur">{indice + 1} / {progetti.length}</span>
      <button type="button" onClick={() => setIndice((attuale) => (attuale + 1) % progetti.length)} className="grid size-9 place-items-center rounded-full border border-white/30 bg-black/30 text-white backdrop-blur hover:bg-black/60" aria-label="Progetto in evidenza successivo"><ArrowRight className="size-4" /></button>
    </div>
  </section>
}

function RigaProgetti({ titolo, descrizione, icona: Icona, progetti, collegamento = '/esplora' }) {
  const contenitore = useRef(null)
  if (!progetti.length) return null
  return <section className="space-y-4">
    <div className="flex items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight sm:text-2xl">{Icona && <Icona className="size-5 text-[#01875F]" aria-hidden="true" />}{titolo}</h2>
        {descrizione && <p className="mt-1 text-sm text-muted-foreground">{descrizione}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Link to={collegamento} className="hidden text-sm font-semibold text-link hover:underline sm:inline">Vedi tutto</Link>
        <button type="button" onClick={() => contenitore.current?.scrollBy({ left: -600, behavior: 'smooth' })} className="hidden size-9 place-items-center rounded-full border hover:bg-muted md:grid" aria-label={`Scorri ${titolo} a sinistra`}><ArrowLeft className="size-4" /></button>
        <button type="button" onClick={() => contenitore.current?.scrollBy({ left: 600, behavior: 'smooth' })} className="hidden size-9 place-items-center rounded-full border hover:bg-muted md:grid" aria-label={`Scorri ${titolo} a destra`}><ArrowRight className="size-4" /></button>
      </div>
    </div>
    <div ref={contenitore} className="no-scrollbar grid snap-x snap-mandatory grid-flow-col auto-cols-[minmax(165px,1fr)] gap-x-4 gap-y-7 overflow-x-auto scroll-smooth pb-2 sm:auto-cols-[minmax(190px,1fr)] lg:auto-cols-[minmax(200px,1fr)]">
      {progetti.map((progetto) => <CardProgetto key={progetto.id} progetto={progetto} className="snap-start" />)}
    </div>
    <Link to={collegamento} className="inline-flex items-center gap-1 text-sm font-semibold text-link sm:hidden">Vedi tutto <ArrowRight className="size-4" /></Link>
  </section>
}

export default function Home() {
  usaTitoloPagina('Freehub — giochi, app e libri da scoprire', {
    descrizione: 'Scopri, installa e leggi giochi, app e libri digitali creati dalla community indipendente di FreeHub.',
  })
  const { utente } = useAuth()
  const [progetti, setProgetti] = useState(null)
  const [inEvidenza, setInEvidenza] = useState([])
  const [seguiti, setSeguiti] = useState([])
  const [tipo, setTipo] = useState('tutti')
  const [errore, setErrore] = useState('')

  useEffect(() => {
    let vivo = true
    Promise.all([db.elencoProgetti(), db.progettiInEvidenza(5), db.daiCreatoriSeguiti(utente?.id ?? null)])
      .then(([elenco, evidenza, feedSeguiti]) => {
        if (!vivo) return
        setProgetti(elenco)
        setInEvidenza(evidenza)
        setSeguiti(feedSeguiti)
      })
      .catch((problema) => { if (vivo) setErrore(problema.message || 'I progetti non sono disponibili al momento.') })
    return () => { vivo = false }
  }, [utente?.id])

  const elenco = useMemo(() => (tipo === 'tutti' ? progetti ?? [] : (progetti ?? []).filter((progetto) => progetto.tipo === tipo)), [progetti, tipo])
  const tendenza = useMemo(() => [...elenco].sort((a, b) => b.download_count - a.download_count).slice(0, 12), [elenco])
  const novita = useMemo(() => [...elenco].sort((a, b) => new Date(b.creato_il) - new Date(a.creato_il)).slice(0, 12), [elenco])
  const consigliati = useMemo(() => [...elenco].sort((a, b) => (b.like_count + b.download_count / 3) - (a.like_count + a.download_count / 3)).slice(0, 12), [elenco])

  if (!progetti && !errore) return <ScheletroHome />
  if (errore) return <div className="mx-auto max-w-xl rounded-2xl border border-dashed p-10 text-center"><h1 className="text-lg font-semibold">Non riesco a caricare il catalogo</h1><p className="mt-2 text-sm text-muted-foreground">{errore}</p><button type="button" className="mt-4 rounded-full bg-[#01875F] px-4 py-2 text-sm font-semibold text-white" onClick={() => window.location.reload()}>Riprova</button></div>

  return <div className="space-y-10 sm:space-y-12">
    <div className="no-scrollbar flex gap-2 overflow-x-auto" role="group" aria-label="Filtra per tipo">
      {FILTRI.map(([valore, testo]) => <button key={valore} type="button" onClick={() => setTipo(valore)} aria-pressed={tipo === valore} className={cn('shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition', tipo === valore ? 'bg-foreground text-background' : 'bg-muted text-foreground hover:bg-accent')}>{testo}</button>)}
      <Link to="/esplora" className="ml-auto hidden shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold text-link hover:bg-muted sm:inline-flex">Esplora tutto <ArrowRight className="size-4" /></Link>
    </div>

    {elenco.length === 0 ? (
      <div className="rounded-2xl border border-dashed p-8 text-center sm:p-12">
        <h1 className="text-xl font-semibold">{progetti.length === 0 ? 'Nessuna creazione pubblicata' : 'Nessun risultato in questa categoria'}</h1>
        <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">{progetti.length === 0 ? 'Qui compariranno giochi, app e libri condivisi dai loro autori. Il catalogo non contiene progetti dimostrativi o contenuti generati automaticamente.' : 'Prova un altro filtro o torna a vedere tutte le creazioni pubblicate.'}</p>
        {progetti.length === 0 ? <Link to={utente ? '/pubblica' : '/accedi'} className="mt-5 inline-flex rounded-full bg-foreground px-4 py-2 text-sm font-semibold text-background">{utente ? 'Pubblica un progetto' : 'Accedi per pubblicare'}</Link> : <button type="button" onClick={() => setTipo('tutti')} className="mt-5 inline-flex rounded-full bg-foreground px-4 py-2 text-sm font-semibold text-background">Mostra tutte le creazioni</button>}
      </div>
    ) : <>
      <BannerEvidenza progetti={(tipo === 'tutti' ? inEvidenza : inEvidenza.filter((progetto) => progetto.tipo === tipo)).length ? (tipo === 'tutti' ? inEvidenza : inEvidenza.filter((progetto) => progetto.tipo === tipo)) : elenco.slice(0, 3)} />
      <RigaProgetti titolo="Di tendenza" descrizione="I progetti che la community sta scoprendo adesso." icona={Flame} progetti={tendenza} />
      <RigaProgetti titolo="Novità" descrizione="Le ultime idee arrivate nel catalogo." icona={Sparkles} progetti={novita} />
      {(tipo === 'tutti' || tipo === 'gioco') && <RigaProgetti titolo="Giochi consigliati" icona={Gamepad2} progetti={consigliati.filter((progetto) => progetto.tipo === 'gioco').slice(0, 10)} collegamento="/giochi" />}
      {(tipo === 'tutti' || tipo === 'app') && <RigaProgetti titolo="App da provare" icona={Smartphone} progetti={consigliati.filter((progetto) => progetto.tipo === 'app').slice(0, 10)} collegamento="/app" />}
      {(tipo === 'tutti' || tipo === 'libro') && <RigaProgetti titolo="Libri più letti" icona={BookOpen} progetti={[...elenco].filter((progetto) => progetto.tipo === 'libro').sort((a, b) => b.download_count - a.download_count).slice(0, 10)} collegamento="/libri" />}
      <section className="rounded-2xl border bg-muted/50 p-5 sm:flex sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-background"><Users className="size-5 text-[#01875F]" /></span><div><h2 className="font-semibold">Dai creatori che segui</h2><p className="mt-1 text-sm text-muted-foreground">{utente ? 'Le nuove creazioni dei profili che segui.' : 'Accedi per seguire i tuoi creatori preferiti.'}</p></div></div>
        {!utente && <Link to="/accedi" className="mt-4 inline-flex rounded-full bg-foreground px-4 py-2 text-sm font-semibold text-background sm:mt-0">Accedi</Link>}
        {utente && !seguiti.length && <span className="mt-4 text-sm text-muted-foreground sm:mt-0">Non segui ancora nessuno</span>}
        {utente && seguiti.length > 0 && <span className="mt-4 text-sm text-muted-foreground sm:mt-0">{formattaNumero(seguiti.length)} progetti nuovi</span>}
      </section>
      {utente && seguiti.length > 0 && <RigaProgetti titolo="Nuove creazioni dai tuoi seguiti" icona={Users} progetti={seguiti} />}
    </>}
  </div>
}
