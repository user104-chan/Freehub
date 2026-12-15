-- ═══════════════════════════════════════════════════════════════════════
-- FreeHub — schema.sql
--
-- COME USARLO: dashboard di Supabase → SQL Editor → New query →
-- incolla TUTTO questo file → Run.
--
-- Crea: profili, progetti, like, commenti, follow, segnalazioni,
-- coda di moderazione, letture, bucket dei file, trigger e funzioni,
-- con tutte le regole di sicurezza (Row Level Security).
-- Puoi eseguirlo più volte senza rompere nulla.
-- ═══════════════════════════════════════════════════════════════════════

-- ─────────────────────────────────────────────────────────────────────
-- 1. PROFILI — un profilo per ogni account (creato automaticamente)
--    Nota: aggiungiamo «nome» (nome visualizzato) ai campi della specifica.
-- ─────────────────────────────────────────────────────────────────────
create table if not exists public.profiles (
  id         uuid primary key references auth.users on delete cascade,
  username   text unique not null,
  nome       text not null default '',
  avatar_url text,
  cover_url  text,
  bio        text not null default '',
  ruolo      text not null default 'utente' check (ruolo in ('utente','creatore','moderatore','admin')),
  creato_il  timestamptz not null default now()
);
alter table public.profiles add column if not exists cover_url text;

-- ─────────────────────────────────────────────────────────────────────
-- 2. PROGETTI — giochi, app e libri (nessuna sezione per modelli LLM)
--    stato: in_attesa → approvato | nascosto
-- ─────────────────────────────────────────────────────────────────────
create table if not exists public.projects (
  id              uuid primary key default gen_random_uuid(),
  slug            text unique not null,
  titolo          text not null,
  tipo            text not null check (tipo in ('gioco','app','libro')),
  descrizione     text not null default '',           -- Markdown
  autore_libro    text,
  lingua          text,
  licenza         text,
  versione        text,
  tag             text[] not null default '{}',
  cover_path      text,                               -- percorso nel bucket dei file
  immagini        text[] not null default '{}',       -- percorsi degli screenshot
  file_path       text,
  file_nome       text,
  file_dimensione bigint,
  formati         text[] not null default '{}',       -- per i libri: epub, pdf, txt
  piattaforme     text[] not null default '{}',       -- mac, windows, linux, android, ios, web
  in_evidenza     boolean not null default false,
  autore_id       uuid not null references public.profiles on delete cascade,
  stato           text not null default 'in_attesa' check (stato in ('in_attesa','approvato','nascosto')),
  like_count      int not null default 0,
  download_count  int not null default 0,
  commenti_count  int not null default 0,
  creato_il       timestamptz not null default now(),
  aggiornato_il   timestamptz not null default now()
);
create index if not exists projects_stato_idx   on public.projects (stato);
create index if not exists projects_tipo_idx    on public.projects (tipo);
create index if not exists projects_autore_idx  on public.projects (autore_id);

-- (Fase 5) Il giudizio del moderatore AI, scritto accanto al progetto:
-- punteggio (0 = nessun problema) e motivazione leggibile per l'admin.
alter table public.projects add column if not exists punteggio_ai numeric;
alter table public.projects add column if not exists motivo_ai    text;

-- (A4) Conferma dei diritti sul contenuto: casella obbligatoria in
-- Pubblica. Il server la ricontrolla prima di salvare il progetto.
alter table public.projects add column if not exists diritti_confermati    boolean not null default false;
alter table public.projects add column if not exists diritti_confermati_at timestamptz;

-- (Fase 6, opzionale) Esito della scansione antivirus del file, quando il
-- modulo ClamAV verrà attivato: esito leggibile («pulito», «infetto», …)
-- e momento della scansione. Colonne innocue finché non serve.
alter table public.projects add column if not exists scan_clamav text;
alter table public.projects add column if not exists scanato_il  timestamptz;

-- ─────────────────────────────────────────────────────────────────────
-- 3. LIKE — uno per utente per progetto o per commento
-- ─────────────────────────────────────────────────────────────────────
create table if not exists public.likes (
  user_id    uuid not null references public.profiles on delete cascade,
  project_id uuid references public.projects on delete cascade,
  comment_id uuid references public.comments on delete cascade,
  creato_il  timestamptz not null default now(),
  primary key (user_id, project_id, comment_id),
  check (
    (project_id is not null and comment_id is null) or
    (project_id is null and comment_id is not null)
  )
);
create index if not exists idx_likes_coppia ON likes (user_id, project_id);
create index if not exists idx_likes_comment ON likes (comment_id);

