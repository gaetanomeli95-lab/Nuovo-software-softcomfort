-- =============================================================================
-- Merce impegnata: dal magazzino il livello 2 mette un articolo "a riferimento" di un
-- cliente prima della vendita. I pezzi escono dai disponibili (nessun'altra sede può
-- venderli) e tornano liberi se l'impegno si toglie. Quando si salva la vendita a quel
-- cliente l'impegno si chiude da solo. Gli impegni non si cancellano: resta lo storico.
-- =============================================================================
create table public.impegni (
  id uuid primary key default gen_random_uuid(),
  articolo_id uuid not null references public.articoli (id) on delete cascade,
  cliente_id uuid not null references public.clienti (id) on delete cascade,
  quantita integer not null check (quantita > 0),
  nota text,
  stato text not null default 'attivo' check (stato in ('attivo', 'venduto', 'liberato')),
  creato_da uuid references public.profili (id) default auth.uid(),
  created_at timestamptz not null default now(),
  chiuso_il timestamptz
);
create index impegni_articolo_idx on public.impegni (articolo_id) where stato = 'attivo';
create index impegni_cliente_idx on public.impegni (cliente_id);
create index impegni_creato_da_idx on public.impegni (creato_da);

alter table public.impegni enable row level security;
revoke all on public.impegni from public, anon, authenticated;
grant select on public.impegni to authenticated;
grant all on public.impegni to service_role;
-- Tutti vedono che un pezzo è impegnato e per chi; si modifica solo con le funzioni qui sotto.
create policy impegni_lettura on public.impegni for select to authenticated
  using ((select private.livello()) >= 1);
create trigger registro_impegni after insert or update on public.impegni
  for each row execute function private.registra_modifica();

create function public.impegna_articolo(articolo uuid, cliente uuid, quantita integer, nota text default null)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare a record; nome_cliente text; nuovo uuid;
begin
  perform private.richiede_livello(2::smallint);
  if impegna_articolo.quantita is null or impegna_articolo.quantita < 1 then
    raise exception 'Quantità non valida' using errcode = '22023';
  end if;
  select c.nome into nome_cliente from public.clienti c where c.id = cliente;
  if nome_cliente is null then raise exception 'Cliente non trovato' using errcode = 'P0002'; end if;
  select x.descrizione, x.ubicazione into a from public.articoli x where x.id = articolo;
  if not found then raise exception 'Articolo non trovato' using errcode = 'P0002'; end if;
  perform private.prendi_da_magazzino(articolo, impegna_articolo.quantita, a.ubicazione::text::public.origine_riga);
  insert into public.impegni (articolo_id, cliente_id, quantita, nota, creato_da)
  values (articolo, cliente, impegna_articolo.quantita, nullif(btrim(impegna_articolo.nota), ''), auth.uid())
  returning id into nuovo;
  perform private.accoda_telegram(format(E'Merce impegnata per %s\n%s × %s\nDa: %s',
    nome_cliente, impegna_articolo.quantita, a.descrizione, private.nome_utente(auth.uid())));
  return nuovo;
end $$;
revoke execute on function public.impegna_articolo(uuid, uuid, integer, text) from public, anon;
grant execute on function public.impegna_articolo(uuid, uuid, integer, text) to authenticated;

