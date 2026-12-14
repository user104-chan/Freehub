import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  Bell, BookOpen, Compass, Flame, Gamepad2, Heart, Home,
  Hash, Menu, Moon, Plus, Search, Settings, ShieldCheck, Sun, UserRound, X,
} from 'lucide-react'
import { Bottone } from '@/components/ui/bottone'
import Avatar from '@/components/Avatar'
import { useAuth } from '@/context/AuthContext'
import * as db from '@/lib/db'
import { TAG_SITO, etichettaTag } from '@/data/tagSito'
import { EMAIL_CONTATTO } from '@/lib/contatto'
import { useTema } from '@/lib/hooks'
import { cn } from '@/lib/utils'

const VOCI_NAV = [
  { a: '/', etichetta: 'Home', icona: Home },
  { a: '/esplora', etichetta: 'Di tendenza', icona: Flame },
  { a: '/tag', etichetta: 'Tag', icona: Hash },
  { a: '/collezioni', etichetta: 'Collezioni', icona: Hash },
  { a: '/preferiti', etichetta: 'Seguiti e preferiti', icona: Heart },
  { a: '/giochi', etichetta: 'Giochi', icona: Gamepad2 },
  { a: '/app', etichetta: 'App', icona: Compass },
  { a: '/libri', etichetta: 'Libri', icona: BookOpen },
  { a: '/libreria', etichetta: 'Libreria', icona: BookOpen },
]
// I primi quattro chip sono i tipi; poi i 100 generi del sito (src/data/tagSito.js):
// ognuno punta alla ricerca Esplora per quel tag.
const CATEGORIE = [
  { etichetta: 'Tutti', a: '/' },
  { etichetta: 'Giochi', a: '/giochi' },
  { etichetta: 'App', a: '/app' },
  { etichetta: 'Libri', a: '/libri' },
  ...TAG_SITO.map((t) => ({ etichetta: etichettaTag(t), q: t })),
]

