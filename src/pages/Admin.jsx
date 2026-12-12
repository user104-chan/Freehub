import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, ExternalLink, EyeOff, Flag, ShieldAlert, Trash2 } from 'lucide-react'
import * as db from '@/lib/db'
import { useAuth } from '@/context/AuthContext'
import { Bottone } from '@/components/ui/bottone'
import { Card, CardContenuto } from '@/components/ui/card'
import { BadgeTipo } from '@/components/ui/badge'
import { Schede, SchedeContenuto, SchedeElenco, SchedeGrilletto } from '@/components/ui/schede'
import { usaTitoloPagina } from '@/lib/hooks'
import { tempoTrascorso, formattaDimensione } from '@/lib/utils'

// Riga di un progetto in coda
function RigaCoda({ progetto, suApprova, suNascondi, suElimina, staLavorando }) {
  return (
    <li className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <BadgeTipo tipo={progetto.tipo} />
          <Link to={`/p/${progetto.slug}`} className="font-medium hover:text-primary">
            {progetto.titolo}
          </Link>
          <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
            {progetto.stato === 'in_attesa' ? '⏳ in attesa' : '👁 nascosto'}
          </span>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          di @{progetto.autore?.username ?? '?'} · {formattaDimensione(progetto.file_dimensione)} ·
          pubblicato {tempoTrascorso(progetto.creato_il)}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {progetto.stato !== 'approvato' && (
          <Bottone dimensione="sm" disabled={staLavorando} onClick={() => suApprova(progetto)}>
            <Check /> Approva
          </Bottone>
        )}
        {progetto.stato !== 'nascosto' && (
          <Bottone variante="contorno" dimensione="sm" disabled={staLavorando} onClick={() => suNascondi(progetto)}>
            <EyeOff /> Nascondi
          </Bottone>
        )}
        <Bottone variante="distruttivo" dimensione="sm" disabled={staLavorando} onClick={() => suElimina(progetto)}>
          <Trash2 /> Elimina
        </Bottone>
        <Bottone variante="fantasma" dimensione="sm" comeFiglio>
          <Link to={`/p/${progetto.slug}`} aria-label={`Apri la pagina di ${progetto.titolo}`}>
            <ExternalLink />
          </Link>
        </Bottone>
      </div>
    </li>
  )
}

// Riga di una segnalazione
function RigaSegnalazione({ segnalazione, suRisolvi, staLavorando }) {
  return (
    <li className="flex flex-col gap-2 rounded-xl border bg-card p-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="text-sm">{segnalazione.motivo}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          progetto {segnalazione.target_id.slice(0, 8)}… · ricevuta {tempoTrascorso(segnalazione.creato_il)}
        </p>
      </div>
      {segnalazione.stato === 'aperta' ? (
        <Bottone variante="contorno" dimensione="sm" disabled={staLavorando} onClick={() => suRisolvi(segnalazione)}>
          <Check /> Risolta
        </Bottone>
      ) : (
        <span className="text-xs text-muted-foreground">risolta ✓</span>
      )}
    </li>
  )
}

