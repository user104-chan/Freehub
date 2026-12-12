/**
 * DATI DI ESEMPIO (Fase 1) — verranno sostituiti da Supabase in Fase 2.
 *
 * Le date sono relative a «oggi» (giorniFa) così la formula di tendenza
 * resta credibile anche tra mesi. Le copertine non sono immagini reali:
 * le disegna il componente Copertina.jsx con gradienti e icone, così
 * nessun file esterno lascia il sito.
 */

import { giorniFa } from '@/lib/utils'

// ── Autori (profili pubblici) ──────────────────────────────────────────
export const autoriEsempio = [
  {
    id: 'a-1',
    username: 'nova-dev',
    nome: 'Nova Dev',
    avatar_iniziali: 'ND',
    colore_avatar: 0,
    bio: 'Faccio giochi web piccoli che partono in un secondo.',
    creato_il: giorniFa(420),
  },
  {
    id: 'a-2',
    username: 'pixelmara',
    nome: 'Mara Fontana',
    avatar_iniziali: 'MF',
    colore_avatar: 1,
    bio: 'Pixel art e arcade retrò. Tutti i miei giochi hanno una demo.',
    creato_il: giorniFa(380),
  },
  {
    id: 'a-3',
    username: 'codicelibero',
    nome: 'Luca Rinaldi',
    avatar_iniziali: 'LR',
    colore_avatar: 2,
    bio: 'App open source per lavorare meglio, senza abbonamenti.',
    creato_il: giorniFa(300),
  },
  {
    id: 'a-4',
    username: 'storie-perdute',
    nome: 'Giulia Ferri',
    avatar_iniziali: 'GF',
    colore_avatar: 3,
    bio: 'Scrivo fantascienza di pochi fragili umani e molte macchine.',
    creato_il: giorniFa(260),
  },
  {
    id: 'a-5',
    username: 'audio-lab',
    nome: 'Marco Neri',
    avatar_iniziali: 'MN',
    colore_avatar: 4,
    bio: 'Strumenti audio e visualizzatori open source.',
    creato_il: giorniFa(200),
  },
  {
    id: 'a-6',
    username: 'marta-disegna',
    nome: 'Marta Conti',
    avatar_iniziali: 'MC',
    colore_avatar: 5,
    bio: 'Illustrazioni, libri per bambini e giochi gentili.',
    creato_il: giorniFa(150),
  },
]

