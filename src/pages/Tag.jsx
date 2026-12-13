import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowRight, Hash, TrendingUp } from 'lucide-react'
import * as db from '@/lib/db'
import CardProgetto from '@/components/CardProgetto'
import { GrigliaCaricamento } from '@/components/Caricamento'
import ErroreCaricamento from '@/components/ErroreCaricamento'
import { usaTitoloPagina } from '@/lib/hooks'
import { slugPerTag } from '@/lib/utils'

function titoloTag(slug, progetti) {
  return progetti.flatMap((progetto) => progetto.tag ?? []).find((tag) => slugPerTag(tag) === slug) ?? null
}

function SchemaElenco({ titolo, progetti, url, tags = [] }) {
  const elenco = tags.length
    ? tags.slice(0, 40).map((tag, indice) => ({
      '@type': 'ListItem',
      position: indice + 1,
      item: { '@type': 'Thing', name: tag.nome, url: `${window.location.origin}/tag/${encodeURIComponent(slugPerTag(tag.nome))}` },
    }))
    : progetti.slice(0, 20).map((progetto, indice) => ({
      '@type': 'ListItem',
      position: indice + 1,
      item: { '@type': 'Thing', name: progetto.titolo, url: `${window.location.origin}/p/${encodeURIComponent(progetto.slug)}` },
    }))
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: titolo,
    url,
    mainEntity: { '@type': 'ItemList', itemListElement: elenco },
  }
}

export default function Tag() {
  const { nome: slug } = useParams()
  const [progetti, setProgetti] = useState(null)
  const [errore, setErrore] = useState(false)
  const [tentativo, setTentativo] = useState(0)

  useEffect(() => {
    let attivo = true
    setProgetti(null)
    setErrore(false)
    db.elencoProgetti()
      .then((elenco) => { if (attivo) setProgetti(elenco) })
      .catch(() => { if (attivo) setErrore(true) })
    return () => { attivo = false }
  }, [tentativo])

  const tag = useMemo(() => slug ? titoloTag(slug, progetti ?? []) : null, [slug, progetti])
  const progettiTag = useMemo(() => {
    if (!tag) return []
    return (progetti ?? [])
      .filter((progetto) => (progetto.tag ?? []).includes(tag))
      .sort((a, b) => ((b.like_count ?? 0) + (b.download_count ?? 0) / 3) - ((a.like_count ?? 0) + (a.download_count ?? 0) / 3))
  }, [progetti, tag])
  const tagPopolari = useMemo(() => {
    const conteggi = new Map()
    for (const progetto of progetti ?? []) {
      for (const nomeTag of progetto.tag ?? []) {
        const voce = conteggi.get(nomeTag) ?? { nome: nomeTag, conteggio: 0, popolarita: 0 }
        voce.conteggio += 1
        voce.popolarita += (progetto.like_count ?? 0) + (progetto.download_count ?? 0) / 3
        conteggi.set(nomeTag, voce)
      }
    }
    return [...conteggi.values()].sort((a, b) => b.conteggio - a.conteggio || b.popolarita - a.popolarita || a.nome.localeCompare(b.nome, 'it'))
  }, [progetti])
  const tagCorrelati = useMemo(() => {
    if (!tag) return []
    const conteggi = new Map()
    for (const progetto of progettiTag) {
      for (const altroTag of progetto.tag ?? []) {
        if (altroTag !== tag) conteggi.set(altroTag, (conteggi.get(altroTag) ?? 0) + 1)
      }
    }
    return [...conteggi.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
  }, [progettiTag, tag])

  const nomePagina = tag ?? (slug ? 'Tag non trovato' : 'Tag di tendenza')
  const descrizione = tag
    ? `${progettiTag.length} ${progettiTag.length === 1 ? 'progetto' : 'progetti'} FreeHub con il tag ${tag}. Scopri creazioni correlate e novità della community.`
    : 'Scopri i tag più popolari di FreeHub e trova giochi, app e libri indipendenti per argomento.'
  const urlPagina = `${window.location.origin}${slug ? `/tag/${encodeURIComponent(slug)}` : '/tag'}`
  usaTitoloPagina(`${nomePagina} · FreeHub`, {
    descrizione,
    schema: progetti && (!slug || tag) ? SchemaElenco({ titolo: nomePagina, progetti: slug ? progettiTag : [], tags: slug ? [] : tagPopolari, url: urlPagina }) : undefined,
  })

  if (errore) return <ErroreCaricamento onRiprova={() => setTentativo((valore) => valore + 1)} />
  if (!progetti) return <GrigliaCaricamento numero={4} />
  if (slug && !tag) {
    return <div className="py-20 text-center"><h1 className="text-xl font-bold">Tag non trovato</h1><p className="mt-2 text-sm text-muted-foreground">Questo tag non ha progetti pubblici associati.</p><Link to="/tag" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-link">Esplora i tag <ArrowRight className="size-4" /></Link></div>
  }

  return (
    <div className="space-y-7">
      <header className="space-y-2">
        <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#01875F]"><TrendingUp className="size-4" aria-hidden="true" /> Scopri per argomento</p>
        <h1 className="flex items-center gap-2 text-3xl font-bold tracking-tight"><Hash className="size-7 text-muted-foreground" aria-hidden="true" />{tag ?? 'Tag di tendenza'}</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">{tag ? `${progettiTag.length} ${progettiTag.length === 1 ? 'progetto' : 'progetti'} nel catalogo con questo tag.` : 'Gli argomenti più usati dai creatori di FreeHub. Scegli un tag per esplorare i progetti collegati.'}</p>
      </header>

      {!tag && (
        <section aria-label="Tag più popolari" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {tagPopolari.map(({ nome, conteggio, popolarita }) => (
            <Link key={nome} to={`/tag/${slugPerTag(nome)}`} className="group flex items-center justify-between gap-3 rounded-xl border bg-card p-4 transition hover:border-[#01875F]/50 hover:bg-muted/40">
              <span className="min-w-0"><span className="block truncate font-semibold group-hover:text-link">#{nome}</span><span className="mt-1 block text-xs text-muted-foreground">{conteggio} {conteggio === 1 ? 'progetto' : 'progetti'}</span></span>
              <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">{Math.round(popolarita)} <span className="sr-only">punti di popolarità</span></span>
            </Link>
          ))}
          {tagPopolari.length === 0 && <p className="text-sm text-muted-foreground">Non ci sono ancora tag nel catalogo.</p>}
        </section>
      )}

      {tag && tagCorrelati.length > 0 && (
        <nav aria-label="Tag correlati" className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-sm text-muted-foreground">Correlati:</span>
          {tagCorrelati.map(([nome]) => <Link key={nome} to={`/tag/${slugPerTag(nome)}`} className="rounded-full border px-3 py-1.5 text-sm hover:bg-muted">#{nome}</Link>)}
        </nav>
      )}

      {tag && (progettiTag.length ? (
        <section className="space-y-4">
          <h2 className="text-lg font-semibold">Progetti più popolari con #{tag}</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">{progettiTag.map((progetto) => <CardProgetto key={progetto.id} progetto={progetto} />)}</div>
        </section>
      ) : <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Nessun progetto pubblicato con questo tag.</p>)}
    </div>
  )
}
