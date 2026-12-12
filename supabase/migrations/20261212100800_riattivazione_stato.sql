-- Riattivando una vendita annullata, lo stato si ricalcola dalle righe
-- (es. "pronta" se tutta la merce è di magazzino), invece di restare quello scelto a mano.
create or replace function private.giacenza_annullamento()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  if new.stato = 'annullata' and old.stato <> 'annullata' then
    for r in select articolo_id, quantita from public.vendita_righe
             where vendita_id = new.id and origine <> 'da_ordinare' and not consegnato loop
      perform private.rendi_a_magazzino(r.articolo_id, r.quantita);
    end loop;
  elsif old.stato = 'annullata' and new.stato <> 'annullata' then
    for r in select articolo_id, quantita, origine from public.vendita_righe
             where vendita_id = new.id and origine <> 'da_ordinare' and not consegnato loop
      perform private.prendi_da_magazzino(r.articolo_id, r.quantita, r.origine);
    end loop;
    if new.stato <> 'chiusa' then
      perform private.ricalcola_stato_vendita(new.id);
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function private.giacenza_annullamento() from public, anon, authenticated;