-- ─────────────────────────────────────────────────────────────────────
-- 4. COMMENTI — per i libri diventano recensioni (voto 1–5 stelle)
-- ─────────────────────────────────────────────────────────────────────
create table if not exists public.comments (
  id         uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects on delete cascade,
  user_id    uuid not null references public.profiles on delete cascade,
  testo      text not null,
  parent_id  uuid references public.comments on delete cascade,
  voto       smallint check (voto between 1 and 5),
  nascosto   boolean not null default false,
  creato_il  timestamptz not null default now()
);
create index if not exists comments_progetto_idx on public.comments (project_id);

-- ─────────────────────────────────────────────────────────────────────
-- 5. FOLLOW — chi segue chi
-- ─────────────────────────────────────────────────────────────────────
create table if not exists public.follows (
  follower_id uuid not null references public.profiles on delete cascade,
  seguito_id  uuid not null references public.profiles on delete cascade,
  creato_il   timestamptz not null default now(),
  primary key (follower_id, seguito_id),
  check (follower_id <> seguito_id)
);

-- ─────────────────────────────────────────────────────────────────────
-- 6. SEGNALAZIONI — il pulsante «Segnala» (la gestione con AI: Fase 5)
-- ─────────────────────────────────────────────────────────────────────
create table if not exists public.reports (
  id          uuid primary key default gen_random_uuid(),
  target_tipo text not null default 'progetto' check (target_tipo in ('progetto','commento','utente')),
  target_id   uuid not null,
  motivo      text not null,
  user_id     uuid references public.profiles on delete set null,
  stato       text not null default 'aperta' check (stato in ('aperta','risolta')),
  creato_il   timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────────────
-- 7. CODA DI MODERAZIONE — la scriverà l'AI moderatrice in Fase 5;
--    in Fase 2 l'approvazione è manuale da /admin.
-- ─────────────────────────────────────────────────────────────────────
create table if not exists public.moderation_queue (
  id          uuid primary key default gen_random_uuid(),
  target_tipo text not null default 'progetto' check (target_tipo in ('progetto','commento','utente')),
  target_id   uuid not null,
  punteggio_ai numeric,
  motivo_ai   text,
  stato       text not null default 'in_attesa' check (stato in ('in_attesa','chiusa')),
  creato_il   timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────────────
-- 8. LETTURE — segnalibri e ripresa della lettura (usata in Fase 4)
-- ─────────────────────────────────────────────────────────────────────
create table if not exists public.reading (
  user_id       uuid not null references public.profiles on delete cascade,
  project_id    uuid not null references public.projects on delete cascade,
  posizione     text,
  segnalibri    jsonb not null default '[]',
  aggiornato_il timestamptz not null default now(),
  primary key (user_id, project_id)
);
alter table public.reading add column if not exists stato text not null default 'in_corso'
  check (stato in ('da_leggere','in_corso','terminato'));

-- ═══════════════════════════════════════════════════════════════════════
-- FUNZIONI DI SERVIZIO
-- ═══════════════════════════════════════════════════════════════════════

-- Ruolo dell'utente corrente. «security definer»: legge la tabella profili
-- senza restare intrappolato nelle regole RLS della tabella stessa.
create or replace function public.ruolo_utente() returns text
language sql stable security definer set search_path = public as
$$ select ruolo from public.profiles where id = auth.uid() $$;

-- Tieni aggiornato aggiornato_il a ogni modifica di un progetto
create or replace function public.tocca_aggiornato_il() returns trigger
language plpgsql as
$$ begin new.aggiornato_il = now(); return new; end $$;

drop trigger if exists projects_tocca on public.projects;
create trigger projects_tocca before update on public.projects
for each row execute function public.tocca_aggiornato_il();

-- Solo moderatori e admin possono cambiare lo «stato» di un progetto
-- (un autore non può approvarsi da solo)
create or replace function public.proteggi_stato() returns trigger
language plpgsql security definer set search_path = public as
$$ begin
  if new.stato <> old.stato and public.ruolo_utente() not in ('moderatore','admin') then
    raise exception 'Solo moderatori e admin possono cambiare lo stato del progetto';
  end if;
  return new;
end $$;

drop trigger if exists projects_proteggi_stato on public.projects;
create trigger projects_proteggi_stato before update on public.projects
for each row execute function public.proteggi_stato();

-- Contatore dei like, aggiornato da solo
create or replace function public.aggiorna_like_count() returns trigger
language plpgsql security definer set search_path = public as
$$ begin
  if tg_op = 'INSERT' then
    update public.projects set like_count = like_count + 1 where id = new.project_id;
  elsif tg_op = 'DELETE' then
    update public.projects set like_count = greatest(like_count - 1, 0) where id = old.project_id;
  end if;
  return null;
end $$;

drop trigger if exists likes_conta on public.likes;
create trigger likes_conta after insert or delete on public.likes
for each row execute function public.aggiorna_like_count();

-- Contatore dei commenti (non conta quelli nascosti)
create or replace function public.aggiorna_commenti_count() returns trigger
language plpgsql security definer set search_path = public as
$$ begin
  if tg_op = 'INSERT' and not new.nascosto then
    update public.projects set commenti_count = commenti_count + 1 where id = new.project_id;
  elsif tg_op = 'UPDATE' and new.nascosto <> old.nascosto then
    if new.nascosto then
      update public.projects set commenti_count = greatest(commenti_count - 1, 0) where id = new.project_id;
    else
      update public.projects set commenti_count = commenti_count + 1 where id = new.project_id;
    end if;
  elsif tg_op = 'DELETE' and not old.nascosto then
    update public.projects set commenti_count = greatest(commenti_count - 1, 0) where id = old.project_id;
  end if;
  return null;
end $$;

drop trigger if exists comments_conta on public.comments;
create trigger comments_conta after insert or update or delete on public.comments
for each row execute function public.aggiorna_commenti_count();

-- Pulsante «Installa»: incrementa i download (solo per progetti approvati).
-- Chiunque può chiamarla: serve per contare i download anche senza account.
create or replace function public.incrementa_download(p_id uuid) returns void
language sql security definer set search_path = public as
$$ update public.projects set download_count = download_count + 1
   where id = p_id and stato = 'approvato' $$;

grant execute on function public.incrementa_download(uuid) to anon, authenticated;

-- Punteggio di tendenza — LA STESSA formula del sito, come da specifiche:
--   punteggio = (like*1 + commenti*2 + download*0.5) / (ore_dalla_pubblicazione + 2)^1.5
create or replace function public.punteggio_tendenza(p public.projects) returns numeric
language sql stable as
$$
  select (p.like_count * 1 + p.commenti_count * 2 + p.download_count * 0.5)
       / power(greatest(extract(epoch from (now() - p.creato_il)) / 3600.0, 0) + 2, 1.5)
$$;

-- Elenco dei progetti approvati in ordine di tendenza (usato dal sito via RPC)
create or replace function public.progetti_tendenza(limite int default 10)
returns setof public.projects
language sql stable security definer set search_path = public as
$$
  select p.* from public.projects as p
  where p.stato = 'approvato'
  order by public.punteggio_tendenza(p) desc
  limit limite
$$;

-- Crea il profilo automaticamente quando qualcuno si registra.
-- L'username arriva dalla registrazione; se è già occupato ne genera uno libero.
create or replace function public.crea_profilo() returns trigger
language plpgsql security definer set search_path = public as
$$ declare
  base text;
  username_finale text;
  contatore int := 0;
begin
  base := coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1), 'utente');
  base := regexp_replace(lower(base), '[^a-z0-9_-]', '', 'g');
  if base is null or base = '' then base := 'utente'; end if;
  username_finale := left(base, 24);
  while exists (select 1 from public.profiles where username = username_finale) loop
    contatore := contatore + 1;
    username_finale := left(base, 20) || contatore::text;
  end loop;
  insert into public.profiles (id, username, nome)
  values (new.id, username_finale, coalesce(new.raw_user_meta_data->>'nome', username_finale));
  return new;
