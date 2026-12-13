-- =============================================================================
-- Ogni minuto, se ci sono messaggi in coda, il database chiama la funzione
-- "telegram" che li spedisce. Solo su Supabase (pg_cron + pg_net); nel database
-- di prova locale queste estensioni non ci sono e il blocco viene saltato.
-- =============================================================================
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron')
     and exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net with schema extensions;
    create extension if not exists pg_cron;

    create or replace function private.telegram_sveglia()
    returns void
    language plpgsql
    security definer
    set search_path = ''
    as $f$
    declare
      segreto text;
    begin
      if not exists (select 1 from private.coda_telegram where inviato_il is null and tentativi < 5) then
        return;
      end if;
      select valore into segreto from private.impostazioni where chiave = 'telegram_segreto';
      perform net.http_post(
        url := 'https://vlvmwlwzxnnizwhscvfn.supabase.co/functions/v1/telegram',
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-softcomfort-segreto', segreto),
        body := '{"azione":"invia"}'::jsonb
      );
    end;
    $f$;
    revoke execute on function private.telegram_sveglia() from public, anon, authenticated;

    perform cron.schedule('telegram-invio', '* * * * *', 'select private.telegram_sveglia()');
  end if;
end;
$$;
