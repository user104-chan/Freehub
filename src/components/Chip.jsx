import { cn } from '@/lib/utils'

// «Chip»: pulsantino arrotondato per i filtri; acceso = colore d'accento
export default function Chip({ attivo = false, onClick, children, className }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={attivo}
      className={cn(
        'rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        attivo
          ? 'border-primary bg-primary text-primary-foreground'
          : 'border-input bg-background text-muted-foreground hover:text-foreground',
        className,
      )}
    >
      {children}
    </button>
  )
}
