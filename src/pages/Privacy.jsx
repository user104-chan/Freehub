import { useTitoloPagina } from '@/lib/hooks'
import { EMAIL_CONTATTO } from '@/lib/contatto'

/*
 * Informativa sul trattamento dei dati personali (GDPR).
 * Testi brevi e in italiano semplice. Dati di contatto reali già inseriti.
 */

function Sezione({ titolo, children }) {
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold">{titolo}</h2>
      {children}
    </section>
  )
}

export default function Privacy() {
  useTitoloPagina('Privacy · FreeHub')
  return (
    <article className="mx-auto max-w-2xl space-y-8 text-sm leading-6 text-muted-foreground">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold text-foreground">Informativa sulla privacy</h1>
        <p>Ultimo aggiornamento: 13/12/2026.</p>
      </header>

      <p>
        FreeHub («il sito») è una piattaforma dove chiunque può pubblicare giochi, app e libri
        digitali e interagire con i contenuti degli altri. Questa pagina spiega, in modo semplice,
        quali dati raccogliamo e come li usiamo. Il responsabile del trattamento è
        <strong className="text-foreground"> Freehub's creator</strong>, contattabile
        all'indirizzo <strong className="text-foreground">{EMAIL_CONTATTO}</strong>.
      </p>

      <Sezione titolo="Quali dati raccogliamo">
        <ul className="list-disc space-y-1 pl-5">
          <li><strong className="text-foreground">Account</strong>: email, nome utente, avatar facoltativo e bio facoltativa.</li>
          <li><strong className="text-foreground">Contenuti che pubblichi</strong>: progetti, file caricati, descrizioni, immagini, tag.</li>
          <li><strong className="text-foreground">Interazioni</strong>: like, commenti, profili seguiti, segnalazioni.</li>
          <li><strong className="text-foreground">Lettura dei libri</strong>: ultima pagina letta, segnalibri ed evidenziazioni, per farti riprendere da dove hai lasciato.</li>
          <li><strong className="text-foreground">Dati tecnici</strong>: quelli minimi di funzionamento dei servizi usati (accesso, sicurezza, log).</li>
        </ul>
      </Sezione>

      <Sezione titolo="Perché li usiamo">
        <p>
          Usiamo i dati solo per far funzionare il sito: creare e gestire l'account, pubblicare e
          mostrare i contenuti, permettere like e commenti, moderare secondo le regole dei Termini,
          e rispondere alle richieste. Non vendiamo i dati e non li usiamo per pubblicità.
        </p>
      </Sezione>

      <Sezione titolo="Dove stanno i dati">
        <p>
          I dati sono conservati presso i servizi tecnici del sito: autenticazione, profili e file
          su Supabase, catalogo e contenuti su PocketBase (SQLite) sui server del sito. Questi
          servizi agiscono come incaricati del trattamento; quando qualche trattamento avviene fuori
          dallo Spazio economico europeo, si applicano le garanzie previste dal GDPR (come le
          clausole contrattuali standard).
        </p>
      </Sezione>

      <Sezione titolo="Cookie e tracciamento">
        <p>
          Il sito non usa cookie di tracciamento né strumentazioni pubblicitarie. Usa solo
          memorie tecniche necessarie al funzionamento (accesso, preferenze come il tema) e non
          richiede consenso.
        </p>
      </Sezione>

      <Sezione titolo="Quanto a lungo">
        <p>
          I dati restano finché l'account è attivo. Se cancelli l'account, rimuoviamo i tuoi dati
          personali e i tuoi contenuti entro 30 giorni, salvo copie tecniche di breve
          durata nei backup.
        </p>
      </Sezione>

      <Sezione titolo="I tuoi diritti">
        <p>
          Puoi accedere ai tuoi dati, correggerli, esportarli o cancellarli, e puoi revocare i
          consensi in qualsiasi momento. Le impostazioni del profilo si gestiscono da
          «Impostazioni»; per ogni altra richiesta scrivi a
          <strong className="text-foreground">{EMAIL_CONTATTO}</strong>. Hai anche diritto di
          reclamo presso il Garante per la protezione dei dati personali.
        </p>
      </Sezione>

      <Sezione titolo="Minori">
        <p>
          Il sito è rivolto a persone di età pari o superiore a 14 anni (limite del consenso al
          trattamento in Italia). Non raccogliamo volutamente dati di minori più piccoli: chi li
          scoprisse può segnalarlo all'indirizzo di contatto e li rimuoveremo.
        </p>
      </Sezione>

      <Sezione titolo="Modifiche">
        <p>
          Se questa informativa cambia, la pubblichiamo qui con la nuova data. Per usi importanti
          del sito avvisiamo gli utenti con un avviso nel sito.
        </p>
      </Sezione>
    </article>
  )
}
