import * as React from 'react'
import * as SchedeRadix from '@radix-ui/react-tabs'
import { cn } from '@/lib/utils'

// Schede (tabs) costruite su Radix UI, come fa shadcn/ui.
// Le usiamo per i filtri Tutti / Giochi / App / Libri della home.

const Schede = SchedeRadix.Root

const SchedeElenco = React.forwardRef(({ className, ...props }, rif) => (
  <SchedeRadix.List
    ref={rif}
    className={cn(
      'inline-flex h-9 items-center justify-center rounded-lg bg-muted p-1 text-muted-foreground',
      className,
    )}
    {...props}
  />
))
SchedeElenco.displayName = 'SchedeElenco'

const SchedeGrilletto = React.forwardRef(({ className, ...props }, rif) => (
  <SchedeRadix.Trigger
    ref={rif}
    className={cn(
      'inline-flex items-center justify-center whitespace-nowrap rounded-md px-3 py-1 text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow',
      className,
    )}
    {...props}
  />
))
SchedeGrilletto.displayName = 'SchedeGrilletto'

const SchedeContenuto = React.forwardRef(({ className, ...props }, rif) => (
  <SchedeRadix.Content
    ref={rif}
    className={cn('mt-2 focus-visible:outline-none', className)}
    {...props}
  />
))
SchedeContenuto.displayName = 'SchedeContenuto'

export { Schede, SchedeElenco, SchedeGrilletto, SchedeContenuto }