function Intestazione({ aperta, impostaAperta }) {
  const naviga = useNavigate()
  const percorso = useLocation().pathname
  const { temaAttuale, cambiaTema } = useTema()
  const { utente, profilo, èModeratore } = useAuth()
  const [cerca, setCerca] = useState('')
  const [catalogo, setCatalogo] = useState([])
  const [suggerimentiAperti, setSuggerimentiAperti] = useState(false)
  const contenitoreRicerca = useRef(null)
  const contenitoreRicercaMobile = useRef(null)

  useEffect(() => {
    let vivo = true
    db.elencoProgetti().then((voci) => { if (vivo) setCatalogo(voci) }).catch(() => {})
    return () => { vivo = false }
  }, [])

  useEffect(() => {
    setSuggerimentiAperti(false)
  }, [percorso])

  useEffect(() => {
    function chiudiFuori(evento) {
      if (!contenitoreRicerca.current?.contains(evento.target) && !contenitoreRicercaMobile.current?.contains(evento.target)) setSuggerimentiAperti(false)
      if (evento.key === 'Escape') setSuggerimentiAperti(false)
    }
    document.addEventListener('pointerdown', chiudiFuori)
    document.addEventListener('keydown', chiudiFuori)
    return () => {
      document.removeEventListener('pointerdown', chiudiFuori)
      document.removeEventListener('keydown', chiudiFuori)
    }
  }, [])

  const risultatiRicerca = useMemo(() => {
    const q = cerca.trim().toLocaleLowerCase('it')
    if (!q) return []
    return catalogo.filter((progetto) => `${progetto.titolo} ${progetto.autore?.nome} ${(progetto.tag ?? []).join(' ')}`.toLocaleLowerCase('it').includes(q)).slice(0, 5)
  }, [catalogo, cerca])

  function inviaRicerca(evento) {
    evento.preventDefault()
    const testo = cerca.trim()
    setSuggerimentiAperti(false)
    naviga(testo ? `/esplora?q=${encodeURIComponent(testo)}` : '/esplora')
  }

  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-background/95 backdrop-blur-xl">
      <div className="flex h-[62px] items-center gap-3 px-3 sm:px-5">
        <button type="button" onClick={() => impostaAperta((valore) => !valore)} className="hidden size-10 shrink-0 items-center justify-center rounded-full hover:bg-muted lg:inline-flex" aria-label={aperta ? 'Comprimi il menu' : 'Apri il menu'}>
          {aperta ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
        <Link to="/" className="flex shrink-0 items-center gap-2" aria-label="Freehub, pagina iniziale">
          <img src="/favicon.svg" alt="" className="size-9 shrink-0" />
          <span className="font-brand text-[20px] font-extrabold tracking-[-0.055em]">Free<span className="text-[#01875F]">hub</span></span>
        </Link>

        <form onSubmit={inviaRicerca} role="search" className="mx-auto hidden w-full max-w-[650px] md:flex" ref={contenitoreRicerca}>
          <div className="relative flex w-full">
            <input value={cerca} onChange={(evento) => setCerca(evento.target.value)} onFocus={() => setSuggerimentiAperti(true)} placeholder="Cerca giochi, app e libri" aria-label="Cerca giochi, app e libri" className="h-11 min-w-0 flex-1 rounded-l-full border border-input bg-muted/40 px-5 text-sm outline-none transition focus:border-ring focus:bg-background" />
            <button type="submit" aria-label="Cerca" className="grid h-11 w-[72px] place-items-center rounded-r-full border border-l-0 border-input bg-muted hover:bg-accent"><Search className="size-5" /></button>
            {suggerimentiAperti && cerca.trim() && (
              <div className="absolute inset-x-0 top-[calc(100%+8px)] z-50 overflow-hidden rounded-2xl border bg-popover p-2 text-popover-foreground shadow-xl">
                {risultatiRicerca.length ? risultatiRicerca.map((progetto) => (
                  <Link key={progetto.id} to={`/p/${progetto.slug}`} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-muted" onClick={() => setSuggerimentiAperti(false)}>
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-muted-foreground"><Search className="size-4" /></span>
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{progetto.titolo}</span><span className="block truncate text-xs text-muted-foreground">{progetto.autore?.nome} · {progetto.tipo}</span></span>
                  </Link>
                )) : <p className="px-3 py-3 text-sm text-muted-foreground">Nessun suggerimento. Premi Invio per cercare nel catalogo.</p>}
                <button type="submit" className="w-full rounded-xl px-3 py-2 text-left text-sm font-medium text-link hover:bg-muted">Cerca “{cerca.trim()}” nel catalogo</button>
              </div>
            )}
          </div>
        </form>

        <form onSubmit={inviaRicerca} className="relative ml-auto flex min-w-0 flex-1 md:hidden" role="search" ref={contenitoreRicercaMobile}>
          <input value={cerca} onChange={(evento) => { setCerca(evento.target.value); setSuggerimentiAperti(true) }} onFocus={() => setSuggerimentiAperti(true)} placeholder="Cerca" aria-label="Cerca nel catalogo" className="h-10 min-w-0 w-full rounded-full bg-muted px-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          <button type="submit" className="sr-only">Cerca</button>
          {suggerimentiAperti && cerca.trim() && <div className="absolute inset-x-0 top-[calc(100%+8px)] z-50 overflow-hidden rounded-2xl border bg-popover p-2 text-popover-foreground shadow-xl">
            {risultatiRicerca.length ? risultatiRicerca.map((progetto) => <Link key={progetto.id} to={`/p/${progetto.slug}`} className="block rounded-xl px-3 py-2.5 hover:bg-muted" onClick={() => setSuggerimentiAperti(false)}><span className="block truncate text-sm font-medium">{progetto.titolo}</span><span className="block truncate text-xs text-muted-foreground">{progetto.autore?.nome} · {progetto.tipo}</span></Link>) : <p className="px-3 py-3 text-sm text-muted-foreground">Nessun suggerimento. Premi Invio per cercare.</p>}
          </div>}
        </form>

        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2 md:ml-0">
          <button type="button" onClick={cambiaTema} className="grid size-10 place-items-center rounded-full hover:bg-muted" aria-label={`Tema ${temaAttuale}. Cambia tema`} title={`Tema: ${temaAttuale}`}>
            {temaAttuale === 'scuro' ? <Sun className="size-5" /> : <Moon className="size-5" />}
          </button>
          {èModeratore && (
            <Link to="/staff" className="grid size-10 place-items-center rounded-full hover:bg-muted" aria-label="Pannello staff" title="Pannello staff">
              <ShieldCheck className="size-5 text-[#01875F]" aria-hidden="true" />
            </Link>
          )}
          <Link to="/pubblica" className="hidden h-10 items-center gap-2 rounded-full bg-[#01875F] px-4 text-sm font-semibold text-white transition hover:bg-[#006b49] sm:inline-flex"><Plus className="size-4" /> Pubblica</Link>
          {utente ? (
            <>
              <Link to="/notifiche" className="grid size-10 place-items-center rounded-full hover:bg-muted" aria-label="Notifiche"><Bell className="size-5" /></Link>
              <Link to={`/u/${profilo?.username ?? ''}`} className="grid size-10 place-items-center rounded-full hover:bg-muted" aria-label="Apri il tuo profilo"><Avatar persona={profilo} /></Link>
            </>
          ) : (
            <Link to="/accedi" className="hidden h-9 items-center gap-2 rounded-full border border-input px-3 text-sm font-semibold text-link hover:bg-muted sm:inline-flex"><UserRound className="size-4" /> Accedi</Link>
          )}
        </div>
      </div>
      <nav aria-label="Categorie" className={cn('no-scrollbar flex h-[48px] items-center gap-3 overflow-x-auto border-t border-border/50 px-3 sm:px-5', aperta ? 'lg:pl-[260px]' : 'lg:pl-[96px]')}>
        {CATEGORIE.map((categoria, indice) => (
          <Link
            key={categoria.etichetta}
            to={categoria.a ?? `/esplora?q=${encodeURIComponent(categoria.q)}`}
            className={cn('shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium transition', indice === 0 && percorso === '/' ? 'bg-foreground text-background' : 'bg-muted hover:bg-accent')}
          >
            {categoria.etichetta}
          </Link>
        ))}
      </nav>
    </header>
  )
}

