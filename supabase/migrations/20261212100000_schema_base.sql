-- =============================================================================
-- Gestionale Soft Comfort — schema di base
--
-- Tre livelli di accesso (tabella profili.livello):
--   1 = dipendente   : nuove vendite, anagrafica clienti, acconti "da incassare"
--   2 = logistica    : come 1 + ordini, arrivi, consegne, magazzino (Tiziana)
--   3 = amministrazione : tutto, unico che conferma gli incassi e corregge (Ester)
--
-- Le regole sono applicate dal database (RLS + funzioni), non solo dall'interfaccia.
-- =============================================================================

create schema if not exists private;
revoke all on schema private from public;

-- ---------------------------------------------------------------------------
-- Tipi
-- ---------------------------------------------------------------------------
create type public.origine_riga as enum ('magazzino', 'da_ordinare', 'expo');
create type public.ubicazione_articolo as enum ('magazzino', 'expo');
create type public.stato_acconto as enum ('da_incassare', 'incassato');
create type public.metodo_pagamento as enum ('contanti', 'pos', 'assegno', 'bonifico', 'finanziamento', 'altro');
create type public.stato_vendita as enum ('da_ordinare', 'ordinato', 'pronta', 'consegnata', 'chiusa', 'annullata');

-- ---------------------------------------------------------------------------
-- Tabelle
-- ---------------------------------------------------------------------------
create table public.sedi (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  indirizzo text,
  attiva boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.profili (
  id uuid primary key references auth.users (id) on delete cascade,
  nome text not null,
  livello smallint not null default 1 check (livello between 1 and 3),
  sede_id uuid references public.sedi (id),
  -- Un account nuovo non vede nulla finché il livello 3 non lo attiva.
  attivo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.clienti (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(btrim(nome)) > 0),
  telefono text,
  telefono2 text,
  email text,
  indirizzo text,
  citta text,
  cap text,
  piano text,
  ascensore boolean,
  note text,
  creato_da uuid references public.profili (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Aziende / cataloghi con cui si lavora (es. ALP, Frappi): ogni articolo venduto ne indica una.
create table public.aziende (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(btrim(nome)) > 0),
  telefono text,
  email text,
  referente text,
  note text,
  attivo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Niente doppioni tipo "Frappi" / "frappi ".
create unique index aziende_nome_unico on public.aziende (lower(btrim(nome)));

-- Merce fisicamente presente: in magazzino o in esposizione (expo) in una sede.
create table public.articoli (
  id uuid primary key default gen_random_uuid(),
  codice text,
  descrizione text not null check (length(btrim(descrizione)) > 0),
  azienda_id uuid references public.aziende (id),
  ubicazione public.ubicazione_articolo not null default 'magazzino',
  sede_id uuid references public.sedi (id),
  posizione text,
  quantita integer not null default 0 check (quantita >= 0),
  prezzo_vendita numeric(10, 2) check (prezzo_vendita >= 0),
  attivo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint expo_con_sede check (ubicazione <> 'expo' or sede_id is not null)
);

-- Prezzi di acquisto: dato contabile, solo livello 3.
create table public.articoli_costi (
  articolo_id uuid primary key references public.articoli (id) on delete cascade,
  prezzo_acquisto numeric(10, 2) check (prezzo_acquisto >= 0),
  updated_at timestamptz not null default now()
);

create table private.contatori_vendite (
  anno integer primary key,
  ultimo integer not null
);

create table public.vendite (
  id uuid primary key default gen_random_uuid(),
  numero text not null unique,
  data date not null default current_date,
  sede_id uuid not null references public.sedi (id),
  venditore_id uuid not null references public.profili (id) default auth.uid(),
  cliente_id uuid not null references public.clienti (id),
  indirizzo_consegna text,
  citta_consegna text,
  piano text,
  ascensore boolean,
  note text,
  trasporto numeric(10, 2) not null default 0 check (trasporto >= 0),
  sconto numeric(10, 2) not null default 0 check (sconto >= 0),
  stato public.stato_vendita not null default 'da_ordinare',
  data_consegna_prevista date,
  ora_consegna text,
  note_logistica text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.vendita_righe (
  id uuid primary key default gen_random_uuid(),
  vendita_id uuid not null references public.vendite (id) on delete cascade,
  posizione integer not null default 0,
  origine public.origine_riga not null,
  articolo_id uuid references public.articoli (id),
  codice text,
  descrizione text not null check (length(btrim(descrizione)) > 0),
  azienda_id uuid references public.aziende (id),
  quantita integer not null check (quantita > 0),
  prezzo_unitario numeric(10, 2) not null check (prezzo_unitario >= 0),
  -- Logistica (solo livello 2 e 3). Per merce da magazzino/expo
  -- "ordinato" e "arrivato" non servono: è già disponibile.
  ordinato boolean not null default false,
  ordinato_il date,
  arrivato boolean not null default false,
  arrivato_il date,
  consegnato boolean not null default false,
  consegnato_il date,
  note_logistica text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint azienda_obbligatoria check (azienda_id is not null),
  constraint disponibile_con_articolo check (origine = 'da_ordinare' or articolo_id is not null)
);
create index vendita_righe_vendita_idx on public.vendita_righe (vendita_id);
create index vendita_righe_da_ordinare_idx on public.vendita_righe (origine, ordinato, arrivato) where origine = 'da_ordinare';

create table public.acconti (
  id uuid primary key default gen_random_uuid(),
  vendita_id uuid not null references public.vendite (id) on delete cascade,
  importo numeric(10, 2) not null check (importo > 0),
  metodo public.metodo_pagamento not null,
  data date not null default current_date,
  -- rosso = da_incassare (registrato dal venditore), verde = incassato (confermato dal livello 3)
  stato public.stato_acconto not null default 'da_incassare',
  note text,
  registrato_da uuid references public.profili (id) default auth.uid(),
  registrato_il timestamptz not null default now(),
  incassato_da uuid references public.profili (id),
  incassato_il timestamptz,
  updated_at timestamptz not null default now()
);
create index acconti_vendita_idx on public.acconti (vendita_id);

-- Chi ha cambiato cosa, quando, da quanto a quanto. Solo livello 3.
create table public.registro_modifiche (
  id bigint generated always as identity primary key,
  tabella text not null,
  record_id uuid,
  azione text not null,
  utente_id uuid,
  utente_nome text,
  quando timestamptz not null default now(),
  prima jsonb,
  dopo jsonb
);
create index registro_modifiche_record_idx on public.registro_modifiche (tabella, record_id);

-- Avvisi dentro il gestionale (es. Tiziana riceve le nuove vendite da ordinare).
create table public.notifiche (
  id bigint generated always as identity primary key,
  livello_minimo smallint not null default 2 check (livello_minimo between 2 and 3),
  tipo text not null,
  testo text not null,
  vendita_id uuid references public.vendite (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.notifiche_lette (
  notifica_id bigint not null references public.notifiche (id) on delete cascade,
  utente_id uuid not null references public.profili (id) on delete cascade default auth.uid(),
  letta_il timestamptz not null default now(),
  primary key (notifica_id, utente_id)
);

-- Messaggi da inviare su Telegram (li spedisce una funzione del server).
create table private.coda_telegram (
  id bigint generated always as identity primary key,
  testo text not null,
  created_at timestamptz not null default now(),
  inviato_il timestamptz,
  tentativi integer not null default 0,
  errore text
);

-- ---------------------------------------------------------------------------
-- Funzioni di supporto
-- ---------------------------------------------------------------------------

-- Livello dell'utente collegato; null se non collegato o non attivo.
create or replace function private.livello()
returns smallint
language sql
stable
security definer
set search_path = ''
as $$
  select p.livello from public.profili p where p.id = auth.uid() and p.attivo
$$;

create or replace function private.richiede_livello(minimo smallint)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if coalesce(private.livello(), 0) < minimo then
    raise exception 'Operazione non consentita per il tuo livello di accesso'
      using errcode = '42501';
  end if;
end;
$$;

create or replace function private.nome_utente(uid uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.nome from public.profili p where p.id = uid
$$;

create or replace function private.euro(valore numeric)
returns text
language sql
immutable
set search_path = ''
as $$
  select replace(replace(replace(to_char(coalesce(valore, 0), 'FM999G999G990D00'), ',', '#'), '.', ','), '#', '.') || ' €'
$$;

create or replace function private.prossimo_numero_vendita(per_data date)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  anno_vendita integer := extract(year from per_data)::integer;
  n integer;
begin
  insert into private.contatori_vendite as c (anno, ultimo)
  values (anno_vendita, 1)
  on conflict (anno) do update set ultimo = c.ultimo + 1
  returning c.ultimo into n;
  return anno_vendita::text || '-' || lpad(n::text, 4, '0');
end;
$$;

grant usage on schema private to authenticated;
grant execute on function private.livello() to authenticated;

-- updated_at automatico
create or replace function private.tocca_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profili_updated before update on public.profili for each row execute function private.tocca_updated_at();
create trigger clienti_updated before update on public.clienti for each row execute function private.tocca_updated_at();
create trigger aziende_updated before update on public.aziende for each row execute function private.tocca_updated_at();
create trigger articoli_updated before update on public.articoli for each row execute function private.tocca_updated_at();
create trigger vendite_updated before update on public.vendite for each row execute function private.tocca_updated_at();
create trigger vendita_righe_updated before update on public.vendita_righe for each row execute function private.tocca_updated_at();
create trigger acconti_updated before update on public.acconti for each row execute function private.tocca_updated_at();

-- Nuovo account → profilo livello 1, NON attivo.
create or replace function private.nuovo_utente()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profili (id, nome)
  values (new.id, coalesce(nullif(btrim(new.raw_user_meta_data ->> 'nome'), ''), new.email, 'Nuovo utente'));
  return new;
end;
$$;

create trigger su_nuovo_utente
after insert on auth.users
for each row execute function private.nuovo_utente();
