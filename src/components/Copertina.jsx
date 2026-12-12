import { Gamepad2, Smartphone, BookOpen } from 'lucide-react'
import { cn } from '@/lib/utils'

// Gradienti usati per le copertine generate (niente file immagine: tutto resta sul sito)
const GRADIENTI = [
  'from-violet-600 to-indigo-900',
  'from-emerald-500 to-teal-900',
  'from-amber-400 to-orange-700',
  'from-rose-500 to-purple-900',
  'from-sky-500 to-blue-900',
  'from-lime-400 to-emerald-800',
]

// Gradiente deterministico dal testo: ogni progetto ha sempre la stessa copertina
export function gradientePerSlug(testo) {
  let somma = 0
  for (const carattere of String(testo)) somma = (somma + carattere.charCodeAt(0)) % GRADIENTI.length
  return GRADIENTI[somma]
}

const ICONA_TIPO = { gioco: Gamepad2, app: Smartphone, libro: BookOpen }

/**
 * Copertina di un progetto.
 * Se esiste un'immagine caricata (`url`, dal percorso nel database),
 * la mostra; altrimenti disegna la copertina generata con gradiente+icona.
 */
export default function Copertina({ progetto, className, mostraTitolo = true, url }) {
  const Icona = ICONA_TIPO[progetto.tipo] ?? Smartphone
  return (
    <div
      aria-hidden={url ? undefined : 'true'}
      className={cn(
        'relative flex items-center justify-center overflow-hidden bg-gradient-to-br text-white',
        gradientePerSlug(progetto.slug),
        className,
      )}
    >
      {url ? (
        <img src={url} alt="" className="absolute inset-0 size-full object-cover" />
      ) : (
        <Icona className="size-10 opacity-90" />
      )}
      {mostraTitolo && (
        <span className="absolute inset-x-2 bottom-2 line-clamp-1 text-xs font-semibold opacity-90">
          {progetto.titolo}
        </span>
      )}
    </div>
  )
}