end $$;

drop trigger if exists auth_crea_profilo on auth.users;
create trigger auth_crea_profilo after insert on auth.users
for each row execute function public.crea_profilo();

-- ═══════════════════════════════════════════════════════════════════════
-- SICUREZZA (Row Level Security): le regole valgono anche se qualcuno
-- chiama il database direttamente, non solo dal nostro sito.
-- ═══════════════════════════════════════════════════════════════════════
alter table public.profiles        enable row level security;
alter table public.projects        enable row level security;
alter table public.likes           enable row level security;
alter table public.comments        enable row level security;
alter table public.follows         enable row level security;
alter table public.reports         enable row level security;
alter table public.moderation_queue enable row level security;
alter table public.reading         enable row level security;

-- PROFILI: tutti leggono; ognuno aggiorna solo il proprio profilo,
-- e non può promuoversi (il «ruolo» deve restare quello che era).
drop policy if exists "Tutti leggono i profili" on public.profiles;
create policy "Tutti leggono i profili" on public.profiles
  for select using (true);
drop policy if exists "Ognuno aggiorna il proprio profilo" on public.profiles;
create policy "Ognuno aggiorna il proprio profilo" on public.profiles
  for update using (id = auth.uid())
  with check (id = auth.uid() and ruolo = public.ruolo_utente());

