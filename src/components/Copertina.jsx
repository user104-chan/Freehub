import { Gamepad2, Smartphone, BookOpen } from 'lucide-react'
import { cn } from '@/lib/utils'

const ICONA_TIPO = { gioco: Gamepad2, app: Smartphone, libro: BookOpen }

/** Mostra la copertina caricata dall'autore; in assenza, usa un segnaposto neutro. */
export default function Copertina({ progetto, className, mostraTitolo = true, url }) {
  const Icona = ICONA_TIPO[progetto.tipo] ?? Smartphone
  return (
    <div
      aria-hidden={url ? undefined : 'true'}
      className={cn('relative flex items-center justify-center overflow-hidden bg-muted text-muted-foreground', className)}
    >
      {url ? (
        <img src={url} alt="" className="absolute inset-0 size-full object-cover" />
      ) : (
        <Icona className="size-10" />
      )}
      {mostraTitolo && (
        <span className="absolute inset-x-2 bottom-2 line-clamp-1 text-center text-xs font-semibold text-foreground">
          {progetto.titolo}
        </span>
      )}
    </div>
  )
}
