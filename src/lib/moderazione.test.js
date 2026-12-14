import { describe, it, expect } from 'vitest'
import { valutaContenuto, riassuntoSegnalazioni } from '@/lib/moderazione'
import { estensioneDi, LIMITI, ESTENSIONI_PIATTAFORMA } from '@/lib/limiti'
import { punteggioTendenza } from '@/lib/trending'

describe('valutaContenuto — il rischio decide lo stato del progetto', () => {
  it('testo pulito: rischio basso → approvato', () => {
    const g = valutaContenuto({ titolo: 'Gioco di puzzle', descrizione: 'Un gioco di puzzle rilassante, con livelli progressivi e nessun contenuto problematico.' })
    expect(g.rischio).toBe('basso')
  })

  it('link abbreviatori e spam: rischio medio o alto → in attesa o nascosto', () => {
    const g = valutaContenuto({
      titolo: 'Offerta',
      descrizione: `Scarica gratis ${'gratuito spettacolare vincita '.repeat(4)} http://bit.ly/x http://tinyurl.com/y`,
      tag: ['casino', 'gratis'],
    })
    expect(['medio', 'alto']).toContain(g.rischio)
  })

  it('linguaggio offensivo: rischio alto → nascosto', () => {
    const g = valutaContenuto({
      titolo: 'che schifo',
      descrizione: 'sei un stupido idiota, vai a quel paese, stupido, idiota, schifoso cretino',
    })
    expect(g.rischio).toBe('alto')
  })

  it('non mostra mai il punteggio agli utenti, solo frasi leggibili', () => {
    const g = valutaContenuto({ descrizione: 'spam spam spam http://bit.ly/x' })
    expect(typeof g.punteggio).toBe('number') // resta interno (colonna punteggio_ai)
    g.motivi.forEach((m) => expect(typeof m).toBe('string'))
  })
})

describe('riassuntoSegnalazioni — raggruppa per tipo e contenuto (A2)', () => {
  const segnalazioni = [
    { id: 'r1', target_tipo: 'progetto', target_id: 'p1', motivo: 'spam pubblicitario continuo', stato: 'aperta', target_etichetta: 'Gioco X', target_slug: 'gioco-x' },
    { id: 'r2', target_tipo: 'progetto', target_id: 'p1', motivo: 'spam e link sospetti', stato: 'aperta', target_etichetta: 'Gioco X', target_slug: 'gioco-x' },
    { id: 'r3', target_tipo: 'commento', target_id: 'c1', motivo: 'insulti verso un altro utente', stato: 'aperta', target_etichetta: 'commento su «Gioco X»', target_slug: 'gioco-x' },
    { id: 'r4', target_tipo: 'utente', target_id: 'u1', motivo: 'profilo truffa', stato: 'aperta', target_username: 'truffa' },
  ]

  it('raggruppa le segnalazioni dello stesso contenuto', () => {
    const gruppi = riassuntoSegnalazioni(segnalazioni)
    expect(gruppi).toHaveLength(3)
    const progetto = gruppi.find((g) => g.target_tipo === 'progetto')
    expect(progetto.numero).toBe(2)
    expect(progetto.aperte).toBe(2)
    expect(progetto.target_slug).toBe('gioco-x')
  })

  it('tiene separati i tipi diversi anche con lo stesso id', () => {
    const gruppi = riassuntoSegnalazioni([
      { id: 'a', target_tipo: 'progetto', target_id: 'x', motivo: 'spam', stato: 'aperta' },
      { id: 'b', target_tipo: 'utente', target_id: 'x', motivo: 'truffa', stato: 'aperta' },
    ])
    expect(gruppi).toHaveLength(2)
    expect(gruppi.map((g) => g.target_tipo).sort()).toEqual(['progetto', 'utente'])
  })

  it('ordina per gravità: prima le più segnalate', () => {
    const gruppi = riassuntoSegnalazioni(segnalazioni)
    expect(gruppi[0].numero).toBe(2)
  })
})

describe('estensioneDi — la stessa lettura del client e del server (B1)', () => {
  it('riconosce le estensioni semplici e le doppie (tar.gz)', () => {
    expect(estensioneDi('gioco.zip')).toBe('zip')
    expect(estensioneDi('ARCHIVIO.TAR.GZ')).toBe('tar.gz')
    expect(estensioneDi('senzaestensione')).toBe('')
  })

  it('le liste ammesse contengono le estensioni principali', () => {
    expect(ESTENSIONI_PIATTAFORMA.libro).toContain('epub')
    expect(ESTENSIONI_PIATTAFORMA.web).toEqual(['html'])
    expect(ESTENSIONI_PIATTAFORMA.windows).toContain('exe')
    expect(LIMITI.dimensioneMassimaFile).toBe(100 * 1024 * 1024)
  })
})

describe('punteggioTendenza — la formula delle specifiche', () => {
  it('(like + commenti*2 + download*0.5) / (ore + 2)^1.5', () => {
    const ora = new Date()
    const progetto = {
      creato_il: new Date(ora.getTime() - 2 * 60 * 60 * 1000).toISOString(), // 2 ore fa
      like_count: 10,
      commenti_count: 2,
      download_count: 4,
    }
    // (10 + 4 + 2) / (2 + 2)^1.5 = 16 / 8 = 2
    expect(punteggioTendenza(progetto)).toBeCloseTo(2, 5)
  })

  it('un progetto più recente con le stesse interazioni vince', () => {
    const ora = new Date()
    const recente = { creato_il: ora.toISOString(), like_count: 5, commenti_count: 0, download_count: 0 }
    const vecchio = {
      creato_il: new Date(ora.getTime() - 100 * 60 * 60 * 1000).toISOString(),
      like_count: 5, commenti_count: 0, download_count: 0,
    }
    expect(punteggioTendenza(recente)).toBeGreaterThan(punteggioTendenza(vecchio))
  })
})