-- Per i database già creati: il vincolo del ruolo include ora anche
-- «creatore». Da rieseguire dopo un aggiornamento di schema.sql.
alter table public.profiles drop constraint if exists profiles_ruolo_check;
alter table public.profiles add constraint profiles_ruolo_check
  check (ruolo in ('utente','creatore','moderatore','admin'));

-- Promuove un utente a «creatore» alla prima pubblicazione. È «security
-- definer» per superare il divieto di auto-promozione, ma accetta solo il
-- passaggio utente → creatore e solo per se stessi: un utente non può
-- ottenere ruoli superiori con questa funzione.
create or replace function public.promuovi_a_creatore(id_utente uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is distinct from id_utente then
    raise exception 'Solo l''interessato può essere promosso a creatore.';
  end if;
  update public.profiles set ruolo = 'creatore'
  where id = id_utente and ruolo = 'utente';
end;
$$;

-- PROGETTI: tutti leggono i soli «approvato» (più i propri e, per
-- moderatori/admin, anche gli altri stati); ognuno pubblica solo i propri,
-- che nascono «in_attesa»; l'autore modifica/cancella i propri; i
-- moderatori possono aggiornare (il trigger protegge lo stato).
drop policy if exists "Lettura dei progetti" on public.projects;
create policy "Lettura dei progetti" on public.projects
  for select using (
    stato = 'approvato'
    or autore_id = auth.uid()
    or public.ruolo_utente() in ('moderatore','admin')
  );
drop policy if exists "Pubblicazione dei propri progetti" on public.projects;
create policy "Pubblicazione dei propri progetti" on public.projects
  for insert to authenticated
  with check (autore_id = auth.uid() and stato = 'in_attesa');
drop policy if exists "L'autore aggiorna il proprio progetto" on public.projects;
create policy "L'autore aggiorna il proprio progetto" on public.projects
  for update using (autore_id = auth.uid())
  with check (autore_id = auth.uid());
drop policy if exists "Moderatori aggiornano i progetti" on public.projects;
create policy "Moderatori aggiornano i progetti" on public.projects
  for update using (public.ruolo_utente() in ('moderatore','admin'));
drop policy if exists "Cancellazione dei progetti" on public.projects;
create policy "Cancellazione dei progetti" on public.projects
  for delete using (autore_id = auth.uid() or public.ruolo_utente() = 'admin');

-- LIKE: tutti vedono i like; ognuno mette e toglie solo il proprio.
drop policy if exists "Lettura dei like" on public.likes;
create policy "Lettura dei like" on public.likes for select using (true);
drop policy if exists "Ognuno mette il proprio like" on public.likes;
create policy "Ognuno mette il proprio like" on public.likes
  for insert to authenticated
  with check (
    user_id = auth.uid() and
    (
      (project_id is not null and comment_id is null) or
      (project_id is null and comment_id is not null)
    )
  );
drop policy if exists "Ognuno toglie il proprio like" on public.likes;
create policy "Ognuno toglie il proprio like" on public.likes
  for delete to authenticated using (user_id = auth.uid());

-- COMMENTI: si vedono i non nascosti (più i propri e, per i moderatori, tutti);
-- ognuno scrive ed elimina i propri; i moderatori possono aggiornare (nascondere).
drop policy if exists "Lettura dei commenti" on public.comments;
create policy "Lettura dei commenti" on public.comments
  for select using (
    nascosto = false
    or user_id = auth.uid()
    or public.ruolo_utente() in ('moderatore','admin')
  );
drop policy if exists "Scrittura dei propri commenti" on public.comments;
create policy "Scrittura dei propri commenti" on public.comments
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "Aggiornamento dei propri commenti" on public.comments;
create policy "Aggiornamento dei propri commenti" on public.comments
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "Moderatori aggiornano i commenti" on public.comments;
create policy "Moderatori aggiornano i commenti" on public.comments
  for update using (public.ruolo_utente() in ('moderatore','admin'));
drop policy if exists "Cancellazione dei commenti" on public.comments;
create policy "Cancellazione dei commenti" on public.comments
  for delete using (user_id = auth.uid() or public.ruolo_utente() in ('moderatore','admin'));

-- FOLLOW: tutti vedono; ognuno gestisce solo i propri.
drop policy if exists "Lettura dei follow" on public.follows;
create policy "Lettura dei follow" on public.follows for select using (true);
drop policy if exists "Ognuno segue chi vuole" on public.follows;
create policy "Ognuno segue chi vuole" on public.follows
  for insert to authenticated with check (follower_id = auth.uid());
drop policy if exists "Ognuno smette di seguire" on public.follows;
create policy "Ognuno smette di seguire" on public.follows
  for delete to authenticated using (follower_id = auth.uid());

-- SEGNALAZIONI: chiunque (con account) può segnalare;
-- solo moderatori e admin le leggono e le chiudono.
drop policy if exists "Invio delle segnalazioni" on public.reports;
create policy "Invio delle segnalazioni" on public.reports
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "Lettura delle segnalazioni" on public.reports;
create policy "Lettura delle segnalazioni" on public.reports
  for select using (public.ruolo_utente() in ('moderatore','admin'));
drop policy if exists "Chiusura delle segnalazioni" on public.reports;
create policy "Chiusura delle segnalazioni" on public.reports
  for update using (public.ruolo_utente() in ('moderatore','admin'));

-- CODA DI MODERAZIONE: visibile solo a moderatori e admin
-- (la funzione AI la scriverà con la chiave di servizio, in Fase 5).
drop policy if exists "Lettura della coda di moderazione" on public.moderation_queue;
create policy "Lettura della coda di moderazione" on public.moderation_queue
  for select using (public.ruolo_utente() in ('moderatore','admin'));
drop policy if exists "Gestione della coda di moderazione" on public.moderation_queue;
create policy "Gestione della coda di moderazione" on public.moderation_queue
  for update using (public.ruolo_utente() in ('moderatore','admin'));

-- LETTURE: ognuno vede e modifica solo la propria libreria di lettura.
drop policy if exists "Lettura della propria libreria" on public.reading;
create policy "Lettura della propria libreria" on public.reading
  for select using (user_id = auth.uid());
drop policy if exists "Scrittura della propria libreria" on public.reading;
create policy "Scrittura della propria libreria" on public.reading
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "Aggiornamento della propria libreria" on public.reading;
create policy "Aggiornamento della propria libreria" on public.reading
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "Cancellazione della propria libreria" on public.reading;
create policy "Cancellazione della propria libreria" on public.reading
  for delete to authenticated using (user_id = auth.uid());

-- ─────────────────────────────────────────────────────────────────────
-- ARCHIVIO FILE (bucket «freehub»)
-- In Fase 2 funziona con Supabase Storage; il passaggio a Cloudflare R2
-- avviene attivando la funzione r2-sign, senza cambiare le tabelle.
-- Ogni utente può scrivere SOLO nella propria cartella: utenti/<suo-id>/…
-- ─────────────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit)
values ('freehub', 'freehub', true, 104857600)   -- 100 MB per file, come LIMITI.dimensioneMassimaFile
on conflict (id) do update set file_size_limit = excluded.file_size_limit;
-- Nota: i tipi MIME si possono restringere nel pannello Supabase (Storage →
-- bucket freehub → Allowed MIME types) o con «allowed_mime_types»: la lista
-- condivisa vive in src/lib/limiti.js (MIME_BUCKETS). Volutamente aperta di
-- default: i browser non sempre dichiarano bene i MIME dei file di gioco.

