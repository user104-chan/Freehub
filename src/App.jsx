import { lazy, Suspense, useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { FornitoreAuth } from '@/context/AuthContext'
import Layout from '@/components/layout/Layout'
import StaffLayout from '@/components/layout/StaffLayout'
import Home from '@/pages/Home'
import { Skeleton } from '@/components/ui/skeleton'

// Le pagine «pesanti» (lettore EPUB/PDF, giochi web, pubblicazione, pannello
// staff) partono solo quando serve: la prima visita scarica molto meno codice
// (F1). Home resta immediata: è la pagina che si vede sempre per prima.
const Esplora = lazy(() => import('@/pages/Esplora'))
const ListaTipo = lazy(() => import('@/pages/ListaTipo'))
const Progetto = lazy(() => import('@/pages/Progetto'))
const Accedi = lazy(() => import('@/pages/Accedi'))
const RecuperaPassword = lazy(() => import('@/pages/RecuperaPassword'))
const NuovaPassword = lazy(() => import('@/pages/NuovaPassword'))
const Pubblica = lazy(() => import('@/pages/Pubblica'))
const StaffChat = lazy(() => import('@/pages/StaffChat'))
const Admin = lazy(() => import('@/pages/Admin'))
const Profilo = lazy(() => import('@/pages/Profilo'))
const Impostazioni = lazy(() => import('@/pages/Impostazioni'))
const Preferiti = lazy(() => import('@/pages/Preferiti'))
const Notifiche = lazy(() => import('@/pages/Notifiche'))
const Leggi = lazy(() => import('@/pages/Leggi'))
const Gioca = lazy(() => import('@/pages/Gioca'))
const Libreria = lazy(() => import('@/pages/Libreria'))
const NonTrovata = lazy(() => import('@/pages/NonTrovata'))
const Tag = lazy(() => import('@/pages/Tag'))
const Collezioni = lazy(() => import('@/pages/Collezioni'))
const Privacy = lazy(() => import('@/pages/Privacy'))
const Termini = lazy(() => import('@/pages/Termini'))
const Contatti = lazy(() => import('@/pages/Contatti'))

// Sostituto di page durante il caricamento del blocco (leggero: solo forme)
function Sospensione() {
  return (
    <div className="space-y-6 p-1">
      <Skeleton className="h-8 w-2/3" />
      <Skeleton className="h-40 w-full" />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-48 w-full" />
        ))}
      </div>
    </div>
  )
}

// Riporta lo scroll in cima quando si cambia pagina
function TornaInCima() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

// Il pannello staff ha una grafica e una navigazione sue: sta fuori dal
// guscio pubblico. Comprende moderazione, segnalazioni e chat dello staff.
function AreaStaff() {
  return (
    <StaffLayout>
      <TornaInCima />
      <Suspense fallback={<Sospensione />}>
      <Routes>
        <Route index element={<Admin />} />
        <Route path="chat" element={<StaffChat />} />
        <Route path="*" element={<Navigate to="/staff" replace />} />
      </Routes>
      </Suspense>
    </StaffLayout>
  )
}

// Tabella delle rotte. Le pagine non ancora costruite mostrano «InArrivo»,
// che dice in quale fase arriveranno — così la navigazione non trova mai un 404.
// FornitoreAuth sta qui in cima: serve sia al sito pubblico sia all'area staff.
export default function App() {
  return (
    <FornitoreAuth>
      <Routes>
        <Route path="/staff/*" element={<AreaStaff />} />
        <Route path="/*" element={<GuscioPubblico />} />
      </Routes>
    </FornitoreAuth>
  )
}

function GuscioPubblico() {
  return (
    <Layout>
      <TornaInCima />
      <Suspense fallback={<Sospensione />}>
      <Routes>
        {/* Fase 1 — Catalogo */}
        <Route path="/" element={<Home />} />
        <Route path="/esplora" element={<Esplora />} />
        <Route path="/tag" element={<Tag />} />
        <Route path="/giochi" element={<ListaTipo tipo="gioco" />} />
        <Route path="/app" element={<ListaTipo tipo="app" />} />
        <Route path="/libri" element={<ListaTipo tipo="libro" />} />
        <Route path="/p/:slug" element={<Progetto />} />
        {/* Le collezioni sono in preparazione: mancano le funzioni del livello
            dati (collezionePerSlug e altre in src/lib/db.js). Tutte le rotte
            mostrano la pagina «in arrivo»; i dettagli già pronti in
            src/pages/Collezione.jsx e CreaCollezione.jsx torneranno attivi
            insieme al supporto nel database. */}
        <Route path="/collezioni" element={<Collezioni />} />
        <Route path="/collezioni/:slug" element={<Collezioni />} />
        <Route path="/collezioni/nuova" element={<Collezioni />} />

        {/* Pagine legali: privacy (GDPR), termini e contatti (punto di
            contatto DSA). Collegate dal footer. */}
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/termini" element={<Termini />} />
        <Route path="/contatti" element={<Contatti />} />

        {/* Fase 2 — Account e pubblicazione */}
        <Route path="/accedi" element={<Accedi />} />
        <Route path="/recupera-password" element={<RecuperaPassword />} />
        <Route path="/nuova-password" element={<NuovaPassword />} />
        <Route path="/pubblica" element={<Pubblica />} />
        <Route path="/u/:username" element={<Profilo />} />
        <Route path="/impostazioni" element={<Impostazioni />} />

        {/* Fase 3 — Community e feed */}
        <Route path="/preferiti" element={<Preferiti />} />

        {/* Fase 6 — Notifiche (la campanella in alto) */}
        <Route path="/notifiche" element={<Notifiche />} />

        {/* Fase 4 — Lettore e giochi web */}
        <Route path="/leggi/:slug" element={<Leggi />} />
        <Route path="/gioca/:slug" element={<Gioca />} />

        {/* Fasi successive — per ora un biglietto «in arrivo» */}
        <Route path="/libreria" element={<Libreria />} />
        {/* Il pannello staff vive in /staff: chi arriva qui viene portato lì */}
        <Route path="/admin" element={<Navigate to="/staff" replace />} />
        <Route path="*" element={<NonTrovata />} />
      </Routes>
      </Suspense>
    </Layout>
  )
}
