import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { Bottone } from '@/components/ui/bottone'
import { usaTitoloPagina } from '@/lib/hooks'

// Pagina 404
export default function NonTrovata() {
  usaTitoloPagina('Pagina non trovata · FreeHub')
  return (
    <div className="mx-auto max-w-md py-16 text-center md:py-20">
      <Compass className="mx-auto size-10 text-muted-foreground" aria-hidden="true" />
      <h1 className="mt-4 text-xl font-bold">Pagina non trovata</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Il link che hai seguito non esiste (ancora?).
      </p>
      <Bottone comeFiglio variante="contorno" className="mt-6">
        <Link to="/">Torna alla home</Link>
      </Bottone>
    </div>
  )
}