drop policy if exists "File leggibili da tutti" on storage.objects;
create policy "File leggibili da tutti" on storage.objects
  for select using (bucket_id = 'freehub');

-- I percorsi sono del tipo utenti/<id-utente>/<prefisso>/<file>:
-- la cartella personale è la SECONDA cartella del percorso, non la prima.
drop policy if exists "Caricamento nella propria cartella" on storage.objects;
create policy "Caricamento nella propria cartella" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'freehub'
    and (storage.foldername(name))[1] = 'utenti'
    and (storage.foldername(name))[2] = auth.uid()::text
  );

drop policy if exists "Cancellazione dei propri file" on storage.objects;
create policy "Cancellazione dei propri file" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'freehub'
    and (storage.foldername(name))[1] = 'utenti'
    and (storage.foldername(name))[2] = auth.uid()::text
  );

-- ═══════════════════════════════════════════════════════════════════════
-- (FASE 6) INTERAZIONI — alimenta il feed «Per te»
-- Ogni volta che apri la pagina di un progetto o scarichi un file, registriamo
-- un'interazione: il feed impara i tuoi tipi e tag preferiti. Solo le tue righe.
-- ═══════════════════════════════════════════════════════════════════════
create table if not exists public.interazioni (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles on delete cascade,
  project_id     uuid references public.projects on delete cascade,
  azione         text not null check (azione in ('vista', 'download')),
  tipo_progetto  text,                                   -- copiato dal progetto (gioco|app|libro)
  tag            text[] not null default '{}',           -- copiati dal progetto
  creato_il      timestamptz not null default now()
);
create index if not exists interazioni_utente on public.interazioni (user_id, creato_il desc);

