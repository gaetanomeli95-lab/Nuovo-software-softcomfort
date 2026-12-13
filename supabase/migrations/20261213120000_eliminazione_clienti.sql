-- Anche il livello 2 (logistica) può eliminare un cliente dalla rubrica.
-- Un cliente con vendite non si può eliminare: il database lo impedisce (le vendite lo richiamano).
drop policy if exists clienti_eliminazione on public.clienti;
create policy clienti_eliminazione on public.clienti for delete to authenticated
  using ((select private.livello()) >= 2);

-- Resta traccia nel registro anche delle eliminazioni (già attivo: registro_clienti after update or delete).
