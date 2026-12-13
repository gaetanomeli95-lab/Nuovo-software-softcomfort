import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Building2, CalendarClock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/common/PageHeader';
import { cn } from '@/lib/utils';
import { db } from '@/nuovo/supabase';
import { messaggioErrore } from '@/nuovo/dati';
import { dataBreve, type StatoVendita } from '@/nuovo/vendite';
import { ETICHETTA_ORIGINE } from './venditaBozza';
import { SedeBadge } from './VenditePage';

interface RigaLogistica {
  id: string;
  vendita_id: string;
  origine: 'magazzino' | 'da_ordinare' | 'expo';
  codice: string | null;
  descrizione: string;
  quantita: number;
  ordinato: boolean;
  ordinato_il: string | null;
  arrivato: boolean;
  consegnato: boolean;
  aziende: { nome: string } | null;
  vendite: {
    numero: string;
    stato: StatoVendita;
    data: string;
    data_consegna_prevista: string | null;
    ora_consegna: string | null;
    citta_consegna: string | null;
    clienti: { nome: string; telefono: string | null } | null;
    sedi: { nome: string } | null;
  } | null;
}

type Scheda = 'ordinare' | 'arrivo' | 'consegnare';

const SCHEDE: { id: Scheda; titolo: string; spiegazione: string }[] = [
  { id: 'ordinare', titolo: 'Da ordinare', spiegazione: 'Articoli venduti da ordinare ai fornitori, raggruppati per azienda.' },
  { id: 'arrivo', titolo: 'In arrivo', spiegazione: 'Già ordinati, in attesa che arrivino in magazzino.' },
  { id: 'consegnare', titolo: 'Da consegnare', spiegazione: 'Merce venduta e disponibile: è del cliente, va consegnata. Non è merce libera.' },
];

