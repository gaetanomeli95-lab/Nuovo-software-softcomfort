-- =============================================================================
-- 1. Livello 3: codice dal telefono una volta sola per dispositivo.
--    Vale come livello 3 chi è entrato con il codice (aal2) oppure con la password
--    da un dispositivo che ha già superato il codice. Altrimenti vale come livello 2.
--    Il dispositivo tiene un segreto casuale; qui si conserva solo la sua impronta.
--    Un dispositivo non usato per 90 giorni scade.
-- 2. Copia automatica notturna dentro il database (ultime 7 notti): protegge dagli
--    errori. Non sostituisce la copia scaricata su un PC, che protegge dai guasti.
-- =============================================================================
create table private.dispositivi_fidati (
  id uuid primary key default gen_random_uuid(),
  utente_id uuid not null references public.profili (id) on delete cascade,
  impronta text not null unique,
  nome text not null,
  created_at timestamptz not null default now(),
  ultimo_uso timestamptz not null default now()
);
create index dispositivi_fidati_utente_idx on private.dispositivi_fidati (utente_id);
create table private.sessioni_fidate (
  sessione_id text primary key,
  dispositivo_id uuid not null references private.dispositivi_fidati (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index sessioni_fidate_dispositivo_idx on private.sessioni_fidate (dispositivo_id);
alter table private.dispositivi_fidati enable row level security;
alter table private.sessioni_fidate enable row level security;
revoke all on private.dispositivi_fidati, private.sessioni_fidate from public, anon, authenticated;

create or replace function private.livello()
returns smallint
language sql stable security definer set search_path = ''
as $$
  select case
    when p.livello < 3 then p.livello
    when coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2' then p.livello
    when exists (
      select 1 from private.sessioni_fidate s
      join private.dispositivi_fidati d on d.id = s.dispositivo_id
      where s.sessione_id = auth.jwt() ->> 'session_id'
        and d.utente_id = p.id and d.ultimo_uso > now() - interval '90 days'
    ) then p.livello
    else 2::smallint
  end
  from public.profili p
  where p.id = auth.uid() and p.attivo
$$;

create function private.impronta(segreto text)
returns text language sql immutable set search_path = ''
as $$ select encode(sha256(convert_to(segreto, 'UTF8')), 'hex') $$;
revoke execute on function private.impronta(text) from public, anon, authenticated;

-- Livello che vale davvero per chi chiama (lo usano anche le funzioni sul server).
create function public.mio_livello()
returns smallint language sql stable security definer set search_path = ''
as $$ select private.livello() $$;
revoke execute on function public.mio_livello() from public, anon;
grant execute on function public.mio_livello() to authenticated;

-- Solo dopo il codice dal telefono: restituisce il segreto da tenere sul dispositivo.
create function public.ricorda_dispositivo(nome text)
returns text language plpgsql security definer set search_path = ''
as $$
declare segreto text := gen_random_uuid()::text || gen_random_uuid()::text;
begin
  perform private.richiede_livello(3::smallint);
  if coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2' then
    raise exception 'Serve il codice dal telefono' using errcode = '42501';
  end if;
  insert into private.dispositivi_fidati (utente_id, impronta, nome)
  values (auth.uid(), private.impronta(segreto), left(coalesce(nullif(btrim(ricorda_dispositivo.nome), ''), 'Dispositivo'), 80));
  perform private.accoda_sicurezza(format('nuovo dispositivo collegato per %s (%s).', private.nome_utente(auth.uid()), left(coalesce(ricorda_dispositivo.nome, 'Dispositivo'), 80)));
  return segreto;
end $$;
revoke execute on function public.ricorda_dispositivo(text) from public, anon;
grant execute on function public.ricorda_dispositivo(text) to authenticated;

-- Dopo la password: se il segreto è di questo utente, la sessione vale come verificata.
create function public.riconosci_dispositivo(segreto text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare did uuid; sid text := auth.jwt() ->> 'session_id';
begin
  if auth.uid() is null or sid is null or segreto is null then return false; end if;
  update private.dispositivi_fidati d set ultimo_uso = now()
  where d.impronta = private.impronta(segreto) and d.utente_id = auth.uid()
    and d.ultimo_uso > now() - interval '90 days'
  returning d.id into did;
  if did is null then return false; end if;
  insert into private.sessioni_fidate (sessione_id, dispositivo_id) values (sid, did)
  on conflict (sessione_id) do update set dispositivo_id = excluded.dispositivo_id;
  delete from private.sessioni_fidate where created_at < now() - interval '180 days';
  return true;
end $$;
revoke execute on function public.riconosci_dispositivo(text) from public, anon;
grant execute on function public.riconosci_dispositivo(text) to authenticated;

-- Telefono perso o password reimpostata: tutti i dispositivi vanno ricollegati.
create function public.dimentica_dispositivi(utente uuid)
returns void language sql security definer set search_path = ''
as $$ delete from private.dispositivi_fidati where utente_id = utente $$;
revoke execute on function public.dimentica_dispositivi(uuid) from public, anon, authenticated;
grant execute on function public.dimentica_dispositivi(uuid) to service_role;

-- 2. Copia notturna --------------------------------------------------------------
create table private.copie_notturne (
  giorno date primary key,
  creata_il timestamptz not null default now(),
  dati jsonb not null
);
alter table private.copie_notturne enable row level security;
revoke all on private.copie_notturne from public, anon, authenticated;

create function private.copia_notturna()
returns void language plpgsql security definer set search_path = ''
as $$
declare t text; righe jsonb; tutto jsonb := '{}';
begin
  foreach t in array array['sedi','profili','clienti','aziende','articoli','articoli_costi','vendite',
                           'vendita_righe','acconti','vendita_note','vendita_allegati'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from public.%I x', t) into righe;
    tutto := tutto || jsonb_build_object(t, righe);
  end loop;
  insert into private.copie_notturne (giorno, dati)
  values ((now() at time zone 'Europe/Rome')::date, tutto)
  on conflict (giorno) do update set dati = excluded.dati, creata_il = now();
  delete from private.copie_notturne
  where giorno not in (select giorno from private.copie_notturne order by giorno desc limit 7);
end $$;
revoke execute on function private.copia_notturna() from public, anon, authenticated;

create function public.ultima_copia_notturna()
returns timestamptz language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.richiede_livello(3::smallint);
  return (select max(creata_il) from private.copie_notturne);
end $$;
revoke execute on function public.ultima_copia_notturna() from public, anon;
grant execute on function public.ultima_copia_notturna() to authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('copia-notturna', '17 2 * * *', 'select private.copia_notturna()');
  end if;
end $$;
