-- Accesso amministrativo con password, su richiesta del titolare (20/12/2026).
-- Restano invariati RLS, controlli livello e stato attivo.
create or replace function private.livello()
returns smallint
language sql stable security definer set search_path = ''
as $$
  select p.livello
  from public.profili p
  where p.id = auth.uid() and p.attivo
$$;
