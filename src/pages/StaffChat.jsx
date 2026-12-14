import { useEffect, useRef, useState } from 'react'
import { SendHorizonal } from 'lucide-react'
import * as db from '@/lib/db'
import { useAuth } from '@/context/AuthContext'
import { Bottone } from '@/components/ui/bottone'
import { Input } from '@/components/ui/input'
import { useTitoloPagina } from '@/lib/hooks'

/*
 * Chat interna dello staff: messaggi tra moderatori e admin, aggiornati
 * automaticamente ogni pochi secondi (polling, senza websocket: più semplice
 * e va bene per pochi utenti).
 */

const AGGIORNAMENTO_MS = 4000

function ora(Data) {
  if (!Data) return ''
  return Data.toLocaleTimeString('it', { hour: '2-digit', minute: '2-digit' })
}

export default function StaffChat() {
  useTitoloPagina('Chat staff · FreeHub')
  const { utente } = useAuth()
  const [messaggi, setMessaggi] = useState(null)
  const [errore, setErrore] = useState('')
  const [testo, setTesto] = useState('')
  const [inviando, setInviando] = useState(false)
  const fineLista = useRef(null)

  async function carica() {
    try {
      const lista = await db.messaggiStaff()
      setMessaggi(lista)
      setErrore('')
    } catch (e) {
      setErrore(e.message)
    }
  }

  // Primo caricamento + polling periodico (solo a pagina visibile)
  useEffect(() => {
    carica()
    const intervallo = setInterval(() => {
      if (document.visibilityState === 'visible') carica()
    }, AGGIORNAMENTO_MS)
    return () => clearInterval(intervallo)
  }, [])

  // Mantieni la vista sull'ultimo messaggio quando arrivano novità
  useEffect(() => {
    if (messaggi?.length) fineLista.current?.scrollIntoView({ block: 'end' })
  }, [messaggi?.length])

  async function invia(evento) {
    evento.preventDefault()
    const t = testo.trim()
    if (!t || inviando) return
    setInviando(true)
    try {
      await db.inviaMessaggioStaff(t)
      setTesto('')
      await carica()
    } catch (e) {
      setErrore(e.message)
    } finally {
      setInviando(false)
    }
  }

  return (
    <div className="flex h-[calc(100svh-190px)] min-h-80 flex-col rounded-xl border bg-card">
      <header className="border-b px-4 py-3">
        <h1 className="text-sm font-semibold">Chat dello staff</h1>
        <p className="text-xs text-muted-foreground">
          Solo moderatori e admin · si aggiorna ogni {AGGIORNAMENTO_MS / 1000} secondi
        </p>
      </header>

      <div className="flex-1 space-y-2 overflow-y-auto px-4 py-3">
        {messaggi === null && !errore && (
          <p className="text-sm text-muted-foreground">Carico la chat…</p>
        )}
        {errore && <p className="text-sm text-destructive">{errore}</p>}
        {messaggi?.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Nessun messaggio: scrivi il primo per coordinarti con lo staff.
          </p>
        )}
        {messaggi?.map((m) => {
          const mio = m.user_id === utente?.id
          return (
            <div key={m.id} className={mio ? 'flex justify-end' : 'flex justify-start'}>
              <div
                className={
                  'max-w-[75%] rounded-2xl px-3 py-2 text-sm ' +
                  (mio ? 'bg-[#01875F] text-white' : 'bg-muted')
                }
              >
                {!mio && (
                  <p className="text-xs font-semibold opacity-80">{m.nome}</p>
                )}
                <p className="whitespace-pre-wrap break-words">{m.testo}</p>
                <p className={'mt-0.5 text-right text-[10px] ' + (mio ? 'text-white/70' : 'text-muted-foreground')}>
                  {ora(m.creato_il)}
                </p>
              </div>
            </div>
          )
        })}
        <div ref={fineLista} />
      </div>

      <form onSubmit={invia} className="flex gap-2 border-t p-3">
        <Input
          value={testo}
          onChange={(e) => setTesto(e.target.value)}
          placeholder="Scrivi allo staff…"
          maxLength={1000}
          aria-label="Messaggio per lo staff"
        />
        <Bottone tipo="submit" disabled={!testo.trim() || inviando} aria-label="Invia messaggio">
          <SendHorizonal />
        </Bottone>
      </form>
    </div>
  )
}
