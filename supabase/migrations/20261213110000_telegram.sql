-- =============================================================================
-- Notifiche Telegram per l'amministrazione (livello 3).
-- La funzione del server "telegram" legge la coda e spedisce; queste funzioni
-- sono eseguibili SOLO con la chiave di servizio (mai dal browser).
-- =============================================================================

create table private.telegram_collegamenti (
  profilo_id uuid primary key references public.profili (id) on delete cascade,
  chat_id bigint not null,
  collegato_il timestamptz not null default now()
);
alter table private.telegram_collegamenti enable row level security;

-- Segreto interno con cui il pianificatore del database chiama la funzione "telegram".
create table private.impostazioni (
  chiave text primary key,
  valore text not null
);
alter table private.impostazioni enable row level security;
insert into private.impostazioni (chiave, valore)
values ('telegram_segreto', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (chiave) do nothing;

create or replace function public.telegram_segreto_valido(segreto text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.impostazioni where chiave = 'telegram_segreto' and valore = segreto)
$$;

-- Messaggi da spedire (massimo 50 per volta, al massimo 5 tentativi ciascuno).
create or replace function public.telegram_prendi_coda()
returns table (id bigint, testo text)
language sql
security definer
set search_path = ''
as $$
  select c.id, c.testo
  from private.coda_telegram c
  where c.inviato_il is null and c.tentativi < 5
  order by c.id
  limit 50
$$;

create or replace function public.telegram_esito(messaggio bigint, riuscito boolean, errore text default null)
returns void
language sql
security definer
set search_path = ''
as $$
  update private.coda_telegram
     set inviato_il = case when telegram_esito.riuscito then now() else inviato_il end,
         tentativi = tentativi + 1,
         errore = case when telegram_esito.riuscito then null else left(telegram_esito.errore, 500) end
   where id = telegram_esito.messaggio
$$;

-- A chi spedire: gli account di livello 3 attivi che hanno collegato Telegram.
create or replace function public.telegram_destinatari()
returns table (chat_id bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select t.chat_id
  from private.telegram_collegamenti t
  join public.profili p on p.id = t.profilo_id
  where p.livello = 3 and p.attivo
$$;

create or replace function public.telegram_salva_collegamento(profilo uuid, chat bigint)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into private.telegram_collegamenti (profilo_id, chat_id) values (profilo, chat)
  on conflict (profilo_id) do update set chat_id = excluded.chat_id, collegato_il = now()
$$;

create or replace function public.telegram_collegato(profilo uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.telegram_collegamenti where profilo_id = profilo)
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.telegram_segreto_valido(text)',
    'public.telegram_prendi_coda()',
    'public.telegram_esito(bigint, boolean, text)',
    'public.telegram_destinatari()',
    'public.telegram_salva_collegamento(uuid, bigint)',
    'public.telegram_collegato(uuid)'
  ] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end;
$$;
