-- =============================================================================
-- Prestazioni (suggerimenti dell'advisor Supabase). Nessun cambio di regole:
-- - il livello si calcola una volta per richiesta, non per ogni riga;
-- - le policy "solo livello 3" non si sovrappongono più alla lettura;
-- - indici sulle chiavi esterne.
-- =============================================================================

-- Profili e notifiche lette: auth.uid() valutato una sola volta.
drop policy profili_lettura on public.profili;
create policy profili_lettura on public.profili for select to authenticated
  using (id = (select auth.uid()) or (select private.livello()) >= 1);

drop policy notifiche_lette_proprie on public.notifiche_lette;
create policy notifiche_lette_proprie on public.notifiche_lette for all to authenticated
  using (utente_id = (select auth.uid()) and (select private.livello()) >= 2)
  with check (utente_id = (select auth.uid()) and (select private.livello()) >= 2);

-- Policy "for all" del livello 3 → separate per insert/update/delete,
-- così la lettura passa da una sola policy.
do $$
declare
  t record;
begin
  for t in
    select * from (values
      ('sedi', 'sedi_gestione'),
      ('vendite', 'vendite_gestione_admin'),
      ('vendita_righe', 'righe_gestione_admin'),
      ('acconti', 'acconti_gestione_admin')
    ) as x(tabella, policy)
  loop
    execute format('drop policy %I on public.%I', t.policy, t.tabella);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select private.livello()) = 3)',
                   t.policy || '_ins', t.tabella);
    execute format('create policy %I on public.%I for update to authenticated using ((select private.livello()) = 3) with check ((select private.livello()) = 3)',
                   t.policy || '_upd', t.tabella);
    execute format('create policy %I on public.%I for delete to authenticated using ((select private.livello()) = 3)',
                   t.policy || '_del', t.tabella);
  end loop;
end;
$$;

-- Tutte le altre policy: (select private.livello()) al posto di private.livello().
do $$
declare
  p record;
  usando text;
  controllo text;
begin
  for p in
    select schemaname, tablename, policyname, cmd, qual, with_check
    from pg_policies
    where schemaname = 'public'
      and (qual like '%private.livello()%' or with_check like '%private.livello()%')
      and coalesce(qual, '') not like '%SELECT private.livello()%'
      and coalesce(with_check, '') not like '%SELECT private.livello()%'
  loop
    usando := replace(p.qual, 'private.livello()', '(select private.livello())');
    controllo := replace(p.with_check, 'private.livello()', '(select private.livello())');
    execute format('alter policy %I on %I.%I%s%s', p.policyname, p.schemaname, p.tablename,
                   case when usando is not null then ' using (' || usando || ')' else '' end,
                   case when controllo is not null then ' with check (' || controllo || ')' else '' end);
  end loop;
end;
$$;

-- Indici sulle chiavi esterne.
create index if not exists acconti_incassato_da_idx on public.acconti (incassato_da);
create index if not exists acconti_registrato_da_idx on public.acconti (registrato_da);
create index if not exists articoli_azienda_idx on public.articoli (azienda_id);
create index if not exists articoli_sede_idx on public.articoli (sede_id);
create index if not exists clienti_creato_da_idx on public.clienti (creato_da);
create index if not exists notifiche_vendita_idx on public.notifiche (vendita_id);
create index if not exists notifiche_lette_utente_idx on public.notifiche_lette (utente_id);
create index if not exists profili_sede_idx on public.profili (sede_id);
create index if not exists vendita_righe_articolo_idx on public.vendita_righe (articolo_id);
create index if not exists vendita_righe_azienda_idx on public.vendita_righe (azienda_id);
create index if not exists vendite_cliente_idx on public.vendite (cliente_id);
create index if not exists vendite_sede_idx on public.vendite (sede_id);
create index if not exists vendite_venditore_idx on public.vendite (venditore_id);
