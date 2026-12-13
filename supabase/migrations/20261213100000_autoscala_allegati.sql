-- =============================================================================
-- Autoscala (sì/no) accanto all'ascensore, e allegati delle vendite
-- (PDF, foto, documenti) in un archivio privato.
-- =============================================================================
alter table public.vendite add column autoscala boolean;

create or replace function public.crea_vendita(dati jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  liv smallint;
  mia_sede uuid;
  v_sede uuid;
  v_data date;
  v_cliente uuid;
  v_id uuid;
  v_numero text;
  riga jsonb;
  pos integer := 0;
  art record;
  r_origine public.origine_riga;
  r_desc text;
  r_prezzo numeric;
  r_qta integer;
  acc jsonb;
  acc_importo numeric;
  acc_metodo public.metodo_pagamento;
  acc_incassato boolean;
  n_da_ordinare integer;
  n_disponibili integer;
  tot numeric;
  cliente_nome text;
  sede_nome text;
  testo_acconto text := 'nessun acconto';
begin
  perform private.richiede_livello(1::smallint);
  liv := private.livello();
  select sede_id into mia_sede from public.profili where id = auth.uid();

  v_sede := case
    when liv < 3 and mia_sede is not null then mia_sede
    else coalesce(nullif(dati ->> 'sede_id', '')::uuid, mia_sede)
  end;
  if v_sede is null then
    raise exception 'Scegli la sede della vendita' using errcode = '23502';
  end if;

  v_cliente := nullif(dati ->> 'cliente_id', '')::uuid;
  select nome into cliente_nome from public.clienti where id = v_cliente;
  if cliente_nome is null then
    raise exception 'Cliente non trovato' using errcode = 'P0002';
  end if;

  if jsonb_typeof(dati -> 'righe') is distinct from 'array' or jsonb_array_length(dati -> 'righe') = 0 then
    raise exception 'La vendita deve avere almeno un articolo' using errcode = '23514';
  end if;

  v_data := case when liv = 3 then coalesce(nullif(dati ->> 'data', '')::date, current_date) else current_date end;
  v_numero := private.prossimo_numero_vendita(v_data);

  insert into public.vendite (
    numero, data, sede_id, venditore_id, cliente_id,
    indirizzo_consegna, citta_consegna, piano, ascensore, autoscala, note, trasporto, sconto
  ) values (
    v_numero, v_data, v_sede, auth.uid(), v_cliente,
    nullif(btrim(dati ->> 'indirizzo_consegna'), ''),
    nullif(btrim(dati ->> 'citta_consegna'), ''),
    nullif(btrim(dati ->> 'piano'), ''),
    (dati ->> 'ascensore')::boolean,
    (dati ->> 'autoscala')::boolean,
    nullif(btrim(dati ->> 'note'), ''),
    coalesce(nullif(dati ->> 'trasporto', '')::numeric, 0),
    case when liv = 3 then coalesce(nullif(dati ->> 'sconto', '')::numeric, 0) else 0 end
  ) returning id into v_id;

  for riga in select * from jsonb_array_elements(dati -> 'righe') loop
    pos := pos + 1;
    r_origine := (riga ->> 'origine')::public.origine_riga;
    r_qta := coalesce(nullif(riga ->> 'quantita', '')::integer, 1);
    r_prezzo := nullif(riga ->> 'prezzo_unitario', '')::numeric;
    r_desc := nullif(btrim(riga ->> 'descrizione'), '');

    if r_origine = 'da_ordinare' then
      insert into public.vendita_righe (
        vendita_id, posizione, origine, codice, descrizione, azienda_id, quantita, prezzo_unitario
      ) values (
        v_id, pos, r_origine, nullif(btrim(riga ->> 'codice'), ''), r_desc,
        nullif(riga ->> 'azienda_id', '')::uuid, r_qta, coalesce(r_prezzo, 0)
      );
    else
      select id, codice, descrizione, azienda_id, prezzo_vendita into art
      from public.articoli where id = nullif(riga ->> 'articolo_id', '')::uuid;
      if not found then
        raise exception 'Articolo di magazzino non trovato (riga %)', pos using errcode = 'P0002';
      end if;
      insert into public.vendita_righe (
        vendita_id, posizione, origine, articolo_id, codice, descrizione, azienda_id, quantita, prezzo_unitario
      ) values (
        v_id, pos, r_origine, art.id, art.codice, coalesce(r_desc, art.descrizione),
        coalesce(art.azienda_id, nullif(riga ->> 'azienda_id', '')::uuid),
        r_qta, coalesce(r_prezzo, art.prezzo_vendita, 0)
      );
    end if;
  end loop;

  -- Acconto lasciato al momento della vendita: per i livelli 1 e 2 sempre "da incassare" (rosso).
  acc := dati -> 'acconto';
  acc_importo := nullif(acc ->> 'importo', '')::numeric;
  if acc_importo is not null and acc_importo > 0 then
    acc_metodo := coalesce(nullif(acc ->> 'metodo', ''), 'contanti')::public.metodo_pagamento;
    acc_incassato := liv = 3 and coalesce((acc ->> 'incassato')::boolean, false);
    insert into public.acconti (vendita_id, importo, metodo, data, stato, note)
    values (
      v_id, acc_importo, acc_metodo, v_data,
      case when acc_incassato then 'incassato' else 'da_incassare' end::public.stato_acconto,
      nullif(btrim(acc ->> 'note'), '')
    );
    testo_acconto := 'acconto ' || private.euro(acc_importo) || ' ' || private.etichetta_metodo(acc_metodo)
      || case when acc_incassato then ' (incassato)' else ' (da incassare)' end;
  end if;

  select count(*) filter (where origine = 'da_ordinare'),
         count(*) filter (where origine <> 'da_ordinare'),
         sum(quantita * prezzo_unitario)
    into n_da_ordinare, n_disponibili, tot
  from public.vendita_righe where vendita_id = v_id;
  select trasporto - sconto + coalesce(tot, 0) into tot from public.vendite where id = v_id;
  select nome into sede_nome from public.sedi where id = v_sede;

  perform private.avvisa(
    'nuova_vendita',
    'Nuova vendita ' || v_numero || ' · ' || cliente_nome || ' · ' || sede_nome
      || case when n_da_ordinare > 0 then ' · ' || n_da_ordinare || ' da ordinare' else '' end
      || case when n_disponibili > 0 then ' · ' || n_disponibili || ' da magazzino/expo' else '' end,
    v_id
  );
  perform private.accoda_telegram(
    'Nuova vendita ' || v_numero || E'\n'
      || 'Cliente: ' || cliente_nome || E'\n'
      || 'Totale: ' || private.euro(tot) || ' · ' || testo_acconto || E'\n'
      || 'Inserita da ' || coalesce(private.nome_utente(auth.uid()), '?') || ' (' || sede_nome || ')'
  );

  return v_id;
end;
$$;

-- Vista di riepilogo: stesse colonne di prima, in più "autoscala" in fondo
-- (create or replace permette solo di aggiungere colonne alla fine: nessun dato viene toccato).
create or replace view public.vendite_riepilogo
with (security_invoker = on)
as
select
  v.id, v.numero, v.data, v.sede_id, v.venditore_id, v.cliente_id,
  v.indirizzo_consegna, v.citta_consegna, v.piano, v.ascensore, v.note,
  v.trasporto, v.sconto, v.stato, v.data_consegna_prevista, v.ora_consegna,
  v.note_logistica, v.created_at, v.updated_at,
  c.nome as cliente_nome,
  c.telefono as cliente_telefono,
  s.nome as sede_nome,
  p.nome as venditore_nome,
  coalesce(r.totale_merce, 0) as totale_merce,
  coalesce(r.totale_merce, 0) + v.trasporto - v.sconto as totale,
  coalesce(a.versato, 0) as acconti_versati,
  coalesce(a.incassato, 0) as acconti_incassati,
  coalesce(a.da_incassare, 0) as acconti_da_incassare,
  greatest(coalesce(r.totale_merce, 0) + v.trasporto - v.sconto - coalesce(a.versato, 0), 0) as residuo,
  coalesce(r.righe_da_ordinare, 0) as righe_da_ordinare,
  coalesce(r.righe_totali, 0) as righe_totali,
  v.autoscala
from public.vendite v
join public.clienti c on c.id = v.cliente_id
join public.sedi s on s.id = v.sede_id
left join public.profili p on p.id = v.venditore_id
left join lateral (
  select sum(quantita * prezzo_unitario) as totale_merce,
         count(*) filter (where origine = 'da_ordinare' and not ordinato) as righe_da_ordinare,
         count(*) as righe_totali
  from public.vendita_righe where vendita_id = v.id
) r on true
left join lateral (
  select sum(importo) as versato,
         sum(importo) filter (where stato = 'incassato') as incassato,
         sum(importo) filter (where stato = 'da_incassare') as da_incassare
  from public.acconti where vendita_id = v.id
) a on true;

revoke all on public.vendite_riepilogo from anon;
grant select on public.vendite_riepilogo to authenticated;

-- Allegati: tutti i livelli li vedono e ne aggiungono; solo il livello 3 li elimina.
create table public.vendita_allegati (
  id uuid primary key default gen_random_uuid(),
  vendita_id uuid not null references public.vendite (id) on delete cascade,
  nome text not null check (length(btrim(nome)) > 0),
  percorso text not null unique,
  tipo text,
  dimensione bigint check (dimensione >= 0),
  caricato_da uuid references public.profili (id) default auth.uid(),
  created_at timestamptz not null default now()
);
create index vendita_allegati_vendita_idx on public.vendita_allegati (vendita_id);
create index vendita_allegati_caricato_da_idx on public.vendita_allegati (caricato_da);

alter table public.vendita_allegati enable row level security;
create policy allegati_lettura on public.vendita_allegati for select to authenticated
  using ((select private.livello()) >= 1);
create policy allegati_inserimento on public.vendita_allegati for insert to authenticated
  with check ((select private.livello()) >= 1 and caricato_da = (select auth.uid()));
create policy allegati_eliminazione on public.vendita_allegati for delete to authenticated
  using ((select private.livello()) = 3);

grant select, insert, delete on public.vendita_allegati to authenticated;
grant all on public.vendita_allegati to service_role;
revoke all on public.vendita_allegati from anon;

create trigger registro_allegati after insert or delete on public.vendita_allegati
  for each row execute function private.registra_modifica();

-- Archivio file (solo su Supabase; nel database di prova locale lo schema storage non c'è).
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values (
      'allegati', 'allegati', false, 20971520,
      array[
        'application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/gif',
        'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'text/plain'
      ]
    )
    on conflict (id) do nothing;

    execute $p$create policy allegati_file_lettura on storage.objects for select to authenticated
      using (bucket_id = 'allegati' and (select private.livello()) >= 1)$p$;
    execute $p$create policy allegati_file_caricamento on storage.objects for insert to authenticated
      with check (bucket_id = 'allegati' and (select private.livello()) >= 1)$p$;
    execute $p$create policy allegati_file_eliminazione on storage.objects for delete to authenticated
      using (bucket_id = 'allegati' and (select private.livello()) = 3)$p$;
  end if;
end;
$$;
