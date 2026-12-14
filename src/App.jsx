import { useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { FornitoreAuth } from '@/context/AuthContext'
import Layout from '@/components/layout/Layout'
import StaffLayout from '@/components/layout/StaffLayout'
import Home from '@/pages/Home'
import Esplora from '@/pages/Esplora'
import ListaTipo from '@/pages/ListaTipo'
import Progetto from '@/pages/Progetto'
import Accedi from '@/pages/Accedi'
import RecuperaPassword from '@/pages/RecuperaPassword'
import NuovaPassword from '@/pages/NuovaPassword'
import Pubblica from '@/pages/Pubblica'
import StaffChat from '@/pages/StaffChat'
import Admin from '@/pages/Admin'
import Profilo from '@/pages/Profilo'
import Impostazioni from '@/pages/Impostazioni'
import Preferiti from '@/pages/Preferiti'
import Notifiche from '@/pages/Notifiche'
import Leggi from '@/pages/Leggi'
import Gioca from '@/pages/Gioca'
import Libreria from '@/pages/Libreria'
import NonTrovata from '@/pages/NonTrovata'
import Tag from '@/pages/Tag'
import Collezioni from '@/pages/Collezioni'
import Privacy from '@/pages/Privacy'
import Termini from '@/pages/Termini'
import Contatti from '@/pages/Contatti'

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
      <Routes>
        <Route index element={<Admin />} />
        <Route path="chat" element={<StaffChat />} />
        <Route path="*" element={<Navigate to="/staff" replace />} />
      </Routes>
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
    </Layout>
  )
}
