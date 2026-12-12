import { useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import {
  BookOpen,
  Compass,
  Gamepad2,
  Hexagon,
  Moon,
  Search,
  Smartphone,
  Sun,
} from 'lucide-react'
import { Bottone } from '@/components/ui/bottone'
import { Input } from '@/components/ui/input'
import { useTema } from '@/lib/hooks'
import { cn } from '@/lib/utils'

// Voci di navigazione, usate sia nell'header sia nella barra da telefono
const VOCI_NAV = [
  { a: '/esplora', etichetta: 'Esplora', icona: Compass },
  { a: '/giochi', etichetta: 'Giochi', icona: Gamepad2 },
  { a: '/app', etichetta: 'App', icona: Smartphone },
  { a: '/libri', etichetta: 'Libri', icona: BookOpen },
]

// ── Header (su desktop): logo, navigazione, ricerca, tema, Accedi ────────
function Intestazione() {
  const naviga = useNavigate()
  const { tema, cambiaTema } = useTema()
  const [cerca, setCerca] = useState('')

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

        <div className="ml-auto flex items-center gap-1 md:ml-2">
          <Bottone
            variante="fantasma"
            dimensione="icona"
            onClick={cambiaTema}
            aria-label={tema === 'scuro' ? 'Passa al tema chiaro' : 'Passa al tema scuro'}
          >
            {tema === 'scuro' ? <Sun /> : <Moon />}
          </Bottone>
          <Bottone dimensione="sm" comeFiglio>
            <Link to="/accedi">Accedi</Link>
          </Bottone>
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
        <p>FreeHub v0.1.0 — Fase 1 «Catalogo», con dati di esempio.</p>
        <p>Open source, licenza MIT. Prossima tappa: account e pubblicazione.</p>
      </div>
    </footer>
  )
}

// Struttura comune a tutte le pagine
export default function Layout({ figli }) {
  return (
    <div className="flex min-h-svh flex-col">
      <Intestazione />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-24 md:pb-10">{figli}</main>
      <Piede />
      <NavMobile />
    </div>
  )
}
