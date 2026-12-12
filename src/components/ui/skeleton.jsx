import { cn } from '@/lib/utils'

// Blocco grigio «pulsante» mostrato durante il caricamento
function Skeleton({ className, ...props }) {
  return <div className={cn('animate-pulse rounded-md bg-muted', className)} {...props} />
}

export { Skeleton }
