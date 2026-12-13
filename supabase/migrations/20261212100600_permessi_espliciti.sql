-- =============================================================================
-- Permessi espliciti sulle tabelle.
-- I progetti Supabase recenti non danno più accesso automatico alle tabelle nuove
-- ai ruoli dell'API: senza questi GRANT il programma riceve "permission denied".
-- Chi può fare cosa riga per riga resta deciso dalle regole RLS.
-- =============================================================================
grant usage on schema public to authenticated, service_role;

-- Utenti collegati: i permessi di base; le regole RLS filtrano per livello.
grant select, insert, update, delete on
  public.sedi, public.profili, public.clienti, public.aziende, public.articoli,
  public.articoli_costi, public.vendite, public.vendita_righe, public.acconti,
  public.notifiche_lette
to authenticated;

-- Solo lettura: le scrivono i trigger.
grant select on public.registro_modifiche, public.notifiche, public.vendite_riepilogo to authenticated;

-- Nessun accesso ai visitatori non collegati.
revoke all on all tables in schema public from anon;

-- Funzioni del server (edge function gestisci-utenti) con la chiave di servizio.
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
