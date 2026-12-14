import { cn } from '@/lib/utils'
import { urlPubblico } from '@/lib/storage'

// Colori degli avatar: uno per autore, dato da `colore_avatar`
const COLORI_AVATAR = [
  'bg-emerald-600',
  'bg-violet-600',
  'bg-sky-600',
  'bg-rose-600',
  'bg-amber-600',
  'bg-indigo-600',
]

// Mostra l'immagine del profilo se c'è, altrimenti il cerchio con le iniziali
export default function Avatar({ persona, className }) {
  if (!persona) return null

  const url = persona.avatar_url ? urlPubblico(persona.avatar_url) : null

  return (
    <span
      aria-hidden={url ? undefined : 'true'}
      className={cn(
        'inline-flex size-8 shrink-0 items-center justify-center rounded-full overflow-hidden text-xs font-bold text-white',
        className,
      )}
    >
      {url ? (
        <img src={url} alt="" className="size-full object-cover" />
      ) : (
        <span
          className={cn(
            COLORI_AVATAR[(persona.colore_avatar ?? 0) % COLORI_AVATAR.length],
          )}
        >
          {persona.avatar_iniziali}
        </span>
      )}
    </span>
  )
}
