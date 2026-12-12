import { Link } from 'react-router-dom'
import Copertina from '@/components/Copertina'
import { BadgeTipo } from '@/components/ui/badge'
import { urlPubblico } from '@/lib/storage'

/**
 * Banner scorrevole «In evidenza» della home:
 * card grandi a tutta larghezza, con copertina, titolo e autore.
 */
export default function BannerInEvidenza({ progetti }) {
  if (!progetti?.length) return null
  return (
    <section aria-label="In evidenza" className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4">
      {progetti.map((p) => (
        <Link
          key={p.id}
          to={`/p/${p.slug}`}
          className="group relative block w-[85%] shrink-0 snap-center overflow-hidden rounded-2xl shadow-lg sm:w-[70%] md:w-[58%]"
        >
          <Copertina
            progetto={p}
            mostraTitolo={false}
            url={urlPubblico(p.cover_path)}
            className="aspect-[16/7] w-full"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-4 text-white sm:p-5">
            <BadgeTipo tipo={p.tipo} className="mb-2 shadow" />
            <h3 className="text-lg font-bold leading-tight sm:text-xl">{p.titolo}</h3>
            <p className="text-sm text-white/80">di @{p.autore?.username ?? '?'}</p>
          </div>
        </Link>
      ))}
    </section>
  )
}