export function LogisticaPage() {
  const qc = useQueryClient();
  const [scheda, setScheda] = useState<Scheda>('ordinare');

  const righe = useQuery({
    queryKey: ['logistica'],
    queryFn: async () => {
      const { data, error } = await db()
        .from('vendita_righe')
        .select('id, vendita_id, origine, codice, descrizione, quantita, ordinato, ordinato_il, arrivato, consegnato, aziende(nome), vendite(numero, stato, data, data_consegna_prevista, ora_consegna, citta_consegna, clienti(nome, telefono), sedi(nome))')
        .eq('consegnato', false)
        .order('created_at');
      if (error) throw error;
      return ((data ?? []) as unknown as RigaLogistica[]).filter((r) => r.vendite && !['annullata', 'chiusa'].includes(r.vendite.stato));
    },
    refetchInterval: 60_000,
  });

  const aggiorna = useMutation({
    mutationFn: async ({ id, campi }: { id: string; campi: { ordinato?: boolean; arrivato?: boolean; consegnato?: boolean } }) => {
      const { error } = await db().rpc('aggiorna_logistica_riga', { riga: id, ...campi });
      if (error) throw error;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['logistica'] });
      void qc.invalidateQueries({ queryKey: ['vendite'] });
    },
    onError: (e) => toast.error(messaggioErrore(e)),
  });

  const gruppi = useMemo(() => {
    const tutte = righe.data ?? [];
    return {
      ordinare: tutte.filter((r) => r.origine === 'da_ordinare' && !r.ordinato),
      arrivo: tutte.filter((r) => r.origine === 'da_ordinare' && r.ordinato && !r.arrivato),
      consegnare: tutte.filter((r) => r.origine !== 'da_ordinare' || r.arrivato),
    };
  }, [righe.data]);

  const perAzienda = useMemo(() => {
    const m = new Map<string, RigaLogistica[]>();
    for (const r of gruppi.ordinare) {
      const k = r.aziende?.nome ?? 'Senza azienda';
      m.set(k, [...(m.get(k) ?? []), r]);
    }
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b, 'it'));
  }, [gruppi.ordinare]);

  const perVendita = useMemo(() => {
    const m = new Map<string, RigaLogistica[]>();
    for (const r of gruppi.consegnare) m.set(r.vendita_id, [...(m.get(r.vendita_id) ?? []), r]);
    return [...m.values()].sort((a, b) => (a[0].vendite?.data_consegna_prevista ?? '9999').localeCompare(b[0].vendite?.data_consegna_prevista ?? '9999'));
  }, [gruppi.consegnare]);

  const RigaArticolo = ({ r, azione }: { r: RigaLogistica; azione: React.ReactNode }) => (
    <li className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
      <div className="text-sm">
        <span className="font-semibold">{r.quantita}× {r.descrizione}</span>
        {r.codice && <span className="ml-1 font-mono text-xs text-muted-foreground">{r.codice}</span>}
        <span className="ml-2 text-muted-foreground">
          <Link to={`/vendite/${r.vendita_id}`} className="font-mono underline-offset-2 hover:underline">{r.vendite?.numero}</Link>
          {' · '}{r.vendite?.clienti?.nome}
        </span>
        {r.vendite?.sedi && <span className="ml-2"><SedeBadge nome={r.vendite.sedi.nome} /></span>}
      </div>
      {azione}
    </li>
  );

  return (
    <div className="space-y-5">
      <PageHeader title="Ordini e consegne" description="Si aggiorna da sola ogni minuto e quando arriva una nuova vendita." />

      <div className="flex flex-wrap gap-2" role="tablist">
        {SCHEDE.map((s) => (
          <Button key={s.id} role="tab" aria-selected={scheda === s.id} variant={scheda === s.id ? 'default' : 'outline'} onClick={() => setScheda(s.id)}>
            {s.titolo}
            <span className={cn('ml-2 rounded-full px-1.5 text-xs', scheda === s.id ? 'bg-white/20' : 'bg-muted')}>{gruppi[s.id].length}</span>
          </Button>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">{SCHEDE.find((s) => s.id === scheda)?.spiegazione}</p>

      {righe.isLoading && <p className="text-muted-foreground">Caricamento…</p>}

      {scheda === 'ordinare' && (
        <div className="space-y-3">
          {perAzienda.map(([azienda, lista]) => (
            <Card key={azienda}>
              <h2 className="flex items-center gap-2 border-b px-3 py-2 font-semibold"><Building2 className="h-4 w-4" /> {azienda} <span className="text-sm font-normal text-muted-foreground">({lista.length})</span></h2>
              <ul className="divide-y">
                {lista.map((r) => (
                  <RigaArticolo key={r.id} r={r} azione={<Button size="sm" disabled={aggiorna.isPending} onClick={() => aggiorna.mutate({ id: r.id, campi: { ordinato: true } })}>Segna ordinato</Button>} />
                ))}
              </ul>
            </Card>
          ))}
          {righe.data && perAzienda.length === 0 && <Card className="p-6 text-center text-muted-foreground">Niente da ordinare. 👍</Card>}
        </div>
      )}

      {scheda === 'arrivo' && (
        <Card>
          <ul className="divide-y">
            {gruppi.arrivo.map((r) => (
              <RigaArticolo
                key={r.id}
                r={r}
                azione={
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">{r.aziende?.nome} · ordinato il {dataBreve(r.ordinato_il)}</span>
                    <Button size="sm" disabled={aggiorna.isPending} onClick={() => aggiorna.mutate({ id: r.id, campi: { arrivato: true } })}>Segna arrivato</Button>
                  </div>
                }
              />
            ))}
            {righe.data && gruppi.arrivo.length === 0 && <li className="p-6 text-center text-muted-foreground">Nessun ordine in attesa.</li>}
          </ul>
        </Card>
      )}

      {scheda === 'consegnare' && (
        <div className="space-y-3">
          {perVendita.map((lista) => {
            const v = lista[0].vendite!;
            return (
              <Card key={lista[0].vendita_id}>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2">
                  <div className="text-sm">
                    <Link to={`/vendite/${lista[0].vendita_id}`} className="font-mono font-semibold underline-offset-2 hover:underline">{v.numero}</Link>
                    <span className="ml-2 font-semibold">{v.clienti?.nome}</span>
                    {v.clienti?.telefono && <a href={`tel:${v.clienti.telefono}`} className="ml-2 underline">{v.clienti.telefono}</a>}
                    {v.citta_consegna && <span className="ml-2 text-muted-foreground">{v.citta_consegna}</span>}
                  </div>
                  <span className={cn('flex items-center gap-1 text-sm', v.data_consegna_prevista ? 'font-semibold' : 'text-amber-700')}>
                    <CalendarClock className="h-4 w-4" />
                    {v.data_consegna_prevista ? `${dataBreve(v.data_consegna_prevista)}${v.ora_consegna ? ` · ${v.ora_consegna.slice(0, 5)}` : ''}` : 'Consegna da pianificare'}
                  </span>
                </div>
                <ul className="divide-y">
                  {lista.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                      <span>
                        <span className="font-semibold">{r.quantita}× {r.descrizione}</span>
                        <span className="ml-2 text-xs text-muted-foreground">{ETICHETTA_ORIGINE[r.origine]} · {r.aziende?.nome}</span>
                      </span>
                      <Button size="sm" variant="outline" disabled={aggiorna.isPending} onClick={() => aggiorna.mutate({ id: r.id, campi: { consegnato: true } })}>Segna consegnato</Button>
                    </li>
                  ))}
                </ul>
              </Card>
            );
          })}
          {righe.data && perVendita.length === 0 && <Card className="p-6 text-center text-muted-foreground">Niente da consegnare.</Card>}
        </div>
      )}
    </div>
  );
}
