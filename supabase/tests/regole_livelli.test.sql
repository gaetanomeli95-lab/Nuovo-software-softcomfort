-- Prove delle regole dei livelli. Si eseguono su un database locale con
-- supabase_stub.sql + migrazioni (vedi supabase/tests/esegui.sh).
\set ON_ERROR_STOP 1
\set QUIET 1

-- ---------------------------------------------------------------------------
-- Dati di prova (come amministratore del database)
-- ---------------------------------------------------------------------------
insert into public.sedi (id, nome) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Sede Centro'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'Ponte Ammiraglio');

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-0000-0000-0000-000000000001', 'marco@prova.it', '{"nome":"Marco"}'),
  ('11111111-0000-0000-0000-000000000002', 'stefania@prova.it', '{"nome":"Stefania"}'),
  ('11111111-0000-0000-0000-000000000003', 'tiziana@prova.it', '{"nome":"Tiziana"}'),
  ('11111111-0000-0000-0000-000000000004', 'ester@prova.it', '{"nome":"Ester"}'),
  ('11111111-0000-0000-0000-000000000005', 'nuovo@utenti.softcomfort.invalid', '{"nome":"Nuovo"}');

-- Il trigger ha creato i profili come livello 1 non attivi.
do $$ begin
  assert (select count(*) from public.profili where not attivo and livello = 1) = 5, 'profili creati non attivi';
  assert (select accesso from public.profili where nome = 'Marco') = 'marco@prova.it', 'accesso con email vera';
end $$;

update public.profili set attivo = true, sede_id = 'aaaaaaaa-0000-0000-0000-000000000001' where nome = 'Marco';
update public.profili set attivo = true, sede_id = 'aaaaaaaa-0000-0000-0000-000000000002' where nome = 'Stefania';
update public.profili set attivo = true, livello = 2 where nome = 'Tiziana';
update public.profili set attivo = true, livello = 3 where nome = 'Ester';

\echo '--- Sicurezza: avvisi Telegram per account nuovi e attivati'
do $$
declare testi text := (select string_agg(testo, ' | ' order by id) from private.coda_telegram);
begin
  assert testi like '%Sicurezza: nuovo account registrato (marco@prova.it)%', testi;
  assert testi like '%Sicurezza: account attivato: Ester, livello 3. Da: pannello Supabase / sistema.%', testi;
  assert (select count(*) from private.coda_telegram where testo like 'Sicurezza: account attivato%') = 4, testi;
end $$;
delete from private.coda_telegram;

insert into public.aziende (id, nome) values ('bbbbbbbb-0000-0000-0000-000000000001', 'Frappi');
insert into public.articoli (id, codice, descrizione, azienda_id, ubicazione, sede_id, quantita, prezzo_vendita) values
  ('cccccccc-0000-0000-0000-000000000001', 'DIV01', 'Divano 3 posti grigio', 'bbbbbbbb-0000-0000-0000-000000000001', 'magazzino', null, 1, 1000),
  ('cccccccc-0000-0000-0000-000000000002', 'POL01', 'Poltrona relax expo', 'bbbbbbbb-0000-0000-0000-000000000001', 'expo', 'aaaaaaaa-0000-0000-0000-000000000001', 1, 500),
  ('cccccccc-0000-0000-0000-000000000003', 'MAT01', 'Materasso 160x190', null, 'magazzino', null, 5, 400);
insert into public.articoli_costi (articolo_id, prezzo_acquisto) values ('cccccccc-0000-0000-0000-000000000001', 450);
insert into public.clienti (id, nome, telefono) values ('dddddddd-0000-0000-0000-000000000001', 'Rossi Mario', '333 1234567');

-- Utilità: ultima vendita creata (letta come amministratore del database).
create table public._t (chiave text primary key, valore uuid);
grant all on public._t to authenticated;
alter table public._t disable row level security;

\echo '--- Livello 1 (Marco): nuova vendita con magazzino + da ordinare + acconto'
select set_config('request.jwt.claim.sub', '11111111-0000-0000-0000-000000000001', false);
set role authenticated;

