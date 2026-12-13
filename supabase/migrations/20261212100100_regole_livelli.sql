-- =============================================================================
-- Regole di accesso per livello (Row Level Security)
--
-- Scritture "sensibili" (nuova vendita, acconti, logistica, conferma incasso)
-- passano SOLO da funzioni che controllano il livello. I livelli 1 e 2 non
-- possono modificare direttamente le tabelle di vendite e acconti.
-- =============================================================================

alter table public.sedi enable row level security;
alter table public.profili enable row level security;
alter table public.clienti enable row level security;
alter table public.aziende enable row level security;
alter table public.articoli enable row level security;
alter table public.articoli_costi enable row level security;
alter table public.vendite enable row level security;
alter table public.vendita_righe enable row level security;
alter table public.acconti enable row level security;
alter table public.registro_modifiche enable row level security;
alter table public.notifiche enable row level security;
alter table public.notifiche_lette enable row level security;
alter table private.coda_telegram enable row level security;
alter table private.contatori_vendite enable row level security;

-- Nessun accesso ai visitatori non collegati.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke all on all tables in schema private from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Sedi
-- ---------------------------------------------------------------------------
create policy sedi_lettura on public.sedi for select to authenticated
  using (private.livello() >= 1);
create policy sedi_gestione on public.sedi for all to authenticated
  using (private.livello() = 3) with check (private.livello() = 3);

-- ---------------------------------------------------------------------------
-- Profili: tutti gli utenti attivi vedono i nomi dei colleghi; solo il
-- livello 3 attiva gli account e assegna livelli e sedi.
-- ---------------------------------------------------------------------------
create policy profili_lettura on public.profili for select to authenticated
  using (id = auth.uid() or private.livello() >= 1);
create policy profili_gestione on public.profili for update to authenticated
  using (private.livello() = 3) with check (private.livello() = 3);

-- ---------------------------------------------------------------------------
-- Clienti: anagrafica gestita da tutti i livelli; eliminazione solo livello 3.
-- ---------------------------------------------------------------------------
create policy clienti_lettura on public.clienti for select to authenticated
  using (private.livello() >= 1);
create policy clienti_inserimento on public.clienti for insert to authenticated
  with check (private.livello() >= 1);
create policy clienti_modifica on public.clienti for update to authenticated
  using (private.livello() >= 1) with check (private.livello() >= 1);
create policy clienti_eliminazione on public.clienti for delete to authenticated
  using (private.livello() = 3);

-- ---------------------------------------------------------------------------
-- Aziende: tutti leggono e possono aggiungerne una nuova durante la vendita
-- (il nome è unico, niente doppioni); modifica livello 2+, eliminazione livello 3.
-- Articoli: tutti leggono (per scegliere la merce), livello 2 e 3 gestiscono.
-- ---------------------------------------------------------------------------
create policy aziende_lettura on public.aziende for select to authenticated
  using (private.livello() >= 1);
create policy aziende_inserimento on public.aziende for insert to authenticated
  with check (private.livello() >= 1);
create policy aziende_modifica on public.aziende for update to authenticated
  using (private.livello() >= 2) with check (private.livello() >= 2);
create policy aziende_eliminazione on public.aziende for delete to authenticated
  using (private.livello() = 3);

create policy articoli_lettura on public.articoli for select to authenticated
  using (private.livello() >= 1);
create policy articoli_inserimento on public.articoli for insert to authenticated
  with check (private.livello() >= 2);
create policy articoli_modifica on public.articoli for update to authenticated
  using (private.livello() >= 2) with check (private.livello() >= 2);
create policy articoli_eliminazione on public.articoli for delete to authenticated
  using (private.livello() = 3);

create policy articoli_costi_solo_admin on public.articoli_costi for all to authenticated
  using (private.livello() = 3) with check (private.livello() = 3);

-- ---------------------------------------------------------------------------
-- Vendite, righe, acconti: lettura per tutti i livelli (serve per sapere
-- quanto deve saldare il cliente); scrittura diretta solo livello 3.
-- ---------------------------------------------------------------------------
create policy vendite_lettura on public.vendite for select to authenticated
  using (private.livello() >= 1);
create policy vendite_gestione_admin on public.vendite for all to authenticated
  using (private.livello() = 3) with check (private.livello() = 3);

create policy righe_lettura on public.vendita_righe for select to authenticated
  using (private.livello() >= 1);
create policy righe_gestione_admin on public.vendita_righe for all to authenticated
  using (private.livello() = 3) with check (private.livello() = 3);

create policy acconti_lettura on public.acconti for select to authenticated
  using (private.livello() >= 1);
