import { useEffect, useState } from 'react'
import { Flame, Sparkles, Users } from 'lucide-react'
import * as db from '@/lib/db'
import { Skeleton } from '@/components/ui/skeleton'
import { Schede, SchedeElenco, SchedeGrilletto } from '@/components/ui/schede'
import BannerInEvidenza from '@/components/BannerInEvidenza'
import CardProgetto from '@/components/CardProgetto'
import RigaOrizzontale from '@/components/RigaOrizzontale'
import ErroreCaricamento from '@/components/ErroreCaricamento'
import { usaTitoloPagina } from '@/lib/hooks'

// Riga orizzontale di progetti, con messaggio se resta vuota dopo il filtro
function RigaProgetti({ titolo, icona, descrizione, lista }) {
  return (
    <RigaOrizzontale titolo={titolo} icona={icona} descrizione={descrizione}>
      {lista.length === 0 ? (
        <p className="w-full rounded-xl border border-dashed p-5 text-sm text-muted-foreground">
          Nessun progetto per questo filtro.
        </p>
      ) : (
        lista.map((p) => (
          <CardProgetto
            key={p.id}
            progetto={p}
            className="w-40 shrink-0 snap-start sm:w-48 md:w-52"
          />
        ))
      )}
    </RigaOrizzontale>
  )
}

// HOME: banner in evidenza + righe Di tendenza, Novità, Dai creatori che segui
export default function Home() {
  usaTitoloPagina('FreeHub — giochi, app e libri della community')
  const [dati, setDati] = useState(null)
  const [errore, setErrore] = useState(false)
  const [tentativo, setTentativo] = useState(0)
  const [tipo, setTipo] = useState('tutti') // filtro Tutti / Giochi / App / Libri

  useEffect(() => {
    let attivo = true
    setErrore(false)
    Promise.all([
      db.progettiInEvidenza(4),
      db.diTendenza(10),
      db.novita(10),
      db.daiCreatoriSeguiti(),
    ])
      .then(([inEvidenza, tendenza, novita, seguiti]) => {
        if (attivo) setDati({ inEvidenza, tendenza, novita, seguiti })
      })
      .catch(() => {
        if (attivo) setErrore(true)
      })
    return () => {
      attivo = false
    }
  }, [tentativo])

  // Applica il filtro per tipo scelto con le schede in alto
  const perTipo = (lista) => (tipo === 'tutti' ? lista : lista.filter((p) => p.tipo === tipo))

  return (
    <div className="space-y-8">
      <h1 className="sr-only">FreeHub — condividi e scopri giochi, app e libri</h1>

      {/* Filtri Tutti / Giochi / App / Libri */}
      <Schede value={tipo} onValueChange={setTipo}>
        <SchedeElenco aria-label="Filtra i progetti per tipo">
          <SchedeGrilletto value="tutti">Tutti</SchedeGrilletto>
          <SchedeGrilletto value="gioco">Giochi</SchedeGrilletto>
          <SchedeGrilletto value="app">App</SchedeGrilletto>
          <SchedeGrilletto value="libro">Libri</SchedeGrilletto>
        </SchedeElenco>
      </Schede>

      {errore ? (
        <ErroreCaricamento onRiprova={() => setTentativo((t) => t + 1)} />
      ) : !dati ? (
        /* Stati di caricamento: stesse forme della pagina vera */
        <div className="space-y-8">
          <Skeleton className="h-44 w-full rounded-2xl" />
          <div className="space-y-3">
            <Skeleton className="h-6 w-40" />
            <div className="flex gap-4">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} className="h-64 w-52 shrink-0 rounded-xl" />
              ))}
            </div>
          </div>
          <div className="space-y-3">
            <Skeleton className="h-6 w-40" />
            <div className="flex gap-4">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} className="h-64 w-52 shrink-0 rounded-xl" />
              ))}
            </div>
          </div>
        </div>
      ) : (
        <>
          <BannerInEvidenza progetti={perTipo(dati.inEvidenza)} />
          <RigaProgetti
            titolo="Di tendenza"
            icona={Flame}
            descrizione="Cosa sta raccogliendo più like, commenti e download in questi giorni."
            lista={perTipo(dati.tendenza)}
          />
          <RigaProgetti
            titolo="Novità"
            icona={Sparkles}
            descrizione="I progetti approvati più di recente."
            lista={perTipo(dati.novita)}
          />
          <RigaOrizzontale
            titolo="Dai creatori che segui"
            icona={Users}
            descrizione="I nuovi progetti degli sviluppatori che segui."
          >
            <div className="w-full rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
              Qui compariranno i progetti dei creatori che segui. L'account arriva nella{' '}
              <strong>Fase 2</strong>, i follow nella <strong>Fase 3</strong>.
            </div>
          </RigaOrizzontale>
        </>
      )}
    </div>
  )
}
