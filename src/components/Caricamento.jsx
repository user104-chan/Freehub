import { Skeleton } from '@/components/ui/skeleton'

// Scheletri di caricamento: mostrano la forma della pagina mentre i dati arrivano

export function RigaCaricamento() {
  return (
    <div className="no-scrollbar -mx-4 flex gap-4 overflow-hidden px-4">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <Skeleton key={i} className="h-64 w-44 shrink-0 rounded-xl md:w-52" />
      ))}
    </div>
  )
}

export function GrigliaCaricamento({ numero = 8 }) {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: numero }).map((_, i) => (
        <Skeleton key={i} className="h-64 rounded-xl" />
      ))}
    </div>
  )
}