create policy acconti_gestione_admin on public.acconti for all to authenticated
  using (private.livello() = 3) with check (private.livello() = 3);

-- ---------------------------------------------------------------------------
-- Registro modifiche: solo livello 3, solo lettura (lo scrivono i trigger).
-- ---------------------------------------------------------------------------
create policy registro_lettura_admin on public.registro_modifiche for select to authenticated
  using (private.livello() = 3);
revoke insert, update, delete on public.registro_modifiche from authenticated;

-- ---------------------------------------------------------------------------
-- Notifiche interne: livello 2 e 3.
-- ---------------------------------------------------------------------------
create policy notifiche_lettura on public.notifiche for select to authenticated
  using (private.livello() >= 2 and private.livello() >= livello_minimo);
revoke insert, update, delete on public.notifiche from authenticated;

create policy notifiche_lette_proprie on public.notifiche_lette for all to authenticated
  using (utente_id = auth.uid() and private.livello() >= 2)
  with check (utente_id = auth.uid() and private.livello() >= 2);

-- =============================================================================
-- Protezioni aggiuntive (valgono anche per il livello 3 e per errori del programma)
-- =============================================================================

-- Solo il livello 3 può mettere un acconto in verde.
create or replace function private.controlla_acconto()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.stato = 'incassato' and coalesce(private.livello(), 0) < 3 then
      raise exception 'Solo l''amministrazione può registrare un acconto come incassato' using errcode = '42501';
    end if;
    if new.stato = 'incassato' then
      new.incassato_da := coalesce(new.incassato_da, auth.uid());
      new.incassato_il := coalesce(new.incassato_il, now());
    end if;
    return new;
  end if;

  if new.stato is distinct from old.stato then
    if coalesce(private.livello(), 0) < 3 then
      raise exception 'Solo l''amministrazione può cambiare lo stato di un acconto' using errcode = '42501';
    end if;
    if new.stato = 'incassato' then
      new.incassato_da := auth.uid();
      new.incassato_il := now();
    else
      new.incassato_da := null;
      new.incassato_il := null;
    end if;
  end if;
  return new;
end;
$$;

create trigger acconti_controllo
before insert or update on public.acconti
for each row execute function private.controlla_acconto();

-- -----------------------------------------------------------------------------
-- Magazzino: la merce venduta da magazzino/expo viene scalata subito.
-- Se due sedi vendono l'ultimo pezzo nello stesso istante, una delle due
-- riceve l'errore "quantità non disponibile" (il database blocca la riga).
-- -----------------------------------------------------------------------------
create or replace function private.prendi_da_magazzino(art uuid, qta integer, origine public.origine_riga)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a record;
begin
  select id, descrizione, ubicazione, quantita, attivo into a
  from public.articoli where id = art for update;

  if not found or not a.attivo then
    raise exception 'Articolo non trovato o non più disponibile' using errcode = 'P0002';
  end if;
  if a.ubicazione::text <> origine::text then
    raise exception 'L''articolo "%" non è in %', a.descrizione,
      case origine when 'expo' then 'esposizione' else 'magazzino' end
      using errcode = '22023';
  end if;
  if a.quantita < qta then
    raise exception 'Quantità non disponibile per "%": disponibili %, richiesti %', a.descrizione, a.quantita, qta
      using errcode = '23514';
  end if;

  update public.articoli set quantita = quantita - qta where id = art;
end;
$$;

create or replace function private.rendi_a_magazzino(art uuid, qta integer)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.articoli set quantita = quantita + qta where id = art;
$$;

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
    perform private.prendi_da_magazzino(new.articolo_id, new.quantita, new.origine);
  end if;
  return new;
end;
$$;

-- Su UPDATE scatta solo se cambiano articolo, quantità o provenienza.
create trigger righe_giacenza_ins_del
after insert or delete on public.vendita_righe
for each row execute function private.giacenza_righe();

create trigger righe_giacenza_upd
after update of articolo_id, quantita, origine on public.vendita_righe
for each row
when (
  old.articolo_id is distinct from new.articolo_id
  or old.quantita is distinct from new.quantita
  or old.origine is distinct from new.origine
)
execute function private.giacenza_righe();

-- Annullare una vendita rimette in magazzino la merce non consegnata; riattivarla la riprende.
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
  end if;
  return new;
end;
$$;

create trigger vendite_giacenza_annullamento
after update of stato on public.vendite
for each row execute function private.giacenza_annullamento();

