import InArrivo from '@/pages/InArrivo'

/*
 * Le «Collezioni» (liste di progetti curate dagli utenti) sono una funzione
 * in preparazione: le pagine di dettaglio esistono già in src/pages, ma al
 * livello dati mancano ancora le funzioni (collezionePerSlug e compagnie in
 * src/lib/db.js). Finché non ci sono, tutte le rotte /collezioni mostrano
 * questo biglietto onesto invece di un errore.
 */
export default function Collezioni() {
  return (
    <InArrivo
      titolo="Le collezioni arrivano presto"
      fase="7"
      testo="Saranno liste di progetti curate dagli utenti, da seguire e condividere."
    />
  )
}
