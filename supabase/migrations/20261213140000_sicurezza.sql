-- =============================================================================
-- Sicurezza (13/12/2026)
--
-- 1. Verifica in due passaggi obbligatoria per il livello 3.
--    Un account di livello 3 che è entrato solo con la password (senza il codice
--    dal telefono, "aal2") vale come livello 2: niente incassi, correzioni,
--    registro modifiche, gestione utenti. Lo decide il database, non lo schermo.
-- 2. Avvisi Telegram di sicurezza: nuovo account, account attivato/disattivato,
--    livello cambiato. Partono sempre, chiunque faccia la modifica.
-- 3. Copia di riserva: il database ricorda quando è stata scaricata l'ultima, e
--    ogni lunedì mattina Telegram ricorda di farla.
-- =============================================================================

-- 1. Livello effettivo -----------------------------------------------------------
create or replace function private.livello()
returns smallint
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p.livello = 3 and coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2' then 2::smallint
    else p.livello
  end
  from public.profili p
  where p.id = auth.uid() and p.attivo
$$;

-- 2. Avvisi di sicurezza ---------------------------------------------------------
create or replace function private.accoda_sicurezza(messaggio text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into private.coda_telegram (testo) values ('Sicurezza: ' || messaggio);
$$;
revoke execute on function private.accoda_sicurezza(text) from public, anon, authenticated;

create or replace function private.profili_avviso_sicurezza()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  chi text := coalesce((select nome from public.profili where id = auth.uid()), 'pannello Supabase / sistema');
begin
  if tg_op = 'INSERT' then
    -- Gli account creati dal gestionale (Utenti e sedi) hanno già l'avviso "account attivato".
    if coalesce((select (u.raw_user_meta_data ->> 'deve_cambiare_password')::boolean from auth.users u where u.id = new.id), false) then
      return new;
    end if;
    perform private.accoda_sicurezza(format('nuovo account registrato (%s). Resta bloccato finché l''amministrazione non lo attiva.', coalesce(new.accesso, new.nome)));
    return new;
  end if;

  if new.attivo and not old.attivo then
    perform private.accoda_sicurezza(format('account attivato: %s, livello %s. Da: %s.', new.nome, new.livello, chi));
  elsif old.attivo and not new.attivo then
    perform private.accoda_sicurezza(format('account disattivato: %s. Da: %s.', new.nome, chi));
  elsif new.livello <> old.livello and new.attivo then
    perform private.accoda_sicurezza(format('livello cambiato per %s: da %s a %s. Da: %s.', new.nome, old.livello, new.livello, chi));
  end if;
  return new;
end;
$$;
revoke execute on function private.profili_avviso_sicurezza() from public, anon, authenticated;

drop trigger if exists profili_avviso_sicurezza on public.profili;
create trigger profili_avviso_sicurezza
  after insert or update of attivo, livello on public.profili
  for each row execute function private.profili_avviso_sicurezza();

-- Per la funzione "gestisci-utenti" (solo server): password reimpostata, verifica azzerata.
create or replace function public.telegram_avviso_sicurezza(messaggio text)
returns void
language sql
security definer
set search_path = ''
as $$
  select private.accoda_sicurezza(left(messaggio, 500));
$$;
revoke execute on function public.telegram_avviso_sicurezza(text) from public, anon, authenticated;
grant execute on function public.telegram_avviso_sicurezza(text) to service_role;

-- 3. Copia di riserva ------------------------------------------------------------
create or replace function public.registra_copia_riserva()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.richiede_livello(3::smallint);
  insert into private.impostazioni (chiave, valore)
  values ('ultima_copia_riserva', to_char(now() at time zone 'Europe/Rome', 'DD/MM/YYYY HH24:MI') || ' · ' || private.nome_utente(auth.uid()))
  on conflict (chiave) do update set valore = excluded.valore;
end;
$$;
revoke execute on function public.registra_copia_riserva() from public, anon;
grant execute on function public.registra_copia_riserva() to authenticated;

create or replace function public.ultima_copia_riserva()
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.richiede_livello(3::smallint);
  return (select valore from private.impostazioni where chiave = 'ultima_copia_riserva');
end;
$$;
revoke execute on function public.ultima_copia_riserva() from public, anon;
grant execute on function public.ultima_copia_riserva() to authenticated;

create or replace function private.promemoria_copia_riserva()
returns void
language sql
security definer
set search_path = ''
as $$
  insert into private.coda_telegram (testo)
  select 'Promemoria: scarica la copia di riserva del gestionale (Utenti e sedi → Copia di riserva) e salvala su un PC o una chiavetta. Ultima copia: '
    || coalesce((select valore from private.impostazioni where chiave = 'ultima_copia_riserva'), 'mai fatta') || '.';
$$;
revoke execute on function private.promemoria_copia_riserva() from public, anon, authenticated;

-- Ogni lunedì alle 9:07 (ora italiana d'inverno). Solo su Supabase.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('promemoria-copia-riserva', '7 8 * * 1', 'select private.promemoria_copia_riserva()');
  end if;
end;
$$;
