/**
 * Scansione antivirus OPZIONALE con ClamAV (Fase 6).
 *
 * ClamAV NON è obbligatorio: il sito funziona benissimo anche senza. Se un
 * giorno vuoi attivarlo, basta questo:
 *   1. installi ClamAV (su Mac: `brew install clamav`);
 *   2. copi la configurazione di esempio e avvii il demone clamd:
 *        cp /opt/homebrew/etc/clamav/clamd.conf.sample /opt/homebrew/etc/clamav/clamd.conf
 *        clamd
 *   3. aggiungi in .env:  CLAMAV_HOST=127.0.0.1  e  CLAMAV_PORT=3310
 *
 * Come si parla con clamd: protocollo «INSTREAM». Si apre una connessione
 * TCP, si invia il comando «zINSTREAM\0», poi il file a pezzi (ogni pezzo
 * preceduto dalla sua lunghezza in 4 byte), infine un pezzo di lunghezza
 * zero per dire «finito». clamd risponde: «OK» (pulito), «FOUND: <virus>»
 * (infetto) oppure «ERROR …». Nessuna chiave segreta: clamd ascolta in
 * locale e fa da motore di scansione, il resto lo sa solo questo modulo.
 */
import net from 'node:net'

// La scansione è disponibile solo se le due variabili d'ambiente sono impostate
export function clamdConfigurato() {
  return Boolean(process.env.CLAMAV_HOST && process.env.CLAMAV_PORT)
}

/**
 * Manda un buffer (un file in memoria) a clamd e legge il verdetto.
 * @param {Buffer} buffer il file da controllare
 * @returns {Promise<{infetto: boolean, dettaglio: string}>}
 */
export function scansionaBuffer(buffer) {
  return new Promise((risolvi, rifiuta) => {
    if (!clamdConfigurato()) {
      return rifiuta(new Error(
        'ClamAV non configurato: aggiungi CLAMAV_HOST e CLAMAV_PORT in .env (vedi README).',
      ))
    }
    const host = process.env.CLAMAV_HOST
    const porta = Number(process.env.CLAMAV_PORT)
    const PEZZO = 8192 // byte inviati per volta

    const socket = net.connect({ host, port: porta })
    socket.setTimeout(30_000)

    let risposta = Buffer.alloc(0)
    const fallisci = (errore) => {
      socket.destroy()
      rifiuta(errore)
    }

    socket.on('timeout', () => fallisci(new Error('ClamAV non risponde (timeout di 30 secondi).')))
    socket.on('error', (errore) => fallisci(new Error(`ClamAV irraggiungibile: ${errore.message}`)))

    socket.on('connect', () => {
      socket.write('zINSTREAM\0')
      // Il file va a pezzi: ogni pezzo con la sua lunghezza davanti
      for (let inizio = 0; inizio < buffer.length; inizio += PEZZO) {
        const pezzo = buffer.subarray(inizio, inizio + PEZZO)
        const lunghezza = Buffer.alloc(4)
        lunghezza.writeUInt32BE(pezzo.length)
        socket.write(Buffer.concat([lunghezza, pezzo]))
      }
      // Lunghezza zero = file finito: clamd può dare il verdetto
      socket.write(Buffer.alloc(4))
    })

    socket.on('data', (dati) => {
      risposta = Buffer.concat([risposta, dati])
    })

    socket.on('end', () => {
      const esito = risposta.toString('utf8').replace(/\0/g, '').trim()
      if (esito === 'OK') {
        risolvi({ infetto: false, dettaglio: 'Nessuna infezione trovata.' })
      } else if (esito.startsWith('FOUND')) {
        // Risposta tipo «stream: Eicar-Test-Signature FOUND»
        const nome = esito.replace(/^.*FOUND:?/i, '').trim() || 'virus sconosciuto'
        risolvi({ infetto: true, dettaglio: nome })
      } else {
        rifiuta(new Error(`ClamAV ha risposto in modo inatteso: ${esito || '(nessuna risposta)'}`))
      }
    })
  })
}
