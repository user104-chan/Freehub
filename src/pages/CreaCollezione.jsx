import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Hash } from 'lucide-react'
import * as db from '@/lib/db'
import { useAuth } from '@/context/AuthContext'
import { Bottone } from '@/components/ui/bottone'
import { Card, CardContenuto, CardIntestazione, CardTitolo } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useTitoloPagina } from '@/lib/hooks'

export default function CreaCollezione() {
  useTitoloPagina('Crea collezione · FreeHub')
  const naviga = useNavigate()
  const { utente, modalitaDati } = useAuth()
  const [titolo, setTitolo] = useState('')
  const [descrizione, setDescrizione] = useState('')
  const [pubblica, setPubblica] = useState(true)
  const [errore, setErrore] = useState(null)
  const [salvando, setSalvando] = useState(false)

  async function salva(evento) {
    evento.preventDefault()
    setErrore(null)
    if (!titolo.trim() || titolo.trim().length < 3) {
      return setErrore('Il titolo deve avere almeno 3 caratteri.')
    }
    setSalvando(true)
    try {
      const creato = await db.pubblicaCollezione({
        titolo: titolo.trim(),
        descrizione: descrizione.trim(),
        pubblica,
        idUtente: utente.id,
      })
      naviga(`/collezioni/${creato.slug ?? creato.id}`)
    } catch (e) {
      setErrore(e.message)
      setSalvando(false)
    }
  }

  if (modalitaDati === 'demo' || !utente) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <Hash className="mx-auto size-10 text-muted-foreground" aria-hidden="true" />
        <h1 className="mt-4 text-xl font-bold">Crea una collezione</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Le collezioni richiedono un account configurato. Accedi per crearne una.
        </p>
        <Bottone comeFiglio variante="contorno" className="mt-6">
          <Link to="/accedi">Accedi</Link>
        </Bottone>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-lg space-y-6 py-2 sm:py-5">
      <header className="space-y-1">
        <div className="flex items-center gap-2">
          <Hash className="size-5 text-[#01875F]" aria-hidden="true" />
          <h1 className="text-2xl font-bold">Crea una collezione</h1>
        </div>
        <p className="text-sm text-muted-foreground">
          Raccogli progetti in una lista pubblica da condividere con la community.
        </p>
      </header>

      <Card>
        <CardIntestazione>
          <CardTitolo className="text-base">Dati della collezione</CardTitolo>
        </CardIntestazione>
        <CardContenuto className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Titolo</span>
            <Input
              value={titolo}
              onChange={(e) => setTitolo(e.target.value)}
              placeholder="Es. I miei giochi preferiti 2026"
              required
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Descrizione</span>
            <textarea
              value={descrizione}
              onChange={(e) => setDescrizione(e.target.value)}
              rows={4}
              placeholder="Cosa contiene questa collezione?"
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={pubblica}
              onChange={(e) => setPubblica(e.target.checked)}
              className="rounded border-[#01875F] text-[#01875F] focus:ring-[#01875F]"
            />
            <span>Pubblica (visibile a tutti)</span>
          </label>
          {errore && (
            <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {errore}
            </p>
          )}
          <Bottone tipo="submit" dimensione="lg" disabled={salvando} onClick={salva}>
            {salvando ? 'Creo…' : 'Crea collezione'}
          </Bottone>
        </CardContenuto>
      </Card>
    </div>
  )
}
