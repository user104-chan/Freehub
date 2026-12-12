import * as React from 'react'
import { cn } from '@/lib/utils'

// Componenti «card» in stile shadcn/ui (nomi in italiano)
const Card = React.forwardRef(({ className, ...props }, rif) => (
  <div
    ref={rif}
    className={cn('rounded-xl border bg-card text-card-foreground shadow-sm', className)}
    {...props}
  />
))
Card.displayName = 'Card'

const CardIntestazione = React.forwardRef(({ className, ...props }, rif) => (
  <div ref={rif} className={cn('flex flex-col space-y-1.5 p-6', className)} {...props} />
))
CardIntestazione.displayName = 'CardIntestazione'

const CardTitolo = React.forwardRef(({ className, ...props }, rif) => (
  <h3
    ref={rif}
    className={cn('font-semibold leading-none tracking-tight', className)}
    {...props}
  />
))
CardTitolo.displayName = 'CardTitolo'

const CardDescrizione = React.forwardRef(({ className, ...props }, rif) => (
  <p ref={rif} className={cn('text-sm text-muted-foreground', className)} {...props} />
))
CardDescrizione.displayName = 'CardDescrizione'

const CardContenuto = React.forwardRef(({ className, ...props }, rif) => (
  <div ref={rif} className={cn('p-6 pt-0', className)} {...props} />
))
CardContenuto.displayName = 'CardContenuto'

const CardPiede = React.forwardRef(({ className, ...props }, rif) => (
  <div ref={rif} className={cn('flex items-center p-6 pt-0', className)} {...props} />
))
CardPiede.displayName = 'CardPiede'

export { Card, CardIntestazione, CardTitolo, CardDescrizione, CardContenuto, CardPiede }
