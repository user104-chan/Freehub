import { useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import Layout from '@/components/layout/Layout'
import Home from '@/pages/Home'
import Esplora from '@/pages/Esplora'
import ListaTipo from '@/pages/ListaTipo'
import Progetto from '@/pages/Progetto'
import InArrivo from '@/pages/InArrivo'
import NonTrovata from '@/pages/NonTrovata'

// Riporta lo scroll in cima quando si cambia pagina
function TornaInCima() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

// Tabella delle rotte. Le pagine non ancora costruite mostrano «InArrivo»,
// che dice in quale fase arriveranno — così la navigazione non trova mai un 404.
export default function App() {
  return (
    <Layout>
      <TornaInCima />
      <Routes>
        {/* Fase 1 — Catalogo */}
        <Route path="/" element={<Home />} />
        <Route path="/esplora" element={<Esplora />} />
        <Route path="/giochi" element={<ListaTipo tipo="gioco" />} />
        <Route path="/app" element={<ListaTipo tipo="app" />} />
        <Route path="/libri" element={<ListaTipo tipo="libro" />} />
        <Route path="/p/:slug" element={<Progetto />} />

        {/* Fasi successive — per ora un biglietto «in arrivo» */}
        <Route
          path="/accedi"
          element={
            <InArrivo
              titolo="Accedi o registrati"
              fase={2}
              testo="Registrazione con email e password, direttamente qui sul sito."
            />
          }
        />
        <Route
          path="/pubblica"
          element={
            <InArrivo
              titolo="Pubblica un progetto"
              fase={2}
              testo="Trascini il file, scrivi titolo e descrizione, e il progetto entra in coda di approvazione."
            />
          }
        />
        <Route
          path="/preferiti"
          element={
            <InArrivo
              titolo="I tuoi preferiti"
              fase={3}
              testo="Tutti i progetti a cui hai messo «mi piace»."
            />
          }
        />
        <Route
          path="/libreria"
          element={
            <InArrivo
              titolo="La tua libreria"
              fase={4}
              testo="I libri salvati, quello che stai leggendo e quelli finiti."
            />
          }
        />
        <Route
          path="/impostazioni"
          element={
            <InArrivo
              titolo="Impostazioni"
              fase={2}
              testo="Profilo, bio e tema chiaro o scuro. (Nel frattempo: l'interruttore del tema è in alto a destra.)"
            />
          }
        />
        <Route
          path="/admin"
          element={
            <InArrivo
              titolo="Pannello di moderazione"
              fase={5}
              testo="Coda di approvazione, segnalazioni e moderazione con l'aiuto dell'AI."
            />
          }
        />
        <Route
          path="/u/:username"
          element={
            <InArrivo
              titolo="Profilo del creatore"
              fase={2}
              testo="Progetti pubblicati, seguaci e pulsante Segui."
            />
          }
        />
        <Route
          path="/leggi/:slug"
          element={
            <InArrivo
              titolo="Lettore di libri"
              fase={4}
              testo="Lettura nel browser con segnalibri, evidenziazioni e ripresa da dove eri rimasto."
            />
          }
        />
        <Route
          path="/gioca/:slug"
          element={
            <InArrivo
              titolo="Gioca nel browser"
              fase={4}
              testo="Giochi e app web dentro un iframe protetto con sandbox."
            />
          }
        />
        <Route path="*" element={<NonTrovata />} />
      </Routes>
    </Layout>
  )
}
