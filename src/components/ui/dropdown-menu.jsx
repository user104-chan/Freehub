import * as React from 'react'
import * as MenuRadix from '@radix-ui/react-dropdown-menu'
import { cn } from '@/lib/utils'

// Menu a tendina costruito su Radix UI, in stile shadcn/ui (nomi in italiano).
// Lo usa l'header per il menu dell'utente collegato.

const Menu = MenuRadix.Root
const MenuGrilletto = MenuRadix.Trigger

const MenuContenuto = React.forwardRef(({ className, sideOffset = 6, ...props }, rif) => (
  <MenuRadix.Portal>
    <MenuRadix.Content
      ref={rif}
      sideOffset={sideOffset}
      className={cn(
        'z-50 min-w-48 overflow-hidden rounded-md border bg-popover p-1 text-popover-foreground shadow-md',
        'data-[state=open]:animate-in data-[state=open]:fade-in',
        className,
      )}
      {...props}
    />
  </MenuRadix.Portal>
))
MenuContenuto.displayName = 'MenuContenuto'

const MenuItem = React.forwardRef(({ className, ...props }, rif) => (
  <MenuRadix.Item
    ref={rif}
    className={cn(
      'relative flex cursor-default select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none transition-colors focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
      className,
    )}
    {...props}
  />
))
MenuItem.displayName = 'MenuItem'

const MenuSeparatore = React.forwardRef(({ className, ...props }, rif) => (
  <MenuRadix.Separator ref={rif} className={cn('-mx-1 my-1 h-px bg-muted', className)} {...props} />
))
MenuSeparatore.displayName = 'MenuSeparatore'

export { Menu, MenuGrilletto, MenuContenuto, MenuItem, MenuSeparatore }
