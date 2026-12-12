-- =============================================================================
-- Operazioni (funzioni chiamate dal programma)
-- Ogni funzione controlla il livello di chi la chiama.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Avvisi: interni (Tiziana, livello 2+) e Telegram (Ester).
-- Su Telegram non si notificano le azioni fatte dal livello 3 stesso.
-- -----------------------------------------------------------------------------
create or replace function private.accoda_telegram(messaggio text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(private.livello(), 0) < 3 then
    insert into private.coda_telegram (testo) values (messaggio);
  end if;
end;
$$;

create or replace function private.avvisa(tipo text, messaggio text, vid uuid, minimo smallint default 2)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifiche (livello_minimo, tipo, testo, vendita_id) values (minimo, tipo, messaggio, vid);
$$;

create or replace function private.etichetta_metodo(m public.metodo_pagamento)
returns text
language sql
immutable
set search_path = ''
as $$
  select case m
    when 'contanti' then 'contanti'
    when 'pos' then 'POS'
    when 'assegno' then 'assegno'
    when 'bonifico' then 'bonifico'
    when 'finanziamento' then 'finanziamento'
    else 'altro'
  end
$$;

-- -----------------------------------------------------------------------------
-- Nuova vendita (bolla) con righe e acconto facoltativo, tutto in un colpo.
--
-- dati = {
--   "cliente_id": uuid, "sede_id": uuid (solo livello 3 o utenti senza sede),
--   "data": "yyyy-mm-dd" (solo livello 3), "indirizzo_consegna", "citta_consegna",
--   "piano", "ascensore", "note", "trasporto", "sconto" (solo livello 3),
--   "righe": [ { "origine": "magazzino"|"da_ordinare"|"expo",
--                "articolo_id", "codice", "descrizione",
--                "azienda_id" (obbligatoria; per magazzino/expo si prende dall'articolo se c'è),
--                "quantita", "prezzo_unitario" } ],
--   "acconto": { "importo", "metodo", "note", "incassato" (solo livello 3) }
-- }
-- -----------------------------------------------------------------------------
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
    indirizzo_consegna, citta_consegna, piano, ascensore, note, trasporto, sconto
  ) values (
    v_numero, v_data, v_sede, auth.uid(), v_cliente,
    nullif(btrim(dati ->> 'indirizzo_consegna'), ''),
    nullif(btrim(dati ->> 'citta_consegna'), ''),
    nullif(btrim(dati ->> 'piano'), ''),
    (dati ->> 'ascensore')::boolean,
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

-- -----------------------------------------------------------------------------
-- Acconto lasciato in un secondo momento (tutti i livelli). Nasce "da incassare".
-- -----------------------------------------------------------------------------
create or replace function public.registra_acconto(
  vendita uuid,
  importo numeric,
  metodo public.metodo_pagamento,
  note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
  nuovo uuid;
begin
  perform private.richiede_livello(1::smallint);
  select vv.numero, vv.stato, c.nome as cliente into v
  from public.vendite vv join public.clienti c on c.id = vv.cliente_id
  where vv.id = vendita;
  if v.numero is null then
    raise exception 'Vendita non trovata' using errcode = 'P0002';
  end if;
  if v.stato in ('annullata', 'chiusa') then
    raise exception 'La vendita % è %: non si possono aggiungere acconti', v.numero, v.stato using errcode = '23514';
  end if;
  if importo is null or importo <= 0 then
    raise exception 'Importo non valido' using errcode = '23514';
  end if;

  insert into public.acconti (vendita_id, importo, metodo, stato, note)
  values (vendita, importo, metodo, 'da_incassare', nullif(btrim(note), ''))
  returning id into nuovo;

  perform private.accoda_telegram(
    'Nuovo acconto ' || private.euro(importo) || ' ' || private.etichetta_metodo(metodo) || ' (da incassare)' || E'\n'
      || 'Vendita ' || v.numero || ' · ' || v.cliente || E'\n'
      || 'Registrato da ' || coalesce(private.nome_utente(auth.uid()), '?')
  );
  return nuovo;
end;
$$;

-- -----------------------------------------------------------------------------
-- Conferma incasso (verde) o rimessa in rosso: solo livello 3.
-- -----------------------------------------------------------------------------
create or replace function public.conferma_acconto(acconto uuid, incassato boolean default true)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.richiede_livello(3::smallint);
  update public.acconti
     set stato = case when incassato then 'incassato' else 'da_incassare' end::public.stato_acconto
   where id = acconto;
  if not found then
    raise exception 'Acconto non trovato' using errcode = 'P0002';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Logistica (livello 2 e 3): ordinato / arrivato / consegnato per riga.
-- Passare null per lasciare un valore invariato.
-- -----------------------------------------------------------------------------
create or replace function public.aggiorna_logistica_riga(
  riga uuid,
  ordinato boolean default null,
  arrivato boolean default null,
  consegnato boolean default null,
  note_logistica text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  stato_v public.stato_vendita;
begin
  perform private.richiede_livello(2::smallint);
  select v.stato into stato_v
  from public.vendita_righe r join public.vendite v on v.id = r.vendita_id
  where r.id = riga;
  if stato_v is null then
    raise exception 'Articolo della vendita non trovato' using errcode = 'P0002';
  end if;
  if stato_v = 'annullata' then
    raise exception 'La vendita è annullata' using errcode = '23514';
  end if;

  update public.vendita_righe r
     set ordinato = coalesce(aggiorna_logistica_riga.ordinato, r.ordinato),
         arrivato = coalesce(aggiorna_logistica_riga.arrivato, r.arrivato),
         consegnato = coalesce(aggiorna_logistica_riga.consegnato, r.consegnato),
         note_logistica = coalesce(aggiorna_logistica_riga.note_logistica, r.note_logistica)
   where r.id = riga;
end;
$$;

create or replace function public.pianifica_consegna(
  vendita uuid,
  data_prevista date,
  ora text default null,
  note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.richiede_livello(2::smallint);
  update public.vendite v
     set data_consegna_prevista = pianifica_consegna.data_prevista,
         ora_consegna = nullif(btrim(pianifica_consegna.ora), ''),
         note_logistica = coalesce(nullif(btrim(pianifica_consegna.note), ''), v.note_logistica)
   where v.id = pianifica_consegna.vendita and v.stato not in ('annullata', 'chiusa');
  if not found then
    raise exception 'Vendita non trovata, annullata o chiusa' using errcode = 'P0002';
  end if;
end;
$$;

-- Vendita consegnata del tutto: avviso su Telegram (se a segnarla non è il livello 3).
create or replace function private.avviso_consegna()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  cliente text;
begin
  if new.stato = 'consegnata' and old.stato <> 'consegnata' then
    select nome into cliente from public.clienti where id = new.cliente_id;
    perform private.accoda_telegram('Consegnata la vendita ' || new.numero || ' · ' || cliente);
  end if;
  return new;
end;
$$;

create trigger vendite_avviso_consegna
after update of stato on public.vendite
for each row execute function private.avviso_consegna();

-- -----------------------------------------------------------------------------
-- Permessi sulle funzioni
-- -----------------------------------------------------------------------------
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.livello() to authenticated;
alter default privileges in schema private revoke execute on functions from public;

revoke execute on function public.crea_vendita(jsonb) from public, anon;
revoke execute on function public.registra_acconto(uuid, numeric, public.metodo_pagamento, text) from public, anon;
revoke execute on function public.conferma_acconto(uuid, boolean) from public, anon;
revoke execute on function public.aggiorna_logistica_riga(uuid, boolean, boolean, boolean, text) from public, anon;
revoke execute on function public.pianifica_consegna(uuid, date, text, text) from public, anon;

grant execute on function public.crea_vendita(jsonb) to authenticated;
grant execute on function public.registra_acconto(uuid, numeric, public.metodo_pagamento, text) to authenticated;
grant execute on function public.conferma_acconto(uuid, boolean) to authenticated;
grant execute on function public.aggiorna_logistica_riga(uuid, boolean, boolean, boolean, text) to authenticated;
grant execute on function public.pianifica_consegna(uuid, date, text, text) to authenticated;

-- Aggiornamenti in tempo reale (avvisi di Tiziana, elenco vendite).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.notifiche, public.vendite, public.vendita_righe;
  end if;
end;
$$;
