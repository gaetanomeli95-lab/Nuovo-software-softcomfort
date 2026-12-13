-- =============================================================================
-- Aziende (fornitori): anche il livello 2 le può eliminare, non solo disattivare.
-- Un'azienda già usata in articoli o vendite non si può eliminare (lo impedisce la
-- chiave esterna): in quel caso si disattiva, così le vendite restano corrette.
-- =============================================================================
alter policy aziende_eliminazione on public.aziende
  using (private.livello() >= 2);
