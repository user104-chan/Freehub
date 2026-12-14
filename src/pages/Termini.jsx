import { useTitoloPagina } from '@/lib/hooks'
import { EMAIL_CONTATTO } from '@/lib/contatto'

/*
 * Termini di servizio: le regole del sito, brevi e leggibili.
 * Dati di contatto reali già inseriti.
 */

function Sezione({ titolo, children }) {
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold">{titolo}</h2>
      {children}
    </section>
  )
}

export default function Termini() {
  useTitoloPagina('Termini · FreeHub')
  return (
    <article className="mx-auto max-w-2xl space-y-8 text-sm leading-6 text-muted-foreground">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold text-foreground">Termini di servizio</h1>
        <p>Ultimo aggiornamento: 13/12/2026.</p>
      </header>

      <p>
        FreeHub («il sito») permette a chiunque di pubblicare giochi, app e libri digitali e agli
        altri di scoprirli, usarli e commentarli. Iscrivendoti o usando il sito accetti questi
        Termini. Il gestore del sito è <strong className="text-foreground">Freehub's creator</strong>,
        contattabile a <strong className="text-foreground">{EMAIL_CONTATTO}</strong>.
      </p>

      <Sezione titolo="1. Account">
        <p>
          Per pubblicare o interagire serve un account con un'email vera e un nome utente
          appropriato. Ispettendoti dichiari di avere almeno 14 anni. Sei responsabile di ciò che
          avviene dal tuo account: non condividerlo e non usarlo per fingere di essere altri.
        </p>
      </Sezione>

      <Sezione titolo="2. I tuoi contenuti">
        <p>
          I contenuti che pubblichi restano tuoi: non ti togliamo nessun diritto. Per far funzionare
          il sito ci concedi però una licenza non esclusiva, gratuita e mondiale necessaria a
          ospitare, riprodurre e mostrare i tuoi contenuti agli altri utenti (e distribuirne i file
          come previsto dal sito, ad esempio i download). Puoi cancellare i tuoi contenuti in ogni
          momento, e la licenza cessa quando non servono più al funzionamento del sito.
        </p>
        <p>
          Dichiarai di avere il diritto di pubblicare ciò che carichi: rispetta il copyright e le
          licenze di terzi. Non pubblicare contenuti illegali, malware o virus, contenuti ingannevoli
          o che ledono altri. I giochi e le app web girano in un ambiente isolato (iframe
          «sandbox»): non tentare di aggirarlo.
        </p>
      </Sezione>

      <Sezione titolo="3. Moderazione">
        <p>
          Un filtro automatico (AI) e i moderatori controllano i contenuti pubblicati secondo regole
          semplici: rischio basso → pubblicato, medio → in attesa di revisione, alto → nascosto.
          L'AI non decide da sola cancellazioni definitive o esclusioni: nasconde e propone, e una
          persona conferma. Possiamo nascondere o rimuovere i contenuti che violano questi Termini e,
          nei casi gravi o ripetuti, sospendere l'account, avvisandoti.
        </p>
      </Sezione>

      <Sezione titolo="4. Segnalazioni">
        <p>
          Ogni progetto e commento ha il pulsante «Segnala»: chiunque abbia un account può
          segnalare un problema in un click. Le segnalazioni sono valutate dai moderatori
          attraverso il pannello interno; puoi anche scrivere a
          <strong className="text-foreground">{EMAIL_CONTATTO}</strong> (punto di contatto per le
          autorità e per le segnalazioni ai sensi del Digital Services Act). Contro le nostre
          decisioni puoi presentare ricorso scrivendo alla stessa email.
        </p>
      </Sezione>

      <Sezione titolo="5. Chiusura dell'account">
        <p>
          Puoi cancellare il tuo account dalle impostazioni o scrivendoci: rimuoviamo i tuoi dati
          personali e i tuoi contenuti come descritto nell'Informativa sulla privacy.
        </p>
      </Sezione>

      <Sezione titolo="6. Il sito è offerto «così com'è»">
        <p>
          Il sito e i suoi contenuti sono forniti senza garanzie di alcun tipo, nei limiti
          consentiti dalla legge. Non controlliamo i file degli utenti prima della pubblicazione
          oltre alla moderazione descritta: scarica e usa i contenuti degli altri a tuo rischio.
          Nei limiti di legge, non rispondiamo di danni indiretti o da perdita di dati. Nulla qui
          limita le responsabilità che la legge non permette di escludere.
        </p>
      </Sezione>

      <Sezione titolo="7. Modifiche ai Termini">
        <p>
          Possiamo aggiornare questi Termini; pubblichiamo qui la nuova versione con la data. Se una
          modifica è importante, avvisiamo gli utenti con un avviso nel sito prima che abbia effetto.
        </p>
      </Sezione>

      <Sezione titolo="8. Diritto applicabile">
        <p>
          Questi Termini sono disciplinati dalla legge italiana; la giurisdizione competente è
          quella del luogo di residenza dell'utente, quando la legge lo prevede.
        </p>
      </Sezione>
    </article>
  )
}