-- -----------------------------------------------------------------------------
-- Stato della vendita calcolato dalle righe (Tiziana spunta le righe,
-- lo stato si aggiorna da solo). "Chiusa" e "Annullata" li decide il livello 3.
-- -----------------------------------------------------------------------------
create or replace function private.ricalcola_stato_vendita(vid uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  attuale public.stato_vendita;
  nuovo public.stato_vendita;
  tot integer;
  consegnate integer;
  disponibili integer;
  ordinate integer;
begin
  select stato into attuale from public.vendite where id = vid;
  if attuale is null or attuale in ('chiusa', 'annullata') then
    return;
  end if;

  select count(*),
         count(*) filter (where consegnato),
         count(*) filter (where origine <> 'da_ordinare' or arrivato),
         count(*) filter (where origine <> 'da_ordinare' or ordinato or arrivato)
    into tot, consegnate, disponibili, ordinate
  from public.vendita_righe where vendita_id = vid;

  nuovo := case
    when tot = 0 then 'da_ordinare'
    when consegnate = tot then 'consegnata'
    when disponibili = tot then 'pronta'
    when ordinate = tot then 'ordinato'
    else 'da_ordinare'
  end;

  if nuovo is distinct from attuale then
    update public.vendite set stato = nuovo where id = vid;
  end if;
end;
$$;

create or replace function private.stato_da_righe()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform private.ricalcola_stato_vendita(old.vendita_id);
    return old;
  end if;
  perform private.ricalcola_stato_vendita(new.vendita_id);
  return new;
end;
$$;

create trigger righe_stato_vendita
after insert or update or delete on public.vendita_righe
for each row execute function private.stato_da_righe();

-- Coerenza delle spunte logistiche e date automatiche.
create or replace function private.normalizza_riga()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.origine <> 'da_ordinare' then
    new.ordinato := false;
    new.ordinato_il := null;
    new.arrivato := false;
    new.arrivato_il := null;
  else
    if new.arrivato then new.ordinato := true; end if;
    if new.consegnato and not new.arrivato then
      raise exception 'Non si può consegnare merce da ordinare che non è ancora arrivata' using errcode = '23514';
    end if;
    new.ordinato_il := case when new.ordinato then coalesce(new.ordinato_il, current_date) end;
    new.arrivato_il := case when new.arrivato then coalesce(new.arrivato_il, current_date) end;
  end if;
  new.consegnato_il := case when new.consegnato then coalesce(new.consegnato_il, current_date) end;
  return new;
end;
$$;

create trigger righe_normalizza
before insert or update on public.vendita_righe
for each row execute function private.normalizza_riga();

-- =============================================================================
-- Registro modifiche
-- =============================================================================
create or replace function private.registra_modifica()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  rid uuid;
  prima jsonb;
  dopo jsonb;
begin
  if tg_op = 'DELETE' then
    rid := old.id; prima := to_jsonb(old); dopo := null;
  elsif tg_op = 'INSERT' then
    rid := new.id; prima := null; dopo := to_jsonb(new);
  else
    rid := new.id; prima := to_jsonb(old); dopo := to_jsonb(new);
    -- Salva solo i campi cambiati (escluso updated_at).
    select coalesce(jsonb_object_agg(o.key, o.value), '{}'::jsonb),
           coalesce(jsonb_object_agg(n.key, n.value), '{}'::jsonb)
      into prima, dopo
    from jsonb_each(to_jsonb(old)) o
    join jsonb_each(to_jsonb(new)) n using (key)
    where o.value is distinct from n.value and o.key <> 'updated_at';
    if prima = '{}'::jsonb then
      return new;
    end if;
  end if;

  insert into public.registro_modifiche (tabella, record_id, azione, utente_id, utente_nome, prima, dopo)
  values (tg_table_name, rid, lower(tg_op), auth.uid(), private.nome_utente(auth.uid()), prima, dopo);

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger registro_vendite after insert or update or delete on public.vendite
  for each row execute function private.registra_modifica();
create trigger registro_righe after insert or update or delete on public.vendita_righe
  for each row execute function private.registra_modifica();
create trigger registro_acconti after insert or update or delete on public.acconti
  for each row execute function private.registra_modifica();
create trigger registro_clienti after update or delete on public.clienti
  for each row execute function private.registra_modifica();
create trigger registro_articoli after insert or update or delete on public.articoli
  for each row execute function private.registra_modifica();
create trigger registro_profili after update on public.profili
  for each row execute function private.registra_modifica();

-- =============================================================================
-- Riepilogo per vendita: totale, acconti, residuo da saldare.
-- Rispetta le regole di lettura di chi la interroga.
-- =============================================================================
create or replace view public.vendite_riepilogo
with (security_invoker = on)
as
select
  v.*,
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
  coalesce(r.righe_totali, 0) as righe_totali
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
