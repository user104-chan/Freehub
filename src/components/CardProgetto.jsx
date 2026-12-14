import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download, Heart } from 'lucide-react'
import Copertina from '@/components/Copertina'
import Avatar from '@/components/Avatar'
import * as storage from '@/lib/storage'
import * as db from '@/lib/db'
import { useAuth } from '@/context/AuthContext'
import { cn, formattaNumero } from '@/lib/utils'

// Card riutilizzabile: mostra immagini e dati effettivamente pubblicati dagli autori.
export default function CardProgetto({ progetto, className }) {
  const [miPiace, setMiPiace] = useState(false)
  const [inizializzato, setInizializzato] = useState(false)
  const urlCopertina = storage.urlPubblico(progetto.cover_path)
  const libro = progetto.tipo === 'libro'
  const { utente, modalitaDati } = useAuth()

  // All'apertura controlla se l'utente ha già messo like a questo progetto
  useEffect(() => {
    if (!utente || modalitaDati === 'demo') {
      setInizializzato(true)
      return
    }
    let attivo = true
    db.likeMio(progetto.id, utente.id)
      .then((piace) => {
        if (attivo) {
          setMiPiace(piace)
          setInizializzato(true)
        }
      })
      .catch(() => {
        if (attivo) setInizializzato(true)
      })
    return () => { attivo = false }
  }, [progetto.id, utente, modalitaDati])

  async function togglLike() {
    if (modalitaDati === 'demo') {
      setMiPiace((valore) => !valore)
      return
    }
    if (!utente) return
    try {
      const nuovo = await db.cambiaLike(progetto.id, utente.id)
      setMiPiace(nuovo)
    } catch {
      // Errore già gestito dalla pagina (se presente); qui non rompiamo la UI
    }
  }

  return (
    <article className={cn('group relative min-w-0', className)}>
      <Link to={`/p/${progetto.slug}`} className="block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={`${progetto.titolo}, ${progetto.tipo}, di ${progetto.autore?.nome ?? 'autore sconosciuto'}`}>
        <div className={cn('relative overflow-hidden rounded-2xl bg-muted', libro ? 'aspect-[2/3]' : 'aspect-[4/3]')}>
          <Copertina progetto={progetto} url={urlCopertina} mostraTitolo={false} className="size-full transition-transform duration-500 group-hover:scale-[1.03]" />
          <span className="absolute left-2 top-2 rounded-md bg-black/60 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-white">{progetto.tipo === 'gioco' ? 'Gioco' : progetto.tipo === 'app' ? 'App' : 'Libro'}</span>
        </div>
        <div className="flex gap-3 pt-3">
          <div className="min-w-0 flex-1">
            <h3 className="line-clamp-2 text-sm font-semibold leading-5 group-hover:text-link">{progetto.titolo}</h3>
            <p className="mt-1 flex items-center gap-1.5 truncate text-xs text-muted-foreground"><Avatar persona={progetto.autore} className="size-[18px] text-[7px]" />{progetto.autore?.nome ?? 'Creatore indipendente'}</p>
            <div className="mt-1.5 flex items-center gap-1 text-[11px] text-muted-foreground">
              <Download className="size-3" aria-hidden="true" />
              <span>{formattaNumero(progetto.download_count ?? 0)}</span>
              <span className="sr-only">download</span>
            </div>
          </div>
        </div>
      </Link>
      <button
        type="button"
        onClick={togglLike}
        disabled={!inizializzato && modalitaDati !== 'demo'}
        aria-label={miPiace ? `Rimuovi ${progetto.titolo} dai preferiti` : `Aggiungi ${progetto.titolo} ai preferiti`}
        aria-pressed={miPiace}
        className="absolute right-2 top-2 z-10 grid size-9 place-items-center rounded-full bg-black/55 text-white opacity-100 shadow-sm transition hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100"
      >
        <Heart className={cn('size-[17px]', miPiace && 'cuore-animato fill-rose-500 text-rose-500')} />
      </button>
    </article>
  )
}