alter table public.interazioni enable row level security;
drop policy if exists "Le tue interazioni restano tue" on public.interazioni;
create policy "Le tue interazioni restano tue" on public.interazioni
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- ═══════════════════════════════════════════════════════════════════════
-- (FASE 6) NOTIFICHE — la campanella in alto
-- Un like, un commento o un nuovo seguace generano una notifica. Le creano i
-- trigger qui sotto (security definer), quindi NIENTE policy di insert: nessuno
-- può scrivere notifiche a mano. Ognuno legge e segna come lette solo le sue.
-- ═══════════════════════════════════════════════════════════════════════
create table if not exists public.notifiche (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles on delete cascade,  -- destinatario
  tipo        text not null check (tipo in ('like', 'commento', 'risposta', 'segui', 'menzione', 'moderazione')),
  testo       text not null,
  progetto_id uuid references public.projects on delete cascade,
  progetto_slug text,                                          -- per il link dalla lista
  autore_id   uuid references public.profiles on delete set null,          -- chi l'ha causata
  letto       boolean not null default false,
  creato_il   timestamptz not null default now()
);
create index if not exists notifiche_destinatario on public.notifiche (user_id, creato_il desc);

-- Il tipo «moderazione» è arrivato dopo i primi install: migrazione idempotente
-- per i database esistenti (il vincolo si chiama notifiche_tipo_check).
alter table public.notifiche drop constraint if exists notifiche_tipo_check;
alter table public.notifiche add constraint notifiche_tipo_check
  check (tipo in ('like', 'commento', 'risposta', 'segui', 'menzione', 'moderazione'));

alter table public.notifiche enable row level security;
drop policy if exists "Lettura delle proprie notifiche" on public.notifiche;
create policy "Lettura delle proprie notifiche" on public.notifiche
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "Aggiornamento delle proprie notifiche" on public.notifiche;
create policy "Aggiornamento delle proprie notifiche" on public.notifiche
  for update to authenticated using (user_id = auth.uid());

