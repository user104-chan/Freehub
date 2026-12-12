import { Link } from 'react-router-dom'
import { Download, Heart } from 'lucide-react'
import { Card, CardContenuto, CardTitolo } from '@/components/ui/card'
import { BadgeTipo } from '@/components/ui/badge'
import Copertina from '@/components/Copertina'
import Avatar from '@/components/Avatar'
import { urlPubblico } from '@/lib/storage'
import { cn, formattaNumero } from '@/lib/utils'

/**
 * Card di un progetto, usata in tutte le griglie e righe.
 * Al passaggio del mouse compare il pulsante Installa (o Leggi per i libri),
 * come da specifiche. Tutta la card è un link alla pagina del progetto.
 */
export default function CardProgetto({ progetto, className }) {
  return (
    <Link
      to={`/p/${progetto.slug}`}
      className={cn('group block focus-visible:outline-none', className)}
      aria-label={`${progetto.titolo}, ${progetto.tipo === 'libro' ? 'libro' : progetto.tipo === 'app' ? 'app' : 'gioco'} di @${progetto.autore?.username ?? 'sconosciuto'}`}
    >
      <Card className="h-full overflow-hidden transition-all group-hover:border-primary/50 group-hover:shadow-lg group-focus-visible:ring-2 group-focus-visible:ring-ring">
        <div className="relative">
          <Copertina
            progetto={progetto}
            mostraTitolo={false}
            url={urlPubblico(progetto.cover_path)}
            className="aspect-[4/3] w-full"
          />
          <BadgeTipo tipo={progetto.tipo} className="absolute left-2 top-2 shadow" />
          {/* Pulsante che appare al passaggio del mouse (solo con il puntatore) */}
          <div className="pointer-events-none absolute inset-0 hidden items-center justify-center bg-black/45 opacity-0 transition-opacity group-hover:opacity-100 md:flex">
            <span className="inline-flex h-8 items-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground shadow">
              {progetto.tipo === 'libro' ? '📖 Leggi' : '⬇ Installa'}
            </span>
          </div>
        </div>
        <CardContenuto className="space-y-1 p-3">
          <CardTitolo className="line-clamp-1 text-sm">{progetto.titolo}</CardTitolo>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Avatar persona={progetto.autore} className="size-4 text-[8px]" />
            <span className="line-clamp-1">@{progetto.autore?.username ?? '?'}</span>
          </div>
          <div className="flex items-center gap-3 pt-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Heart className="size-3.5" aria-hidden="true" />
              {formattaNumero(progetto.like_count)}
              <span className="sr-only">like</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <Download className="size-3.5" aria-hidden="true" />
              {formattaNumero(progetto.download_count)}
              <span className="sr-only">download</span>
            </span>
          </div>
        </CardContenuto>
      </Card>
    </Link>
  )
}
