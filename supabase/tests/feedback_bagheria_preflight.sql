-- Requisiti operativi (Bagheria): consegna, note e cancellazione definitiva.
create or replace function private.controlla_campi_consegna() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if nullif(btrim(new.piano),'') is null then raise exception 'Il piano è obbligatorio (anche Piano terra)' using errcode='23514'; end if;
    if new.autoscala is null then raise exception 'Indica Autoscala: sì o no' using errcode='23514'; end if;
  else
    if new.piano is distinct from old.piano and nullif(btrim(new.piano),'') is null then raise exception 'Il piano è obbligatorio' using errcode='23514'; end if;
    if new.autoscala is distinct from old.autoscala and new.autoscala is null then raise exception 'Indica Autoscala: sì o no' using errcode='23514'; end if;
  end if;
  return new;
end $$;
create trigger vendite_campi_consegna before insert or update of piano, autoscala on public.vendite
for each row execute function private.controlla_campi_consegna();

create table public.vendita_note (
  id uuid primary key default gen_random_uuid(),
  vendita_id uuid not null references public.vendite(id) on delete cascade,
  testo text not null check (length(btrim(testo)) between 1 and 5000),
  autore_id uuid references public.profili(id) on delete set null,
  modificato_da uuid references public.profili(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index vendita_note_vendita_idx on public.vendita_note(vendita_id, created_at);
alter table public.vendita_note enable row level security;
create policy vendita_note_lettura on public.vendita_note for select to authenticated using ((select private.livello()) >= 1);
revoke all on public.vendita_note from public, anon, authenticated;
grant select on public.vendita_note to authenticated;
grant all on public.vendita_note to service_role;
create trigger registro_note after insert or update or delete on public.vendita_note for each row execute function private.registra_modifica();

-- L'unica funzione accessibile ai livelli 1-2 che modifica la vendita tocca soltanto la nota.
create function public.salva_nota_vendita(vendita uuid, testo text, nota_id uuid default null, nota_originale boolean default false)
returns uuid language plpgsql security definer set search_path='' as $$
declare nid uuid; contenuto text := nullif(btrim(testo),'');
begin
  perform private.richiede_livello(1::smallint);
  perform 1 from public.vendite where id = vendita for update;
  if not found then raise exception 'Vendita non trovata' using errcode='P0002'; end if;
  if coalesce(length(contenuto),0) > 5000 then raise exception 'Nota troppo lunga (max 5000 caratteri)' using errcode='23514'; end if;
  if nota_originale then
    if nota_id is not null then raise exception 'Nota non valida' using errcode='22023'; end if;
    update public.vendite set note=contenuto where id=vendita;
    return vendita;
  end if;
  if contenuto is null then raise exception 'Scrivi la nota' using errcode='23514'; end if;
  if nota_id is null then
    insert into public.vendita_note(vendita_id,testo,autore_id,modificato_da)
    values (vendita,contenuto,auth.uid(),auth.uid()) returning id into nid;
  else
    update public.vendita_note n set testo=contenuto,modificato_da=auth.uid(),updated_at=now()
    where n.id=nota_id and n.vendita_id=vendita returning n.id into nid;
    if nid is null then raise exception 'Nota non trovata per questa vendita' using errcode='P0002'; end if;
  end if;
  return nid;
end $$;
revoke all on function public.salva_nota_vendita(uuid,text,uuid,boolean) from public, anon;
grant execute on function public.salva_nota_vendita(uuid,text,uuid,boolean) to authenticated;

-- Cancellazione atomica: annullare prima fa lavorare il trigger di magazzino esistente.
-- Le righe vengono rimosse mentre il padre è ancora annullato: mai due restituzioni.
-- I file sullo storage sono rimossi tramite API dopo il commit; si restituiscono i percorsi.
create function public.elimina_vendita(vendita uuid, conferma_numero text)
returns text[] language plpgsql security definer set search_path='' as $$
declare v public.vendite%rowtype; percorsi text[];
begin
  perform private.richiede_livello(3::smallint);
  select * into v from public.vendite where id=vendita for update;
  if not found then raise exception 'Vendita non trovata' using errcode='P0002'; end if;
  if conferma_numero is distinct from v.numero then raise exception 'Numero vendita non corrispondente' using errcode='23514'; end if;
  select coalesce(array_agg(a.percorso),array[]::text[]) into percorsi from public.vendita_allegati a where a.vendita_id=vendita;
  if v.stato <> 'annullata' then update public.vendite set stato='annullata' where id=vendita; end if;
  delete from public.vendita_righe where vendita_id=vendita;
  delete from public.vendite where id=vendita;
  return percorsi;
end $$;
revoke all on function public.elimina_vendita(uuid,text) from public, anon;
grant execute on function public.elimina_vendita(uuid,text) to authenticated;
revoke delete on public.vendite from authenticated;