-- Notifica di moderazione all'autore di un contenuto (A3): la chiamano i
-- moderatori e l'admin quando nascondono o rimuovono qualcosa. security
-- definer perché scrive in notifiche per conto del sistema; dentro verifica
-- il ruolo di chi chiama: un utente qualunque non può inventare notifiche.
create or replace function public.notifica_moderazione(
  id_destinatario uuid,
  testo_notifica  text,
  id_progetto     uuid default null,
  slug_progetto   text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(public.ruolo_utente(), 'utente') not in ('moderatore', 'admin') then
    raise exception 'Solo moderatori e admin possono inviare notifiche di moderazione';
  end if;
  insert into public.notifiche (user_id, tipo, testo, progetto_id, progetto_slug, autore_id, letto)
  values (id_destinatario, 'moderazione', testo_notifica, id_progetto, slug_progetto, null, false);
end;
$$;
grant execute on function public.notifica_moderazione(uuid, text, uuid, text) to authenticated;

-- Funzione comune dei tre trigger: crea la notifica. security definer perché
-- scrive nella tabella notifiche per conto del sistema (niente policy di insert).
create or replace function public.nuova_notifica()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  destinatario uuid;   -- chi riceve la notifica (l'autore del progetto / seguito)
  attore       uuid;   -- chi l'ha causata (mi piace, commento, follow)
  progetto     uuid;
  tipo_n       text;
  testo_n      text;
  nome_attore  text;
  titolo_p     text;
begin
  -- Secondo la tabella su cui scatta il trigger, ricava i dati dell'evento
  if tg_table_name = 'likes' then
    attore := new.user_id;
    progetto := new.project_id;
    destinatario := (select autore_id from projects where id = progetto);
    tipo_n := 'like';
  elsif tg_table_name = 'comments' then
    -- I commenti nascosti non notificano nulla
    if new.nascosto then return new; end if;
    attore := new.user_id;
    progetto := new.project_id;
    if new.parent_id is not null then
      -- È una risposta: avvisa l'autore del commento a cui si risponde
      destinatario := (select user_id from comments where id = new.parent_id);
      tipo_n := 'risposta';
    else
      -- Commento nuovo: avvisa l'autore del progetto
      destinatario := (select autore_id from projects where id = progetto);
      tipo_n := 'commento';
    end if;
  elsif tg_table_name = 'follows' then
    attore := new.follower_id;
    destinatario := new.seguito_id;
    tipo_n := 'segui';
  end if;

  -- Niente notifica se ti sei fatto un like/commento/follow da solo
  if destinatario is null or destinatario = attore then
    return new;
  end if;

  -- Testo leggibile: «Mario ha messo «mi piace» a «Super Gioco»»
  select coalesce(nome, username, 'Qualcuno') into nome_attore
    from profiles where id = attore;
  select titolo into titolo_p from projects where id = progetto;
  testo_n := case tipo_n
    when 'like'     then nome_attore || ' ha messo «mi piace» a «' || titolo_p || '»'
    when 'commento' then nome_attore || ' ha commentato «' || titolo_p || '»'
    when 'risposta' then nome_attore || ' ha risposto al tuo commento su «' || titolo_p || '»'
    when 'segui'    then nome_attore || ' ha iniziato a seguirti'
  end;

  insert into notifiche (user_id, tipo, testo, progetto_id, progetto_slug, autore_id)
  values (destinatario, tipo_n, testo_n, progetto,
          (select slug from projects where id = progetto),
          attore);
  return new;
end;
$$;

drop trigger if exists notifica_like on public.likes;
create trigger notifica_like after insert on public.likes
  for each row execute function public.nuova_notifica();

drop trigger if exists notifica_commento on public.comments;
create trigger notifica_commento after insert on public.comments
  for each row execute function public.nuova_notifica();

drop trigger if exists notifica_follow on public.follows;
create trigger notifica_follow after insert on public.follows
  for each row execute function public.nuova_notifica();

-- ═══════════════════════════════════════════════════════════════════════
-- (ESTENSIONE) PROJECT_FILES — un file per ogni sistema
-- I giochi e le app possono avere un file diverso per macOS, Windows, Linux,
-- Android e iOS, più il file .html per il Web. Il file_path su «projects»
-- resta per compatibilità (è il primo file, quello della scansione admin).
-- ═══════════════════════════════════════════════════════════════════════
create table if not exists public.project_files (
  id              uuid primary key default gen_random_uuid(),
  project_id      uuid not null references public.projects on delete cascade,
  piattaforma     text not null check (piattaforma in ('mac','windows','linux','android','ios','web')),
  file_path       text not null,
  file_nome       text not null,
  file_dimensione bigint not null default 0,
  creato_il       timestamptz not null default now(),
  unique (project_id, piattaforma)          -- un solo file per sistema
);
create index if not exists project_files_progetto on public.project_files (project_id);

alter table public.project_files enable row level security;

-- Tutti leggono i file dei progetti (la pagina mostra il pulsante giusto)
drop policy if exists "Lettura dei file dei progetti" on public.project_files;
create policy "Lettura dei file dei progetti" on public.project_files
  for select using (true);

-- Solo l'autore del progetto gestisce i suoi file per piattaforma
drop policy if exists "Inserimento dei propri file" on public.project_files;
create policy "Inserimento dei propri file" on public.project_files
  for insert to authenticated
  with check (
    exists (select 1 from public.projects p where p.id = project_id and p.autore_id = auth.uid())
  );
drop policy if exists "Aggiornamento dei propri file" on public.project_files;
create policy "Aggiornamento dei propri file" on public.project_files
  for update to authenticated
  using (
    exists (select 1 from public.projects p where p.id = project_id and p.autore_id = auth.uid())
  )
  with check (
    exists (select 1 from public.projects p where p.id = project_id and p.autore_id = auth.uid())
  );
drop policy if exists "Cancellazione dei propri file" on public.project_files;
create policy "Cancellazione dei propri file" on public.project_files
  for delete to authenticated
  using (
    exists (select 1 from public.projects p where p.id = project_id and p.autore_id = auth.uid())
  );

-- ═══════════════════════════════════════════════════════════════════════
-- COLLEZIONI PUBBLICHE — liste curate dagli utenti
-- ═══════════════════════════════════════════════════════════════════════
create table if not exists public.collezioni (
  id           uuid primary key default gen_random_uuid(),
  slug         text unique not null,
  titolo       text not null,
  descrizione  text not null default '',
  autore_id    uuid not null references public.profiles on delete cascade,
  pubblica     boolean not null default true,
  creato_il    timestamptz not null default now(),
  aggiornato_il timestamptz not null default now()
);
create index if not exists collezioni_autore on public.collezioni (autore_id);
create index if not exists collezioni_pubblica on public.collezioni (pubblica, creato_il desc);

create table if not exists public.collezione_elementi (
  id            uuid primary key default gen_random_uuid(),
  collezione_id uuid not null references public.collezioni on delete cascade,
  progetto_id   uuid not null references public.projects on delete cascade,
  creato_il     timestamptz not null default now(),
  unique (collezione_id, progetto_id)
);
create index if not exists collezione_elementi_collezione on public.collezione_elementi (collezione_id);

create table if not exists public.collezione_seguaci (
  collezione_id uuid not null references public.collezioni on delete cascade,
  user_id       uuid not null references public.profiles on delete cascade,
  creato_il     timestamptz not null default now(),
  primary key (collezione_id, user_id)
);

-- RLS collezioni
alter table public.collezioni enable row level security;
alter table public.collezione_elementi enable row level security;
alter table public.collezione_seguaci enable row level security;

drop policy if exists "Lettura collezioni pubbliche" on public.collezioni;
create policy "Lettura collezioni pubbliche" on public.collezioni
  for select using (pubblica = true or autore_id = auth.uid() or public.ruolo_utente() in ('moderatore','admin'));

drop policy if exists "Autore gestisce proprie collezioni" on public.collezioni;
create policy "Autore gestisce proprie collezioni" on public.collezioni
  for all using (autore_id = auth.uid())
  with check (autore_id = auth.uid());

drop policy if exists "Lettura elementi collezioni" on public.collezione_elementi;
create policy "Lettura elementi collezioni" on public.collezione_elementi
  for select using (true);

drop policy if exists "Autore gestisce elementi proprie collezioni" on public.collezione_elementi;
create policy "Autore gestisce elementi proprie collezioni" on public.collezione_elementi
  for all using (
    exists (select 1 from public.collezioni c where c.id = collezione_id and c.autore_id = auth.uid())
  )
  with check (
    exists (select 1 from public.collezioni c where c.id = collezione_id and c.autore_id = auth.uid())
  );

drop policy if exists "Lettura seguaci collezioni" on public.collezione_seguaci;
create policy "Lettura seguaci collezioni" on public.collezione_seguaci
  for select using (true);

drop policy if exists "Ognuno segue collezioni" on public.collezione_seguaci;
create policy "Ognuno segue collezioni" on public.collezione_seguaci
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "Ognuno smette di seguire collezioni" on public.collezione_seguaci;
create policy "Ognuno smette di seguire collezioni" on public.collezione_seguaci
  for delete to authenticated using (user_id = auth.uid());

-- ═══════════════════════════════════════════════════════════════════════
-- ULTIMO PASSO (una volta sola): renditi admin.
-- Registrati dal sito, poi sostituisci «tuo-username» e incolla qui:
--
--   update public.profiles set ruolo = 'admin' where username = 'creator';
--
-- ═══════════════════════════════════════════════════════════════════════
