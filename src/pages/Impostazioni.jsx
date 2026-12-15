import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, LogOut, Monitor, Moon, Save, Sun, ImagePlus, X } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import * as db from '@/lib/db'
import * as storage from '@/lib/storage'
import { Bottone } from '@/components/ui/bottone'
import { Card, CardContenuto, CardIntestazione, CardTitolo } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useTema, useTitoloPagina } from '@/lib/hooks'
import { cn } from '@/lib/utils'

const OPZIONI_TEMA = [
  { valore: 'chiaro', nome: 'Chiaro', dettaglio: 'Sfondo bianco', icona: Sun },
  { valore: 'scuro', nome: 'Scuro', dettaglio: 'Sfondo nero', icona: Moon },
  { valore: 'automatico', nome: 'Automatico', dettaglio: 'Segue il dispositivo', icona: Monitor },
]

export default function Impostazioni() {
  useTitoloPagina('Impostazioni · Freehub')
  const { utente, profilo, pronto, modalitaDati, aggiornaProfiloLocale, esci } = useAuth()
  const { tema, impostaTema } = useTema()
  const [nome, setNome] = useState(profilo?.nome ?? '')
  const [username, setUsername] = useState(profilo?.username ?? '')
  const [bio, setBio] = useState(profilo?.bio ?? '')
  const [avatarFile, setAvatarFile] = useState(null)
  const [coverFile, setCoverFile] = useState(null)
  const [avatarPreview, setAvatarPreview] = useState(
    profilo?.avatar_url ? storage.urlPubblico(profilo.avatar_url) : null,
  )
  const [coverPreview, setCoverPreview] = useState(
    profilo?.cover_url ? storage.urlPubblico(profilo.cover_url) : null,
  )
  const [moduloPronto, setModuloPronto] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [errore, setErrore] = useState('')
  // Cancellazione dell'account: conferma in due passi (basta scrivere «ELIMINA»)
  const [confermaCancellazione, setConfermaCancellazione] = useState(false)
  const [testoConferma, setTestoConferma] = useState('')
  const [cancellando, setCancellando] = useState(false)
  const [erroreCancellazione, setErroreCancellazione] = useState('')

  // Chiama il server, che cancella contenuti, file e profilo; poi esce e
  // ricarica la home da zero (così ogni traccia locale sparisce).
  async function cancellaAccountDefinitivo() {
    setCancellando(true)
    setErroreCancellazione('')
    try {
      await db.cancellaAccount()
      await esci()
      window.location.href = '/'
    } catch (e) {
      setErroreCancellazione(e.message)
      setCancellando(false)
    }
  }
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
    if (!/^[a-z0-9_-]{3,24}$/.test(usernamePulito))
      return setErrore("L'username può contenere solo lettere, numeri, «-» e «_».")
    setSalvando(true)
    try {
      let nuovoAvatar = profilo?.avatar_url
      let nuovoCover = profilo?.cover_url

      if (avatarFile) {
        nuovoAvatar = await storage.caricaFile(avatarFile, { prefisso: 'avatar/' })
      }
      if (coverFile) {
        nuovoCover = await storage.caricaFile(coverFile, { prefisso: 'cover/' })
      }

      await db.aggiornaProfilo(utente.id, {
        nome: nome.trim(),
        username: usernamePulito,
        bio: bio.trim(),
        avatar_url: nuovoAvatar,
        cover_url: nuovoCover,
      })
      aggiornaProfiloLocale({
        nome: nome.trim(),
        username: usernamePulito,
        bio: bio.trim(),
        avatar_url: nuovoAvatar,
        cover_url: nuovoCover,
      })
      setSalvato(true)
    } catch (problema) {
      setErrore(problema.message)
    } finally {
      setSalvando(false)
    }
  }

  function anteprimaFile(file) {
    return URL.createObjectURL(file)
  }

  function anteprimaDaPercorso(percorso) {
    if (!percorso) return null
    return storage.urlPubblico(percorso)
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 py-2 sm:py-5">
      <header>
        <h1 className="text-2xl font-bold">Impostazioni</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Personalizza Freehub come piace a te.
        </p>
      </header>

      <Card>
        <CardIntestazione>
          <CardTitolo className="text-base">Aspetto</CardTitolo>
          <p className="text-sm text-muted-foreground">
            Scegli come visualizzare Freehub su questo dispositivo.
          </p>
        </CardIntestazione>
        <CardContenuto>
          <div className="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Tema del sito">
            {OPZIONI_TEMA.map(({ valore, nome: etichetta, dettaglio, icona: Icona }) => (
              <button
                key={valore}
                type="button"
                role="radio"
                aria-checked={tema === valore}
                onClick={() => impostaTema(valore)}
                className={cn(
                  'flex min-h-24 items-start gap-3 rounded-xl border p-4 text-left transition hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring',
                  tema === valore && 'border-[#01875F] bg-[#01875F]/5 ring-1 ring-[#01875F]',
                )}
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted">
                  <Icona className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{etichetta}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">{dettaglio}</span>
                </span>
                {tema === valore && <Check className="size-4 shrink-0 text-[#01875F]" />}
              </button>
            ))}
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            La preferenza si salva automaticamente in questo browser.
          </p>
        </CardContenuto>
      </Card>

      {modalitaDati === 'demo' || !utente ? (
        <Card>
          <CardIntestazione>
            <CardTitolo className="text-base">Profilo</CardTitolo>
          </CardIntestazione>
          <CardContenuto>
            <p className="text-sm text-muted-foreground">
              {modalitaDati === 'demo'
                ? 'Stai esplorando Freehub in modalità demo. Non serve creare un account per scoprire i progetti.'
                : 'Accedi per gestire il tuo profilo.'}
            </p>
            {!utente && (
              <Bottone comeFiglio className="mt-4 rounded-full">
                <Link to="/accedi">Accedi</Link>
              </Bottone>
            )}
          </CardContenuto>
        </Card>
      ) : (
        <div>
          <Card>
            <CardIntestazione>
              <CardTitolo className="text-base">Profilo</CardTitolo>
            </CardIntestazione>
            <CardContenuto>
              <form onSubmit={salva} className="space-y-6">
                {/* Immagini profilo */}
                <div className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-3">
                      <label className="text-sm font-medium">Avatar</label>
                      <div className="relative group inline-block">
                        {avatarPreview && (
                          <>
                            <div className="size-24 rounded-full overflow-hidden border border-muted">
                              <img src={avatarPreview} alt="Avatar" className="size-full object-cover" />
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setAvatarFile(null)
                                setAvatarPreview(anteprimaDaPercorso(profilo?.avatar_url))
                              }}
                              className="absolute -right-1 -top-1 z-10 size-6 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80 transition"
                              aria-label="Rimuovi avatar"
                            >
                              <X className="size-3.5" />
                            </button>
                          </>
                        )}
                        {/* L'input file vive DENTRO l'etichetta: così un click
                            sull'etichetta apre davvero il selettore di file */}
                        <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-full border border-dashed px-4 py-2 text-sm text-muted-foreground hover:border-primary hover:text-primary transition">
                          <ImagePlus className="size-4" />
                          {avatarFile ? 'Cambia avatar' : 'Scegli avatar'}
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0]
                              e.target.value = '' // permette di riscegliere lo stesso file
                              if (!f) return
                              setAvatarFile(f)
                              setAvatarPreview(anteprimaFile(f))
                            }}
                          />
                        </label>
                      </div>
                    </div>
                    <div className="space-y-3">
                      <label className="text-sm font-medium">Immagine di copertina</label>
                      <div className="relative group">
                        {/* Cornice con i bordi arrotondati che taglia l'immagine */}
                        <div className="aspect-[16/6] rounded-xl overflow-hidden border border-muted">
                          {coverPreview && (
                            <img src={coverPreview} alt="Copertina" className="size-full object-cover" />
                          )}
                        </div>
                        {coverPreview && (
                          <button
                            type="button"
                            onClick={() => {
                              setCoverFile(null)
                              setCoverPreview(anteprimaDaPercorso(profilo?.cover_url))
                            }}
                            className="absolute -right-1 -top-1 z-10 size-6 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80 transition"
                            aria-label="Rimuovi copertina"
                          >
                            <X className="size-3.5" />
                          </button>
                        )}
                        {/* L'etichetta copre tutta l'area e contiene l'input:
                            senza copertina è sempre visibile, altrimenti appare
                            al passaggio del mouse */}
                        <label
                          className={
                            'absolute inset-0 flex cursor-pointer flex-col items-center justify-center gap-2 px-4 py-3 text-center font-medium transition ' +
                            (coverPreview
                              ? 'bg-black/40 text-white opacity-0 group-hover:opacity-100 focus-within:opacity-100'
                              : 'border border-dashed text-muted-foreground hover:border-primary hover:text-primary')
                          }
                        >
                          <ImagePlus className="size-5" />
                          {coverFile ? 'Cambia copertina' : 'Aggiungi copertina'}
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0]
                              e.target.value = '' // permette di riscegliere lo stesso file
                              if (!f) return
                              setCoverFile(f)
                              setCoverPreview(anteprimaFile(f))
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <label className="block space-y-1.5">
                    <span className="text-sm font-medium">Nome visualizzato</span>
                    <Input
                      value={nome}
                      onChange={(evento) => setNome(evento.target.value)}
                      placeholder="Es. Mara Fontana"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-sm font-medium">Nome utente</span>
                    <Input
                      value={username}
                      onChange={(evento) => setUsername(evento.target.value)}
                      placeholder="es. pixelmara"
                    />
                    <span className="block text-xs text-muted-foreground">
                      Il tuo profilo: freehub…/u/{username || '…'}
                    </span>
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-sm font-medium">Presentazione</span>
                    <textarea
                      value={bio}
                      onChange={(evento) => setBio(evento.target.value)}
                      rows={3}
                      placeholder="Due righe su di te"
                      className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                  </label>
                  {errore && (
                    <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                      {errore}
                    </p>
                  )}
                  {salvato && (
                    <p role="status" className="rounded-lg bg-[#01875F]/10 px-3 py-2 text-sm">
                      Profilo salvato.
                    </p>
                  )}
                  <Bottone tipo="submit" disabled={salvando}>
                    <Save /> {salvando ? 'Salvo…' : 'Salva profilo'}
                  </Bottone>
                </div>
              </form>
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

          {/* Zona pericolosa: cancellazione definitiva (promessa dai Termini) */}
          <Card className="border-destructive/40">
            <CardIntestazione>
              <CardTitolo className="text-base text-destructive">Cancella account</CardTitolo>
            </CardIntestazione>
            <CardContenuto className="space-y-3">
              <p className="text-sm text-muted-foreground">
                Rimuove <strong className="text-foreground">in modo definitivo</strong> i tuoi
                progetti (con i file), i commenti, i like, i follow, le letture, le notifiche e il
                tuo profilo. Non si può annullare.
              </p>
              {!confermaCancellazione ? (
                <Bottone
                  variante="distruttivo"
                  dimensione="sm"
                  onClick={() => setConfermaCancellazione(true)}
                >
                  Cancella il tuo account
                </Bottone>
              ) : (
                <div className="space-y-2">
                  <p className="text-sm">
                    Per confermare scrivi <strong className="text-foreground">ELIMINA</strong> nel
                    campo qui sotto.
                  </p>
                  <Input
                    value={testoConferma}
                    onChange={(e) => setTestoConferma(e.target.value)}
                    placeholder="ELIMINA"
                    aria-label="Scrivi ELIMINA per confermare"
                  />
                  {erroreCancellazione && (
                    <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
                      {erroreCancellazione}
                    </p>
                  )}
                  <div className="flex gap-2">
                    <Bottone
                      variante="distruttivo"
                      disabled={testoConferma !== 'ELIMINA' || cancellando}
                      onClick={cancellaAccountDefinitivo}
                    >
                      {cancellando ? 'Cancellazione…' : 'Elimina per sempre'}
                    </Bottone>
                    <Bottone
                      variante="contorno"
                      disabled={cancellando}
                      onClick={() => { setConfermaCancellazione(false); setTestoConferma('') }}
                    >
                      Annulla
                    </Bottone>
                  </div>
                </div>
              )}
            </CardContenuto>
          </Card>
        </div>
      )}
    </div>
  )
}