insert into public._t values ('v1', public.crea_vendita('{
  "cliente_id": "dddddddd-0000-0000-0000-000000000001",
  "sede_id": "aaaaaaaa-0000-0000-0000-000000000002",
  "data": "2020-01-01",
  "sconto": 500,
  "piano": "Terra",
  "ascensore": false,
  "autoscala": true,
  "righe": [
    {"origine": "magazzino", "articolo_id": "cccccccc-0000-0000-0000-000000000001", "quantita": 1},
    {"origine": "da_ordinare", "descrizione": "Cucina ALP 3,60 m", "azienda_id": "bbbbbbbb-0000-0000-0000-000000000001", "quantita": 1, "prezzo_unitario": 2000}
  ],
  "acconto": {"importo": 300, "metodo": "contanti", "incassato": true}
}'::jsonb));

do $$
declare v record;
begin
  select * into v from public.vendite_riepilogo where id = (select valore from public._t where chiave = 'v1');
  assert v.numero = extract(year from current_date)::text || '-0001', 'numero progressivo: ' || v.numero;
  assert v.data = current_date, 'il livello 1 non può cambiare la data';
  assert v.sede_id = 'aaaaaaaa-0000-0000-0000-000000000001', 'il livello 1 vende solo nella propria sede';
  assert v.sconto = 0, 'il livello 1 non può fare sconti';
  assert v.autoscala and not v.ascensore, 'autoscala e ascensore salvati';
  assert v.totale = 3000, 'totale ' || v.totale;
  assert v.acconti_da_incassare = 300 and v.acconti_incassati = 0, 'acconto del livello 1 sempre rosso';
  assert v.residuo = 2700, 'residuo ' || v.residuo;
  assert v.stato = 'da_ordinare', 'stato iniziale ' || v.stato;
  assert (select quantita from public.articoli where codice = 'DIV01') = 0, 'divano scalato dal magazzino';
end $$;

\echo '--- Livello 1: autoscala e allegati'
do $$
declare vid uuid := (select valore from public._t where chiave = 'v1'); n integer;
begin
  insert into public.vendita_allegati (vendita_id, nome, percorso, tipo, dimensione)
  values (vid, 'Planimetria cucina.pdf', vid || '/x-planimetria.pdf', 'application/pdf', 120000);
  assert (select count(*) from public.vendita_allegati where vendita_id = vid) = 1, 'allegato caricato';
  delete from public.vendita_allegati where vendita_id = vid; get diagnostics n = row_count;
  assert n = 0, 'livello 1 ha eliminato un allegato';
  begin
    insert into public.vendita_allegati (vendita_id, nome, percorso, caricato_da)
    values (vid, 'Falso.pdf', vid || '/falso.pdf', '11111111-0000-0000-0000-000000000004');
    raise exception 'DOVEVA FALLIRE: allegato a nome di un altro';
  exception when insufficient_privilege then null;
  end;
end $$;

\echo '--- Livello 1: non può modificare, cancellare, confermare o vedere dati riservati'
do $$
declare n integer;
begin
  update public.vendite set trasporto = 999; get diagnostics n = row_count;
  assert n = 0, 'livello 1 ha modificato una vendita';
  update public.acconti set importo = 1, stato = 'incassato'; get diagnostics n = row_count;
  assert n = 0, 'livello 1 ha modificato un acconto';
  delete from public.vendita_righe; get diagnostics n = row_count;
  assert n = 0, 'livello 1 ha cancellato righe';
  delete from public.acconti; get diagnostics n = row_count;
  assert n = 0, 'livello 1 ha cancellato acconti';
  update public.articoli set quantita = 100; get diagnostics n = row_count;
  assert n = 0, 'livello 1 ha cambiato il magazzino';
  update public.profili set livello = 3 where id = auth.uid(); get diagnostics n = row_count;
  assert n = 0, 'livello 1 si è promosso da solo';
  assert (select count(*) from public.articoli_costi) = 0, 'livello 1 vede i prezzi di acquisto';
  assert (select count(*) from public.registro_modifiche) = 0, 'livello 1 vede il registro';
  assert (select count(*) from public.notifiche) = 0, 'livello 1 vede le notifiche interne';
end $$;

do $$ begin
  begin
    insert into public.vendite (numero, sede_id, cliente_id, piano, autoscala) values ('X', 'aaaaaaaa-0000-0000-0000-000000000001', 'dddddddd-0000-0000-0000-000000000001','Terra',false);
    raise exception 'DOVEVA FALLIRE: inserimento diretto vendita';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.acconti (vendita_id, importo, metodo, stato)
    values ((select valore from public._t where chiave = 'v1'), 50, 'contanti', 'incassato');
    raise exception 'DOVEVA FALLIRE: acconto verde dal livello 1';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.conferma_acconto((select id from public.acconti limit 1));
    raise exception 'DOVEVA FALLIRE: conferma acconto livello 1';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.aggiorna_logistica_riga((select id from public.vendita_righe limit 1), true);
    raise exception 'DOVEVA FALLIRE: logistica livello 1';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.rettifica_giacenza('cccccccc-0000-0000-0000-000000000003', 1);
    raise exception 'DOVEVA FALLIRE: rettifica giacenza livello 1';
  exception when insufficient_privilege then null;
  end;
end $$;

\echo '--- Livello 1: anagrafica clienti e acconto in un secondo momento'
do $$
declare n integer; acc uuid;
begin
  insert into public.clienti (nome, telefono) values ('Bianchi Anna', '320 000000');
  update public.clienti set telefono = '320 111111' where nome = 'Bianchi Anna'; get diagnostics n = row_count;
  assert n = 1, 'livello 1 deve poter aggiornare l''anagrafica';
  delete from public.clienti where nome = 'Bianchi Anna'; get diagnostics n = row_count;
  assert n = 0, 'livello 1 ha eliminato un cliente';
  acc := public.registra_acconto((select valore from public._t where chiave = 'v1'), 200, 'pos', 'saldo parziale');
  assert (select stato from public.acconti where id = acc) = 'da_incassare', 'acconto successivo rosso';
  assert (select residuo from public.vendite_riepilogo where id = (select valore from public._t where chiave = 'v1')) = 2500, 'residuo dopo secondo acconto';
end $$;

\echo '--- Livello 1 (Stefania, altra sede): non può vendere un pezzo già venduto'
select set_config('request.jwt.claim.sub', '11111111-0000-0000-0000-000000000002', false);
do $$ begin
  begin
    perform public.crea_vendita('{"cliente_id":"dddddddd-0000-0000-0000-000000000001","piano":"Terra","autoscala":false,"righe":[{"origine":"magazzino","articolo_id":"cccccccc-0000-0000-0000-000000000001","quantita":1}]}'::jsonb);
    raise exception 'DOVEVA FALLIRE: venduto due volte';
  exception when check_violation then null;
  end;
  begin
    perform public.crea_vendita('{"cliente_id":"dddddddd-0000-0000-0000-000000000001","piano":"Terra","autoscala":false,"righe":[{"origine":"expo","articolo_id":"cccccccc-0000-0000-0000-000000000003","quantita":1,"azienda_id":"bbbbbbbb-0000-0000-0000-000000000001"}]}'::jsonb);
    raise exception 'DOVEVA FALLIRE: articolo di magazzino venduto come expo';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.crea_vendita('{"cliente_id":"dddddddd-0000-0000-0000-000000000001","piano":"Terra","autoscala":false,"righe":[{"origine":"da_ordinare","descrizione":"Letto","quantita":1,"prezzo_unitario":800}]}'::jsonb);
    raise exception 'DOVEVA FALLIRE: da ordinare senza azienda';
  exception when check_violation then null;
  end;
  begin
    perform public.crea_vendita('{"cliente_id":"dddddddd-0000-0000-0000-000000000001","piano":"Terra","autoscala":false,"righe":[{"origine":"magazzino","articolo_id":"cccccccc-0000-0000-0000-000000000003","quantita":1}]}'::jsonb);
    raise exception 'DOVEVA FALLIRE: articolo di magazzino senza azienda';
  exception when check_violation then null;
  end;
  -- Il venditore aggiunge un'azienda nuova al volo; i doppioni sono bloccati.
  insert into public.aziende (nome) values ('Mondo Convenienza');
  begin
    insert into public.aziende (nome) values ('  frappi ');
    raise exception 'DOVEVA FALLIRE: azienda doppione';
  exception when unique_violation then null;
  end;
  perform public.crea_vendita(jsonb_build_object(
    'cliente_id', 'dddddddd-0000-0000-0000-000000000001',
    'piano', 'Terra', 'autoscala', false,
    'righe', jsonb_build_array(jsonb_build_object(
      'origine', 'magazzino', 'articolo_id', 'cccccccc-0000-0000-0000-000000000003', 'quantita', 2,
      'azienda_id', (select id from public.aziende where nome = 'Mondo Convenienza')))));
  assert (select quantita from public.articoli where codice = 'MAT01') = 3, 'materassi scalati';
  assert exists (select 1 from public.vendita_righe r join public.aziende a on a.id = r.azienda_id
                 where r.codice = 'MAT01' and a.nome = 'Mondo Convenienza'), 'azienda indicata dal venditore';
end $$;

insert into public._t values ('v2', public.crea_vendita('{
  "cliente_id": "dddddddd-0000-0000-0000-000000000001",
  "piano": "Terra", "autoscala": false,
  "righe": [{"origine": "expo", "articolo_id": "cccccccc-0000-0000-0000-000000000002", "quantita": 1, "prezzo_unitario": 450}]
}'::jsonb));
do $$ begin
  assert (select quantita from public.articoli where codice = 'POL01') = 0, 'poltrona expo scalata';
  assert (select sede_id from public.vendite where id = (select valore from public._t where chiave = 'v2')) = 'aaaaaaaa-0000-0000-0000-000000000002', 'sede di Stefania';
  assert (select stato from public.vendite where id = (select valore from public._t where chiave = 'v2')) = 'pronta', 'vendita solo da expo è subito pronta';
end $$;

\echo '--- Livello 2 (Tiziana): avvisi e logistica'
select set_config('request.jwt.claim.sub', '11111111-0000-0000-0000-000000000003', false);
do $$
declare
  vid uuid := (select valore from public._t where chiave = 'v1');
  cucina uuid := (select id from public.vendita_righe where vendita_id = vid and origine = 'da_ordinare');
  divano uuid := (select id from public.vendita_righe where vendita_id = vid and origine = 'magazzino');
  n integer;
begin
  assert (select count(*) from public.notifiche where tipo = 'nuova_vendita') = 3, 'Tiziana vede gli avvisi delle nuove vendite';
  assert (select count(*) from public.articoli_costi) = 0, 'livello 2 non vede i prezzi di acquisto';
  assert (select count(*) from public.registro_modifiche) = 0, 'livello 2 non vede il registro';

  begin
    perform public.aggiorna_logistica_riga(cucina, consegnato => true);
    raise exception 'DOVEVA FALLIRE: consegnata merce non arrivata';
  exception when check_violation then null;
  end;

  perform public.aggiorna_logistica_riga(cucina, ordinato => true);
  assert (select stato from public.vendite where id = vid) = 'ordinato', 'stato ordinato';
  assert (select ordinato_il from public.vendita_righe where id = cucina) = current_date, 'data ordine automatica';

  perform public.aggiorna_logistica_riga(cucina, arrivato => true);
  assert (select stato from public.vendite where id = vid) = 'pronta', 'stato pronta';

  perform public.pianifica_consegna(vid, current_date + 7, '9:00-11:00', 'Terzo piano, citofono Rossi');
  assert (select data_consegna_prevista from public.vendite where id = vid) = current_date + 7, 'consegna pianificata';

  perform public.aggiorna_logistica_riga(divano, consegnato => true);
  perform public.aggiorna_logistica_riga(cucina, consegnato => true);
  assert (select stato from public.vendite where id = vid) = 'consegnata', 'stato consegnata';
  assert (select quantita from public.articoli where codice = 'DIV01') = 0, 'la consegna non rimette il divano in magazzino';

  update public.acconti set stato = 'incassato'; get diagnostics n = row_count;
  assert n = 0, 'livello 2 ha modificato acconti';
  update public.vendite set sconto = 100; get diagnostics n = row_count;
  assert n = 0, 'livello 2 ha modificato una vendita';
  begin
    perform public.conferma_acconto((select id from public.acconti limit 1));
    raise exception 'DOVEVA FALLIRE: conferma acconto livello 2';
  exception when insufficient_privilege then null;
  end;

  delete from public.clienti where nome = 'Bianchi Anna'; get diagnostics n = row_count;
  assert n = 1, 'livello 2 deve poter eliminare un cliente senza vendite';
  begin
    delete from public.clienti where nome = 'Rossi Mario';
    raise exception 'DOVEVA FALLIRE: eliminato un cliente con vendite';
  exception when foreign_key_violation then null;
  end;
  insert into public.articoli (codice, descrizione, quantita, prezzo_vendita) values ('MAT02', 'Materasso 80x190', 3, 250);
  assert public.rettifica_giacenza((select id from public.articoli where codice = 'MAT02'), 2) = 5, 'rettifica +2';
  assert public.rettifica_giacenza((select id from public.articoli where codice = 'MAT02'), -1) = 4, 'rettifica -1';
  begin
    perform public.rettifica_giacenza((select id from public.articoli where codice = 'MAT02'), -10);
    raise exception 'DOVEVA FALLIRE: giacenza negativa';
  exception when check_violation then null;
  end;
end $$;

\echo '--- Aziende: il livello 1 non elimina, il livello 2 sì (se non usata)'
select set_config('request.jwt.claim.sub', '11111111-0000-0000-0000-000000000001', false);
select set_config('request.jwt.claims', '{}', false);
do $$ begin
  insert into public.aziende (nome) values ('Fornitore di prova');
  delete from public.aziende where nome = 'Fornitore di prova';
  assert exists (select 1 from public.aziende where nome = 'Fornitore di prova'), 'il livello 1 ha eliminato un''azienda';
end $$;
select set_config('request.jwt.claim.sub', '11111111-0000-0000-0000-000000000003', false);
do $$ begin
  delete from public.aziende where nome = 'Fornitore di prova';
  assert not exists (select 1 from public.aziende where nome = 'Fornitore di prova'), 'il livello 2 deve poter eliminare';
  begin
    delete from public.aziende where id = 'bbbbbbbb-0000-0000-0000-000000000001';
    raise exception 'DOVEVA FALLIRE: eliminata un''azienda usata nelle vendite';
  exception when foreign_key_violation then null;
  end;
end $$;

\echo '--- Livello 3 con sola password da un dispositivo nuovo: vale come livello 2'
select set_config('request.jwt.claim.sub', '11111111-0000-0000-0000-000000000004', false);
select set_config('request.jwt.claims', '{"aal":"aal1","session_id":"s-nuova"}', false);
do $$ begin
  assert private.livello() = 2 and public.mio_livello() = 2, 'livello 3 con sola password deve valere 2';
  assert (select count(*) from public.registro_modifiche) = 0, 'registro nascosto';
  assert not public.riconosci_dispositivo('segreto inventato'), 'segreto falso accettato';
  begin perform public.conferma_acconto((select id from public.acconti limit 1)); raise exception 'DOVEVA FALLIRE: incasso senza codice';
  exception when insufficient_privilege then null; end;
  begin perform public.ricorda_dispositivo('PC'); raise exception 'DOVEVA FALLIRE: dispositivo ricordato senza codice';
  exception when insufficient_privilege then null; end;
  begin perform public.dimentica_dispositivi(auth.uid()); raise exception 'DOVEVA FALLIRE: funzione riservata al server';
  exception when insufficient_privilege then null; end;
end $$;

\echo '--- Dispositivo ricordato: poi basta la password, ma solo per quella persona e su quella sessione'
select set_config('request.jwt.claims', '{"aal":"aal2","session_id":"s-codice"}', false);
do $$ declare segreto text; begin
  assert private.livello() = 3, 'con il codice il livello 3 è pieno';
  segreto := public.ricorda_dispositivo('PC ufficio');
  perform set_config('request.jwt.claims', '{"aal":"aal1","session_id":"s-altra"}', false);
  perform set_config('request.jwt.claim.sub', '11111111-0000-0000-0000-000000000001', false);
  assert not public.riconosci_dispositivo(segreto), 'il segreto di Ester non vale per un altro utente';
  assert private.livello() = 1, 'il livello 1 resta 1';
  perform set_config('request.jwt.claim.sub', '11111111-0000-0000-0000-000000000004', false);
  assert private.livello() = 2, 'prima del riconoscimento vale 2';
  assert public.riconosci_dispositivo(segreto), 'dispositivo non riconosciuto';
  assert private.livello() = 3, 'dispositivo riconosciuto: livello 3';
  perform set_config('request.jwt.claims', '{"aal":"aal1","session_id":"s-terza"}', false);
  assert private.livello() = 2, 'un''altra sessione non eredita la fiducia';
end $$;
reset role;
do $$ begin
  update private.dispositivi_fidati set ultimo_uso = now() - interval '91 days';
  perform set_config('request.jwt.claims', '{"aal":"aal1","session_id":"s-altra"}', false);
  assert private.livello() = 2, 'dispositivo scaduto dopo 90 giorni';
  update private.dispositivi_fidati set ultimo_uso = now();
  assert private.livello() = 3, 'dispositivo valido';
  perform public.dimentica_dispositivi('11111111-0000-0000-0000-000000000004');
  assert private.livello() = 2, 'dopo l''azzeramento serve di nuovo il codice';
end $$;

\echo '--- Merce impegnata: impegno, blocco per gli altri, vendita al cliente, liberazione'
begin;
do $$
declare
  art uuid; cli uuid := 'dddddddd-0000-0000-0000-000000000001'; altro uuid; imp uuid; v uuid;
  l1 text := '11111111-0000-0000-0000-000000000001'; l2 text := '11111111-0000-0000-0000-000000000003';
  righe text := '[{"origine":"magazzino","articolo_id":"%s","quantita":%s,"prezzo_unitario":10}]';
begin
  perform set_config('request.jwt.claims', '{}', true);
  insert into public.articoli (descrizione, azienda_id, quantita) values ('Prova impegno', 'bbbbbbbb-0000-0000-0000-000000000001', 3) returning id into art;
  insert into public.clienti (nome) values ('Altro cliente') returning id into altro;
  set local role authenticated;

  perform set_config('request.jwt.claim.sub', l1, true);
  begin perform public.impegna_articolo(art, cli, 1); raise exception 'DOVEVA FALLIRE: il livello 1 non impegna';
  exception when insufficient_privilege then null; end;
  begin insert into public.impegni (articolo_id, cliente_id, quantita) values (art, cli, 1); raise exception 'DOVEVA FALLIRE: scrittura diretta';
  exception when insufficient_privilege then null; end;

  perform set_config('request.jwt.claim.sub', l2, true);
  imp := public.impegna_articolo(art, cli, 3, 'passa sabato');
  assert (select quantita from public.articoli where id = art) = 0, 'i pezzi impegnati escono dai disponibili';
  begin perform public.impegna_articolo(art, altro, 1); raise exception 'DOVEVA FALLIRE: niente da impegnare';
  exception when check_violation then null; end;
  begin update public.articoli set attivo = false where id = art; raise exception 'DOVEVA FALLIRE: articolo impegnato tolto';
  exception when check_violation then null; end;
  begin delete from public.clienti where id = cli; raise exception 'DOVEVA FALLIRE: cliente con impegno eliminato';
  exception when check_violation or foreign_key_violation then null; end;

  perform set_config('request.jwt.claim.sub', l1, true);
  assert (select count(*) from public.impegni where id = imp) = 1, 'il livello 1 vede che è impegnato';
  begin
    perform public.crea_vendita(jsonb_build_object('cliente_id', altro, 'piano', 'Terra', 'autoscala', false, 'righe', format(righe, art, 1)::jsonb));
    raise exception 'DOVEVA FALLIRE: venduto a un altro cliente';
  exception when check_violation then null; end;
  v := public.crea_vendita(jsonb_build_object('cliente_id', cli, 'piano', 'Terra', 'autoscala', false, 'righe', format(righe, art, 1)::jsonb));
  assert (select quantita from public.articoli where id = art) = 0, 'la vendita usa il pezzo impegnato';
  assert (select quantita from public.impegni where id = imp and stato = 'attivo') = 2, 'restano 2 impegnati';

  perform set_config('request.jwt.claim.sub', l2, true);
  perform public.libera_impegno(imp);
  assert (select quantita from public.articoli where id = art) = 2, 'liberati i 2 rimasti';
  begin perform public.libera_impegno(imp); raise exception 'DOVEVA FALLIRE: liberato due volte';
  exception when no_data_found then null; end;
  imp := public.impegna_articolo(art, cli, 1);
  perform set_config('request.jwt.claim.sub', l1, true);
  v := public.crea_vendita(jsonb_build_object('cliente_id', cli, 'piano', 'Terra', 'autoscala', false, 'righe', format(righe, art, 2)::jsonb));
  assert (select stato from public.impegni where id = imp) = 'venduto', 'impegno chiuso dalla vendita';
  assert (select quantita from public.articoli where id = art) = 0, 'un pezzo impegnato e uno libero venduti insieme';
  reset role;
  assert (select count(*) from private.coda_telegram where testo like 'Merce impegnata per %Prova impegno%') = 2, 'avviso Telegram';
end $$;
rollback;

\echo '--- Copia notturna: comprende tutto e si può ripristinare identica'
do $$ declare t text; diverse integer; copia jsonb; begin
  perform private.copia_notturna(); perform private.copia_notturna();
  assert (select count(*) from private.copie_notturne) = 1, 'una sola copia al giorno';
  select dati into copia from private.copie_notturne;
  for t in select tablename from pg_tables where schemaname = 'public'
           and tablename not in ('notifiche','notifiche_lette','registro_modifiche') and tablename not like '\_%' loop
    assert copia ? t, 'tabella fuori dalla copia notturna: ' || t;
    execute format('select count(*) from ((table public.%1$I except select * from jsonb_populate_recordset(null::public.%1$I, $1)) union all (select * from jsonb_populate_recordset(null::public.%1$I, $1) except table public.%1$I)) x', t)
      into diverse using copia -> t;
    assert diverse = 0, 'ripristino diverso dall''originale: ' || t;
  end loop;
  insert into private.copie_notturne (giorno, dati) select current_date - n, '{}' from generate_series(1, 9) n;
  perform private.copia_notturna();
  assert (select count(*) from private.copie_notturne) = 7, 'si tengono 7 notti';
end $$;
set role authenticated;

\echo '--- Livello 3 (Ester): conferma, correzione con registro, annullamento'
select set_config('request.jwt.claim.sub', '11111111-0000-0000-0000-000000000004', false);
select set_config('request.jwt.claims', '{"aal":"aal2","session_id":"s-codice"}', false);
do $$ begin
  perform public.registra_copia_riserva();
  assert public.ultima_copia_riserva() like '%Ester%', 'ultima copia registrata';
  assert public.ultima_copia_notturna() is not null, 'ultima copia notturna';
end $$;
do $$
declare
  vid uuid := (select valore from public._t where chiave = 'v1');
  v2 uuid := (select valore from public._t where chiave = 'v2');
  acc uuid := (select id from public.acconti where vendita_id = vid and importo = 300);
  reg record;
begin
  perform public.conferma_acconto(acc);
  assert (select stato from public.acconti where id = acc) = 'incassato', 'acconto verde';
  assert (select incassato_da from public.acconti where id = acc) = auth.uid(), 'incassato da Ester';

  -- "Ho sbagliato: l'acconto da 200 era 150"
  update public.acconti set importo = 150 where vendita_id = vid and importo = 200;
  select * into reg from public.registro_modifiche
   where tabella = 'acconti' and azione = 'update' and prima ? 'importo' order by id desc limit 1;
  assert reg.utente_nome = 'Ester', 'registro: chi';
  assert (reg.prima ->> 'importo')::numeric = 200 and (reg.dopo ->> 'importo')::numeric = 150, 'registro: da quanto a quanto';

  assert (select count(*) from public.articoli_costi) = 1, 'livello 3 vede i prezzi di acquisto';

  update public.vendite set stato = 'annullata' where id = v2;
  assert (select quantita from public.articoli where codice = 'POL01') = 1, 'annullamento rimette la poltrona in expo';
  update public.vendite set stato = 'da_ordinare' where id = v2;
  assert (select quantita from public.articoli where codice = 'POL01') = 0, 'riattivazione riprende la poltrona';
  assert (select stato from public.vendite where id = v2) = 'pronta', 'riattivazione ricalcola lo stato';
end $$;

-- Non si può restare senza amministrazione.
do $$ begin
  begin
    update public.profili set attivo = false where id = auth.uid();
    raise exception 'DOVEVA FALLIRE: disattivato l''ultimo amministratore';
  exception when check_violation then null;
  end;
  begin
    update public.profili set livello = 1 where id = auth.uid();
    raise exception 'DOVEVA FALLIRE: ultimo amministratore abbassato di livello';
  exception when check_violation then null;
  end;
  -- Ester può invece attivare un nuovo account e assegnargli livello e sede.
  assert (select accesso from public.profili where nome = 'Nuovo') = 'nuovo', 'accesso con nome utente';
  update public.profili set attivo = true, livello = 1, sede_id = 'aaaaaaaa-0000-0000-0000-000000000001' where nome = 'Nuovo';
  update public.profili set attivo = false where nome = 'Nuovo';
end $$;

reset role;

\echo '--- Sicurezza: avvisi anche per le modifiche fatte da Ester'
do $$
declare testi text := (select string_agg(testo, ' | ' order by id) from private.coda_telegram where testo like 'Sicurezza%');
begin
  assert testi like '%account attivato: Nuovo, livello 1. Da: Ester.%' and testi like '%account disattivato: Nuovo. Da: Ester.%', coalesce(testi, 'nessun avviso');
end $$;
delete from private.coda_telegram where testo like 'Sicurezza%';

\echo '--- Telegram: arrivano le azioni di livello 1 e 2, non quelle di Ester'
do $$
declare testi text;
begin
  select string_agg(testo, ' | ' order by id) into testi from private.coda_telegram;
  assert (select count(*) from private.coda_telegram) = 5, 'messaggi in coda: ' || coalesce(testi, '');
  assert testi like '%Nuova vendita%Marco%' and testi like '%Nuovo acconto 200,00 € POS%' and testi like '%Consegnata la vendita%', testi;
  assert testi not like '%Ester%', 'azioni di Ester non notificate';
end $$;

\echo '--- Telegram: funzioni riservate al server, destinatari solo livello 3 attivi'
insert into private.telegram_collegamenti (profilo_id, chat_id) values
  ('11111111-0000-0000-0000-000000000004', 1001),
  ('11111111-0000-0000-0000-000000000003', 1002);
do $$ begin
  assert (select array_agg(chat_id) from public.telegram_destinatari()) = array[1001::bigint], 'solo Ester (livello 3) riceve';
  assert (select count(*) from public.telegram_prendi_coda()) = 5, 'coda leggibile dal server';
  perform public.telegram_esito((select min(id) from private.coda_telegram), true);
  assert (select count(*) from public.telegram_prendi_coda()) = 4, 'messaggio segnato come inviato';
  perform public.telegram_esito((select min(id) from public.telegram_prendi_coda()), false, 'bot non configurato');
  assert (select errore from private.coda_telegram where errore is not null limit 1) = 'bot non configurato', 'motivo del mancato invio salvato';
  assert not public.telegram_segreto_valido('sbagliato'), 'segreto sbagliato rifiutato';
end $$;
select set_config('request.jwt.claim.sub', '11111111-0000-0000-0000-000000000004', false);
set role authenticated;
do $$ begin
  begin
    perform public.telegram_prendi_coda();
    raise exception 'DOVEVA FALLIRE: il browser legge la coda Telegram';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.telegram_salva_collegamento(auth.uid(), 999);
    raise exception 'DOVEVA FALLIRE: il browser collega Telegram da solo';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

\echo '--- Account non attivo e visitatore non collegato'
select set_config('request.jwt.claim.sub', '11111111-0000-0000-0000-000000000005', false);
select set_config('request.jwt.claims', '{}', false);
set role authenticated;
do $$ begin
  assert (select count(*) from public.clienti) = 0, 'account non attivo vede i clienti';
  assert (select count(*) from public.vendite_riepilogo) = 0, 'account non attivo vede le vendite';
  begin
    perform public.crea_vendita('{"cliente_id":"dddddddd-0000-0000-0000-000000000001","piano":"Terra","autoscala":false,"righe":[]}'::jsonb);
    raise exception 'DOVEVA FALLIRE: vendita da account non attivo';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

select set_config('request.jwt.claim.sub', '', false);
set role anon;
do $$ begin
  begin
    perform 1 from public.vendite;
    raise exception 'DOVEVA FALLIRE: anon legge le vendite';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.crea_vendita('{}'::jsonb);
    raise exception 'DOVEVA FALLIRE: anon crea vendite';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;


\echo '--- Feedback Bagheria: campi obbligatori, note, cancellazione e stock'
select set_config('request.jwt.claim.sub','11111111-0000-0000-0000-000000000001',false);
set role authenticated;
do $$
declare v uuid := (select valore from public._t where chiave='v1'); n uuid; t numeric; numero_v text;
begin
  select totale, numero into t, numero_v from public.vendite_riepilogo where id=v;
  perform public.salva_nota_vendita(v,'Nota originale aggiornata',null,true);
  n := public.salva_nota_vendita(v,'Seconda nota');
  perform public.salva_nota_vendita(v,'Seconda nota aggiornata',n,false);
  assert (select note from public.vendite where id=v)='Nota originale aggiornata';
  assert (select testo from public.vendita_note where id=n)='Seconda nota aggiornata';
  assert (select totale from public.vendite_riepilogo where id=v)=t;
  begin
    perform public.elimina_vendita(v,numero_v);
    raise exception 'DOVEVA FALLIRE: cancellazione livello 1';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.crea_vendita('{"cliente_id":"dddddddd-0000-0000-0000-000000000001","autoscala":false,"righe":[{"origine":"da_ordinare","descrizione":"Test","azienda_id":"bbbbbbbb-0000-0000-0000-000000000001","prezzo_unitario":10}]}'::jsonb);
    raise exception 'DOVEVA FALLIRE: piano mancante';
  exception when check_violation then null;
  end;
  begin
    perform public.crea_vendita('{"cliente_id":"dddddddd-0000-0000-0000-000000000001","piano":"Terra","righe":[{"origine":"da_ordinare","descrizione":"Test","azienda_id":"bbbbbbbb-0000-0000-0000-000000000001","prezzo_unitario":10}]}'::jsonb);
    raise exception 'DOVEVA FALLIRE: autoscala mancante';
  exception when check_violation then null;
  end;
end $$;
reset role;
select set_config('request.jwt.claim.sub','11111111-0000-0000-0000-000000000003',false);
set role authenticated;
do $$
declare v uuid := (select valore from public._t where chiave='v1'); numero_v text;
begin
  select numero into numero_v from public.vendite where id=v;
  perform public.salva_nota_vendita(v,'Nota logistica');
  begin
    perform public.elimina_vendita(v,numero_v);
    raise exception 'DOVEVA FALLIRE: cancellazione livello 2';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
select set_config('request.jwt.claim.sub','11111111-0000-0000-0000-000000000004',false);
select set_config('request.jwt.claims','{"aal":"aal2","session_id":"s-codice"}',false);
set role authenticated;
do $$
declare v uuid; numero_v text; prima integer; riga uuid; stato_in text;
begin
  select quantita into prima from public.articoli where codice='MAT01';
  -- Prova con tre casi: vendita attiva, già annullata e merce già consegnata.
  foreach stato_in in array array['attiva','annullata','consegnata'] loop
    v := public.crea_vendita('{"cliente_id":"dddddddd-0000-0000-0000-000000000001","sede_id":"aaaaaaaa-0000-0000-0000-000000000001","piano":"Terra","autoscala":false,"righe":[{"origine":"magazzino","articolo_id":"cccccccc-0000-0000-0000-000000000003","azienda_id":"bbbbbbbb-0000-0000-0000-000000000001","quantita":1,"prezzo_unitario":50}],"acconto":{"importo":5,"metodo":"contanti"}}'::jsonb);
    select numero into numero_v from public.vendite where id=v;
    assert (select quantita from public.articoli where codice='MAT01')=prima-1;
    if stato_in='annullata' then update public.vendite set stato='annullata' where id=v; end if;
    if stato_in='consegnata' then
      select id into riga from public.vendita_righe where vendita_id=v;
      perform public.aggiorna_logistica_riga(riga,consegnato=>true);
    end if;
    perform public.salva_nota_vendita(v,'Nota da eliminare');
    begin
      perform public.elimina_vendita(v,'NON CORRISPONDE');
      raise exception 'DOVEVA FALLIRE: numero non corrispondente';
    exception when check_violation then null;
    end;
    perform public.elimina_vendita(v,numero_v);
    assert not exists(select 1 from public.vendite where id=v);
    assert not exists(select 1 from public.vendita_righe where vendita_id=v);
    assert not exists(select 1 from public.acconti where vendita_id=v);
    assert not exists(select 1 from public.vendita_note where vendita_id=v);
    assert exists(select 1 from public.registro_modifiche where record_id=v and tabella='vendite' and azione='delete');
    assert (select quantita from public.articoli where codice='MAT01')=prima-(case when stato_in='consegnata' then 1 else 0 end), 'giacenza errata dopo eliminazione: '||stato_in;
  end loop;
end $$;
reset role;

\echo 'TUTTE LE PROVE SUPERATE'
