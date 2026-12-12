import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Heart } from 'lucide-react'
import * as db from '@/lib/db'
import CardProgetto from '@/components/CardProgetto'
import { GrigliaCaricamento } from '@/components/Caricamento'
import ErroreCaricamento from '@/components/ErroreCaricamento'
import { Bottone } from '@/components/ui/bottone'
import { useAuth } from '@/context/AuthContext'
import { usaTitoloPagina } from '@/lib/hooks'

// I tuoi preferiti: tutti i progetti a cui hai messo «mi piace» (/preferiti)
export default function Preferiti() {
  usaTitoloPagina('Preferiti · FreeHub')
  const { utente, modalitaDati } = useAuth()
  const [lista, setLista] = useState(undefined) // undefined = carica, null = serve account
  const [errore, setErrore] = useState(null)
  const [tentativo, setTentativo] = useState(0)

  useEffect(() => {
    // In demo (o senza account) non ci sono like da mostrare: chiarisco perché
    if (modalitaDati === 'demo' || !utente) {
      setLista(null)
      return undefined
    }
    let attivo = true
    setLista(undefined)
    setErrore(null)
    db.elencoPreferiti(utente.id)
      .then((risultato) => {
        if (attivo) setLista(risultato)
      })
      .catch((e) => {
        if (attivo) setErrore(e.message)
      })
    return () => {
      attivo = false
    }
  }, [utente, modalitaDati, tentativo])

  // Modalità demo: la spiegazione del perché, con le istruzioni nel README
  if (modalitaDati === 'demo') {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <h1 className="text-xl font-bold">I preferiti servono un account</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Stai usando la modalità demo con i dati di esempio. Configura Supabase (e, se vuoi,
          MongoDB) nel file <code>.env</code>: tutte le istruzioni sono nel README, poi i like
          resteranno salvati nel tuo account.
        </p>
        <Bottone comeFiglio variante="contorno" className="mt-6">
          <Link to="/esplora">Vai a Esplora</Link>
        </Bottone>
      </div>
    )
  }

  if (!utente) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <h1 className="text-xl font-bold">I tuoi preferiti</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Accedi per vedere i progetti a cui hai messo «mi piace»: resteranno salvati nel tuo
          account.
        </p>
        <Bottone comeFiglio className="mt-6">
          <Link to="/accedi">
            <Heart /> Accedi
          </Link>
        </Bottone>
      </div>
    )
  }

  if (errore) return <ErroreCaricamento onRiprova={() => setTentativo((t) => t + 1)} />
  if (lista === undefined) return <GrigliaCaricamento numero={4} />

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Preferiti</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          I progetti a cui hai messo «mi piace», dal più recente.
        </p>
      </div>

      {lista.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center">
          <p className="font-medium">Nessun preferito, per ora</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Metti «mi piace» sulla pagina di un progetto che ti è piaciuto: lo trovi qui.
          </p>
          <Bottone comeFiglio variante="contorno" className="mt-4">
            <Link to="/esplora">Scopri i progetti</Link>
          </Bottone>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {lista.map((p) => (
            <CardProgetto key={p.id} progetto={p} />
          ))}
        </div>
      )}
    </div>
  )
}
