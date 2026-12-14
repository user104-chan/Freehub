import { Link } from 'react-router-dom'
import { Mail } from 'lucide-react'
import { usaTitoloPagina } from '@/lib/hooks'

/*
 * Punto di contatto del sito: serve come contatto pubblico per utenti,
 * segnalazioni (Digital Services Act) e privacy. Sostituisci l'email
 * segnaposto con quella reale prima di andare online.
 */

const EMAIL_CONTATTO = 'FreeHubCreator@protonmail.com'

export default function Contatti() {
  usaTitoloPagina('Contatti · FreeHub')
  return (
    <article className="mx-auto max-w-2xl space-y-6 text-sm leading-6 text-muted-foreground">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold text-foreground">Contatti</h1>
        <p>Per domande, problemi e segnalazioni siamo qui.</p>
      </header>

      <div className="flex items-center gap-3 rounded-xl border bg-card p-4">
        <Mail className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <div className="space-y-0.5">
          <p className="font-medium text-foreground">Email di contatto</p>
          <a href={`mailto:${EMAIL_CONTATTO}`} className="text-primary hover:underline">
            {EMAIL_CONTATTO}
          </a>
        </div>
      </div>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-foreground">Segnalazioni e ricorsi</h2>
        <p>
          Per segnalare un contenuto usa il pulsante «Segnala» presente su ogni progetto e
          commento: arriva direttamente ai moderatori. Questo indirizzo email è anche il punto di
          contatto per le segnalazioni ai sensi del regolamento europeo sui servizi digitali (DSA)
          e per presentare ricorso contro una decisione di moderazione.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-foreground">Privacy e dati personali</h2>
        <p>
          Per esercitare i tuoi diritti sui dati (accesso, correzione, cancellazione) scrivi alla
          stessa email: vedi anche l'<Link to="/privacy" className="text-primary hover:underline">Informativa sulla privacy</Link>.
        </p>
      </section>
    </article>
  )
}
