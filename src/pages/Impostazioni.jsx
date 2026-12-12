import { useState } from 'react'
import { Link } from 'react-router-dom'
import { LogOut, Moon, Save, Sun } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { aggiornaProfilo } from '@/lib/db'
import { Bottone } from '@/components/ui/bottone'
import { Card, CardContenuto, CardIntestazione, CardTitolo } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useTema } from '@/lib/hooks'
import { usaTitoloPagina } from '@/lib/hooks'

// Impostazioni: profilo (nome, username, bio) e tema chiaro/scuro
export default function Impostazioni() {
  usaTitoloPagina('Impostazioni · FreeHub')
  const { utente, profilo, pronto, modalitaDati, aggiornaProfiloLocale, esci } = useAuth()
  const { tema, cambiaTema } = useTema()

  const [nome, setNome] = useState('')
  const [username, setUsername] = useState('')
  const [bio, setBio] = useState('')
  const [prontoIlForm, setProntoIlForm] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [errore, setErrore] = useState(null)
  const [salvato, setSalvato] = useState(false)

  // Precompila il form una sola volta, quando il profilo è arrivato
  if (pronto && profilo && !prontoIlForm) {
    setNome(profilo.nome ?? '')
    setUsername(profilo.username ?? '')
    setBio(profilo.bio ?? '')
    setProntoIlForm(true)
  }

  async function salva(evento) {
    evento.preventDefault()
    setErrore(null)
    setSalvato(false)
    const usernamePulito = username.trim().toLowerCase()
    if (usernamePulito.length < 3) return setErrore("L'username deve avere almeno 3 caratteri.")
    if (!/^[a-z0-9_-]{3,24}$/.test(usernamePulito))
      return setErrore("L'username può contenere solo lettere, numeri, «-» e «_».")

    setSalvando(true)
    try {
      await aggiornaProfilo(utente.id, { nome: nome.trim(), username: usernamePulito, bio: bio.trim() })
      aggiornaProfiloLocale({ nome: nome.trim(), username: usernamePulito, bio: bio.trim() })
      setSalvato(true)
    } catch (e) {
      setErrore(e.message)
    } finally {
      setSalvando(false)
    }
  }

  if (modalitaDati === 'demo' || !utente) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <h1 className="text-xl font-bold">Impostazioni</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {modalitaDati === 'demo'
            ? 'Per modificare il profilo serve Supabase: aggiungi le chiavi in .env (vedi README).'
            : 'Per modificare il profilo devi accedere.'}
        </p>
        <Bottone comeFiglio variante="contorno" className="mt-6">
          <Link to={modalitaDati === 'demo' ? '/' : '/accedi'}>
            {modalitaDati === 'demo' ? 'Torna alla home' : "Vai all'accesso"}
          </Link>
        </Bottone>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-lg space-y-6 py-4">
      <header>
        <h1 className="text-2xl font-bold">Impostazioni</h1>
        <p className="text-sm text-muted-foreground">Il tuo profilo e l'aspetto del sito.</p>
      </header>

      <Card>
        <CardIntestazione>
          <CardTitolo className="text-base">Profilo</CardTitolo>
        </CardIntestazione>
        <CardContenuto>
          <form onSubmit={salva} className="space-y-3">
            <label className="block space-y-1">
              <span className="text-sm font-medium">Nome visualizzato</span>
              <Input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Es. Mara Fontana" />
            </label>
            <label className="block space-y-1">
              <span className="text-sm font-medium">Username</span>
              <Input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="es. pixelmara"
              />
              <span className="block text-xs text-muted-foreground">
                Il tuo profilo sarà freehub…/u/{username || '…'}
              </span>
            </label>
            <label className="block space-y-1">
              <span className="text-sm font-medium">Bio</span>
              <textarea
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                rows={3}
                placeholder="Due righe su di te"
                className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>
            {errore && (
              <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
                {errore}
              </p>
            )}
            {salvato && (
              <p className="rounded-md bg-primary/10 px-3 py-2 text-sm text-foreground" role="status">
                Profilo salvato ✓
              </p>
            )}
            <Bottone tipo="submit" disabled={salvando}>
              <Save /> {salvando ? 'Salvo…' : 'Salva profilo'}
            </Bottone>
          </form>
        </CardContenuto>
      </Card>

      <Card>
        <CardIntestazione>
          <CardTitolo className="text-base">Tema</CardTitolo>
        </CardIntestazione>
        <CardContenuto className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            {tema === 'scuro' ? 'Tema scuro (predefinito)' : 'Tema chiaro'}
          </p>
          <Bottone variante="contorno" dimensione="sm" onClick={cambiaTema}>
            {tema === 'scuro' ? <Sun /> : <Moon />} Passa al tema{' '}
            {tema === 'scuro' ? 'chiaro' : 'scuro'}
          </Bottone>
        </CardContenuto>
      </Card>

      <Card>
        <CardIntestazione>
          <CardTitolo className="text-base">Account</CardTitolo>
        </CardIntestazione>
        <CardContenuto>
          <p className="text-sm text-muted-foreground">Collegato come {utente.email}</p>
          <Bottone variante="contorno" dimensione="sm" className="mt-3" onClick={() => esci()}>
            <LogOut /> Esci
          </Bottone>
        </CardContenuto>
      </Card>
    </div>
  )
}