// ── Progetti (16: 6 giochi, 5 app, 5 libri) ────────────────────────────
export const progettiEsempio = [
  {
    id: 'p-01',
    slug: 'orbita',
    titolo: 'Orbita',
    tipo: 'gioco',
    descrizione: `## Gira attorno ai pianeti

Piloti una piccola navicella: sfrutta la gravità dei pianeti, raccogli le comete e schiva la cintura di asteroidi.

- **Controlli**: frecce o WASD, niente di più
- Partite rapide da 2 minuti, perfette per una pausa
- Classifica locale dei punteggi

> «Un giochino che ruba il pomeriggio.» — un giocatore della community`,
    licenza: 'MIT',
    versione: '1.4.0',
    tag: ['arcade', 'spazio', 'punteggi'],
    piattaforme: ['web', 'mac', 'windows', 'linux'],
    web_entry: 'index.html',
    file_nome: 'orbita-1.4.0.zip',
    file_dimensione: 18_000_000,
    like_count: 512,
    download_count: 2340,
    commenti_count: 3,
    immagini: ['Anteprima della partita', 'Pioggia di comete', 'Tabella dei punti'],
    stato: 'approvato',
    in_evidenza: true,
    autore_id: 'a-1',
    creato_il: giorniFa(3),
    aggiornato_il: giorniFa(1),
  },
  {
    id: 'p-02',
    slug: 'cavalleria-minima',
    titolo: 'Cavalleria Minima',
    tipo: 'gioco',
    descrizione: `## Un GDR a turni in 84 megabyte

Sei l'ultimo cavaliere di un regno che non crede più nei cavalieri. Combattimenti a turni, una mappa disegnata a mano e nessuna ricerca secondaria inutile.

- 3 ore di campagna, con finali diversi
- Combattimenti a turni con formazioni
- Salvataggio veloce in qualunque momento`,
    licenza: 'GPL-3.0',
    versione: '0.9.2',
    tag: ['rpg', 'turni', 'fantasy'],
    piattaforme: ['mac', 'windows', 'linux'],
    file_nome: 'cavalleria-minima-0.9.2.zip',
    file_dimensione: 84_000_000,
    like_count: 431,
    download_count: 1980,
    commenti_count: 2,
    immagini: ['La mappa del regno', 'Scontro a turni'],
    stato: 'approvato',
    in_evidenza: true,
    autore_id: 'a-2',
    creato_il: giorniFa(9),
    aggiornato_il: giorniFa(2),
  },
  {
    id: 'p-03',
    slug: 'salta-lupo',
    titolo: 'Salta, Lupo!',
    tipo: 'gioco',
    descrizione: `## Un platform retrò, deliberatamente difficile

Un lupo, un centinaio di trappole e zero pietà. Preciso al millisecondo, ingiusto con chi ha fretta.

- 40 livelli con timer opzionale
- Modalità «pratica» per chi vuole solo ammirare i boschi
- Sei pronto per il livello 3-7? Non lo sei.`,
    licenza: 'MIT',
    versione: '1.0.0',
    tag: ['platform', 'retro', 'difficile'],
    piattaforme: ['web', 'windows'],
    web_entry: 'index.html',
    file_nome: 'salta-lupo-1.0.0.zip',
    file_dimensione: 12_000_000,
    like_count: 276,
    download_count: 1120,
    commenti_count: 0,
    immagini: ['Il livello 1-1'],
    stato: 'approvato',
    in_evidenza: false,
    autore_id: 'a-2',
    creato_il: giorniFa(15),
    aggiornato_il: giorniFa(15),
  },
  {
    id: 'p-04',
    slug: 'labirinto-di-luce',
    titolo: 'Il Labirinto di Luce',
    tipo: 'gioco',
    descrizione: `## Illumina la via d'uscita

Ruota gli specchi, accendi i cristalli e riporta la luce nel labirinto. Niente contatori, niente stress: solo puzzle e musica ambient.

- 60 livelli di difficoltà crescente
- Modalità notte, per giocare al buio (letteralmente)`,
    licenza: 'CC-BY-4.0',
    versione: '2.1.0',
    tag: ['puzzle', 'rilassante', 'arte'],
    piattaforme: ['web'],
    web_entry: 'index.html',
    file_nome: 'labirinto-di-luce-2.1.0.zip',
    file_dimensione: 6_400_000,
    like_count: 189,
    download_count: 640,
    commenti_count: 0,
    immagini: ['Il labirinto 12', 'Modalità notte'],
    stato: 'approvato',
    in_evidenza: false,
    autore_id: 'a-6',
    creato_il: giorniFa(6),
    aggiornato_il: giorniFa(4),
  },
  {
    id: 'p-05',
    slug: 'campo-di-mele',
    titolo: 'Campo di Mele',
    tipo: 'gioco',
    descrizione: `## Un giardino da curare

Pianta, innaffia e raccogli le mele con i più piccoli. Nessun punteggio, nessun tempo: solo il piacere di vedere crescere qualcosa.

- Pensato per i bambini (e i nonni)
- Tutto con la tastiera, anche senza mouse`,
    licenza: 'MIT',
    versione: '1.2.1',
    tag: ['casual', 'famiglia', 'rilassante'],
    piattaforme: ['web', 'mac'],
    web_entry: 'index.html',
    file_nome: 'campo-di-mele-1.2.1.zip',
    file_dimensione: 9_500_000,
    like_count: 98,
    download_count: 310,
    commenti_count: 0,
    immagini: ['Il campo', 'La vendemmia'],
    stato: 'approvato',
    in_evidenza: false,
    autore_id: 'a-6',
    creato_il: giorniFa(28),
    aggiornato_il: giorniFa(20),
  },
  {
    id: 'p-06',
    slug: 'notte-al-faro',
    titolo: 'Notte al Faro',
    tipo: 'gioco',
    descrizione: `## Il turno di notte è tuo

Resta al faro fino all'alba. Ogni rumore conta. Una storia horror breve in prima persona, da giocare in una serata con le cuffie.

- Circa 40 minuti di gioco
- Scelte che cambiano il finale
- Consigliato ai più coraggiosi`,
    licenza: 'Tutti i diritti riservati',
    versione: '1.0.3',
    tag: ['horror', 'narrativa', 'breve'],
    piattaforme: ['windows', 'linux'],
    file_nome: 'notte-al-faro-1.0.3.zip',
    file_dimensione: 78_000_000,
    like_count: 344,
    download_count: 890,
    commenti_count: 0,
    immagini: ['Il faro', 'La cantina'],
    stato: 'approvato',
    in_evidenza: false,
    autore_id: 'a-1',
    creato_il: giorniFa(40),
    aggiornato_il: giorniFa(12),
  },
  {
    id: 'p-07',
    slug: 'blocco-note-zen',
    titolo: 'Blocco Note Zen',
    tipo: 'app',
    descrizione: `## Scrivere, e basta

Un editor che sparisce mentre scrivi: niente barra laterale, niente notifiche, solo testo e Markdown.

- Conta parole e tempo di scrittura
- Esportazione in Markdown e testo semplice
- Temi chiaro e scuro sincronizzati con il sistema`,
    licenza: 'MIT',
    versione: '3.0.0',
    tag: ['scrittura', 'produttività', 'markdown'],
    piattaforme: ['mac', 'windows', 'linux'],
    file_nome: 'blocco-note-zen-3.0.0.zip',
    file_dimensione: 44_000_000,
    like_count: 388,
    download_count: 1560,
    commenti_count: 1,
    immagini: ['Scrittura senza distrazioni', 'Temi e caratteri'],
    stato: 'approvato',
    in_evidenza: true,
    autore_id: 'a-3',
    creato_il: giorniFa(12),
    aggiornato_il: giorniFa(3),
  },
  {
    id: 'p-08',
    slug: 'converti-tutto',
    titolo: 'Converti Tutto',
    tipo: 'app',
    descrizione: `## Trascina, converti, fine

Converte immagini, audio e documenti in decine di formati **senza caricare nulla online**: tutto in locale, in pochi secondi.

- Trascina più file insieme
- Coda di conversioni con anteprima
- Funziona anche offline`,
    licenza: 'MIT',
    versione: '1.8.0',
    tag: ['utilità', 'conversioni', 'velocità'],
    piattaforme: ['web', 'mac'],
    web_entry: 'index.html',
    file_nome: 'converti-tutto-1.8.0.zip',
    file_dimensione: 22_000_000,
    like_count: 156,
    download_count: 720,
    commenti_count: 0,
    immagini: ['Trascina qui', 'Coda di conversioni'],
    stato: 'approvato',
    in_evidenza: false,
    autore_id: 'a-5',
    creato_il: giorniFa(20),
    aggiornato_il: giorniFa(7),
  },
  {
    id: 'p-09',
    slug: 'pomodoro-fico',
    titolo: 'Pomodoro Fico',
    tipo: 'app',
    descrizione: `## Il timer che protegge la concentrazione

Un timer Pomodoro con una foglia che cresce a ogni intervallo completato. Chiudere la scheda? La foglia lo nota.

- Sessioni personalizzabili (25/5, ma anche 50/10)
- Statistiche settimanali
- Suono di avviso gentile`,
    licenza: 'MIT',
    versione: '2.0.1',
    tag: ['focus', 'studio', 'timer'],
    piattaforme: ['web'],
    web_entry: 'index.html',
    file_nome: 'pomodoro-fico-2.0.1.zip',
    file_dimensione: 4_800_000,
    like_count: 221,
    download_count: 980,
    commenti_count: 0,
    immagini: ['Il timer', 'Statistiche'],
    stato: 'approvato',
    in_evidenza: false,
    autore_id: 'a-3',
    creato_il: giorniFa(5),
    aggiornato_il: giorniFa(5),
  },
  {
    id: 'p-10',
    slug: 'galleria-veloce',
    titolo: 'Galleria Veloce',
    tipo: 'app',
    descrizione: `## Le tue foto, subito

Un visualizzatore pensato per archivi enormi: apre 50.000 foto senza impallare e mostra i dati EXIF in un clic.

- Scorciatoie da tastiera per tutto
- Filtri per anno, cartella e obiettivo
- Non modifica mai le foto originali`,
    licenza: 'GPL-3.0',
    versione: '0.8.0',
    tag: ['foto', 'strumenti', 'velocità'],
    piattaforme: ['mac', 'linux'],
    file_nome: 'galleria-veloce-0.8.0.zip',
    file_dimensione: 38_000_000,
    like_count: 132,
    download_count: 405,
    commenti_count: 0,
    immagini: ['Griglia delle foto'],
    stato: 'approvato',
    in_evidenza: false,
    autore_id: 'a-5',
    creato_il: giorniFa(33),
    aggiornato_il: giorniFa(10),
  },
  {
    id: 'p-11',
    slug: 'meteo-locale',
    titolo: 'Meteo Locale',
    tipo: 'app',
    descrizione: `## Il meteo della tua zona, senza account

Un widget da tenere aperto: temperatura, vento e probabilità di pioggia per le prossime 24 ore.

- Dati per le città italiane
- Mostra l'ultimo aggiornamento anche offline
- Zero banner, zero pubblicità`,
    licenza: 'MIT',
    versione: '1.1.0',
    tag: ['meteo', 'widget', 'offline'],
    piattaforme: ['windows'],
    file_nome: 'meteo-locale-1.1.0.zip',
    file_dimensione: 16_000_000,
    like_count: 87,
    download_count: 260,
    commenti_count: 0,
    immagini: ['Il widget'],
    stato: 'approvato',
    in_evidenza: false,
    autore_id: 'a-3',
    creato_il: giorniFa(45),
    aggiornato_il: giorniFa(45),
  },
  {
    id: 'p-12',
    slug: 'giardino-di-vetro',
    titolo: 'Il Giardino di Vetro',
    tipo: 'libro',
    descrizione: `## Otto racconti di fantascienza quotidiana

Persone normali, tecnologie strane: un giardino che cresce di vetro, un ascensore che si ferma al futuro, un nonno con due ombre.

- Circa 120 pagine
- Formati: EPUB e PDF
- Da leggere in due sere, o in una sola se osi`,
    autore_libro: 'Giulia Ferri',
    lingua: 'Italiano',
    licenza: 'CC-BY-NC-4.0',
    versione: '1.0.0',
    tag: ['fantascienza', 'racconti'],
    piattaforme: [],
    formati: ['epub', 'pdf'],
    file_nome: 'giardino-di-vetro.epub',
    file_dimensione: 3_200_000,
    like_count: 298,
    download_count: 1340,
    commenti_count: 2,
    immagini: ['Copertina alternativa', 'Una pagina interna'],
    stato: 'approvato',
    in_evidenza: true,
    autore_id: 'a-4',
    creato_il: giorniFa(2),
    aggiornato_il: giorniFa(2),
  },
  {
    id: 'p-13',
    slug: 'stazione-orbitale-7',
    titolo: 'Stazione Orbitale 7',
    tipo: 'libro',
    descrizione: `## Il romanzo

La Stazione Orbitale 7 orbita attorno a un pianeta che non risponde più. L'equipaggio ha una sola scelta: salvarla o salvarsi.

- Romanzo completo, circa 300 pagine
- Formato: EPUB`,
    autore_libro: 'Giulia Ferri',
    lingua: 'Italiano',
    licenza: 'CC-BY-NC-4.0',
    versione: '1.1.0',
    tag: ['fantascienza', 'romanzo'],
    piattaforme: [],
    formati: ['epub'],
    file_nome: 'stazione-orbitale-7.epub',
    file_dimensione: 4_100_000,
    like_count: 174,
    download_count: 610,
    commenti_count: 0,
    immagini: ['Copertina'],
    stato: 'approvato',
    in_evidenza: false,
    autore_id: 'a-4',
    creato_il: giorniFa(18),
    aggiornato_il: giorniFa(18),
  },
  {
    id: 'p-14',
    slug: 'ricette-fuori-orario',
    titolo: 'Ricette Fuori Orario',
    tipo: 'libro',
    descrizione: `## Cucina per le 2 di notte

Ricette improbabili ma buone, per quando i negozi sono chiusi e il frigo quasi vuoto. Con disegnini e commenti.

- 30 ricette da 15 minuti
- Formati: PDF e TXT
- Ingredienti facili da trovare`,
    autore_libro: 'Marta Conti',
    lingua: 'Italiano',
    licenza: 'CC-BY-4.0',
    versione: '1.3.0',
    tag: ['cucina', 'umorismo'],
    piattaforme: [],
    formati: ['pdf', 'txt'],
    file_nome: 'ricette-fuori-orario.pdf',
    file_dimensione: 8_700_000,
    like_count: 143,
    download_count: 502,
    commenti_count: 0,
    immagini: ['Una pagina', 'Gli ingredienti'],
    stato: 'approvato',
    in_evidenza: false,
    autore_id: 'a-6',
    creato_il: giorniFa(25),
    aggiornato_il: giorniFa(25),
  },
  {
    id: 'p-15',
    slug: 'guida-al-terminale',
    titolo: 'Guida amichevole al terminale',
    tipo: 'libro',
    descrizione: `## Il terminale spiegato con calma

Da \`ls\` ai permessi, passo per passo, con esempi che usano davvero la tua cartella Documenti. Niente da imparare a memoria: solo da capire.

- 14 capitoli brevi
- Esercizi con soluzioni
- Formati: EPUB e PDF`,
    autore_libro: 'Luca Rinaldi',
    lingua: 'Italiano',
    licenza: 'CC-BY-SA-4.0',
    versione: '2.2.0',
    tag: ['tecnica', 'principianti'],
    piattaforme: [],
    formati: ['epub', 'pdf'],
    file_nome: 'guida-al-terminale.epub',
    file_dimensione: 5_600_000,
    like_count: 267,
    download_count: 1210,
    commenti_count: 1,
    immagini: ["L'indice", 'Una pagina di esempio'],
    stato: 'approvato',
    in_evidenza: false,
    autore_id: 'a-3',
    creato_il: giorniFa(10),
    aggiornato_il: giorniFa(6),
  },
  {
    id: 'p-16',
    slug: 'favole-della-marea',
    titolo: 'Favole della Marea',
    tipo: 'libro',
    descrizione: `## Dodici favole brevi da leggere la sera

Granchi filosofi, lanterne che sognano, una balena che raccoglie parole. Per i lettori dai 5 anni in su (e per i più grandi, che lo ammetteranno).

- Formati: EPUB e TXT
- Ogni illustrazione è descritta anche a testo (accessibile)`,
    autore_libro: 'Marta Conti',
    lingua: 'Italiano',
    licenza: 'CC-BY-4.0',
    versione: '1.0.2',
    tag: ['bambini', 'favole'],
    piattaforme: [],
    formati: ['epub', 'txt'],
    file_nome: 'favole-della-marea.epub',
    file_dimensione: 2_900_000,
    like_count: 121,
    download_count: 388,
    commenti_count: 0,
    immagini: ['La copertina', 'La balena'],
    stato: 'approvato',
    in_evidenza: false,
    autore_id: 'a-6',
    creato_il: giorniFa(35),
    aggiornato_il: giorniFa(35),
  },
]

