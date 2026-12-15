import { describe, it, expect } from 'vitest'
import { validaPubblicazione, percorsoValido, dimensioneProgetto } from './validazione.mjs'

// Il «proprietario» dei file nelle prove: i percorsi devono stare in questa cartella
const UTENTE = 'abc-123'
const MB = 1024 * 1024

function baseFile(piattaforma = 'windows', dimensione = 10 * MB) {
  return {
    piattaforma,
    file_path: `utenti/${UTENTE}/file/${Date.now()}-gioco.zip`,
    file_nome: 'gioco.zip',
    file_dimensione: dimensione,
  }
}

function corpoValido(extra = {}) {
  return {
    titolo: 'Il mio gioco',
    tipo: 'gioco',
    diritti_confermati: true,
    files: [baseFile()],
    ...extra,
  }
}

describe('validaPubblicazione (B1 + A4)', () => {
  it('accetta una pubblicazione corretta', () => {
    expect(validaPubblicazione(corpoValido(), UTENTE)).toBeNull()
  })

  it('rifiuta senza la conferma dei diritti (A4)', () => {
    const risultato = validaPubblicazione(corpoValido({ diritti_confermati: false }), UTENTE)
    expect(risultato?.status).toBe(400)
    expect(risultato?.message).toContain('diritti')
  })

  it('rifiuta un file fuori dalla cartella dell\'autore', () => {
    const corpo = corpoValido()
    corpo.files = [{ ...baseFile(), file_path: 'utenti/ALTRO-ID/file/x.zip' }]
    expect(validaPubblicazione(corpo, UTENTE)?.message).toContain('Percorso')
  })

  it('rifiuta un\'estensione non prevista per la piattaforma', () => {
    const corpo = corpoValido()
    corpo.files = [{ ...baseFile('windows'), file_nome: 'virus.bat' }]
    const risultato = validaPubblicazione(corpo, UTENTE)
    expect(risultato?.status).toBe(400)
    expect(risultato?.message).toContain('zip, exe, msi')
  })

  it('rifiuta un file sopra i 200 MB', () => {
    const corpo = corpoValido()
    corpo.files = [{ ...baseFile('windows', 201 * MB) }]
    expect(validaPubblicazione(corpo, UTENTE)?.message).toContain('200 MB')
  })

  it('rifiuta un libro con estensione sbagliata', () => {
    const risultato = validaPubblicazione(
      {
        titolo: 'Libro',
        tipo: 'libro',
        diritti_confermati: true,
        file_path: `utenti/${UTENTE}/file/libro.exe`,
        file_nome: 'libro.exe',
        file_dimensione: 5 * MB,
      },
      UTENTE,
    )
    expect(risultato?.message).toContain('EPUB, PDF o TXT')
  })

  it('accetta un libro EPUB', () => {
    expect(
      validaPubblicazione(
        {
          titolo: 'Libro',
          tipo: 'libro',
          diritti_confermati: true,
          file_path: `utenti/${UTENTE}/file/libro.epub`,
          file_nome: 'libro.epub',
          file_dimensione: 5 * MB,
        },
        UTENTE,
      ),
    ).toBeNull()
  })

  it('rifiuta la copertina che non è un\'immagine', () => {
    const corpo = corpoValido({ cover_path: `utenti/${UTENTE}/coperture/cop.zip` })
    expect(validaPubblicazione(corpo, UTENTE)?.message).toContain('copertina')
  })

  it('rifiuta più di 6 screenshot', () => {
    const cartella = `utenti/${UTENTE}/immagini/`
    const corpo = corpoValido({ immagini: Array.from({ length: 7 }, (_, i) => `${cartella}i${i}.webp`) })
    expect(validaPubblicazione(corpo, UTENTE)?.message).toContain('screenshot')
  })

  it('blocca la pubblicazione oltre la quota per utente', () => {
    const precedenti = [{ files: [{ file_dimensione: 1010 * MB }] }]
    const risultato = validaPubblicazione(
      corpoValido({ files: [baseFile('windows', 20 * MB)] }),
      UTENTE,
      precedenti,
    )
    expect(risultato?.message).toContain('quota')
  })

  it('tariffa la dimensione solo sui file per piattaforma, non anche sul file principale', () => {
    // 3 file da 100 MB: dentro la quota anche se il «principale» duplicasse un file
    const files = ['mac', 'windows', 'linux'].map((piattaforma) => ({
      ...baseFile(piattaforma),
      file_path: `utenti/${UTENTE}/file/${piattaforma}.zip`,
      file_dimensione: 100 * MB,
    }))
    expect(dimensioneProgetto({ files })).toBe(300 * MB)
    expect(dimensioneProgetto({ file_dimensione: 100 * MB })).toBe(100 * MB)
  })
})

describe('percorsoValido', () => {
  it('accetta solo percorsi dentro la cartella utente e non troppo lunghi', () => {
    expect(percorsoValido(`utenti/${UTENTE}/a.webp`, UTENTE)).toBe(true)
    expect(percorsoValido('utenti/altro/a.webp', UTENTE)).toBe(false)
    expect(percorsoValido(`utenti/${UTENTE}/${'a'.repeat(600)}`, UTENTE)).toBe(false)
    expect(percorsoValido(undefined, UTENTE)).toBe(false)
  })
})
