import { cn } from '@/lib/utils'

// Colori degli avatar: uno per autore, dato da `colore_avatar`
const COLORI_AVATAR = [
  'bg-emerald-600',
  'bg-violet-600',
  'bg-sky-600',
  'bg-rose-600',
  'bg-amber-600',
  'bg-indigo-600',
]

// Cerchio con le iniziali dell'autore (niente immagini esterne)
export default function Avatar({ persona, className }) {
  if (!persona) return null
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white',
        COLORI_AVATAR[(persona.colore_avatar ?? 0) % COLORI_AVATAR.length],
        className,
      )}
    >
      {persona.avatar_iniziali}
    </span>
  )
}
