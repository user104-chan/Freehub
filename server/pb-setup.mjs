/*
 * Crea (o aggiorna) le collezioni FreeHub in PocketBase: lo schema del sito,
 * lo stesso che su Supabase vive in schema.sql.
 *
 * Uso (dopo aver avviato PocketBase con «npm run pb»):
 *   npm run pb:setup
 *
 * È idempotente: si può rilanciare quante volte si vuole, aggiorna i campi
 * e gli indici senza toccare i dati. Le regole di accesso di ogni collezione
 * sono chiuse (solo superuser): il custode è il server FreeHub, che parla con
 * PocketBase da dietro le quinte — il browser non la vede mai.
 */

import 'dotenv/config'
import { apriPocketBase } from './pb-mongo.mjs'

// Le collezioni del sito con i loro campi (i nomi seguono schema.sql).
// «doc_id» è l'identità del documento (il campo «id» del sito): vedi pb-mongo.mjs.
const COLLEZIONI = [
  {
    nome: 'projects',
    campi: [
      ['slug', 'text', true],
      ['titolo', 'text', true],
      ['tipo', 'text', true],
      ['descrizione', 'text'],
      ['autore_libro', 'text'],
      ['lingua', 'text'],
      ['licenza', 'text'],
      ['versione', 'text'],
      ['tag', 'json'],
      ['cover_path', 'text'],
      ['immagini', 'json'],
      ['file_path', 'text'],
      ['file_nome', 'text'],
      ['file_dimensione', 'number'],
      ['formati', 'json'],
      ['piattaforme', 'json'],
      ['files', 'json'],
      ['stato', 'text'],
      ['in_evidenza', 'bool'],
      ['diritti_confermati', 'bool'],
      ['diritti_confermati_at', 'text'],
      ['like_count', 'number'],
      ['download_count', 'number'],
      ['commenti_count', 'number'],
      ['punteggio_ai', 'number'],
      ['motivo_ai', 'text'],
      ['autore_id', 'text', true],
      ['scan_clamav', 'text'],
      ['scanato_il', 'text'],
      ['creato_il', 'text'],
      ['aggiornato_il', 'text'],
    ],
    indici: [
      'CREATE UNIQUE INDEX idx_projects_doc ON projects (doc_id)',
      'CREATE UNIQUE INDEX idx_projects_slug ON projects (slug)',
      'CREATE INDEX idx_projects_stato ON projects (stato, creato_il)',
      'CREATE INDEX idx_projects_autore ON projects (autore_id, stato)',
    ],
  },
  {
    nome: 'comments',
    campi: [
      ['project_id', 'text', true],
      ['user_id', 'text', true],
      ['testo', 'text'],
      ['parent_id', 'text'],
      ['voto', 'number'],
      ['nascosto', 'bool'],
      ['creato_il', 'text'],
    ],
    indici: [
      'CREATE UNIQUE INDEX idx_comments_doc ON comments (doc_id)',
      'CREATE INDEX idx_comments_progetto ON comments (project_id, creato_il)',
      'CREATE INDEX idx_comments_padre ON comments (parent_id)',
    ],
  },
  {
    nome: 'likes',
    campi: [
      ['user_id', 'text', true],
      ['project_id', 'text'],
      // Like anche sui commenti: uno dei due id è sempre vuoto (check XOR in schema.sql).
      ['comment_id', 'text'],
      ['creato_il', 'text'],
    ],
    indici: [
      // Indici parziali: l'unique vale solo sulla metà compilata, così un
      // utente può mettere like a più commenti senza urtare la coppia progetto.
      "CREATE UNIQUE INDEX idx_likes_coppia ON likes (user_id, project_id) WHERE project_id != ''",
      "CREATE UNIQUE INDEX idx_likes_comment ON likes (user_id, comment_id) WHERE comment_id != ''",
      'CREATE INDEX idx_likes_utente ON likes (user_id, creato_il)',
    ],
  },
  {
    nome: 'follows',
    campi: [
      ['follower_id', 'text', true],
      ['seguito_id', 'text', true],
      ['creato_il', 'text'],
    ],
    indici: [
      'CREATE UNIQUE INDEX idx_follows_coppia ON follows (follower_id, seguito_id)',
      'CREATE INDEX idx_follows_seguito ON follows (seguito_id)',
    ],
  },
  {
    nome: 'reading',
    campi: [
      ['user_id', 'text', true],
      ['project_id', 'text', true],
      ['posizione', 'text'],
      ['segnalibri', 'json'],
      ['stato', 'text'],
      ['aggiornato_il', 'text'],
    ],
    indici: ['CREATE UNIQUE INDEX idx_reading_coppia ON reading (user_id, project_id)'],
  },
  {
    nome: 'reports',
    campi: [
      ['target_tipo', 'text'],
      ['target_id', 'text'],
      ['motivo', 'text'],
      ['user_id', 'text'],
      ['stato', 'text'],
      ['creato_il', 'text'],
    ],
    indici: ['CREATE UNIQUE INDEX idx_reports_doc ON reports (doc_id)'],
  },
  {
    nome: 'moderation_queue',
    campi: [
      ['target_tipo', 'text'],
      ['target_id', 'text'],
      ['punteggio_ai', 'number'],
      ['motivo_ai', 'text'],
      ['stato', 'text'],
      ['creato_il', 'text'],
    ],
    indici: ['CREATE UNIQUE INDEX idx_moderation_doc ON moderation_queue (doc_id)'],
  },
  {
    nome: 'interazioni',
    campi: [
      ['user_id', 'text', true],
      ['project_id', 'text'],
      ['azione', 'text'],
      ['tipo_progetto', 'text'],
      ['tag', 'json'],
      ['creato_il', 'text'],
    ],
    indici: ['CREATE INDEX idx_interazioni_utente ON interazioni (user_id, creato_il)'],
  },
  {
    nome: 'notifiche',
    campi: [
      ['user_id', 'text', true],
      ['tipo', 'text'],
      ['testo', 'text'],
      ['progetto_id', 'text'],
      ['progetto_slug', 'text'],
      ['autore_id', 'text'],
      ['letto', 'bool'],
      ['creato_il', 'text'],
    ],
    indici: ['CREATE INDEX idx_notifiche_utente ON notifiche (user_id, creato_il)'],
  },
  {
    // Chat interna dello staff (moderatori e admin): messaggi semplici,
    // letti solo dal server che gira come superuser.
    nome: 'staff_chat',
    campi: [
      ['user_id', 'text', true],
      ['nome', 'text'],
      ['testo', 'text'],
      ['creato_il', 'text'],
    ],
    indici: ['CREATE INDEX idx_staff_chat_data ON staff_chat (creato_il)'],
  },
]

