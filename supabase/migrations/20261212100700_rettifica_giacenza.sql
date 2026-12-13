-- =============================================================================
-- Rettifica della giacenza "relativa" (+1 / -1), calcolata dal database.
-- Evita che un "metti 4" mandato dal programma cancelli una vendita appena
-- scalata da un'altra sede nello stesso momento.
-- =============================================================================
create or replace function public.rettifica_giacenza(articolo uuid, differenza integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  nuova integer;
begin
  perform private.richiede_livello(2::smallint);
  if differenza is null or differenza = 0 then
    raise exception 'Quantità non valida' using errcode = '22023';
  end if;
  update public.articoli
     set quantita = quantita + differenza
   where id = articolo and quantita + differenza >= 0
  returning quantita into nuova;
  if nuova is null then
    raise exception 'Giacenza insufficiente o articolo non trovato' using errcode = '23514';
  end if;
  return nuova;
end;
$$;

revoke execute on function public.rettifica_giacenza(uuid, integer) from public, anon;
grant execute on function public.rettifica_giacenza(uuid, integer) to authenticated;