// Pannello di moderazione: solo moderatori e admin
export default function Admin() {
  usaTitoloPagina('Moderazione · FreeHub')
  const { utente, èModeratore, pronto, modalitaDati } = useAuth()

  const [scheda, setScheda] = useState('coda')
  const [coda, setCoda] = useState(null)
  const [segnalazioni, setSegnalazioni] = useState(null)
  const [errore, setErrore] = useState(null)
  const [staLavorando, setStaLavorando] = useState(false)

  const carica = useCallback(async () => {
    setErrore(null)
    try {
      const [codaNuova, segnalazioniNuove] = await Promise.allSettled([
        db.elencoModerazione(),
        db.elencoSegnalazioni(),
      ])
      if (codaNuova.status === 'fulfilled') setCoda(codaNuova.value)
      else setCoda([])
      if (segnalazioniNuove.status === 'fulfilled') setSegnalazioni(segnalazioniNuove.value)
      else setSegnalazioni([])
    } catch (e) {
      setErrore(e.message)
    }
  }, [])

  useEffect(() => {
    if (utente && èModeratore) carica()
  }, [utente, èModeratore, carica])

  async function conRicarica(azione) {
    setStaLavorando(true)
    setErrore(null)
    try {
      await azione()
      await carica()
    } catch (e) {
      setErrore(e.message)
    } finally {
      setStaLavorando(false)
    }
  }

  if (modalitaDati === 'demo') {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <h1 className="text-xl font-bold">Pannello di moderazione</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Serve Supabase: aggiungi le chiavi in .env ed esegui schema.sql (vedi README).
        </p>
      </div>
    )
  }

  if (!pronto) return null

  if (!utente) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <ShieldAlert className="mx-auto size-10 text-muted-foreground" aria-hidden="true" />
        <h1 className="mt-4 text-xl font-bold">Area riservata</h1>
        <p className="mt-2 text-sm text-muted-foreground">Accedi con un account moderatore o admin.</p>
        <Bottone comeFiglio className="mt-6">
          <Link to="/accedi">Vai all'accesso</Link>
        </Bottone>
      </div>
    )
  }

  if (!èModeratore) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <ShieldAlert className="mx-auto size-10 text-muted-foreground" aria-hidden="true" />
        <h1 className="mt-4 text-xl font-bold">Solo per moderatori e admin</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Il tuo ruolo è «{èModeratore ? 'moderatore' : 'utente'}». Per diventare admin, dopo esserti
          registrato esegui nel SQL Editor:
          <code className="mt-2 block rounded-md bg-muted px-2 py-1 text-xs">
            update public.profiles set ruolo = 'admin' where username = 'tuo-username';
          </code>
        </p>
      </div>
    )
  }

  const inAttesa = (coda ?? []).filter((p) => p.stato === 'in_attesa')
  const nascosti = (coda ?? []).filter((p) => p.stato === 'nascosto')

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold">Moderazione</h1>
        <p className="text-sm text-muted-foreground">
          Approva, nascondi o elimina i progetti. L'AI moderatrice arriverà nella Fase 5: l'AI
          nasconde e propone, l'admin conferma con un click.
        </p>
      </header>

      {errore && (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
          {errore}
        </p>
      )}

      <Schede value={scheda} onValueChange={setScheda}>
        <SchedeElenco>
          <SchedeGrilletto value="coda">
            Coda ({inAttesa.length})
          </SchedeGrilletto>
          <SchedeGrilletto value="nascosti">Nascosti ({nascosti.length})</SchedeGrilletto>
          <SchedeGrilletto value="segnalazioni">
            Segnalazioni ({(segnalazioni ?? []).filter((s) => s.stato === 'aperta').length})
          </SchedeGrilletto>
        </SchedeElenco>

        <SchedeContenuto value="coda" className="mt-4">
          {coda === null ? (
            <p className="text-sm text-muted-foreground">Carico…</p>
          ) : inAttesa.length === 0 ? (
            <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
              Nessun progetto in attesa: la coda è vuota ✓
            </div>
          ) : (
            <ul className="space-y-3">
              {inAttesa.map((p) => (
                <RigaCoda
                  key={p.id}
                  progetto={p}
                  staLavorando={staLavorando}
                  suApprova={(progetto) => conRicarica(() => db.cambiaStatoProgetto(progetto.id, 'approvato'))}
                  suNascondi={(progetto) => conRicarica(() => db.cambiaStatoProgetto(progetto.id, 'nascosto'))}
                  suElimina={(progetto) => {
                    if (window.confirm(`Eliminare davvero «${progetto.titolo}»? Non si può annullare.`)) {
                      conRicarica(() => db.eliminaProgetto(progetto))
                    }
                  }}
                />
              ))}
            </ul>
          )}
        </SchedeContenuto>

        <SchedeContenuto value="nascosti" className="mt-4">
          {nascosti.length === 0 ? (
            <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
              Nessun progetto nascosto.
            </div>
          ) : (
            <ul className="space-y-3">
              {nascosti.map((p) => (
                <RigaCoda
                  key={p.id}
                  progetto={p}
                  staLavorando={staLavorando}
                  suApprova={(progetto) => conRicarica(() => db.cambiaStatoProgetto(progetto.id, 'approvato'))}
                  suNascondi={() => {}}
                  suElimina={(progetto) => {
                    if (window.confirm(`Eliminare davvero «${progetto.titolo}»? Non si può annullare.`)) {
                      conRicarica(() => db.eliminaProgetto(progetto))
                    }
                  }}
                />
              ))}
            </ul>
          )}
        </SchedeContenuto>

        <SchedeContenuto value="segnalazioni" className="mt-4">
          {!segnalazioni ? (
            <p className="text-sm text-muted-foreground">Carico…</p>
          ) : segnalazioni.length === 0 ? (
            <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
              <Flag className="mx-auto mb-2 size-6" aria-hidden="true" />
              Nessuna segnalazione: la community si comporta bene ✓
            </div>
          ) : (
            <ul className="space-y-3">
              {segnalazioni.map((s) => (
                <RigaSegnalazione
                  key={s.id}
                  segnalazione={s}
                  staLavorando={staLavorando}
                  suRisolvi={(segnalazione) => conRicarica(() => db.risolviSegnalazione(segnalazione.id))}
                />
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            In Fase 5 l'AI raggrupperà le segnalazioni sullo stesso contenuto, le ordinerà per
            gravità e scriverà un riassunto.
          </p>
        </SchedeContenuto>
      </Schede>
    </div>
  )
}
