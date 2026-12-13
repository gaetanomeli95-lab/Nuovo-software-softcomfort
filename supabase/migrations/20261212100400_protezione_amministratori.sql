-- =============================================================================
-- Non si può restare senza amministrazione: l'ultimo account livello 3 attivo
-- non può essere disattivato, abbassato di livello o eliminato.
-- =============================================================================
create or replace function private.proteggi_ultimo_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  altri integer;
begin
  if old.livello = 3 and old.attivo
     and (tg_op = 'DELETE' or new.livello < 3 or not new.attivo) then
    select count(*) into altri
    from public.profili
    where livello = 3 and attivo and id <> old.id;
    if altri = 0 then
      raise exception 'Deve restare almeno un account di amministrazione attivo' using errcode = '23514';
    end if;
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger profili_proteggi_ultimo_admin
before update of livello, attivo or delete on public.profili
for each row execute function private.proteggi_ultimo_admin();

revoke execute on function private.proteggi_ultimo_admin() from public, anon, authenticated;
