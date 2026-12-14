import { Link, NavLink } from 'react-router-dom'
import { ArrowLeft, MessageSquare, ShieldCheck } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { Bottone } from '@/components/ui/bottone'
import { usaTitoloPagina } from '@/lib/hooks'
import { cn } from '@/lib/utils'

/*
 * Pannello staff: area separata dal sito pubblico, con la sua grafica e la
 * sua navigazione. Viene visualizzata solo se hai eseguito l'accesso come
 * moderatore o amministratore: chiunque altro veda una schermata «riservato».
 */

const VOCI = [
  { a: '/staff', etichetta: 'Moderazione e segnalazioni', icona: ShieldCheck, fine: true },
  { a: '/staff/chat', etichetta: 'Chat staff', icona: MessageSquare, fine: true },
]

export default function StaffLayout({ children }) {
  usaTitoloPagina('Staff · FreeHub')
  const { utente, èModeratore, pronto } = useAuth()

  if (!pronto) {
    return (
      <div className="grid min-h-svh place-items-center bg-zinc-950 text-muted-foreground">
        <p className="text-sm">Controllo dei permessi…</p>
      </div>
    )
  }

  if (!utente || !èModeratore) {
    return (
      <div className="grid min-h-svh place-items-center bg-zinc-950 px-4 text-center">
        <div className="max-w-sm space-y-3">
          <ShieldCheck className="mx-auto size-10 text-muted-foreground" aria-hidden="true" />
          <h1 className="text-xl font-bold text-foreground">Area riservata allo staff</h1>
          <p className="text-sm text-muted-foreground">
            Serve l'accesso come moderatore o admin. {utente ? 'Il tuo account non ha questi ruoli.' : 'Accedi prima di continuare.'}
          </p>
          <Bottone comeFiglio variante="contorno">
            <Link to="/">Torna al sito</Link>
          </Bottone>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-svh bg-zinc-950 text-foreground">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-zinc-950/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4">
          <p className="flex items-center gap-2 text-sm font-bold">
            <ShieldCheck className="size-5 text-[#01875F]" aria-hidden="true" />
            FreeHub <span className="text-muted-foreground">· Staff</span>
          </p>
          <nav aria-label="Navigazione staff" className="flex items-center gap-1">
            {VOCI.map(({ a, etichetta, icona: Icona, fine }) => (
              <NavLink
                key={a}
                to={a}
                end={fine}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm transition',
                    isActive ? 'bg-[#01875F] text-white' : 'text-muted-foreground hover:bg-white/10 hover:text-foreground',
                  )
                }
              >
                <Icona className="size-4" aria-hidden="true" />
                {etichetta}
              </NavLink>
            ))}
          </nav>
          <Link
            to="/"
            className="ml-auto flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm text-muted-foreground transition hover:bg-white/10 hover:text-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Torna al sito
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  )
}