function BarraLaterale({ aperta }) {
  const { èModeratore } = useAuth()
  return (
    <aside className={cn('fixed bottom-0 left-0 top-[110px] z-30 hidden border-r bg-background transition-[width] duration-200 lg:block', aperta ? 'w-[240px]' : 'w-[76px]')}>
      <nav aria-label="Navigazione principale" className="flex flex-col gap-1 p-3">
        {VOCI_NAV.map(({ a, etichetta, icona: Icona }) => (
          <NavLink key={a} to={a} title={!aperta ? etichetta : undefined} className={({ isActive }) => cn('flex h-11 items-center gap-5 rounded-xl px-3 text-sm transition hover:bg-muted', isActive ? 'bg-muted font-semibold' : 'text-foreground/80', !aperta && 'justify-center px-0')}>
            <Icona className="size-5 shrink-0" aria-hidden="true" />{aperta && <span className="truncate">{etichetta}</span>}
          </NavLink>
        ))}
        <div className="my-2 border-t" />
        {èModeratore && (
          <NavLink to="/staff" title={!aperta ? 'Pannello staff' : undefined} className={({ isActive }) => cn('flex h-11 items-center gap-5 rounded-xl px-3 text-sm transition hover:bg-muted', isActive ? 'bg-muted font-semibold' : 'text-foreground/80', !aperta && 'justify-center px-0')}>
            <ShieldCheck className="size-5 shrink-0 text-[#01875F]" aria-hidden="true" />{aperta && 'Pannello staff'}
          </NavLink>
        )}
        <NavLink to="/impostazioni" title={!aperta ? 'Impostazioni' : undefined} className={({ isActive }) => cn('flex h-11 items-center gap-5 rounded-xl px-3 text-sm transition hover:bg-muted', isActive ? 'bg-muted font-semibold' : 'text-foreground/80', !aperta && 'justify-center px-0')}>
          <Settings className="size-5 shrink-0" />{aperta && 'Impostazioni'}
        </NavLink>
      </nav>
      {aperta && <p className="absolute bottom-5 px-5 text-[11px] leading-5 text-muted-foreground">Freehub · Scopri, gioca, leggi.<br />Tutto creato dalla community.</p>}
    </aside>
  )
}

