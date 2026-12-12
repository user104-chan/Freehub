import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  Bell,
  BookOpen,
  Compass,
  Gamepad2,
  Heart,
  Hexagon,
  LogOut,
  Moon,
  Search,
  Settings,
  Smartphone,
  Sun,
  Upload,
  UserRound,
} from 'lucide-react'
import { Bottone } from '@/components/ui/bottone'
import { Input } from '@/components/ui/input'
import {
  Menu,
  MenuContenuto,
  MenuItem,
  MenuGrilletto,
  MenuSeparatore,
} from '@/components/ui/dropdown-menu'
import Avatar from '@/components/Avatar'
import * as db from '@/lib/db'
import { FornitoreAuth, useAuth } from '@/context/AuthContext'
import { useTema } from '@/lib/hooks'
import { cn } from '@/lib/utils'

// Voci di navigazione, usate sia nell'header sia nella barra da telefono
const VOCI_NAV = [
  { a: '/esplora', etichetta: 'Esplora', icona: Compass },
  { a: '/giochi', etichetta: 'Giochi', icona: Gamepad2 },
  { a: '/app', etichetta: 'App', icona: Smartphone },
  { a: '/libri', etichetta: 'Libri', icona: BookOpen },
]

// ── Header (su desktop): logo, navigazione, ricerca, tema, account ──────
function Intestazione() {
  const naviga = useNavigate()
  const percorso = useLocation().pathname
  const { tema, cambiaTema } = useTema()
  const { utente, profilo, esci } = useAuth()
  const [cerca, setCerca] = useState('')

  // (Fase 6) Notifiche non lette per il badge sulla campanella. Il conteggio
  // si aggiorna a ogni cambio pagina, così basta aprire /notifiche per vederlo
  // tornare a zero.
  const [nonLette, setNonLette] = useState(0)
  useEffect(() => {
    if (!utente) {
      setNonLette(0)
      return
    }
    let attivo = true
    db.quanteNotifiche(utente.id)
      .then((n) => {
        if (attivo) setNonLette(n)
      })
      .catch(() => {}) // un problema di rete non deve rompere l'header
    return () => {
      attivo = false
    }
  }, [utente, percorso])

  function inviaRicerca(evento) {
    evento.preventDefault()
    const testo = cerca.trim()
    naviga(testo ? `/esplora?q=${encodeURIComponent(testo)}` : '/esplora')
  }

  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-3 px-4">
        <Link to="/" className="flex items-center gap-2 font-bold" aria-label="FreeHub — home">
          <Hexagon className="size-6 fill-primary text-primary" aria-hidden="true" />
          <span className="text-lg">FreeHub</span>
        </Link>

        <nav className="ml-4 hidden items-center gap-1 md:flex" aria-label="Navigazione principale">
          {VOCI_NAV.map((voce) => (
            <NavLink
              key={voce.a}
              to={voce.a}
              className={({ isActive }) =>
                cn(
                  'rounded-md px-3 py-1.5 text-sm transition-colors',
                  isActive ? 'bg-accent font-medium text-foreground' : 'text-muted-foreground hover:text-foreground',
                )
              }
            >
              {voce.etichetta}
            </NavLink>
          ))}
        </nav>

        {/* Ricerca: porta a /esplora?q=… */}
        <form onSubmit={inviaRicerca} role="search" className="ml-auto hidden w-64 md:block">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              value={cerca}
              onChange={(e) => setCerca(e.target.value)}
              placeholder="Cerca giochi, app, libri…"
              className="pl-8"
              aria-label="Cerca nel catalogo"
            />
          </div>
        </form>

        <div className="ml-auto flex items-center gap-1.5 md:ml-2">
          <Bottone
            variante="fantasma"
            dimensione="icona"
            onClick={cambiaTema}
            aria-label={tema === 'scuro' ? 'Passa al tema chiaro' : 'Passa al tema scuro'}
          >
            {tema === 'scuro' ? <Sun /> : <Moon />}
          </Bottone>

          {utente ? (
            <>
              {/* Campanella delle notifiche, con il numero di quelle non lette */}
              <Bottone
                variante="fantasma"
                dimensione="icona"
                className="relative"
                onClick={() => naviga('/notifiche')}
                aria-label={nonLette > 0 ? `Notifiche: ${nonLette} non lette` : 'Notifiche'}
              >
                <Bell />
                {nonLette > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground"
                  >
                    {nonLette > 9 ? '9+' : nonLette}
                  </span>
                )}
              </Bottone>
              <Bottone dimensione="sm" comeFiglio>
                <Link to="/pubblica">
                  <Upload /> Pubblica
                </Link>
              </Bottone>
              <Menu>
                <MenuGrilletto
                  aria-label="Menu dell'account"
                  className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Avatar persona={profilo} />
                </MenuGrilletto>
                <MenuContenuto align="end">
                  <div className="px-2 py-1.5">
                    <p className="text-sm font-medium">{profilo?.nome ?? utente.email}</p>
                    <p className="text-xs text-muted-foreground">@{profilo?.username ?? '…'}</p>
                  </div>
                  <MenuSeparatore />
                  <MenuItem onSelect={() => naviga(`/u/${profilo?.username ?? ''}`)}>
                    <UserRound /> Il tuo profilo
                  </MenuItem>
                  <MenuItem onSelect={() => naviga('/preferiti')}>
                    <Heart /> Preferiti
                  </MenuItem>
                  <MenuItem onSelect={() => naviga('/impostazioni')}>
                    <Settings /> Impostazioni
                  </MenuItem>
                  <MenuSeparatore />
                  <MenuItem onSelect={() => esci()}>
                    <LogOut /> Esci
                  </MenuItem>
                </MenuContenuto>
              </Menu>
            </>
          ) : (
            <Bottone dimensione="sm" comeFiglio>
              <Link to="/accedi">Accedi</Link>
            </Bottone>
          )}
        </div>
      </div>
    </header>
  )
}

// ── Barra di navigazione in basso, solo su telefono ─────────────────────
function NavMobile() {
  return (
    <nav
      aria-label="Navigazione da telefono"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="grid grid-cols-4">
        {VOCI_NAV.map(({ a, etichetta, icona: Icona }) => (
          <li key={a}>
            <NavLink
              to={a}
              className={({ isActive }) =>
                cn(
                  'flex flex-col items-center gap-1 py-2 text-[11px]',
                  isActive ? 'text-primary' : 'text-muted-foreground',
                )
              }
            >
              <Icona className="size-5" aria-hidden="true" />
              {etichetta}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}

// ── Footer essenziale ────────────────────────────────────────────────────
function Piede() {
  return (
    <footer className="border-t py-6">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-1 px-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <p>FreeHub v0.1.0 — catalogo, community, lettore, giochi web e moderazione AI.</p>
        <p>Open source, licenza MIT. Tutte le 6 fasi del progetto sono complete.</p>
      </div>
    </footer>
  )
}

// Struttura comune a tutte le pagine.
// Nota: il contenuto JSX arriva in `children`, la prop standard di React.
// FornitoreAuth rende l'account disponibile a header e pagine.
export default function Layout({ children }) {
  return (
    <FornitoreAuth>
      <div className="flex min-h-svh flex-col">
        <Intestazione />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-24 md:pb-10">{children}</main>
        <Piede />
        <NavMobile />
      </div>
    </FornitoreAuth>
  )
}