create function public.libera_impegno(impegno uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare r record;
begin
  perform private.richiede_livello(2::smallint);
  update public.impegni i set stato = 'liberato', chiuso_il = now()
  where i.id = impegno and i.stato = 'attivo'
  returning i.articolo_id, i.quantita into r;
  if not found then raise exception 'Impegno già chiuso: aggiorna la pagina' using errcode = 'P0002'; end if;
  perform private.rendi_a_magazzino(r.articolo_id, r.quantita);
end $$;
revoke execute on function public.libera_impegno(uuid) from public, anon;
grant execute on function public.libera_impegno(uuid) to authenticated;

-- Vendita a un cliente che aveva quel pezzo impegnato: rimette libera la parte che serve,
-- subito prima che la vendita la prenda (stessa operazione, nessun altro può inserirsi).
create function private.usa_impegni(art uuid, cli uuid, qta integer)
returns void language plpgsql security definer set search_path = ''
as $$
declare r record; resta integer := qta; usa integer;
begin
  for r in select id, quantita from public.impegni
           where articolo_id = art and cliente_id = cli and stato = 'attivo'
           order by created_at for update loop
    exit when resta <= 0;
    usa := least(resta, r.quantita);
    if usa = r.quantita then
      update public.impegni set stato = 'venduto', chiuso_il = now() where id = r.id;
    else
      update public.impegni set quantita = quantita - usa where id = r.id;
    end if;
    perform private.rendi_a_magazzino(art, usa);
    resta := resta - usa;
  end loop;
end $$;
revoke execute on function private.usa_impegni(uuid, uuid, integer) from public, anon, authenticated;

create or replace function private.giacenza_righe()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  stato_v public.stato_vendita;
begin
  -- La consegna non cambia la giacenza: la merce è già stata scalata alla vendita.
  -- Eliminando una riga già consegnata la merce non torna in magazzino.
  if tg_op = 'DELETE' then
    if old.origine <> 'da_ordinare' and not old.consegnato then
      select stato into stato_v from public.vendite where id = old.vendita_id;
      if stato_v is distinct from 'annullata' then
        perform private.rendi_a_magazzino(old.articolo_id, old.quantita);
      end if;
    end if;
    return old;
  end if;

  select stato into stato_v from public.vendite where id = new.vendita_id;
  if stato_v is not distinct from 'annullata' then
    return new;
  end if;

  if tg_op = 'UPDATE' and old.origine <> 'da_ordinare' then
    perform private.rendi_a_magazzino(old.articolo_id, old.quantita);
  end if;
  if new.origine <> 'da_ordinare' then
    -- Se la merce era impegnata per questo cliente, l'impegno si chiude e diventa vendita.
    perform private.usa_impegni(new.articolo_id, (select cliente_id from public.vendite where id = new.vendita_id), new.quantita);
    perform private.prendi_da_magazzino(new.articolo_id, new.quantita, new.origine);
  end if;
  return new;
end;
$$;

-- Finché c'è merce impegnata non si toglie l'articolo dall'elenco né si elimina il cliente.
create function private.blocca_se_impegnato()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_table_name = 'articoli' then
    if exists (select 1 from public.impegni where articolo_id = old.id and stato = 'attivo') then
      raise exception '"%" è impegnato per un cliente: togli prima l''impegno', old.descrizione using errcode = '23514';
    end if;
  elsif exists (select 1 from public.impegni where cliente_id = old.id and stato = 'attivo') then
    raise exception '"%" ha della merce impegnata: togli prima l''impegno in Magazzino', old.nome using errcode = '23514';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
revoke execute on function private.blocca_se_impegnato() from public, anon, authenticated;
create trigger articoli_impegnati_togli before update of attivo on public.articoli
  for each row when (old.attivo and not new.attivo) execute function private.blocca_se_impegnato();
create trigger articoli_impegnati_elimina before delete on public.articoli
  for each row execute function private.blocca_se_impegnato();
create trigger clienti_impegnati_elimina before delete on public.clienti
  for each row execute function private.blocca_se_impegnato();

-- La copia notturna comprende anche gli impegni.
create or replace function private.copia_notturna()
returns void language plpgsql security definer set search_path = ''
as $$
declare t text; righe jsonb; tutto jsonb := '{}';
begin
  foreach t in array array['sedi','profili','clienti','aziende','articoli','articoli_costi','vendite',
                           'vendita_righe','acconti','vendita_note','vendita_allegati','impegni'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from public.%I x', t) into righe;
    tutto := tutto || jsonb_build_object(t, righe);
  end loop;
  insert into private.copie_notturne (giorno, dati)
  values ((now() at time zone 'Europe/Rome')::date, tutto)
  on conflict (giorno) do update set dati = excluded.dati, creata_il = now();
  delete from private.copie_notturne
  where giorno not in (select giorno from private.copie_notturne order by giorno desc limit 7);
end $$;