function NavigazioneMobile() {
  const voci = [
    { a: '/', etichetta: 'Home', icona: Home },
    { a: '/esplora', etichetta: 'Esplora', icona: Compass },
    { a: '/tag', etichetta: 'Tag', icona: Hash },
    { a: '/collezioni', etichetta: 'Collezioni', icona: Hash },
    { a: '/pubblica', etichetta: 'Pubblica', icona: Plus, azione: true },
    { a: '/preferiti', etichetta: 'Seguiti', icona: Heart },
    { a: '/accedi', etichetta: 'Tu', icona: UserRound },
  ]
  return <nav aria-label="Navigazione mobile" className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"><ul className="grid grid-cols-6">
    {voci.map(({ a, etichetta, icona: Icona, azione }) => <li key={a}><NavLink to={a} className={({ isActive }) => cn('flex min-h-[62px] flex-col items-center justify-center gap-1 text-[10px]', isActive && !azione ? 'text-[#01875F]' : 'text-muted-foreground')}><span className={cn('grid size-8 place-items-center rounded-full', azione && 'bg-[#01875F] text-white')}><Icona className="size-5" /></span>{etichetta}</NavLink></li>)}
  </ul></nav>
}

// Footer con i link legali: privacy (GDPR), termini di servizio e contatti
// (punto di contatto DSA). Segue lo stesso rientro della barra laterale.
function PièDiPagina({ sidebarAperta }) {
  return (
    <footer className={cn('border-t px-4 pb-24 pt-6 text-sm text-muted-foreground transition-[margin] duration-200 sm:px-6 lg:pb-6', sidebarAperta ? 'lg:ml-[240px]' : 'lg:ml-[76px]')}>
      <div className="mx-auto flex w-full max-w-[1500px] flex-wrap items-center gap-x-5 gap-y-2">
        <p className="font-medium text-foreground">FreeHub</p>
        <Link to="/privacy" className="hover:text-foreground hover:underline">Privacy</Link>
        <Link to="/termini" className="hover:text-foreground hover:underline">Termini di servizio</Link>
        <Link to="/contatti" className="hover:text-foreground hover:underline">Contatti</Link>
        <a href={`mailto:${EMAIL_CONTATTO}`} className="hover:text-foreground hover:underline">
          {EMAIL_CONTATTO}
        </a>
        <p className="ml-auto">© {new Date().getFullYear()} Freehub's creator · Contenuti dei rispettivi autori.</p>
      </div>
    </footer>
  )
}

export default function Layout({ children }) {
  const [sidebarAperta, setSidebarAperta] = useState(true)
  return <div className="min-h-svh bg-background text-foreground">
    <Intestazione aperta={sidebarAperta} impostaAperta={setSidebarAperta} />
    <BarraLaterale aperta={sidebarAperta} />
    <main className={cn('min-h-[calc(100svh-110px)] px-4 py-6 pb-24 transition-[margin] duration-200 sm:px-6 lg:pb-10', sidebarAperta ? 'lg:ml-[240px]' : 'lg:ml-[76px]')}>
      <div className="mx-auto w-full max-w-[1500px]">{children}</div>
    </main>
    <PièDiPagina sidebarAperta={sidebarAperta} />
    <NavigazioneMobile />
  </div>
}
