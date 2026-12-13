-- =============================================================================
-- Notifiche Telegram subito: appena un messaggio entra in coda, il database
-- chiama la funzione "telegram" (pg_net parte dopo il salvataggio, non rallenta
-- la vendita). Il controllo ogni minuto resta come riserva.
-- Solo su Supabase: nel database di prova locale pg_net non c'è.
-- =============================================================================
do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'private' and p.proname = 'telegram_sveglia') then
    create or replace function private.coda_telegram_subito()
    returns trigger
    language plpgsql
    security definer
    set search_path = ''
    as $f$
    begin
      begin
        perform private.telegram_sveglia();
      exception when others then
        -- Un problema con l'avviso non deve mai bloccare il salvataggio: ci pensa il controllo ogni minuto.
        null;
      end;
      return null;
    end;
    $f$;
    revoke execute on function private.coda_telegram_subito() from public, anon, authenticated;

    drop trigger if exists coda_telegram_subito on private.coda_telegram;
    create trigger coda_telegram_subito
      after insert on private.coda_telegram
      for each statement execute function private.coda_telegram_subito();
  end if;
end;
$$;
