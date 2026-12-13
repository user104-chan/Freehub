import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, LogOut, Monitor, Moon, Save, Sun } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { aggiornaProfilo } from '@/lib/db'
import { Bottone } from '@/components/ui/bottone'
import { Card, CardContenuto, CardIntestazione, CardTitolo } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useTema, usaTitoloPagina } from '@/lib/hooks'
import { cn } from '@/lib/utils'

const OPZIONI_TEMA = [
  { valore: 'chiaro', nome: 'Chiaro', dettaglio: 'Sfondo bianco', icona: Sun },
  { valore: 'scuro', nome: 'Scuro', dettaglio: 'Sfondo nero', icona: Moon },
  { valore: 'automatico', nome: 'Automatico', dettaglio: 'Segue il dispositivo', icona: Monitor },
]

export default function Impostazioni() {
  usaTitoloPagina('Impostazioni · Freehub')
  const { utente, profilo, pronto, modalitaDati, aggiornaProfiloLocale, esci } = useAuth()
  const { tema, impostaTema } = useTema()
  const [nome, setNome] = useState(profilo?.nome ?? '')
  const [username, setUsername] = useState(profilo?.username ?? '')
  const [bio, setBio] = useState(profilo?.bio ?? '')
  const [moduloPronto, setModuloPronto] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [errore, setErrore] = useState('')
  const [salvato, setSalvato] = useState(false)

  if (pronto && profilo && !moduloPronto) {
    setNome(profilo.nome ?? '')
    setUsername(profilo.username ?? '')
    setBio(profilo.bio ?? '')
    setModuloPronto(true)
  }

  async function salva(evento) {
    evento.preventDefault()
    setErrore('')
    setSalvato(false)
    const usernamePulito = username.trim().toLowerCase()
    if (usernamePulito.length < 3) return setErrore("L'username deve avere almeno 3 caratteri.")
    if (!/^[a-z0-9_-]{3,24}$/.test(usernamePulito)) return setErrore("L'username può contenere solo lettere, numeri, «-» e «_».")
    setSalvando(true)
    try {
      await aggiornaProfilo(utente.id, { nome: nome.trim(), username: usernamePulito, bio: bio.trim() })
      aggiornaProfiloLocale({ nome: nome.trim(), username: usernamePulito, bio: bio.trim() })
      setSalvato(true)
    } catch (problema) {
      setErrore(problema.message)
    } finally {
      setSalvando(false)
    }
  }

  return <div className="mx-auto max-w-2xl space-y-6 py-2 sm:py-5">
    <header><h1 className="text-2xl font-bold">Impostazioni</h1><p className="mt-1 text-sm text-muted-foreground">Personalizza Freehub come piace a te.</p></header>

    <Card>
      <CardIntestazione><CardTitolo className="text-base">Aspetto</CardTitolo><p className="text-sm text-muted-foreground">Scegli come visualizzare Freehub su questo dispositivo.</p></CardIntestazione>
      <CardContenuto><div className="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Tema del sito">
        {OPZIONI_TEMA.map(({ valore, nome: etichetta, dettaglio, icona: Icona }) => <button key={valore} type="button" role="radio" aria-checked={tema === valore} onClick={() => impostaTema(valore)} className={cn('flex min-h-24 items-start gap-3 rounded-xl border p-4 text-left transition hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring', tema === valore && 'border-[#01875F] bg-[#01875F]/5 ring-1 ring-[#01875F]')}>
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted"><Icona className="size-4" /></span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{etichetta}</span><span className="mt-1 block text-xs text-muted-foreground">{dettaglio}</span></span>{tema === valore && <Check className="size-4 shrink-0 text-[#01875F]" />}
        </button>)}
      </div><p className="mt-4 text-xs text-muted-foreground">La preferenza si salva automaticamente in questo browser.</p></CardContenuto>
    </Card>

    {modalitaDati === 'demo' || !utente ? <Card><CardIntestazione><CardTitolo className="text-base">Profilo</CardTitolo></CardIntestazione><CardContenuto><p className="text-sm text-muted-foreground">{modalitaDati === 'demo' ? 'Collega il backend per accedere al catalogo e gestire un profilo.' : 'Accedi per gestire il tuo profilo.'}</p>{!utente && <Bottone comeFiglio className="mt-4 rounded-full"><Link to="/accedi">Accedi</Link></Bottone>}</CardContenuto></Card> : <>
      <Card><CardIntestazione><CardTitolo className="text-base">Profilo</CardTitolo></CardIntestazione><CardContenuto><form onSubmit={salva} className="space-y-4">
        <label className="block space-y-1.5"><span className="text-sm font-medium">Nome visualizzato</span><Input value={nome} onChange={(evento) => setNome(evento.target.value)} placeholder="Es. Mara Fontana" /></label>
        <label className="block space-y-1.5"><span className="text-sm font-medium">Nome utente</span><Input value={username} onChange={(evento) => setUsername(evento.target.value)} placeholder="es. pixelmara" /><span className="block text-xs text-muted-foreground">Il tuo profilo: freehub…/u/{username || '…'}</span></label>
        <label className="block space-y-1.5"><span className="text-sm font-medium">Presentazione</span><textarea value={bio} onChange={(evento) => setBio(evento.target.value)} rows={3} placeholder="Due righe su di te" className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" /></label>
        {errore && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{errore}</p>}{salvato && <p role="status" className="rounded-lg bg-[#01875F]/10 px-3 py-2 text-sm">Profilo salvato.</p>}
        <Bottone tipo="submit" disabled={salvando}><Save />{salvando ? 'Salvo…' : 'Salva profilo'}</Bottone>
      </form></CardContenuto></Card>
      <Card><CardIntestazione><CardTitolo className="text-base">Account</CardTitolo></CardIntestazione><CardContenuto><p className="text-sm text-muted-foreground">Collegato come {utente.email}</p><Bottone variante="contorno" dimensione="sm" className="mt-3" onClick={() => esci()}><LogOut /> Esci</Bottone></CardContenuto></Card>
    </>}
  </div>
}
