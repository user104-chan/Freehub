import * as React from 'react'
import { cva } from 'class-variance-authority'
import { Slot } from '@radix-ui/react-slot'
import { cn } from '@/lib/utils'

// Varianti di stile del bottone (stile shadcn/ui, nomi in italiano)
const variantiBottone = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ring-offset-background disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variante: {
        predefinito: 'bg-primary text-primary-foreground shadow hover:bg-primary/90',
        contorno:
          'border border-input bg-background shadow-sm hover:bg-accent hover:text-accent-foreground',
        secondario: 'bg-secondary text-secondary-foreground shadow-sm hover:bg-secondary/80',
        fantasma: 'hover:bg-accent hover:text-accent-foreground',
        distruttivo: 'bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90',
        link: 'text-primary underline-offset-4 hover:underline',
      },
      dimensione: {
        predefinito: 'h-9 px-4 py-2',
        sm: 'h-8 rounded-md px-3 text-xs',
        lg: 'h-11 rounded-md px-6 text-base',
        icona: 'h-9 w-9',
      },
    },
    defaultVariants: { variante: 'predefinito', dimensione: 'predefinito' },
  },
)

/**
 * Bottone base del sito.
 * - `tipo`: 'button' (predefinito) o 'submit' dentro un form;
 * - con `comeFiglio` rende direttamente l'elemento figlio (utile con <Link>):
 *   così un link assomiglia a un bottone ma resta un vero link accessibile.
 */
const Bottone = React.forwardRef(
  ({ className, variante, dimensione, comeFiglio = false, tipo, ...props }, rif) => {
    const Componente = comeFiglio ? Slot : 'button'
    return (
      <Componente
        className={cn(variantiBottone({ variante, dimensione, className }))}
        type={comeFiglio ? undefined : (tipo ?? 'button')}
        ref={rif}
        {...props}
      />
    )
  },
)
Bottone.displayName = 'Bottone'

export { Bottone, variantiBottone }