// ── Commenti di esempio (chiave = slug del progetto) ───────────────────
// Per i LIBRI sono recensioni, con «voto» da 1 a 5 stelle.
export const commentiEsempio = {
  orbita: [
    {
      id: 'c-01',
      autore_id: 'a-2',
      testo: 'Le comete a 400 punti mi hanno distrutto. Bellissimo.',
      voto: null,
      creato_il: giorniFa(2),
      risposte: [
        {
          id: 'c-01r',
          autore_id: 'a-1',
          testo: 'Grazie! Nella 1.5 aggiungo le code lunari.',
          creato_il: giorniFa(1),
        },
      ],
    },
    {
      id: 'c-02',
      autore_id: 'a-3',
      testo: 'Parte subito anche su un portatile di dieci anni fa. Complimenti.',
      voto: null,
      creato_il: giorniFa(1),
      risposte: [],
    },
  ],
  'cavalleria-minima': [
    {
      id: 'c-03',
      autore_id: 'a-1',
      testo: 'La formazione a cuneo spezza tutto, forse troppo. Comunque che colonna sonora.',
      voto: null,
      creato_il: giorniFa(1),
      risposte: [],
    },
    {
      id: 'c-04',
      autore_id: 'a-4',
      testo: 'Finito col finale «del regno silenzioso». Che dirupi emotivi.',
      voto: null,
      creato_il: giorniFa(2),
      risposte: [],
    },
  ],
  'blocco-note-zen': [
    {
      id: 'c-05',
      autore_id: 'a-4',
      testo: 'Scrivo qui i miei racconti ogni mattina. La modalità a schermo intero è perfetta.',
      voto: null,
      creato_il: giorniFa(2),
      risposte: [],
    },
  ],
  'giardino-di-vetro': [
    {
      id: 'c-06',
      autore_id: 'a-6',
      testo: 'Racconti che chiudi e continui a riaprire mentalmente per giorni.',
      voto: 5,
      creato_il: giorniFa(1),
      risposte: [],
    },
    {
      id: 'c-07',
      autore_id: 'a-1',
      testo: "Il racconto dell'ascensore è il migliore. Il finale del secondo un po' affrettato.",
      voto: 4,
      creato_il: giorniFa(2),
      risposte: [],
    },
  ],
  'guida-al-terminale': [
    {
      id: 'c-08',
      autore_id: 'a-1',
      testo: "Finalmente spiegato senza far paura. L'ho regalato a due colleghi.",
      voto: 5,
      creato_il: giorniFa(3),
      risposte: [],
    },
  ],
}
