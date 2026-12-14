import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bot, Check, ExternalLink, Eye, EyeOff, Flag, MessageSquare, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react'
import * as db from '@/lib/db'
import { riassuntoSegnalazioni } from '@/lib/moderazione'
import { useAuth } from '@/context/AuthContext'
import { Bottone } from '@/components/ui/bottone'
import { Card, CardContenuto } from '@/components/ui/card'
import { BadgeTipo } from '@/components/ui/badge'
import { Schede, SchedeContenuto, SchedeElenco, SchedeGrilletto } from '@/components/ui/schede'
import { usaTitoloPagina } from '@/lib/hooks'
import { cn, tempoTrascorso, formattaDimensione } from '@/lib/utils'

// Riga di un progetto in coda
function RigaCoda({ progetto, suApprova, suNascondi, suElimina, suScansiona, staLavorando }) {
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
        {/* Il giudizio del moderatore AI, se ne è preoccupato (Fase 5) */}
        {progetto.motivo_ai && (
          <p className="mt-1.5 flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-400">
            <Bot className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            <span>
              AI ({progetto.punteggio_ai ?? 0} punti): {progetto.motivo_ai}
            </span>
          </p>
        )}
        {/* (Fase 6) Esito dell'ultima scansione antivirus, se c'è stata */}
        {progetto.scan_clamav && (
          <p className="mt-1.5 text-xs">
            {progetto.scan_clamav === 'pulito' ? (
              <span className="text-green-700 dark:text-green-400">
                🛡 ClamAV: nessuna infezione trovata
              </span>
            ) : (
              <span className="text-red-700 dark:text-red-400">
                🦠 ClamAV: file segnato come infetto — verificare
              </span>
            )}
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {/* Scansione antivirus opzionale (Fase 6): serve clamd configurato in .env */}
        {progetto.file_path && suScansiona && (
          <Bottone
            variante="contorno"
            dimensione="sm"
            disabled={staLavorando}
            onClick={() => suScansiona(progetto)}
          >
            <ShieldCheck /> {progetto.scan_clamav ? 'Riscansiona' : 'Scansiona'}
          </Bottone>
        )}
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

// Riga di un commento nascosto (dal filtro AI o da un moderatore), da revisionare
function RigaCommentoNascosto({ commento, suRiapri, suElimina, staLavorando }) {
  return (
    <li className="rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">{commento.autore?.nome ?? 'Sconosciuto'}</span>
        <span className="text-xs text-muted-foreground">· {tempoTrascorso(commento.creato_il)}</span>
        {commento.progetto_slug ? (
          <Link
            to={`/p/${commento.progetto_slug}`}
            className="ml-auto inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            {commento.progetto_titolo} <ExternalLink className="size-3" aria-hidden="true" />
          </Link>
        ) : (
          <span className="ml-auto text-xs text-muted-foreground">{commento.progetto_titolo}</span>
        )}
      </div>
      <p className="mt-2 rounded-lg bg-muted/40 p-2.5 text-sm">{commento.testo}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Bottone variante="contorno" dimensione="sm" disabled={staLavorando} onClick={suRiapri}>
          <Eye /> Riapri (non era grave)
        </Bottone>
        <Bottone variante="distruttivo" dimensione="sm" disabled={staLavorando} onClick={suElimina}>
          <Trash2 /> Elimina
        </Bottone>
      </div>
    </li>
  )
}

// Etichetta leggibile del tipo di contenuto segnalato
const ETICHETTA_TARGET = { progetto: 'Progetto', commento: 'Commento', utente: 'Profilo' }

// Un gruppo di segnalazioni sullo stesso contenuto, con riassunto dell'AI
function RigaGruppoSegnalazioni({ gruppo, suRisolvi, staLavorando }) {
  const linkTarget = gruppo.target_slug
    ? `/p/${gruppo.target_slug}`
    : gruppo.target_username
      ? `/u/${gruppo.target_username}`
      : null
  return (
    <li className="rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={cn(
            'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium',
            gruppo.aperte > 0 ? 'bg-destructive/10 text-destructive' : 'bg-muted text-muted-foreground',
          )}
        >
          {gruppo.aperte > 0 ? `${gruppo.aperte} aperte` : 'risolte ✓'}
        </span>
        <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
          {ETICHETTA_TARGET[gruppo.target_tipo] ?? 'Contenuto'}
        </span>
        <p className="min-w-0 flex-1 text-sm">{gruppo.riassunto}</p>
        {gruppo.aperte > 0 && (
          <Bottone variante="contorno" dimensione="sm" disabled={staLavorando} onClick={suRisolvi}>
            <Check /> Risolvi tutte
          </Bottone>
        )}
      </div>
      {linkTarget ? (
        <Link
          to={linkTarget}
          className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          {gruppo.target_etichetta ?? `contenuto ${gruppo.target_id.slice(0, 8)}…`}{' '}
          <ExternalLink className="size-3" aria-hidden="true" />
        </Link>
      ) : (
        <p className="mt-1 text-xs text-muted-foreground">
          {gruppo.target_etichetta ?? `contenuto ${gruppo.target_id.slice(0, 8)}…`}
        </p>
      )}
      {gruppo.dettagli.length > 1 && (
        <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
          {gruppo.dettagli.map((dettaglio, i) => (
            <li key={i}>• {dettaglio}</li>
          ))}
        </ul>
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
  const [commentiNascosti, setCommentiNascosti] = useState(null)
  const [errore, setErrore] = useState(null)
  const [staLavorando, setStaLavorando] = useState(false)

  const carica = useCallback(async () => {
    setErrore(null)
    try {
      const [codaNuova, segnalazioniNuove, commentiNuovi] = await Promise.allSettled([
        db.elencoModerazione(),
        db.elencoSegnalazioni(),
        db.elencoCodaCommenti(),
      ])
      if (codaNuova.status === 'fulfilled') setCoda(codaNuova.value)
      else setCoda([])
      if (segnalazioniNuove.status === 'fulfilled') setSegnalazioni(segnalazioniNuove.value)
      else setSegnalazioni([])
      if (commentiNuovi.status === 'fulfilled') setCommentiNascosti(commentiNuovi.value)
      else setCommentiNascosti([])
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
          Il pannello di moderazione è attivo quando il backend è configurato.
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
          Il filtro AI giudica progetti e commenti con regole semplici: rischio basso →
          approvato, medio → in attesa, alto → nascosto. L'AI nasconde e propone, mai cancella:
          qui confermi o riapri con un click.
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
          <SchedeGrilletto value="commenti">
            <MessageSquare className="mr-1 inline size-3.5" aria-hidden="true" />
            Commenti ({(commentiNascosti ?? []).length})
          </SchedeGrilletto>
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
                  suScansiona={(progetto) => conRicarica(() => db.scansionaProgetto(progetto.id))}
                  suElimina={(progetto) => {
                    if (window.confirm(`Eliminare davvero «${progetto.titolo}»? Non si può annullare.`)) {
                      conRicarica(() => db.eliminaProgetto(progetto, utente.id))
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
                      conRicarica(() => db.eliminaProgetto(progetto, utente.id))
                    }
                  }}
                />
              ))}
            </ul>
          )}
        </SchedeContenuto>

        <SchedeContenuto value="commenti" className="mt-4">
          {commentiNascosti === null ? (
            <p className="text-sm text-muted-foreground">Carico…</p>
          ) : commentiNascosti.length === 0 ? (
            <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
              Nessun commento nascosto: il filtro AI non ha bloccato nulla ✓
            </div>
          ) : (
            <ul className="space-y-3">
              {commentiNascosti.map((c) => (
                <RigaCommentoNascosto
                  key={c.id}
                  commento={c}
                  staLavorando={staLavorando}
                  suRiapri={() => conRicarica(() => db.riapriCommento(c.id))}
                  suElimina={() => {
                    if (window.confirm('Eliminare davvero questo commento? Non si può annullare.')) {
                      conRicarica(() => db.eliminaCommento(c.id, c, utente.id))
                    }
                  }}
                />
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            Qui finiscono i commenti nascosti dal filtro AI (rischio alto) e dai moderatori:
            riaprili se era un falso allarme, o eliminali.
          </p>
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
              {/* L'AI raggruppa per contenuto, ordina per gravità e riassume (Fase 5) */}
              {riassuntoSegnalazioni(segnalazioni).map((gruppo) => (
                <RigaGruppoSegnalazioni
                  key={gruppo.target_id}
                  gruppo={gruppo}
                  staLavorando={staLavorando}
                  suRisolvi={() =>
                    conRicarica(async () => {
                      for (const id of gruppo.idAperte) await db.risolviSegnalazione(id)
                    })
                  }
                />
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            Le segnalazioni sullo stesso contenuto sono raggruppate, ordinate per gravità e
            riassunte in una riga: «Risolvi tutte» chiude l'intero gruppo.
          </p>
        </SchedeContenuto>
      </Schede>
    </div>
  )
}