function corpoCollezione({ nome, campi, indici }) {
  return {
    name: nome,
    type: 'base',
    fields: [
      // L'identità del documento del sito: unica e obbligatoria.
      { name: 'doc_id', type: 'text', required: true },
      ...campi.map(([name, type, required]) => ({
        name,
        type,
        ...(required ? { required: true } : {}),
      })),
    ],
    indexes: indici,
    // Regole chiuse: solo il superuser (cioè il nostro server) può leggere e scrivere.
    listRule: null,
    viewRule: null,
    createRule: null,
    updateRule: null,
    deleteRule: null,
  }
}

async function principale() {
  const client = apriPocketBase({
    url: process.env.PB_URL ?? 'http://127.0.0.1:8090',
    email: process.env.PB_SUPERUSER_EMAIL,
    password: process.env.PB_SUPERUSER_PASSWORD,
  })
  if (!client) {
    console.error(
      'PocketBase non configurata: aggiungere PB_URL, PB_SUPERUSER_EMAIL e PB_SUPERUSER_PASSWORD al file .env.',
    )
    process.exitCode = 1
    return
  }

  await client.pronta()
  console.log(`PocketBase collegata su ${process.env.PB_URL ?? 'http://127.0.0.1:8090'}.`)

  for (const definizione of COLLEZIONI) {
    const corpo = corpoCollezione(definizione)
    try {
      await client.richiesta('GET', `/api/collections/${definizione.nome}`)
      // Esiste già: aggiorniamo campi, indici e regole (i dati restano).
      await client.richiesta('PATCH', `/api/collections/${definizione.nome}`, corpo)
      console.log(`  aggiornata  ${definizione.nome}`)
    } catch (e) {
      if (!String(e.message).includes('→ 404')) throw e
      await client.richiesta('POST', '/api/collections', corpo)
      console.log(`  creata      ${definizione.nome}`)
    }
  }

  console.log('Schema PocketBase pronto: collezioni, indici e regole in «solo superuser».')
}

principale().catch((e) => {
  console.error('pb-setup non riuscito:', e.message)
  process.exitCode = 1
})
