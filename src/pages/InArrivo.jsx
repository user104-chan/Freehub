import { Link } from 'react-router-dom'
import { Clock } from 'lucide-react'
import { Bottone } from '@/components/ui/bottone'
import { usaTitoloPagina } from '@/lib/hooks'

/**
 * Biglietto «funzione in arrivo»: usato per le pagine che costruiremo
 * nelle fasi successive, così la navigazione non trova mai un 404.
 */
export default function InArrivo({ titolo, fase, testo }) {
  usaTitoloPagina(`${titolo} · FreeHub`)
  return (
    <div className="mx-auto max-w-md py-16 text-center md:py-20">
      <Clock className="mx-auto size-10 text-muted-foreground" aria-hidden="true" />
      <h1 className="mt-4 text-xl font-bold">{titolo}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{testo}</p>
      <p className="mt-1 text-xs text-muted-foreground">
        Questa pagina arriva nella <strong>Fase {fase}</strong>.
      </p>
      <Bottone comeFiglio variante="contorno" className="mt-6">
        <Link to="/">Torna alla home</Link>
      </Bottone>
    </div>
  )
}
