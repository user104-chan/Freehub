import * as React from 'react'
import { cva } from 'class-variance-authority'
import { cn } from '@/lib/utils'

// Varianti del badge (etichetta): base + colori per tipo di progetto
const variantiBadge = cva(
  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors focus:outline-none',
  {
    variants: {
      variante: {
        predefinito: 'border-transparent bg-primary text-primary-foreground',
        secondario: 'border-transparent bg-secondary text-secondary-foreground',
        contorno: 'text-foreground',
      },
    },
    defaultVariants: { variante: 'predefinito' },
  },
)

// Ogni tipo ha il suo colore (specifiche UI): 🎮 viola, 📱 azzurro, 📖 ambra
const STILE_TIPO = {
  gioco: 'border-transparent bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
  app: 'border-transparent bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
  libro: 'border-transparent bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
}

function Badge({ className, variante, ...props }) {
  return <div className={cn(variantiBadge({ variante }), className)} {...props} />
}

// Badge pronto con l'etichetta del tipo: Gioco / App / Libro
function BadgeTipo({ tipo, ...props }) {
  const etichette = { gioco: '🎮 Gioco', app: '📱 App', libro: '📖 Libro' }
  return (
    <Badge
      variante="predefinito"
      className={cn('border', STILE_TIPO[tipo] ?? STILE_TIPO.app)}
      {...props}
    >
      {etichette[tipo] ?? tipo}
    </Badge>
  )
}

export { Badge, BadgeTipo }
